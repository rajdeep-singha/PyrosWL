/**
 * Turns docs/pages/*.md into the pages of /docs, at build time: Markdown by marked, equations by KaTeX, and figures from figures.ts.
 *
 * Numbers that pyros computes are never typed. {{arm.elbow.moving:2}} is that entry of check/facts.json, with two decimals;
 * check/engine.py recomputes the file with the published package. $…$ is an equation in the line, $$…$$ one of its own.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import katex from "katex";
import { Marked, type Tokens } from "marked";
import { figures } from "./figures.ts";

const HERE = import.meta.dirname;
export const GROUPS = ["Start", "The IDE", "Mathematics", "Automation", "Reference"];

export type Heading = { id: string; text: string; level: number };
export type Page = { slug: string; title: string; summary: string; group: string };
export type Built = Page & { html: string; headings: Heading[] };

export type Facts = { [key: string]: Facts | number | string | boolean };
export const facts: Facts = JSON.parse(readFileSync(join(HERE, "check/facts.json"), "utf8"));

export function fact(path: string, places?: string): string {
  const v = path.split(".").reduce<Facts[string] | undefined>((at, key) => (typeof at === "object" ? at[key] : undefined), facts);
  if (v === undefined || typeof v === "object") throw new Error(`docs: no fact named ${path}`);
  return typeof v === "number" ? (places === undefined ? String(v) : v.toFixed(Number(places))) : String(v);
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const idOf = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const tex = (source: string, displayMode: boolean) => katex.renderToString(source, { displayMode, throwOnError: true, strict: "error" });

/** One page's Markdown as HTML, and the headings in it. */
export function render(markdown: string): { html: string; headings: Heading[] } {
  const headings: Heading[] = [];
  const marked = new Marked({
    extensions: [
      {
        name: "equation", level: "block",
        start: (src) => src.match(/^\$\$/m)?.index,
        tokenizer(src) {
          const m = /^\$\$\n?([\s\S]+?)\n?\$\$(?:\n|$)/.exec(src);
          return m ? { type: "equation", raw: m[0], text: m[1] } : undefined;
        },
        renderer: (t) => `<div class="eq" tabindex="0">${tex(t.text, true)}</div>\n`,
      },
      {
        name: "math", level: "inline",
        start: (src) => src.indexOf("$"),
        tokenizer(src) {
          const m = /^\$([^$\n]+?)\$/.exec(src);
          return m ? { type: "math", raw: m[0], text: m[1] } : undefined;
        },
        renderer: (t) => tex(t.text, false),
      },
      {
        name: "figure", level: "block",
        start: (src) => src.match(/^\{\{figure /m)?.index,
        tokenizer(src) {
          const m = /^\{\{figure ([\w-]+)\}\}(?:\n|$)/.exec(src);
          return m ? { type: "figure", raw: m[0], text: m[1] } : undefined;
        },
        renderer: (t) => {
          const draw = figures[t.text];
          if (!draw) throw new Error(`docs: no figure named ${t.text}`);
          return `<figure>${draw(facts)}</figure>\n`;
        },
      },
    ],
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const html = this.parser.parseInline(tokens), text = plain(html), id = idOf(text);
        headings.push({ id, text, level: depth });
        return `<h${depth} id="${id}"><a href="#${id}">${html}</a></h${depth}>\n`;
      },
      /** A number stays on one line with its unit. */
      text(t: Tokens.Text | Tokens.Escape | Tokens.Tag) {
        const html = "tokens" in t && t.tokens ? this.parser.parseInline(t.tokens) : "escaped" in t && t.escaped ? t.text : escape(t.text);
        return html.replace(/(\d) (?=(N·m|N|kg|m|mm|m\/s²?|rad\/s²?|rad|rpm|V|A|W|Wh|Hz|ms|s|min|GB|MB|GPa|MPa)(?![\w·/]))/g, "$1\u00a0");
      },
      /** ```message is something pyros says, wrapped to be read; any other block keeps its lines. */
      code({ text, lang }: Tokens.Code) {
        if (lang === "message") return `<div class="cmd message"><code>${escape(text)}</code></div>\n`;
        return `<div class="cmd"><code tabindex="0">${escape(text)}</code><button type="button" data-copy>Copy</button></div>\n`;
      },
      table(t: Tokens.Table) {
        const cell = (c: Tokens.TableCell, tag: string) => `<${tag}${c.align ? ` class="${c.align}"` : ""}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        const row = (cells: Tokens.TableCell[], tag: string) => `<tr>${cells.map((c) => cell(c, tag)).join("")}</tr>`;
        return `<div class="sheet" tabindex="0"><table><thead>${row(t.header, "th")}</thead><tbody>${t.rows.map((r) => row(r, "td")).join("")}</tbody></table></div>\n`;
      },
    },
  });
  const filled = markdown.replace(/\{\{([\w.-]+)(?::(\d+))?\}\}/g, (_, path: string, places?: string) => fact(path, places));
  return { html: marked.parse(filled, { async: false }), headings };
}

export function source(slug: string): Page & { markdown: string } {
  const file = readdirSync(join(HERE, "pages")).find((f) => f.replace(/^\d+-/, "") === `${slug}.md`);
  if (!file) throw new Error(`docs: no page named ${slug}`);
  const m = /^---\n([\s\S]+?)\n---\n([\s\S]*)$/.exec(readFileSync(join(HERE, "pages", file), "utf8"));
  if (!m) throw new Error(`docs: ${file} has no title, group and summary at the top`);
  const head = Object.fromEntries(m[1].split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
  return { slug, title: head.title, summary: head.summary, group: head.group, markdown: m[2] };
}

/** The pages in reading order: the number in front of the file's name. */
export const slugs = () => readdirSync(join(HERE, "pages")).filter((f) => f.endsWith(".md")).sort().map((f) => f.replace(/^\d+-|\.md$/g, ""));
export const contents = (): Page[] => slugs().map((s) => { const { slug, title, summary, group } = source(s); return { slug, title, summary, group }; });
export const build = (slug: string): Built => { const { markdown, ...page } = source(slug); return { ...page, ...render(markdown) }; };

/** `virtual:docs` lists the pages and loads each one by itself. */
export function docs() {
  const NAME = "virtual:docs";
  return {
    name: "docs",
    enforce: "pre" as const,
    resolveId: (id: string) => (id === NAME || id.startsWith(`${NAME}/`) ? `\0${id}` : undefined),
    load(id: string) {
      if (id === `\0${NAME}`) {
        const list = contents();
        return `export const contents = ${JSON.stringify(list)};\nexport const load = {${list.map((p) => `${JSON.stringify(p.slug)}: () => import("${NAME}/${p.slug}")`).join(", ")}};\n`;
      }
      if (id.startsWith(`\0${NAME}/`)) {
        const { html, headings } = build(id.slice(NAME.length + 2));
        return `export const html = ${JSON.stringify(html)};\nexport const headings = ${JSON.stringify(headings)};\n`;
      }
    },
    /** Every browser that runs this site reads woff2, so the older copies of KaTeX's fonts stay out of the build. */
    transform(code: string, id: string) {
      if (id.includes("katex") && id.split("?")[0].endsWith(".css"))
        return { code: code.replace(/,\s*url\([^)]*\.(woff|ttf)\)\s*format\(["']?\w+["']?\)/g, ""), map: null };
    },
    configureServer(server: { watcher: { add(p: string): void; on(e: string, f: (p: string) => void): void }; moduleGraph: { invalidateAll(): void }; ws: { send(m: { type: "full-reload" }): void } }) {
      server.watcher.add(join(HERE, "pages"));
      server.watcher.on("change", (p) => { if (p.startsWith(HERE)) { server.moduleGraph.invalidateAll(); server.ws.send({ type: "full-reload" }); } });
    },
  };
}
