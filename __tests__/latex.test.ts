import { expect, test } from "vitest";
import { extractHeaderSynopses } from "../src/latex.ts";
import { resolveLaTeXInText } from "../src/cxx/latex.ts";

test("extracts the first synopsis and prepends required includes", () => {
  const texFiles = new Map([
    [
      "span.tex",
      String.raw`\indexheader{span}
\begin{codeblock}
namespace std {
  void foo();
}
\end{codeblock}
`,
    ],
  ]);

  const headers = extractHeaderSynopses(texFiles);

  expect(headers).toHaveLength(1);
  expect(headers[0]).toMatchObject({
    headerName: "span",
    filename: "span.tex",
  });
  expect(headers[0].synopsis.code).toContain("#include <ranges>");
  expect(headers[0].synopsis.code).toContain("void foo();");
});

test("skips non-class codeblocks after the first synopsis", () => {
  const texFiles = new Map([
    [
      "foo.tex",
      String.raw`\indexheader{foo}
\begin{codeblock}
namespace std {
  void first();
}
\end{codeblock}

\begin{codeblock}
void first() {
  // implementation
}
\end{codeblock}
`,
    ],
  ]);

  const synopses = extractHeaderSynopses(texFiles);

  expect(synopses).toHaveLength(1);
  expect(synopses[0].classDefinitions).toHaveLength(0);
  expect(synopses[0].synopsis.code).toContain("first");
  expect(synopses[0].synopsis.code).not.toContain("implementation");
});

test("renders exposition-only replacements inline inside identifiers", () => {
  expect(
    resolveLaTeXInText(String.raw`using int@\placeholdernc{N}@_t = @\seebelow@;`),
  ).toBe("using int⟨N⟩_t = /* see_below */;");
});

test("preserves exposition spelling and ordinary reserved identifiers", () => {
  expect(
    resolveLaTeXInText(
      String.raw`@\defexposconcept{some-name}@ @\exposconceptnc{some-name}@ @\placeholder{some_name}@ __some_name`,
    ),
  ).toBe("⟨some-name⟩ ⟨some-name⟩ ⟨some_name⟩ __some_name");
});

test("keeps template arguments, subscripts and qualifiers distinct", () => {
  expect(
    resolveLaTeXInText(
      String.raw`@\exposid{flag}<N>@ @\exposidnc{flag<N>}@ @$\exposid{envs}_0$@ @\cv{}\itcorr[-1]@ @\placeholder{ref}@`,
    ),
  ).toBe("⟨flag⟩<N> ⟨flag⟩<N> ⟨envs⟩_0 ⟨cv⟩ ⟨ref⟩");
});
