import type { IdentifiedSymbol } from "../share/types.ts";
import type { Page } from "./api.ts";

export interface Candidate extends Page {
  qualifier?: string;
  isGuide: boolean;
}

// Commas within template arguments do not introduce a new symbol. cppreference
// also abbreviates groups of operators, e.g. operator==,!=,<=>(std::vector).
export function titleNames(title: string) {
  const names = new Map<string, string | undefined>();
  const clean = title
    .replace(/^deduction guides for /i, "")
    .replace(/\s*\((?:since|until|deprecated in|removed in) C\+\+\d+\)/g, "")
    .replace(/operator\s+""\s*/g, 'operator""');
  const group =
    /^([\w:]*)operator([^\w"()]+)\s*\((std::[\w:]+)(?:<[^()]*>)?\)$/.exec(
      clean,
    );
  if (group) {
    const scope =
      group[1] ||
      group[3].replace(/::thread::id$/, "::thread").replace(/\w+$/, "");
    for (const op of group[2].split(","))
      names.set(scope + "operator" + op.trim(), group[3]);
    return names;
  }

  // Only a trailing parenthesis can qualify a whole list, as in
  // std::erase, std::erase_if(std::vector).
  const shared = clean.match(/^[^()]+\((std::[\w:]+)\)$/)?.[1];
  let scope = "";
  for (const part of clean.split(/,\s*(?![^<>]*>)/)) {
    const match =
      /^((?:\w+::)*)(operator(?: (?:new|delete)(?:\[\])?|""\w+|[^\w\s(]+)|[\w-]+)(?:\s*\(([^()]*)\)|<([^<>]+)>)?$/.exec(
        part.trim(),
      );
    if (!match) continue;
    const [, prefix, local, parameter, specialization] = match;
    if (prefix) scope = prefix;
    if (!scope && shared) scope = shared.slice(0, shared.lastIndexOf("::") + 2);
    const qualifier = specialization || parameter || shared;
    names.set(scope + local, qualifier === "calendar" ? undefined : qualifier);
  }
  return names;
}

export function catalogByName(pages: Page[]) {
  const candidates = new Map<string, Candidate[]>();
  for (const page of pages) {
    if (
      page.path.startsWith("cpp/symbol_index") ||
      page.path.startsWith("cpp/experimental/")
    )
      continue;
    for (const [name, qualifier] of titleNames(page.title)) {
      const group = candidates.get(name) ?? [];
      group.push({
        ...page,
        qualifier,
        isGuide: /^deduction guides for /i.test(page.title),
      });
      candidates.set(name, group);
    }
  }
  return candidates;
}

export function choosePages(symbol: IdentifiedSymbol, candidates: Candidate[]) {
  const isGuide = symbol.kind.startsWith("deductionGuide");
  const types =
    "templateArgs" in symbol
      ? symbol.templateArgs
      : "variadic" in symbol
        ? symbol.parameters.map((p) => p.type)
        : [];
  const words = new Set(types.join(" ").match(/\w+/g));
  const matching = candidates.filter((p) => {
    if (p.isGuide) return isGuide;
    if (!p.qualifier) return false;
    const type = p.qualifier.split("::").at(-1)!;
    if (type === "float") return types.some((t) => /float|double/.test(t));
    return words.has(type);
  });
  if (matching.length) {
    // The stream is a parameter of every insertion/extraction overload.
    const specific = matching.filter(
      (p) => !/^std::basic_[io]stream$/.test(p.qualifier ?? ""),
    );
    return specific.length ? specific : matching;
  }
  const general = candidates.filter((p) => !p.isGuide && !p.qualifier);
  if (general.length < 2) return general;
  const owner = general.filter((p) => words.has(p.path.split("/").at(-2)!));
  if (owner.length) return owner;
  const sameHeader = general.filter(
    (p) =>
      p.path.startsWith("cpp/" + symbol.header + "/") ||
      (symbol.header === "cstdio" && p.path.startsWith("cpp/io/c/")) ||
      (symbol.header === "cmath" && p.path.startsWith("cpp/numeric/math/")),
  );
  return sameHeader.length ? sameHeader : general;
}
