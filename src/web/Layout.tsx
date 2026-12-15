import { useMemo, useState } from "react";
import { Outlet, useSearchParams, useMatch } from "react-router-dom";
import { useData } from "./dataContext";
import { SearchBar } from "./SearchBar";
import { SymbolCard } from "./SymbolCard";
import { searchSymbols } from "./symbolIndex";

const PAGE_SIZE = 100;

function SymbolList({ query }: { query: string }) {
  const index = useData();
  const results = useMemo(() => searchSymbols(index, query), [index, query]);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const current = useMatch("symbols/*")?.params["*"];
  const selectedPath = query.includes("::") ? current : current?.split("/")[0];
  return (
    <div
      className="symbol-list"
      onScroll={(event) => {
        const { scrollTop, clientHeight, scrollHeight } = event.currentTarget;
        if (
          limit < results.length &&
          scrollHeight - scrollTop - clientHeight < 300
        )
          setLimit(limit + PAGE_SIZE);
      }}
    >
      {!results.length && (
        <div className="symbol-list-empty">
          No symbols match <strong>“{query}”</strong>
          <p>Try a different search term.</p>
        </div>
      )}
      {results.slice(0, limit).map((entry) => (
        <SymbolCard
          key={entry.path}
          entry={entry}
          isCompact
          isSelected={selectedPath === entry.path}
        />
      ))}
      {limit < results.length && (
        <button
          className="load-more"
          onClick={() => setLimit(limit + PAGE_SIZE)}
        >
          Show more results
        </button>
      )}
    </div>
  );
}

export function Layout() {
  const { headerCount, roots } = useData();
  const [params] = useSearchParams();
  const query = params.get("q") ?? "";

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">C++ Standard Library Index</span>
        <span className="app-stats">
          {headerCount} headers, {roots.length} symbols
        </span>
      </header>
      <div className="main-content">
        <aside className="symbol-list-panel">
          <SearchBar />
          <SymbolList key={query} query={query} />
        </aside>
        <Outlet />
      </div>
    </div>
  );
}
