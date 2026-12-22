import { Mark } from "./Mark";

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <a className="brand" href="/"><Mark light /> pyros</a>
        <span>© {new Date().getFullYear()} pyros</span>
        <nav aria-label="Footer">
          <a href="/docs">Docs</a>
          <a href="/download">Download</a>
        </nav>
      </div>
    </footer>
  );
}
