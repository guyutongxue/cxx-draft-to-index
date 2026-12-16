import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useData } from "./dataContext";
import { resolveReferences } from "./references";
import { plainName, symbolUrl, type IndexedSymbol } from "./symbolIndex";

export function SymbolName({ name }: { name: string }) {
  if (!name.includes("⟨")) return name;
  return name.split(/⟨([^⟩]+)⟩/).map((part, i) =>
    i % 2 ? (
      <span key={i} className="exposition-only">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

export function SymbolLink({
  entry,
  className,
  children,
  isSelected,
}: {
  entry: IndexedSymbol;
  className: string;
  children: ReactNode;
  isSelected?: boolean;
}) {
  const { search } = useLocation();
  return (
    <Link
      className={className}
      to={symbolUrl(entry, search)}
      title={plainName(entry.qualifiedName)}
      aria-current={isSelected ? "page" : undefined}
    >
      {children}
    </Link>
  );
}

export function Code({
  entry,
  children,
}: {
  entry: IndexedSymbol;
  children: string;
}) {
  const index = useData();
  const parts: ReactNode[] = [];
  let offset = 0;
  for (const { start, end, target } of resolveReferences(
    index,
    entry,
    children,
  )) {
    parts.push(
      <SymbolName
        key={offset + "-text"}
        name={children.slice(offset, start)}
      />,
      <SymbolLink key={start} className="definition-link" entry={target}>
        <SymbolName name={children.slice(start, end)} />
      </SymbolLink>,
    );
    offset = end;
  }
  return (
    <>
      {parts}
      <SymbolName name={children.slice(offset)} />
    </>
  );
}
