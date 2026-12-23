// Fetches the sequences further down the page before they're needed, so a fast scroll on a first visit finds its pictures there.

/** The frames of a sequence in the order to load them: `first`, then every 16th, then the gaps, so there's always something close to show. */
export function order(n: number, first: number[] = []) {
  const all = new Set(first);
  for (let step = 16; step >= 1; step >>= 1) for (let i = 0; i < n; i += step) all.add(i);
  return [...all];
}

type Part = { top: () => number; urls: () => string[] };

/** Gets the parts one after the other, from the top of the page down, a few files at a time. */
export class Ahead {
  private parts = new Set<Part>();
  private running = false;
  private get: (url: string) => Promise<unknown>;
  private atOnce: number;
  constructor(get: (url: string) => Promise<unknown>, atOnce = 6) { this.get = get; this.atOnce = atOnce; }

  add(part: Part) {
    this.parts.add(part);
    return () => { this.parts.delete(part); };
  }

  async run() {
    if (this.running) return;
    this.running = true;
    while (this.parts.size) {
      const [part] = [...this.parts].sort((a, b) => a.top() - b.top()), urls = part.urls();
      const worker = async () => { while (urls.length && this.parts.has(part)) await this.get(urls.shift()!).catch(() => {}); };
      await Promise.all(Array.from({ length: this.atOnce }, worker));
      this.parts.delete(part);
    }
    this.running = false;
  }
}

const page = new Ahead((url) => fetch(url, { priority: "low" }).then((r) => r.blob()));

/** Nothing is fetched until the first scroll, and nothing at all for people who asked their browser to save data. */
export function ahead(el: HTMLElement, urls: () => string[]) {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return () => {};
  const forget = page.add({ top: () => el.getBoundingClientRect().top, urls });
  const start = () => { void page.run(); };
  addEventListener("scroll", start, { once: true, passive: true });
  return () => { forget(); removeEventListener("scroll", start); };
}
