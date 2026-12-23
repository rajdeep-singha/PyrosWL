import { Mark } from "./Mark";
import { release } from "@/release";

/** `over` lays it on top of the home page's film instead of above the page. */
export function Header({ here, over }: { here?: "docs" | "download"; over?: boolean }) {
  return (
    <header className={`top${over ? " over" : ""}`}>
      <a className="brand" href="/"><Mark size={28} /> pyros</a>
      <nav aria-label="Main">
        <a href="/docs" aria-current={here === "docs" ? "page" : undefined}>Docs</a>
        {here === "download"
          ? <a href="/download" aria-current="page">Download</a>
          : <a className="btn small" href={release.live ? "/download" : "/#get"}>{release.live ? "Download" : "Get early access"}</a>}
      </nav>
    </header>
  );
}
