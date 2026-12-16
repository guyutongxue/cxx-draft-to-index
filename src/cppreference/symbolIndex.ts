import { decodeHTML } from "entities";

import { type Page, wikiPath } from "./api.ts";

export interface IndexLink {
  source: string;
  name: string;
  path: string;
}

const ROOT = "cpp/symbol_index";

// The path is often flat even for nested namespaces (views, chrono_literals).
// Read the namespace declared by each index, including pages not linked by ROOT.
export function readIndex(pages: Page[], sources: Record<string, string>) {
  const links: IndexLink[] = [];
  const titles = new Map(pages.map((p) => [p.path, p.title]));
  for (const [source, raw] of Object.entries(sources)) {
    const isZombie = source === ROOT + "/zombie_names";
    const title = titles.get(source) || raw.match(/\{\{title\|([^{}]+)/)?.[1];
    const ns = isZombie
      ? "std"
      : (title?.match(/^(std(?:::\w+)*) Symbol Index/)?.[1] ?? "");
    let text = raw.replace(/<!--[\s\S]*?-->/g, "");
    if (isZombie) {
      text = text
        .split("===Notes===")[0]
        .split(/^===[^=]/m)
        .map((section) => section.split("====")[0])
        .join("\n");
    }
    for (const [, kind, target, label] of text.matchAll(
      /\{\{(ltp?f|ltp|ltt|lti|ftml|rlp?t)\s*\|([^|{}]+)(?:\|([^|{}]*)(?:\|[^{}]*)?)?}}/g,
    )) {
      if (kind === "ftml") {
        links.push({ source, name: target.trim(), path: "cpp/feature_test" });
        continue;
      }
      const isNamespace = kind.startsWith("rl");
      const path = wikiPath(
        isNamespace ? ROOT + "/" + target : target.split("#")[0],
      );
      const local = decodeHTML(label?.trim() || path.split("/").at(-1)!);
      for (let name of local.split(/,\s*/)) {
        if (name === "...") continue;
        if (kind === "lti") name = name.replace(/<>(?:\(\))?$/, "");
        if (ns.endsWith("_literals") && !name.startsWith("operator"))
          name = 'operator""' + name;
        links.push({ source, name: ns ? ns + "::" + name : name, path });
      }
    }
  }
  if (!links.some((link) => link.source === ROOT))
    throw new Error("Empty C++ Symbol Index");
  return links;
}
