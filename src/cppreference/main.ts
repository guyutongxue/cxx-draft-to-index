import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import draft from "#std-index" with { type: "json" };
import { audit, type Snapshot } from "./audit.ts";
import { report } from "./report.ts";
import { MediaWiki } from "./api.ts";

const DIST = join(import.meta.dirname, "../../dist");

async function fetchData() {
  const wiki = new MediaWiki();
  const { CPPREF_BOT_NAME: name, CPPREF_BOT_PASSWORD: password } = process.env;
  if (!!name !== !!password)
    throw new Error("Set both CPPREF_BOT_NAME and CPPREF_BOT_PASSWORD");
  if (name && password) {
    await wiki.login(name, password);
    console.log("Logged in to cppreference");
  }
  const pages = await wiki.catalog();
  console.log(`Fetched ${pages.length} pages`);
  const redirects = await wiki.redirects();
  const sources = await wiki.indexSources(pages);
  console.log(`Fetched ${Object.keys(sources).length} index pages`);
  return { pages, sources, redirects };
}

const cache = join(DIST, "../.cppreference-cache.json");
const mapFile = join(DIST, "link-map.json");
const isWebBuild = process.argv.includes("--web-build");
if (isWebBuild && !existsSync(cache)) {
  await writeFile(mapFile, "{}");
  process.exit(0);
}
const isCached = isWebBuild || process.argv.includes("--cached");
const data: Snapshot = isCached
  ? JSON.parse(await readFile(cache, "utf8"))
  : await fetchData();
if (!isCached) {
  await writeFile(cache, JSON.stringify(data));
}

const result = audit(draft, data);
await writeFile(
  mapFile,
  JSON.stringify(Object.fromEntries(result.mappings), null, 2),
);
console.log(`Mapped ${result.mappings.size}/${result.total} IDs`);
if (!isWebBuild) {
  await writeFile(
    join(DIST, "cppreference-pages.json"),
    JSON.stringify(data.pages, null, 2),
  );
  await writeFile(join(DIST, "cppreference-report.md"), report(result));
  console.log("See dist/cppreference-report.md");
}
