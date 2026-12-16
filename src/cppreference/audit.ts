import type { IdentifiedSymbol, IndexOutput } from "../share/types.ts";
import type { Page } from "./api.ts";
import { readIndex } from "./symbolIndex.ts";
import { catalogByName, choosePages } from "./titles.ts";

export interface Snapshot {
  pages: Page[];
  sources: Record<string, string>;
  redirects: Record<string, string>;
}

function qualifiedName(symbol: IdentifiedSymbol) {
  const ns = symbol.namespace
    .map((n) => n.name)
    .filter((n) => n && n !== "/* unspecified */");
  return [...ns, symbol.name].join("::");
}

function spellings(name: string) {
  if (name.includes("⟨N⟩"))
    return ["8", "16", "32", "64", "N"].map((width) =>
      name.replace("⟨N⟩", width),
    );
  if (name.endsWith("_⟨M⟩")) return [name.replace("_⟨M⟩", "_N")];
  const exposition = name.match(/⟨([^⟩]+)⟩$/);
  return exposition ? [name, exposition[1]] : [name];
}

function shouldReport(symbol: IdentifiedSymbol) {
  return (
    !symbol.id.includes("⟨") &&
    !symbol.raw.includes("⟨") &&
    !/^operator\b/.test(symbol.name) &&
    symbol.kind !== "classFullSpecialization" &&
    symbol.kind !== "classPartialSpecialization" &&
    symbol.kind !== "deductionGuide" &&
    symbol.kind !== "deductionGuideTemplate"
  );
}

function resolve(path: string, redirects: Record<string, string>) {
  const seen = new Set<string>();
  while (redirects[path] && !seen.has(path)) {
    seen.add(path);
    path = redirects[path];
  }
  return path;
}

export function audit(
  data: IndexOutput,
  { pages, sources, redirects }: Snapshot,
) {
  const titles = catalogByName(pages);
  const pageByPath = new Map(pages.map((page) => [page.path, page]));
  const links = readIndex(pages, sources);
  const byName = Map.groupBy(links, (link) => link.name);
  const conflicts = [];
  let checked = 0;
  const mappings = new Map<string, string>();
  const missing = new Map<string, IdentifiedSymbol>();
  const unindexed = new Map<
    string,
    { symbol: IdentifiedSymbol; pages: Page[] }
  >();
  const seen = new Set<string>();
  let fromTitles = 0;
  for (const { symbols } of data.headers) {
    for (const symbol of symbols) {
      if (!symbol.name || seen.has(symbol.id)) continue;
      seen.add(symbol.id);
      const names = spellings(qualifiedName(symbol));
      const sameName = names.flatMap((n) => titles.get(n) ?? []);
      const candidates = choosePages(symbol, sameName);
      const entries = names.flatMap((n) => byName.get(n) ?? []);
      const targets = new Set(entries.map((l) => resolve(l.path, redirects)));
      const indexed = candidates.filter((p) => targets.has(p.path));
      const choices = new Set(
        (indexed.length ? indexed : candidates).map((p) => p.path),
      );
      if (choices.size === 1) {
        mappings.set(symbol.id, [...choices][0]);
        fromTitles++;
      } else if (!choices.size && targets.size === 1) {
        const [path] = targets;
        if (pageByPath.has(path)) mappings.set(symbol.id, path);
      }

      // Audit the two sources independently of the final, redirect-resolved map.
      if (!shouldReport(symbol)) continue;
      checked++;
      if (!candidates.length) {
        if (!entries.length) missing.set(symbol.id, symbol);
        continue;
      }

      // An index entry for another overload (e.g. generic std::swap) does
      // not supply a path for this overload (e.g. std::swap(std::vector)).
      const titlePaths = new Set(candidates.map((p) => p.path));
      const otherPaths = new Set(
        sameName.filter((p) => !titlePaths.has(p.path)).map((p) => p.path),
      );
      const matchingEntries = entries.filter(
        (l) => !otherPaths.has(resolve(l.path, redirects)),
      );
      if (!matchingEntries.length) {
        unindexed.set(symbol.id, { symbol, pages: candidates });
        continue;
      }

      const indexPaths = new Set(matchingEntries.map((l) => l.path));
      if (titlePaths.size !== 1 || indexPaths.size !== 1) continue;
      const [titlePath] = titlePaths;
      const { path: indexPath, source } = matchingEntries[0];
      if (titlePath !== indexPath) {
        conflicts.push({ symbol, titlePath, indexPath, source });
      }
    }
  }

  return {
    mappings,
    fromTitles,
    total: seen.size,
    missing,
    unindexed,
    conflicts,
    checked,
  };
}
