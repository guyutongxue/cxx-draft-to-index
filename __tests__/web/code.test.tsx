import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { expect, test } from "vitest";
import { formatRawCode } from "../../src/web/code";
import { DataContext } from "../../src/web/dataContext";
import { buildSymbolIndex } from "../../src/web/symbolIndex";
import { SymbolDetail } from "../../src/web/SymbolDetail";

test("indents nested declarations and separates function bodies", () => {
  expect(
    formatRawCode(
      "struct A { struct B { int x; int y; }; void f() {} void g() { f(); } };",
    ),
  ).toBe(
    `struct A {
  struct B {
    int x;
    int y;
  };
  void f() {}
  void g() {
    f();
  }
};`,
  );
});

test("leaves punctuation in comments and literals alone", () => {
  expect(
    formatRawCode(`void f() { print("};"); char c = '{'; /* ; } */ return; }`),
  ).toBe(
    `void f() {
  print("};");
  char c = '{';
  /* ; } */ return;
}`,
  );
});

test("renders raw code last, keeping links and italicizing only the marked text", () => {
  const base = {
    header: "test",
    namespace: [],
    access: null,
    languageLinkage: null,
  };
  const index = buildSymbolIndex({
    version: "test",
    generated_at: "",
    headers: [
      {
        header: "test",
        symbols: [
          {
            ...base,
            name: "⟨helper⟩",
            kind: "typeAlias",
            syntax: "using",
            raw: "using ⟨helper⟩ = int;",
            type: "int",
          },
          {
            ...base,
            name: "S",
            kind: "class",
            classKey: "struct",
            base: [],
            raw: "struct S { using int⟨N⟩_t = ⟨helper⟩; };",
            members: [
              {
                ...base,
                kind: "typeAlias",
                syntax: "using",
                name: "int⟨N⟩_t",
                raw: "using int⟨N⟩_t = ⟨helper⟩;",
                type: "⟨helper⟩",
              },
            ],
          },
        ],
      },
    ],
  });
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <DataContext.Provider value={index}>
        <SymbolDetail entry={index.roots[1]} />
      </DataContext.Provider>
    </MemoryRouter>,
  );
  expect(html).not.toMatch(/[⟨⟩]/);
  expect(html).toContain('int<span class="exposition-only">N</span>_t');
  expect(html).toContain("Members (1)");
  expect(html.indexOf("Raw Code")).toBeGreaterThan(html.indexOf("Members (1)"));
  const raw = html.slice(html.indexOf("Raw Code"));
  expect(raw).toContain("struct S {\n  using ");
  expect(raw).toContain('title="helper"');
  expect(raw).toContain("/symbols/%E2%9F%A8helper%E2%9F%A9");
});
