import { SymbolBadges } from "./SymbolBadge";
import { SymbolLink, SymbolName } from "./SymbolName";
import {
  displayName,
  signatureSuffix,
  type IndexedSymbol,
} from "./symbolIndex";

export function SymbolCard({
  entry,
  isSelected,
  isCompact = false,
}: {
  entry: IndexedSymbol;
  isSelected?: boolean;
  isCompact?: boolean;
}) {
  const { symbol, headers, qualifiedName } = entry;
  const name = displayName(symbol);
  const prefix = isCompact ? qualifiedName.slice(0, -name.length) : "";
  const suffix = signatureSuffix(
    symbol,
    !!entry.parent || !prefix || entry.hasOverloads,
  );
  const constraint =
    ("templateRequires" in symbol && symbol.templateRequires) ||
    ("signatureRequires" in symbol && symbol.signatureRequires);
  return (
    <SymbolLink
      entry={entry}
      className={`symbol-card${isCompact ? " compact" : ""}`}
      isSelected={isSelected}
    >
      <span className="symbol-card-aux">
        <SymbolBadges symbol={symbol} isCompact />
        {isCompact && (
          <span className="symbol-card-header">&lt;{headers[0]}&gt;</span>
        )}
      </span>
      <span className="symbol-card-name-wrapper">
        {prefix && (
          <span className="symbol-card-namespace">
            <SymbolName name={prefix} />
          </span>
        )}
        <span className="symbol-card-name">
          <SymbolName name={name} />
        </span>
        {suffix && (
          <span className="symbol-card-params">
            <SymbolName name={suffix} />
            {constraint && <SymbolName name={` requires ${constraint}`} />}
          </span>
        )}
      </span>
    </SymbolLink>
  );
}
