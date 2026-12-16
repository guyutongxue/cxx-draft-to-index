import { expect, test, vi } from "vitest";

import { MediaWiki } from "../src/cppreference/api.ts";
import { audit, type Snapshot } from "../src/cppreference/audit.ts";
import { report } from "../src/cppreference/report.ts";
import { readIndex } from "../src/cppreference/symbolIndex.ts";
import { titleNames } from "../src/cppreference/titles.ts";
import { parseCodeblock } from "../src/cxx/index.ts";
import { assignSymbolIds } from "../src/share/symbol_id.ts";

function draft(code: string) {
  const symbols = assignSymbolIds(parseCodeblock(code, "test"));
  return {
    version: "test",
    generated_at: "",
    headers: [{ header: "test", symbols }],
  };
}

const ROOT = "cpp/symbol_index";
const INDEX = { path: ROOT, title: "std Symbol Index" };

test("IDs include the whole class path, overload and repeated sibling suffix", () => {
  const parsed = parseCodeblock(
    "namespace std { struct S { struct T { int x; }; void f(int); void f(double); }; }",
    "test",
  );
  const [s] = assignSymbolIds(parsed);
  expect(s).toMatchObject({
    id: "std::S",
    members: [
      { id: "std::S/T", members: [{ id: "std::S/T/x" }] },
      { id: "std::S/f(int)" },
      { id: "std::S/f(double)" },
    ],
  });
  expect(assignSymbolIds([...parsed, ...parsed]).map((s) => s.id)).toEqual([
    "std::S",
    "std::S~2",
  ]);
  expect(parsed[0]).not.toHaveProperty("id");
});

