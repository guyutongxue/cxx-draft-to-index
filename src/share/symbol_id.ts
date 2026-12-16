import type {
  IdentifiedSymbol,
  SymbolEntry,
  TemplateParameter,
  Parameter,
} from "./types.ts";

function templateParamKey(param: TemplateParameter): string {
  return (
    (param.templateParams
      ? `template<${param.templateParams.map((tt) => tt.raw).join(",")}>${param.kind === "ttConcept" ? "concept" : param.kind === "ttType" ? "class" : "auto"}`
      : param.type || "typename") + (param.pack ? "..." : "")
  );
}

function paramsKey(params: (Parameter | string)[]): string {
  return params.map((p) => (typeof p === "string" ? p : p.type)).join(",");
}

export function computeMemberLocalId(symbol: SymbolEntry): string {
  let id = symbol.name || symbol.raw;
  if ("templateParams" in symbol && symbol.templateParams.length > 0) {
    id += `<${symbol.templateParams.map((tp) => templateParamKey(tp)).join(",")}>`;
  }
  if ("templateArgs" in symbol) {
    id += `<${symbol.templateArgs.join(",")}>`;
  }
  if ("parameters" in symbol && "variadic" in symbol) {
    id += `(${paramsKey(symbol.parameters)}${symbol.variadic ? "..." : ""})`;
  }
  if ("cvRef" in symbol) {
    id += symbol.cvRef.replace(/\s+/g, "");
  }
  // Keep operator/ and comments within a single route segment.
  return id.replaceAll("/", "／");
}

export function computeSymbolId(symbol: SymbolEntry): string {
  const ns = symbol.namespace.map((n) => n.name ?? "(anon)").join("::");
  const local = computeMemberLocalId(symbol);
  return ns ? ns.replaceAll("/", "／") + "::" + local : local;
}

// Assign IDs after merging. A declaration repeated across headers shares
// one route. Sibling overloads can differ only in their constraints.
export function assignSymbolIds<T extends SymbolEntry>(
  symbols: readonly T[],
  parent?: string,
): IdentifiedSymbol<T>[] {
  const used = new Set<string>();
  return symbols.map((symbol) => {
    const base = parent
      ? parent + "/" + computeMemberLocalId(symbol)
      : computeSymbolId(symbol);
    let id = base;
    for (let n = 2; used.has(id); n++) id = base + "~" + n;
    used.add(id);
    const entry = { id, ...symbol };
    if ("members" in entry && entry.members) {
      entry.members = assignSymbolIds(entry.members, id);
    }
    return entry as IdentifiedSymbol<T>;
  });
}
