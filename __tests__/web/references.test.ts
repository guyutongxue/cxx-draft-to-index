import { expect, test } from "vitest";
import { assignSymbolIds } from "../../src/share/symbol_id";
import type {
  ClassSymbolEntry,
  FunctionSymbolEntry,
  ClassTemplateSymbolEntry,
  SymbolEntry,
  SymbolEntryBase,
  TypeAliasSymbolEntry,
} from "../../src/share/types.ts";
import { resolveReferences } from "../../src/web/references.ts";
import {
  buildSymbolIndex,
  searchSymbols,
  symbolUrl,
} from "../../src/web/symbolIndex.ts";

function base(name: string, scope = "std"): SymbolEntryBase {
  return {
    name,
    raw: name,
    header: "test",
    access: null,
    languageLinkage: null,
    namespace: scope
      ? scope.split("::").map((name) => ({ name, inline: false }))
      : [],
  };
}

function alias(name: string, scope = "std"): TypeAliasSymbolEntry {
  return {
    ...base(name, scope),
    kind: "typeAlias",
    syntax: "using",
    type: "int",
  };
}

const box: ClassTemplateSymbolEntry = {
  ...base("box"),
  kind: "classTemplate",
  classKey: "struct",
  base: [],
  templateParams: [
    {
      name: "T",
      type: "",
      kind: "type",
      pack: false,
      raw: "class T",
      templateParams: null,
      defaultArg: null,
    },
  ],
  members: [
    alias("value_type", ""),
    alias("⟨iterator⟩", ""),
    alias("member", ""),
  ],
};
const other: ClassSymbolEntry = {
  ...base("value", "std::detail"),
  kind: "class",
  classKey: "class",
  members: [],
  base: [],
};

function createIndex(...symbols: SymbolEntry[]) {
  return buildSymbolIndex({
    version: "test",
    generated_at: "",
    headers: [{ header: "test", symbols: assignSymbolIds(symbols) }],
  });
}
const index = createIndex(
  box,
  other,
  alias("T"),
  alias("member"),
  alias("value"),
  alias("value_type"),
  alias("int⟨N⟩_t"),
  {
    ...base("box"),
    kind: "classFullSpecialization",
    templateArgs: ["bool"],
    classKey: "class",
    base: [],
    members: [alias("flag", "")],
  },
  {
    ...base("views"),
    kind: "namespaceAlias",
    targetNamespace: "ranges::views",
  },
  alias("all", "std::ranges::views"),
  {
    ...alias("literal", "std::literals"),
    namespace: [
      { name: "std", inline: false },
      { name: "literals", inline: true },
    ],
  },
  { ...alias("box_type"), type: "box<int>" },
  { ...alias("cycle"), type: "cycle" },
);

function links(text: string, path = "std::box<typename>/member") {
  return resolveReferences(index, index.byPath.get(path)!, text).map(
    ({ start, end, target }) => [text.slice(start, end), target.path],
  );
}

test("resolves absolute, relative, inline and aliased namespaces", () => {
  expect(
    links(
      "const ::std::value& value_type, std::views::all, literal, literals::literal",
    ),
  ).toEqual([
    ["::std::value", "std::value"],
    ["value_type", "std::box<typename>/value_type"],
    ["std::views::all", "std::ranges::views::all"],
    ["literal", "std::literals::literal"],
    ["literals::literal", "std::literals::literal"],
  ]);
  expect(links("value", "std::detail::value")).toEqual([]);
  expect(links("detail::value")).toEqual([
    ["detail::value", "std::detail::value"],
  ]);
});

test("keeps template arguments in the calling scope and resolves nested members", () => {
  expect(
    links(
      "typename std::box<box<value_type>>::⟨iterator⟩, box<bool>::flag, int⟨N⟩_t",
    ),
  ).toEqual([
    ["std::box", "std::box<typename>"],
    ["box", "std::box<typename>"],
    ["value_type", "std::box<typename>/value_type"],
    ["⟨iterator⟩", "std::box<typename>/⟨iterator⟩"],
    ["box", "std::box<bool>"],
    ["flag", "std::box<bool>/flag"],
    ["int⟨N⟩_t", "std::int⟨N⟩_t"],
  ]);
});

test("skips unknown paths, shadowed names, self links, object access, comments and literals", () => {
  expect(
    links(
      'T T::value member unknown::value ::value x.value x->value "value" /* value */ // value',
    ),
  ).toEqual([]);
  expect(links("std::T")).toEqual([["std::T", "std::T"]]);
});

test("searches qualified members and encodes URL segments while retaining the query", () => {
  const [member] = searchSymbols(index, "::std::box::iterator");
  expect(member.path).toBe("std::box<typename>/⟨iterator⟩");
  expect(symbolUrl(member, "?q=box")).toEqual({
    pathname: "/symbols/std%3A%3Abox%3Ctypename%3E/%E2%9F%A8iterator%E2%9F%A9",
    search: "?q=box",
  });
});

test("merges headers, prefers definitions and isolates independently built indexes", () => {
  const forward = { ...box, members: null, raw: "struct box;" };
  const merged = buildSymbolIndex({
    version: "test",
    generated_at: "",
    headers: [
      { header: "first", symbols: assignSymbolIds([forward]) },
      { header: "second", symbols: assignSymbolIds([box]) },
    ],
  });
  expect(merged.roots).toHaveLength(1);
  expect(merged.roots[0].headers).toEqual(["first", "second"]);
  expect(merged.roots[0].members).toHaveLength(3);
  expect(merged.roots[0].hasOverloads).toBe(false);
  expect(index.roots[0].hasOverloads).toBe(true);
});

test("uses an alias's class for member lookup and stops on cycles", () => {
  expect(links("box_type::value_type cycle::value")).toEqual([
    ["box_type", "std::box_type"],
    ["value_type", "std::box<typename>/value_type"],
    ["cycle", "std::cycle"],
  ]);
});

test("keeps constrained overloads separately navigable and avoids guessing a target", () => {
  const f: FunctionSymbolEntry = {
    ...base("f", ""),
    kind: "function",
    constexpr: false,
    consteval: false,
    inline: false,
    extern: false,
    static: false,
    operator: null,
    explicit: false,
    friend: false,
    virtual: false,
    returnType: "void",
    isTrailingReturnType: false,
    parameters: [],
    variadic: false,
    signatureRequires: "A<T>",
    ctor: false,
    dtor: false,
    cvRef: "",
  };
  const overloaded = createIndex(
    { ...box, members: [f, { ...f, signatureRequires: "B<T>" }] },
    alias("use"),
  );
  const [first, second] = overloaded.roots[0].members;
  expect(first.path).not.toBe(second.path);
  for (const entry of [first, second])
    expect(overloaded.byPath.get(entry.path)).toBe(entry);
  const use = overloaded.byPath.get("std::use")!;
  expect(
    resolveReferences(overloaded, use, "std::box<int>::f").map(
      (r) => r.target.path,
    ),
  ).toEqual(["std::box<typename>"]);
});
