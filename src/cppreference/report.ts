import type { audit } from "./audit.ts";

function code(value: string) {
  return "`" + value.replaceAll("|", "\\|").replaceAll("\n", " ") + "`";
}

function pageLink(path: string) {
  const url = path.split("/").map(encodeURIComponent).join("/");
  return "[" + code(path) + "](<https://en.cppreference.com/w/" + url + ">)";
}

export function report(result: ReturnType<typeof audit>) {
  const { checked, missing, unindexed, conflicts } = result;
  const lines = [
    "# cppreference 符号索引核对",
    "",
    `按 Draft ID 去重后检查了 ${checked} 个具名顶层符号。报告跳过 ID 或声明中含有 ⟨…⟩ 标记的符号、运算符、类模板特化和推导指引。`,
    "",
    "[未索引且无标题](#missing) · [有标题但未索引](#unindexed) · [路径不一致](#conflicts)",
    "",
    '<a id="missing"></a>',
    "",
    `## 1. 未索引且无匹配标题（${missing.size}）`,
    "",
    "| Draft ID | 头文件 |",
    "| --- | --- |",
    ...Array.from(
      missing.values(),
      (s) => `| ${code(s.id)} | ${code(s.header)} |`,
    ).sort(),
    "",
    '<a id="unindexed"></a>',
    "",
    `## 2. 有匹配标题，但符号未索引（${unindexed.size}）`,
    "",
    "| Draft ID | 头文件 | 标题匹配的页面 |",
    "| --- | --- | --- |",
    ...Array.from(
      unindexed.values(),
      ({ symbol, pages }) =>
        `| ${code(symbol.id)} | ${code(symbol.header)} | ${pages.map((p) => pageLink(p.path)).join(", ")} |`,
    ).sort(),
    "",
    '<a id="conflicts"></a>',
    "",
    `## 3. 同一符号的标题路径与索引记录路径不一致（${conflicts.length}）`,
    "",
    "仅比较双方都能独立确定唯一路径的符号。索引路径保留页面记录的写法，不展开重定向。",
    "",
    "| Draft ID | 标题推导路径 | 索引记录路径 | 索引来源 |",
    "| --- | --- | --- | --- |",
    ...conflicts
      .map(
        ({ symbol, titlePath, indexPath, source }) =>
          `| ${code(symbol.id)} | ${pageLink(titlePath)} | ${pageLink(indexPath)} | ${pageLink(source)} |`,
      )
      .sort(),
    "",
  ];
  return lines.join("\n");
}
