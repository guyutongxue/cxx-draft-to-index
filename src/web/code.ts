// Keep comments and literals opaque, and treat int⟨N⟩_t as one identifier.
const TOKEN =
  /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|::|->|(?:[a-zA-Z_]|⟨[^⟩]+⟩)(?:\w|⟨[^⟩]+⟩)*|\d[\w']*|\S/g;

export function codeTokens(text: string) {
  return [...text.matchAll(TOKEN)];
}

export function formatRawCode(text: string): string {
  const tokens = codeTokens(text);
  const lines: string[] = [];
  let depth = 0;
  let start = 0;

  function flush(end: number) {
    const line = text.slice(start, end).trim();
    if (line) lines.push("  ".repeat(depth) + line);
    start = end;
  }

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i][0];
    const offset = tokens[i].index;
    const next = tokens[i + 1]?.[0] ?? "";
    if (token === "{") {
      // Keep empty bodies and initializers such as T{} together.
      if (next === "}") continue;
      flush(offset + 1);
      depth++;
    } else if (token === "}") {
      if (tokens[i - 1]?.[0] !== "{") {
        flush(offset);
        depth = Math.max(0, depth - 1);
      }
      // Separate consecutive declarations, keeping e.g. }; and } else together.
      if (
        /^(?:[a-zA-Z_⟨~]|\[)/.test(next) &&
        next !== "else" &&
        next !== "catch"
      ) {
        flush(offset + 1);
      }
    } else if (
      token === ";" ||
      token.startsWith("//") ||
      (token === ":" && /^(public|protected|private)$/.test(tokens[i - 1]?.[0]))
    ) {
      flush(offset + token.length);
    }
  }
  flush(text.length);
  return lines.join("\n");
}
