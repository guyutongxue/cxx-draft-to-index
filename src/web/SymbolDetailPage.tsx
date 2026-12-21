import { useParams } from "react-router-dom";
import { useData } from "./dataContext";
import { SymbolDetail } from "./SymbolDetail";
import { SymbolLink, SymbolName } from "./SymbolName";
import { ancestors, displayName } from "./symbolIndex";

export function SymbolDetailPage() {
  const { "*": path = "" } = useParams();
  const { byPath } = useData();
  const entry = byPath.get(path);
  if (!entry)
    return (
      <div className="symbol-detail-empty">
        Symbol not found: <SymbolName name={path} />
      </div>
    );

  const chain = ancestors(entry);
  return (
    <div className="detail-page" key={entry.path}>
      <nav className="breadcrumb" aria-label="Symbol path">
        {chain.map((item) => (
          <span key={item.path}>
            <span className="breadcrumb-sep">&gt;</span>
            {item === entry ? (
              <span className="breadcrumb-current">
                <SymbolName name={displayName(item.symbol)} />
              </span>
            ) : (
              <SymbolLink entry={item} className="breadcrumb-link">
                <SymbolName name={displayName(item.symbol)} />
              </SymbolLink>
            )}
          </span>
        ))}
      </nav>
      {entry.parent && (
        <SymbolLink entry={entry.parent} className="back-btn">
          &larr; Back to <SymbolName name={displayName(entry.parent.symbol)} />
        </SymbolLink>
      )}
      <SymbolDetail entry={entry} />
    </div>
  );
}