test("titles take precedence over incorrect index links, index-only aliases supplement the map", () => {
  const data = draft(
    "namespace std { struct S { int missing_member; }; using alias = S; void f(); void g(); void missing(); }",
  );
  const snapshot: Snapshot = {
    pages: [
      INDEX,
      { path: "cpp/S", title: "std::S" },
      { path: "cpp/f", title: "std::f, std::g" },
    ],
    sources: {
      [ROOT]:
        "{{ltp|cpp/old|S}} {{ltt|cpp/S|alias}} {{ltf|cpp/S|g}} {{ltf|cpp/broken|extra}}",
    },
    redirects: { "cpp/old": "cpp/S" },
  };
  const result = audit(data, snapshot);
  expect(Object.fromEntries(result.mappings)).toEqual({
    "std::S": "cpp/S",
    "std::alias": "cpp/S",
    "std::f()": "cpp/f",
    "std::g()": "cpp/f",
  });
  expect(result.fromTitles).toBe(3);
  expect([...result.missing.keys()]).toEqual(["std::missing()"]);
  expect([...result.unindexed.keys()]).toEqual(["std::f()"]);
  expect(result.conflicts).toMatchObject([
    { symbol: { id: "std::S" }, titlePath: "cpp/S", indexPath: "cpp/old" },
    { symbol: { id: "std::g()" }, titlePath: "cpp/f", indexPath: "cpp/S" },
  ]);
  const markdown = report(result);
  expect(markdown.match(/^## /gm)).toHaveLength(3);
  expect(markdown).toContain("std::missing()");
  expect(markdown).toContain("std::S");
  expect(markdown).not.toContain("missing_member");
  expect(markdown).not.toContain("std::alias");
  expect(markdown).not.toContain("cpp/broken");
});

test("namespace titles, literal suffixes, feature macros and removed names", () => {
  const views = ROOT + "/views";
  const literals = ROOT + "/chrono_literals";
  const links = readIndex(
    [
      INDEX,
      { path: views, title: "std::ranges::views Symbol Index (since C++20)" },
    ],
    {
      [ROOT]: "{{rlt|views}} <!-- {{ltf|cpp/hidden}} -->",
      [views]: "{{ltt|cpp/ranges/all view|all}}",
      [literals]:
        '{{title|std::literals::chrono_literals Symbol Index}} {{ltt|cpp/chrono/operator""s|s}}',
      [ROOT + "/macro"]: "{{ftml|__cpp_lib_any|C++17}}",
      [ROOT + "/zombie_names"]:
        "===Removed===\n{{ltf|cpp/old}}\n====Member names====\n{{ltf|cpp/member}}\n===Notes===\n{{ltf|cpp/notes}}",
    },
  );
  expect(links.map((l) => l.name)).toEqual([
    "std::views",
    "std::ranges::views::all",
    'std::literals::chrono_literals::operator""s',
    "__cpp_lib_any",
    "std::old",
  ]);
  expect(links[1].path).toBe("cpp/ranges/all_view");
});

test("operator groups, specializations, overloaded functions and ambiguous titles", () => {
  expect(
    titleNames("operator==,!=,<,<=,>,>=,<=>(std::vector)").get(
      "std::operator<=>",
    ),
  ).toBe("std::vector");
  const result = audit(
    draft(
      "namespace std { struct A {}; struct B {}; void swap(A&); void swap(B&); void other(); template<class T> struct box {}; template<> struct box<bool> {}; }",
    ),
    {
      pages: [
        INDEX,
        { path: "cpp/a/swap", title: "std::swap(std::A)" },
        { path: "cpp/b/swap", title: "std::swap(std::B)" },
        { path: "cpp/other", title: "std::other" },
        { path: "cpp/other2", title: "std::other" },
        { path: "cpp/box", title: "std::box" },
        { path: "cpp/box_bool", title: "std::box<bool>" },
      ],
      sources: { [ROOT]: "{{ltp|cpp/box}}" },
      redirects: {},
    },
  );
  expect(result.mappings.get("std::swap(A&)")).toBe("cpp/a/swap");
  expect(result.mappings.get("std::swap(B&)")).toBe("cpp/b/swap");
  expect(result.mappings.get("std::box<bool>")).toBe("cpp/box_bool");
  expect(result.mappings.has("std::other()")).toBe(false);
});

test("report exclusions leave mappings intact and keep ordinary operator-prefixed names", () => {
  const data = draft(`namespace std {
    struct S {};
    bool operator==(S, S);
    template<class T> struct box {};
    template<> struct box<bool> {};
    template<class T> struct box<T*> {};
    box(int) -> box<int>;
    template<class T> box(T) -> box<T>;
    void operator_of();
    void helper();
  }`);
  const symbols = data.headers[0].symbols;
  const helper = symbols.find((s) => s.name === "helper")!;
  helper.raw = "void helper(⟨hidden⟩);";
  const result = audit(data, {
    pages: [
      INDEX,
      { path: "cpp/S", title: "std::S" },
      { path: "cpp/S/cmp", title: "operator==(std::S)" },
      { path: "cpp/box", title: "std::box" },
      { path: "cpp/box_bool", title: "std::box<bool>" },
      { path: "cpp/box/guides", title: "deduction guides for std::box" },
    ],
    sources: { [ROOT]: "{{ltt|cpp/S}} {{ltp|cpp/box}}" },
    redirects: {},
  });
  expect(result.checked).toBe(3);
  expect([...result.missing.keys()]).toEqual(["std::operator_of()"]);
  expect(result.unindexed.size).toBe(0);
  expect(result.conflicts).toEqual([]);
  expect([...result.mappings.values()]).toEqual(
    expect.arrayContaining(["cpp/S/cmp", "cpp/box_bool", "cpp/box/guides"]),
  );
});

test("only paths for the same overload are compared and shared pages need no diagnosis", () => {
  const result = audit(
    draft(
      "namespace std { struct A {}; void swap(A&); void swap(int&); void f(); void g(); void h(); }",
    ),
    {
      pages: [
        INDEX,
        { path: "cpp/swap", title: "std::swap" },
        { path: "cpp/A/swap", title: "std::swap(std::A)" },
        { path: "cpp/tools", title: "Utility functions" },
        { path: "cpp/h", title: "std::h" },
      ],
      sources: {
        [ROOT]:
          "{{ltf|cpp/swap}} {{ltf|cpp/tools|f}} {{ltf|cpp/tools|g}} {{ltf|cpp/foo|h}} {{ltf|cpp/bar|h}}",
      },
      redirects: {},
    },
  );
  expect([...result.unindexed.keys()]).toEqual(["std::swap(A&)"]);
  expect(result.conflicts).toEqual([]);
});

test("MediaWiki login keeps credentials in POST and uses the continuation title", async () => {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json(
        { query: { tokens: { logintoken: "test-token" } } },
        { headers: { "Set-Cookie": "session=test; Path=/" } },
      ),
    )
    .mockResolvedValueOnce(Response.json({ login: { result: "Success" } }))
    .mockResolvedValueOnce(
      Response.json({
        query: {
          pages: [
            {
              title: "cpp/first page",
              pageprops: { displaytitle: "<span>std::</span>box&lt;bool&gt;" },
            },
          ],
        },
        continue: {
          continue: "gapcontinue||",
          gapcontinue: "cpp/symbol index",
        },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        query: {
          pages: [
            {
              title: "cpp/symbol index",
              pageprops: { displaytitle: "std Symbol Index" },
            },
          ],
        },
      }),
    );
  try {
    const wiki = new MediaWiki();
    await wiki.login("test", "test-secret");
    expect(await wiki.catalog()).toEqual([
      { path: "cpp/first_page", title: "std::box<bool>" },
      INDEX,
    ]);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: "POST",
      headers: { Cookie: "session=test" },
    });
    expect(
      fetchMock.mock.calls.every(
        ([url]) => !String(url).includes("test-secret"),
      ),
    ).toBe(true);
    expect(
      new URL(String(fetchMock.mock.calls[3][0])).searchParams.get("gapfrom"),
    ).toBe("cpp/symbol index");
  } finally {
    fetchMock.mockRestore();
  }
});
