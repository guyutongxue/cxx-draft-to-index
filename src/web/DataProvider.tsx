import { useEffect, useState, type ReactNode } from "react";
import type { IndexOutput } from "../share/types";
import { CppreferenceContext, DataContext } from "./dataContext";
import { buildSymbolIndex, type SymbolIndex } from "./symbolIndex";

async function loadIndex(signal: AbortSignal) {
  const response = await fetch("/std-index.json", { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data: IndexOutput = await response.json();
  return buildSymbolIndex(data);
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [result, setResult] = useState<SymbolIndex | Error | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  useEffect(() => {
    const controller = new AbortController();
    // The optional map can finish independently of the draft index.
    fetch("/link-map.json", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data && typeof data === "object") setLinks(data);
      })
      .catch(() => {}); // Some deployments serve only std-index.json.
    loadIndex(controller.signal).then(setResult, (error) => {
      if (!controller.signal.aborted) setResult(new Error(String(error)));
    });
    return () => controller.abort();
  }, []);

  if (result instanceof Error) {
    return (
      <div className="error-view" role="alert">
        Failed to load index data<p>{result.message}</p>
      </div>
    );
  }
  if (!result) {
    return (
      <div className="loading" role="status">
        <div className="spinner" />
        Loading standard library index...
      </div>
    );
  }
  return (
    <DataContext.Provider value={result}>
      <CppreferenceContext.Provider value={links}>
        {children}
      </CppreferenceContext.Provider>
    </DataContext.Provider>
  );
}
