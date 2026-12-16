import type { SymbolEntry, SymbolKind } from "../share/types";

function functionName(symbol: Extract<SymbolEntry, { ctor: boolean }>) {
  if (symbol.ctor) return "constructor";
  if (symbol.dtor) return "destructor";
  if (!symbol.operator) return "function";
  if (symbol.name.includes('""')) return "udl";
  return /\w/.test(symbol.operator) &&
    !["new", "delete"].includes(symbol.operator)
    ? "conversion"
    : "operator";
}

function kindSuffix(kind: SymbolKind, isCompact: boolean) {
  if (kind.endsWith("Template")) return isCompact ? " tmpl." : " template";
  if (kind.endsWith("FullSpecialization"))
    return isCompact ? " spec." : " full specialization";
  if (kind.endsWith("PartialSpecialization"))
    return isCompact ? " partial spec." : " partial specialization";
  return "";
}

function kindLabel(symbol: SymbolEntry, isCompact: boolean): [string, string] {
  const suffix = kindSuffix(symbol.kind, isCompact);
  if ("classKey" in symbol) return ["class", symbol.classKey + suffix];
  if ("ctor" in symbol) return ["function", functionName(symbol) + suffix];
  if ("type" in symbol && "constexpr" in symbol)
    return ["variable", (symbol.constexpr ? "constant" : "variable") + suffix];
  switch (symbol.kind) {
    case "typeAlias":
    case "typeAliasTemplate":
      return ["typeAlias", "type alias" + suffix];
    case "deductionGuide":
    case "deductionGuideTemplate":
      return ["deduction", "deduction guide" + suffix];
    case "friendType":
      return ["friend", isCompact ? "friend type" : "friend type declaration"];
    case "usingDeclaration":
      return ["using", isCompact ? "using" : "using declaration"];
    case "usingEnum":
      return ["using", isCompact ? "using enum" : "using enum declaration"];
    case "usingDirective":
      return ["using", isCompact ? "using ns" : "using directive"];
    case "namespaceAlias":
      return ["namespace", isCompact ? "ns alias" : "namespace alias"];
    case "functionLikeMacro":
      return ["macro", isCompact ? "func-like macro" : "function-like macro"];
    default:
      return [symbol.kind, symbol.kind];
  }
}

export function SymbolBadges({
  symbol,
  isCompact = false,
}: {
  symbol: SymbolEntry;
  isCompact?: boolean;
}) {
  const [kind, label] = kindLabel(symbol, isCompact);
  return (
    <>
      {symbol.access && (!isCompact || symbol.access !== "public") && (
        <span className="badge badge-access">{symbol.access}</span>
      )}
      {"virtual" in symbol && symbol.virtual && (
        <span className="badge badge-virtual">virtual</span>
      )}
      {"friend" in symbol && symbol.friend && (
        <span className="badge badge-friend">friend</span>
      )}
      {"static" in symbol && symbol.static && (
        <span className="badge badge-static">static</span>
      )}
      <span className={`badge badge-${kind}`}>{label}</span>
      {!isCompact && (
        <>
          {symbol.languageLinkage && (
            <span className="badge badge-tag">
              extern "{symbol.languageLinkage}"
            </span>
          )}
          {"explicit" in symbol && symbol.explicit && (
            <span className="badge badge-enum">explicit</span>
          )}
          {"syntax" in symbol && symbol.syntax === "typedef" && (
            <span className="badge badge-enum">typedef</span>
          )}
          {symbol.kind === "enum" && symbol.scoped && (
            <span className="badge badge-class">scoped</span>
          )}
          {"consteval" in symbol && symbol.consteval && (
            <span className="badge badge-tag">consteval</span>
          )}
          {"constexpr" in symbol && symbol.constexpr && (
            <span className="badge badge-tag">constexpr</span>
          )}
          {"inline" in symbol && symbol.inline && (
            <span className="badge badge-tag">inline</span>
          )}
          {"extern" in symbol && symbol.extern && (
            <span className="badge badge-tag">extern</span>
          )}
          {"variadic" in symbol && symbol.variadic && (
            <span className="badge badge-tag">variadic</span>
          )}
        </>
      )}
    </>
  );
}
