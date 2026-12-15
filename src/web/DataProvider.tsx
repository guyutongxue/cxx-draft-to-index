import { useEffect, useState, type ReactNode } from "react";
import type { IndexOutput } from "../share/types";
import { DataContext } from "./dataContext";
import { buildSymbolIndex, type SymbolIndex } from "./symbolIndex";

async function loadIndex(signal: AbortSignal) {
  const response = await fetch("/std-index.json", { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data: IndexOutput = await response.json();
  return buildSymbolIndex(data);
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [result, setResult] = useState<SymbolIndex | Error | null>(null);
  useEffect(() => {
    const controller = new AbortController();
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
  return <DataContext.Provider value={result}>{children}</DataContext.Provider>;
}
