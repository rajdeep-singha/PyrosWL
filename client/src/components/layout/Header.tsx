import { Mark } from "./Mark";
import { release } from "@/release";

export function Header({ here }: { here?: "docs" | "download" }) {
  return (
    <header className="top">
      <div className="wrap">
        <a className="brand" href="/"><Mark size={28} light /> pyros</a>
        <nav aria-label="Main">
          <a className="wide" href="/#load">Try it</a>
          <a href="/docs" aria-current={here === "docs" ? "page" : undefined}>Docs</a>
          {here === "download"
            ? <a href="/download" aria-current="page">Download</a>
            : <a className="btn small" href={release.live ? "/download" : "/#get"}>{release.live ? "Download" : "Get early access"}</a>}
        </nav>
      </div>
    </header>
  );
}
