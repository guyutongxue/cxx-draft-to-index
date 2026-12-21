import { setTimeout as delay } from "node:timers/promises";
import { decodeHTML } from "entities";

const API = "https://en.cppreference.com/api.php";
type Params = Record<string, string>;

export interface Page {
  path: string;
  title: string;
}

interface WikiPage {
  title: string;
  revisions?: { slots: { main: { content: string } } }[];
  pageprops?: { displaytitle?: string };
}

export function wikiPath(title: string) {
  return title.trim().replaceAll(" ", "_");
}

export class MediaWiki {
  private cookies = new Map<string, string>();

  private async request<T>(params: Params): Promise<T> {
    const query = new URLSearchParams({
      ...params,
      format: "json",
      formatversion: "2",
    });
    for (let attempt = 0; ; attempt++) {
      const isPost = params.action === "login" || params.meta === "tokens";
      const response = await fetch(isPost ? API : API + "?" + query, {
        method: isPost ? "POST" : "GET",
        body: isPost ? query : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(60000),
        headers: {
          "User-Agent": "CxxDraftToIndex/1.0 (cppreference symbol index audit)",
          ...(this.cookies.size
            ? {
                Cookie: Array.from(
                  this.cookies,
                  ([key, value]) => key + "=" + value,
                ).join("; "),
              }
            : {}),
        },
      });
      for (const cookie of response.headers.getSetCookie()) {
        const [pair] = cookie.split(";");
        const i = pair.indexOf("=");
        if (i > 0) this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
      }
      if (
        !isPost &&
        attempt < 3 &&
        (response.status === 429 || response.status >= 500)
      ) {
        await response.body?.cancel();
        await delay(
          1000 *
            (Number(response.headers.get("retry-after")) || 2 ** (attempt + 1)),
        );
        continue;
      }
      if (!response.ok)
        throw new Error(`MediaWiki ${params.action}: HTTP ${response.status}`);
      const result = (await response.json()) as T & {
        error?: { code: string };
      };
      if (result.error)
        throw new Error(`MediaWiki ${params.action}: ${result.error.code}`);
      return result;
    }
  }

  async login(name: string, password: string) {
    const { query } = await this.request<{
      query: { tokens: { logintoken: string } };
    }>({
      action: "query",
      meta: "tokens",
      type: "login",
    });
    const { login } = await this.request<{ login: { result: string } }>({
      action: "login",
      lgname: name,
      lgpassword: password,
      lgtoken: query.tokens.logintoken,
    });
    if (login.result !== "Success")
      throw new Error("MediaWiki login: " + login.result);
  }

  private async *pages(params: Params) {
    let cursor: Params | undefined;
    const visited = new Set<string>();
    do {
      const result: { query?: { pages: WikiPage[] }; continue?: Params } =
        await this.request({ action: "query", ...params, ...cursor });

      if (!result.query?.pages) throw new Error("Missing MediaWiki page batch");
      yield* result.query.pages;
      cursor = result.continue;
      // For complete batches the allpages continuation
      // title is the inclusive start of the next alphabetical range.
      if (cursor?.gapcontinue && cursor.continue === "gapcontinue||") {
        cursor = { gapfrom: cursor.gapcontinue };
      }
      if (cursor) {
        const key = JSON.stringify(cursor);
        if (visited.has(key)) throw new Error("Repeated MediaWiki cursor");
        visited.add(key);
        await delay(1500);
      }
    } while (cursor);
  }

  async catalog() {
    const pages: Page[] = [];
    for await (const page of this.pages({
      generator: "allpages",
      gapprefix: "cpp/",
      gaplimit: "500",
      gapfilterredir: "nonredirects",
      prop: "pageprops",
      ppprop: "displaytitle",
    })) {
      const path = wikiPath(page.title);
      const title = page.pageprops?.displaytitle;
      pages.push({
        path,
        title: title ? decodeHTML(title.replace(/<[^>]+>/g, "")).trim() : "",
      });
    }
    if (
      !pages.some((p) => p.path === "cpp/symbol_index") ||
      !pages.some((p) => p.title)
    )
      throw new Error("Incomplete cppreference catalog");
    return pages;
  }

  async redirects() {
    const redirects: Record<string, string> = {};
    for await (const page of this.pages({
      generator: "allpages",
      gapprefix: "cpp/",
      gaplimit: "50",
      gapfilterredir: "redirects",
      prop: "revisions",
      rvprop: "content",
      rvslots: "main",
    })) {
      const text = page.revisions?.[0].slots.main.content;
      const target = text?.match(/#redirect\s*\[\[([^#\]|]+)/i)?.[1];
      if (target) redirects[wikiPath(page.title)] = wikiPath(target);
    }
    return redirects;
  }

  async indexSources(pages: Page[]) {
    const titles = pages
      .map((p) => p.path)
      .filter((p) => /^cpp\/symbol_index(?:\/|$)/.test(p));
    const sources: Record<string, string> = {};
    for (const path of titles) {
      await delay(1000);
      const { parse } = await this.request<{ parse: { wikitext: string } }>({
        action: "parse",
        page: path,
        prop: "wikitext",
      });
      if (!parse.wikitext) throw new Error("Missing index source: " + path);
      sources[path] = parse.wikitext;
    }
    return sources;
  }
}
