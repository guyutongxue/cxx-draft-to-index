import { computeMemberLocalId, computeSymbolId } from "../share/symbol_id.ts";
import type { IndexOutput, SymbolEntry } from "../share/types.ts";

export interface IndexedSymbol {
  symbol: SymbolEntry;
  headers: string[];
  path: string;
  qualifiedName: string;
  parent?: IndexedSymbol;
  members: IndexedSymbol[];
  hasOverloads: boolean;
}

export function ancestors(entry: IndexedSymbol): IndexedSymbol[] {
  const chain = [entry];
  while (entry.parent) {
    entry = entry.parent;
    chain.unshift(entry);
  }
  return chain;
}

export function symbolUrl(entry: IndexedSymbol, search: string) {
  return {
    pathname:
      "/symbols/" + entry.path.split("/").map(encodeURIComponent).join("/"),
    search,
  };
}

export function namespacePath(symbol: SymbolEntry): string {
  return symbol.namespace.map((n) => n.name ?? "(anonymous)").join("::");
}

export function displayName(symbol: SymbolEntry): string {
  return symbol.name || symbol.raw;
}

function preferDefinition(candidate: SymbolEntry, existing: SymbolEntry) {
  if ("members" in candidate && "members" in existing) {
    const count =
      (candidate.members?.length ?? -1) - (existing.members?.length ?? -1);
    if (count !== 0) return count > 0;
  }
  if (
    candidate.kind === "enum" &&
    existing.kind === "enum" &&
    !!candidate.enumerators !== !!existing.enumerators
  ) {
    return !!candidate.enumerators;
  }
  return candidate.raw.length > existing.raw.length;
}

function collectRoots(data: IndexOutput) {
  const roots = new Map<string, IndexedSymbol>();
  for (const { header, symbols } of data.headers) {
    for (const symbol of symbols) {
      const path = computeSymbolId(symbol);
      const entry = roots.get(path);
      if (entry) {
        if (!entry.headers.includes(header)) entry.headers.push(header);
        if (preferDefinition(symbol, entry.symbol)) entry.symbol = symbol;
      } else {
        const qualifiedName = [namespacePath(symbol), displayName(symbol)]
          .filter(Boolean)
          .join("::");
        roots.set(path, {
          symbol,
          path,
          headers: [header],
          qualifiedName,
          members: [],
          hasOverloads: false,
        });
      }
    }
  }
  return [...roots.values()];
}

export interface Scope {
  names: Map<string, IndexedSymbol[]>;
  namespaces: Map<string, Scope>;
  parent?: Scope;
}

function newScope(parent?: Scope): Scope {
  return { names: new Map(), namespaces: new Map(), parent };
}

function declare(scope: Scope, entry: IndexedSymbol) {
  const name = entry.symbol.name;
  if (!name) return;
  // Constructors must not hide the enclosing class during type lookup.
  if ("ctor" in entry.symbol && (entry.symbol.ctor || entry.symbol.dtor))
    return;
  const group = scope.names.get(name);
  if (group) {
    group[0].hasOverloads = true;
    entry.hasOverloads = true;
    group.push(entry);
  } else {
    scope.names.set(name, [entry]);
  }
}

function findNamespace(scope: Scope, target: string): Scope | undefined {
  if (target.startsWith("::")) {
    while (scope.parent) scope = scope.parent;
    target = target.slice(2);
  }
  const parts = target.split("::");
  for (let start: Scope | undefined = scope; start; start = start.parent) {
    let current: Scope | undefined = start;
    for (const part of parts) current = current?.namespaces.get(part);
    if (current) return current;
  }
}

export function buildSymbolIndex(data: IndexOutput) {
  const roots = collectRoots(data);
  const byPath = new Map<string, IndexedSymbol>();
  const global = newScope();
  const scopes = new Map<IndexedSymbol, Scope>();

  function visit(entry: IndexedSymbol, scope: Scope) {
    byPath.set(entry.path, entry);
    declare(scope, entry);
    const { symbol } = entry;
    if ("members" in symbol) {
      const inner = newScope(scope);
      scopes.set(entry, inner);
      for (const member of symbol.members ?? []) {
        // Constraints are absent from the shared ID. Keep every constrained
        // overload addressable without changing existing unambiguous URLs.
        const id =
          computeMemberLocalId(member) || member.raw.replaceAll("/", "／");
        const base = entry.path + "/" + id;
        let path = base;
        for (let n = 2; byPath.has(path); n++) path = base + "~" + n;
        const child: IndexedSymbol = {
          symbol: member,
          parent: entry,
          headers: entry.headers,
          path,
          qualifiedName: entry.qualifiedName + "::" + displayName(member),
          members: [],
          hasOverloads: false,
        };
        entry.members.push(child);
        visit(child, inner);
      }
    } else {
      scopes.set(entry, scope);
    }
  }

  for (const entry of roots) {
    let scope = global;
    // Inline namespaces make their contents visible in each enclosing scope.
    let visible = [global];
    for (const ns of entry.symbol.namespace) {
      const name = ns.name ?? "(anonymous)";
      const inner = scope.namespaces.get(name) ?? newScope(scope);
      for (const outer of visible) outer.namespaces.set(name, inner);
      scope = inner;
      visible = ns.inline ? [...visible, inner] : [inner];
    }
    visit(entry, scope);
    for (const outer of visible) {
      if (outer !== scope) declare(outer, entry);
    }
  }
  // Resolve namespace aliases after all headers have contributed their names.
  for (const entry of roots) {
    const { symbol } = entry;
    if (symbol.kind !== "namespaceAlias") continue;
    const scope = scopes.get(entry)!;
    const target = findNamespace(scope, symbol.targetNamespace);
    if (target) scope.namespaces.set(symbol.name, target);
  }
  return { headerCount: data.headers.length, roots, byPath, global, scopes };
}

export type SymbolIndex = ReturnType<typeof buildSymbolIndex>;

export function plainName(name: string): string {
  return name.replace(/⟨([^⟩]+)⟩/g, "$1");
}

export function searchSymbols(index: SymbolIndex, query: string) {
  const q = query.trim().toLowerCase().replace(/^::/, "");
  const isQualified = q.includes("::");
  const results = [];
  for (const entry of isQualified ? index.byPath.values() : index.roots) {
    const name = (
      isQualified ? entry.qualifiedName : displayName(entry.symbol)
    ).toLowerCase();
    const plain = plainName(name);
    if (!plain.includes(q) && !name.includes(q)) continue;
    const rank =
      (entry.symbol.name ? 0 : 20) +
      (name.includes("⟨") ? 10 : 0) +
      (plain === q || name === q
        ? 0
        : plain.startsWith(q) || name.startsWith(q)
          ? 1
          : 2);
    results.push({ entry, name, rank });
  }
  return results
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
    .map((r) => r.entry);
}

export function signatureSuffix(symbol: SymbolEntry, shouldShowParams = true) {
  let suffix =
    "templateArgs" in symbol ? `<${symbol.templateArgs.join(", ")}>` : "";
  if (shouldShowParams && "variadic" in symbol) {
    const params = symbol.parameters.map((p) => p.type + (p.pack ? "..." : ""));
    if (symbol.variadic) params.push("...");
    suffix += `(${params.join(", ")})`;
    if ("cvRef" in symbol && symbol.cvRef) suffix += " " + symbol.cvRef;
  }
  return suffix;
}
