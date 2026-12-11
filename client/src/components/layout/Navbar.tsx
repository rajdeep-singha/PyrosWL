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
          <a href="/" className="hide-sm">Configure an arm</a>
          <Link to="/docs">Docs</Link>
          <a href="/" className="btn primary">
            {release.live ? "Download" : "Get early access"}
          </a>
        </nav>
      </div>
    </header>
  );
}
