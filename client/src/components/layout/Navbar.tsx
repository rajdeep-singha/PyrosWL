import { Link } from "react-router-dom";
import { Mark } from "./Mark";
import { release } from "@/release";

export function Navbar() {
  return (
    <header className="nav">
      <div className="wrap">
        <Link to="/" className="brand">
          <Mark /> pyros
        </Link>
        <nav className="links" aria-label="Main">
          <a href="/#tour" className="hide-sm">How it works</a>
          <Link to="/docs">Docs</Link>
          <a href="/download" className="btn primary">
            {release.live ? "Download" : "Get early access"}
          </a>
        </nav>
      </div>
    </header>
  );
}
