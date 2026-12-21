import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { expect, test } from "vitest";
import { assignSymbolIds } from "../../src/share/symbol_id";
import { formatRawCode } from "../../src/web/code";
import { CppreferenceContext, DataContext } from "../../src/web/dataContext";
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

function detailIndex() {
  const base = {
    header: "test",
    namespace: [],
    access: null,
    languageLinkage: null,
  };
  return buildSymbolIndex({
    version: "test",
    generated_at: "",
    headers: [
      {
        header: "test",
        symbols: assignSymbolIds([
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
        ]),
      },
    ],
  });
}

test("shows cppreference only in mapped top-level headings", () => {
  const index = detailIndex();
  const [unmapped, root] = index.roots;
  const [member] = root.members;
  const links = {
    [root.symbol.id]: 'cpp/chrono/operator""s',
    [member.symbol.id]: "cpp/member",
  };
  const render = (entry: typeof root) =>
    renderToStaticMarkup(
      <MemoryRouter>
        <DataContext.Provider value={index}>
          <CppreferenceContext.Provider value={links}>
            <SymbolDetail entry={entry} />
          </CppreferenceContext.Provider>
        </DataContext.Provider>
      </MemoryRouter>,
    );
  const html = render(root);
  expect(html.split("</header>")[0]).toContain(
    'href="https://en.cppreference.com/w/cpp/chrono/operator%22%22s"',
  );
  expect(html).toContain('target="_blank"');
  expect(render(member)).not.toContain("cppreference");
  expect(render(unmapped)).not.toContain("cppreference");
});

test("renders raw code last, keeping links and italicizing only the marked text", () => {
  const index = detailIndex();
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
