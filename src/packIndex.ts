import { execSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

const DIST = join(import.meta.dirname, "../dist");
const FILES = ["std-index.json", "link-map.json"];

function defaultVersion() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `0.1.${today.getFullYear()}${month}${day}`;
}

function isValidVersion(version: string) {
  const match = /^(\d+\.\d+\.\d+)(?:-([a-z\d.-]+))?(?:\+([a-z\d.-]+))?$/i.exec(version);
  if (!match) return false;
  const [, core, prerelease, build] = match;
  const identifiers = [...core.split("."), ...(prerelease?.split(".") ?? [])];
  return (
    identifiers.every((id) => id !== "" && !/^0\d+$/.test(id)) &&
    !build?.split(".").includes("")
  );
}

const [version = defaultVersion(), ...extra] = process.argv.slice(2);
if (extra.length || !isValidVersion(version)) {
  throw new Error("Usage: pnpm pack:index [version] (e.g. 0.2.0)");
}

for (const file of FILES) {
  if (!existsSync(join(DIST, file))) {
    throw new Error(
      `Missing dist/${file}. Run pnpm cppreference or pnpm build first.`,
    );
  }
}

const manifest = {
  name: "@gytx-ai-slops/cxx-draft-index",
  version,
  license: "Apache-2.0",
  main: "./std-index.json",
};

const staging = mkdtempSync(join(DIST, ".pack-"));
try {
  for (const file of FILES) {
    copyFileSync(join(DIST, file), join(staging, file));
  }
  copyFileSync(join(DIST, "../LICENSE"), join(staging, "LICENSE"));
  writeFileSync(
    join(staging, "package.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  execSync("npm pack --pack-destination ..", { cwd: staging, stdio: "inherit" });
} finally {
  rmSync(staging, { recursive: true, force: true });
}
