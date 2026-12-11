import { Link } from "react-router-dom";
import { Mark } from "./Mark";

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <span className="brand" style={{ fontSize: 15 }}>
          <Mark size={20} /> pyros
        </span>
        <span>Where robots get built.</span>
        <nav aria-label="Footer">
          <a href="/">Configure an arm</a>
          <Link to="/docs">Docs</Link>
        </nav>
      </div>
    </footer>
  );
}
