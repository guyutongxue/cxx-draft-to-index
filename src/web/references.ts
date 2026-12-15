import {
  ancestors,
  type IndexedSymbol,
  type Scope,
  type SymbolIndex,
} from "./symbolIndex.ts";

export interface Reference {
  start: number;
  end: number;
  target: IndexedSymbol;
}

// Keep comments and literals opaque, and treat int⟨N⟩_t as one identifier.
const TOKEN =
  /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|::|->|(?:[a-zA-Z_]|⟨[^⟩]+⟩)(?:\w|⟨[^⟩]+⟩)*|\d[\w']*|\S/g;
const IDENTIFIER = /^[a-zA-Z_⟨]/;

function templateEnds(tokens: RegExpExecArray[]) {
  const stack: number[] = [];
  const ends = new Map<number, number>();
  tokens.forEach(([token], i) => {
    if (token === "<") stack.push(i);
    if (token === ">" && stack.length) ends.set(stack.pop()!, i);
  });
  return ends;
}

function selectDefinition(group: IndexedSymbol[], args?: string) {
  if (args !== undefined) {
    const exact = group.filter(
      ({ symbol }) =>
        "templateArgs" in symbol &&
        symbol.templateArgs.join(",").replace(/\s/g, "") ===
          args.replace(/\s/g, ""),
    );
    if (exact.length === 1) return exact[0];
  }
  const primary = group.filter(
    ({ symbol }) =>
      !("templateArgs" in symbol) &&
      symbol.kind !== "deductionGuide" &&
      symbol.kind !== "deductionGuideTemplate" &&
      symbol.kind !== "friendType",
  );
  return primary.length === 1 ? primary[0] : undefined;
}

function findScope(scope: Scope, name: string): Scope | undefined {
  for (let s: Scope | undefined = scope; s; s = s.parent) {
    if (s.names.has(name) || s.namespaces.has(name)) return s;
  }
}

// Follow simple aliases such as string = basic_string<char> only when
// looking up a subsequent member. The alias itself links to its own page.
function memberScope(
  index: SymbolIndex,
  entry: IndexedSymbol,
): Scope | undefined {
  const seen = new Set<IndexedSymbol>();
  while (!seen.has(entry)) {
    seen.add(entry);
    const { symbol } = entry;
    const local = index.scopes.get(entry)!;
    if ("members" in symbol) return local;
    if (symbol.kind !== "typeAlias" && symbol.kind !== "typeAliasTemplate")
      break;
    const match = /^(::)?([\w⟨⟩-]+(?:::[\w⟨⟩-]+)*)(?:<(.*)>)?$/.exec(
      symbol.type,
    );
    if (!match) break;
    const names = match[2].split("::");
    let scope = match[1] ? index.global : findScope(local, names[0]);
    const name = names.pop()!;
    for (const ns of names) scope = scope?.namespaces.get(ns);
    const group = scope?.names.get(name);
    const target = group && selectDefinition(group, match[3]);
    if (!target) break;
    entry = target;
  }
}

export function resolveReferences(
  index: SymbolIndex,
  entry: IndexedSymbol,
  text: string,
): Reference[] {
  const local = index.scopes.get(entry)!;
  const hidden = new Set<string | null>();
  for (const { symbol } of ancestors(entry)) {
    if ("templateParams" in symbol) {
      for (const p of symbol.templateParams) hidden.add(p.name);
    }
    if ("parameters" in symbol) {
      for (const p of symbol.parameters)
        hidden.add(typeof p === "string" ? p : p.name);
    }
  }

  const refs: Reference[] = [];
  const tokens = [...text.matchAll(TOKEN)];
  const ends = templateEnds(tokens);

  // Walk a qualified-id one component at a time. Template arguments are
  // expressions in the original scope, even in the middle of a member path.
  function readName(i: number): number {
    let start = tokens[i].index;
    let scope: Scope | undefined;
    if (tokens[i][0] === "::") {
      scope = index.global;
      i++;
    } else {
      const name = tokens[i][0];
      const prev = tokens[i - 1]?.[0];
      if (!hidden.has(name) && prev !== "." && prev !== "->") {
        scope = findScope(local, name);
      }
    }
    while (i < tokens.length && IDENTIFIER.test(tokens[i][0])) {
      const token = tokens[i++];
      const name = token[0];
      const end = token.index + name.length;
      const close = ends.get(i);
      const args =
        close === undefined
          ? undefined
          : text.slice(tokens[i].index + 1, tokens[close].index);
      const group = scope?.names.get(name);
      const target = group && selectDefinition(group, args);
      const namespace = scope?.namespaces.get(name);
      if (target && target !== entry && !namespace) {
        refs.push({ start, end, target });
      }
      if (close !== undefined) {
        scan(i + 1, close);
        i = close + 1;
      }
      if (tokens[i]?.[0] !== "::") break;
      scope = namespace ?? (target && memberScope(index, target));
      i++;
      if (tokens[i]?.[0] === "template") i++;
      if (!namespace && tokens[i]) start = tokens[i].index;
    }
    return i;
  }

  function scan(begin: number, end: number) {
    for (let i = begin; i < end;) {
      const token = tokens[i][0];
      if (
        token === "::" ||
        (IDENTIFIER.test(token) &&
          !/^(?:const|volatile|typename|class|struct|template|return|using|enum|friend|static|inline|constexpr|operator)$/.test(
            token,
          ))
      ) {
        i = readName(i);
      } else {
        i++;
      }
    }
  }
  scan(0, tokens.length);
  return refs;
}
