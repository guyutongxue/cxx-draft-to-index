import { createContext, useContext } from "react";
import type { SymbolIndex } from "./symbolIndex";

export const DataContext = createContext<SymbolIndex | null>(null);

export function useData() {
  const index = useContext(DataContext);
  if (!index) throw new Error("useData requires a DataProvider");
  return index;
}
