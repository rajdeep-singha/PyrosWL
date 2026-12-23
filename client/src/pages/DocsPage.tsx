import { useEffect, useState, type MouseEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import "katex/dist/katex.min.css";
import { contents, load, type DocHtml } from "virtual:docs";
import { Header, Footer } from "@/components";

/**
 * Docs (/docs/…). The pages are Markdown in client/docs/pages, turned into HTML when the site is built (client/docs/build.ts), so
 * nothing here typesets anything: this lays a page out, copies commands and follows links.
 */
const GROUPS = [...new Set(contents.map((p) => p.group))];

/** The heading being read: the last one that has passed the top of the screen. */
function useReading(headings: DocHtml["headings"]) {
  const [id, setId] = useState("");
  useEffect(() => {
    const look = () => {
      let now = "";
      for (const h of headings) if ((document.getElementById(h.id)?.getBoundingClientRect().top ?? Infinity) < 140) now = h.id;
      setId(now);
    };
    look();
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, [headings]);
  return id;
}

const NONE: DocHtml["headings"] = [];

export function DocsPage() {
  const { page = contents[0].slug } = useParams();
  const { hash } = useLocation();
  const go = useNavigate();
  const at = contents.findIndex((p) => p.slug === page);
  const [shown, setShown] = useState<{ slug: string } & DocHtml>();
  const here = shown?.slug === page ? shown : undefined;
  const reading = useReading(here?.headings ?? NONE);

  useEffect(() => {
    let left = false;
    load[page]?.().then((m) => { if (!left) setShown({ slug: page, html: m.html, headings: m.headings }); });
    return () => { left = true; };
  }, [page]);
  useEffect(() => { document.title = at < 0 ? "pyros docs" : `${contents[at].title} · pyros docs`; }, [at]);
  // a link to a heading can only be followed once the page is there
  useEffect(() => { if (here && hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [here, hash]);

  const click = async (e: MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement, copy = target.closest<HTMLElement>("[data-copy]"), a = target.closest("a");
    if (copy) {
      await navigator.clipboard.writeText(copy.previousElementSibling!.textContent!);
      copy.textContent = "Copied";
      setTimeout(() => { copy.textContent = "Copy"; }, 1600);
    } else if (a && a.origin === location.origin && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      go(a.pathname + a.hash);
    }
  };

  const list = GROUPS.map((g) => (
    <section key={g}>
      <h2>{g}</h2>
      {contents.filter((p) => p.group === g).map((p) => <a key={p.slug} href={`/docs/${p.slug}`} aria-current={p.slug === page ? "page" : undefined}>{p.title}</a>)}
    </section>
  ));
  const near = (i: number, way: string) => contents[i] && <a href={`/docs/${contents[i].slug}`} className={way}><span>{way === "next" ? "Next" : "Previous"}</span>{contents[i].title}</a>;

  return (
    <>
      <Header here="docs" />
      <div className="wrap docs" onClick={click}>
        <aside className="list">
          <nav aria-label="Docs">{list}</nav>
          <details key={page}><summary>{at < 0 ? "Contents" : contents[at].title}</summary><nav aria-label="Docs, all pages">{list}</nav></details>
        </aside>
        <main>
          {at < 0
            ? <><h1>No such page</h1><p className="lead">Pick one from the list, or start at the <a className="link" href={`/docs/${contents[0].slug}`}>introduction</a>.</p></>
            : <>
                <h1>{contents[at].title}</h1>
                <p className="lead">{contents[at].summary}</p>
                <div className="prose" aria-busy={!here} dangerouslySetInnerHTML={{ __html: here?.html ?? "" }} />
                {here && <nav className="turn" aria-label="Next and previous page">{near(at - 1, "previous")}{near(at + 1, "next")}</nav>}
              </>}
        </main>
        <aside className="toc">
          {here && here.headings.length > 1 && (
            <nav aria-label="On this page"><h2>On this page</h2>{here.headings.map((h) => <a key={h.id} className={h.id === reading ? "now" : ""} href={`#${h.id}`}>{h.text}</a>)}</nav>
          )}
        </aside>
      </div>
      <Footer />
    </>
  );
}
