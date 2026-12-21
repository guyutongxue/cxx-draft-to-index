import type { Token } from "./lexer.ts";

const LATEX_SIMPLE: Record<string, string> = {
  "\\seebelow": "/* see_below */",
  "\\seebelownc": "/* see_below */",
  "\\seeabove": "/* see_above */",
  "\\unspec": "/* unspecified */",
  "\\unspecnc": "/* unspecified */",
  "\\unspecbool": "/* unspecified-bool-type */",
  "\\unspecalloctype": "/* unspecified-allocator-type */",
  "\\unspecuniqtype": "/* unspecified-unique-type */",
  "\\expos": "/* exposition-only */",
};

export function expositionName(name: string): string {
  return `⟨${name.trim()}⟩`;
}

const EXPOSITION_COMMAND =
  /\\(?:(?:def)?exposconcept|exposid|placeholder)(?:nc)?\{([^}<>]+)(<[^}]+>)?\}/g;

const LATEX_BRACED: [RegExp, string][] = [
  // as-is replacement with LaTeX labels
  [/^\\libmacro\{([^}]+)\}$/g, "$1"],
  [/^\\defnlibxname\{([^}]+)\}$/g, "__$1"],
  [/^\\libglobal\{([^}]+)\}$/g, "$1"],
  [/^\\global\{([^}]+)\}$/g, "$1"],
  [/^\\deflibconcept\{([^}]+)\}$/g, "$1"],
  [/^\\libconcept\{([^}]+)\}$/g, "$1"],
  [/^\\libmember\{([^}]+)\}\{([^}]+)\}$/g, "$1"],
  [/^\\libspec\{([^}]+)\}\{([^}]+)\}$/g, "$1"],
  [/^\\ref\{([^}]+)\}$/g, ""],
  [/^\\iref\{([^}]+)\}$/g, ""],
];

function resolveSingleLaTeX(text: string): string {
  if (typeof LATEX_SIMPLE[text] === "string") {
    return LATEX_SIMPLE[text];
  }
  // Some escapes include a subscript or template arguments in the same @...@.
  text = text
    .replace(/^\$(\\exposid\{[^}]+\}_[^$]+)\$$/, "$1")
    .replace(
      EXPOSITION_COMMAND,
      (_, name, args) => expositionName(name) + (args ?? ""),
    )
    .replace(/\\cv\{\}(?:\\itcorr\[[^\]]*\])?/g, expositionName("cv"));
  for (const [regex, replacement] of LATEX_BRACED) {
    text = text.replace(regex, replacement);
  }
  // \textit command: replace with comment and drop its all inner LaTeX commands
  if (
    (text.startsWith("\\textit{") || text.startsWith("\\impdefx{")) &&
    text.endsWith("}")
  ) {
    text = `/* ${text.replace(/\\\w+\{|\}/g, "")} */`;
  }
  return text;
}

export function resolveLatex(tok: Token): string {
  return resolveLaTeXInText(tok.value);
}

export function resolveLaTeXInText(text: string): string {
  return text.replace(/@([^@]*)@/g, (_, command) =>
    resolveSingleLaTeX(command),
  );
}
