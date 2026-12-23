import { useEffect, useRef } from "react";
import { Reel, during, isTall, onScrub, pad, paint, ramp } from "./reel";
import MARKS from "./marks.json";

// Every name, size and process is from the parts kit pyros wrote for this arm; the elbow is the motor fitted in the film above.
// `side` is where the label hangs and `at` how far down the screen. Phones have room for four, at `tall` down the frame.
type Part = { id: keyof (typeof MARKS.w.apart)[0]; name: string; note: string; buy?: boolean; side: "l" | "r"; at: number; tall?: number };
const PARTS: Part[] = [
  { id: "w1", name: "SHA20A-101-SG", note: "wrist 1, 2 kg", buy: true, side: "r", at: 0.13 },
  { id: "tool", name: "Tool flange", note: "ISO 9409-1-50-4-M6", side: "r", at: 0.3 },
  { id: "fore", name: "Forearm", note: "Ø45 mm tube", side: "l", at: 0.27, tall: 0.505 },
  { id: "elbow", name: "SHA32A-101-SG", note: "elbow, 5.9 kg", buy: true, side: "l", at: 0.43, tall: 0.64 },
  { id: "upper", name: "Upper arm", note: "Ø63 mm tube", side: "r", at: 0.48 },
  { id: "lift", name: "SHA40A-101-SG", note: "shoulder, 10.7 kg", buy: true, side: "r", at: 0.68, tall: 0.825 },
  { id: "shoulder", name: "Shoulder", note: "5-axis machined, 6061-T6", side: "l", at: 0.62 },
  { id: "pan", name: "SHA20A-51-SG", note: "base, 2 kg", buy: true, side: "l", at: 0.78 },
  { id: "base", name: "Base housing", note: "CNC turned, four M8 anchors", side: "r", at: 0.88, tall: 0.91 },
];
const FRAMES = { w: MARKS.w.apart.length, t: MARKS.t.apart.length };

export function Apart() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current!;
    const canvas = el.querySelector("canvas")!, head = el.querySelector<HTMLElement>(".beat")!;
    const labels = [...el.querySelectorAll<HTMLElement>("[data-part]")], lines = [...el.querySelectorAll<SVGPolylineElement>("polyline")];
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reels: Partial<Record<"w" | "t", Reel>> = {};
    let near = false;
    const draw = (p: number) => {
      const k = isTall() ? "t" : "w";
      const reel = (reels[k] ??= new Reel((i) => `/film/${k}x${pad(i, 3)}.webp`, FRAMES[k]));
      reel.onframe = () => scrub.redraw();
      if (near) reel.load([0]);
      const t = still ? 1 : Math.min(1, p / 1.7), f = Math.round(t * (FRAMES[k] - 1));
      const fit = paint(canvas, reel.at(f), k === "t", k === "t" ? 0 : 0.12), vw = canvas.clientWidth, vh = canvas.clientHeight;
      head.style.opacity = `${k === "t" ? 1 : during(p + 1, 0.4, 0.9, 90, 91)}`;
      const m = MARKS[k].apart[f];
      PARTS.forEach((part, i) => {
        const y = (k === "t" ? part.tall : part.at) as number | undefined, label = labels[i], line = lines[i];
        const a = y === undefined ? 0 : ramp(p, 1.05 + i * 0.07, 1.3 + i * 0.07);
        label.style.opacity = line.style.opacity = `${a}`;
        if (y === undefined) return;
        const [mx, my] = m[part.id], px = fit.x + mx * fit.w, py = fit.y + my * fit.h, ly = k === "t" ? fit.y + y * fit.h : y * vh;
        const lx = k === "t" ? (part.side === "l" ? 20 : vw - 20) : part.side === "l" ? Math.max(px - vw * 0.1, vw * 0.46) : Math.min(px + vw * 0.12, vw - 245);
        label.style.transform = `translate(${lx}px, ${ly}px)`;
        const elbow = part.side === "l" ? lx + (k === "t" ? 0 : 14) : lx - (k === "t" ? 0 : 14);
        line.setAttribute("points", k === "t" ? `${lx},${ly + 40} ${px},${ly + 40} ${px},${py}` : `${lx + (part.side === "l" ? 6 : -6)},${ly} ${elbow},${ly} ${px},${py}`);
      });
    };
    const scrub = onScrub(el, draw);
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near = true; scrub.redraw(); seen.disconnect(); } }, { rootMargin: "150% 0px" });
    seen.observe(el);
    return () => { scrub.stop(); seen.disconnect(); };
  }, []);

  return (
    <section className="apart" ref={root} aria-labelledby="parts-h">
      <div className="pin">
        <canvas aria-hidden="true" />
        <div className="shade both" />
        <svg aria-hidden="true">{PARTS.map((p) => <polyline key={p.id} className={p.buy ? "buy" : ""} />)}</svg>
        <div className="beat">
          <h2 id="parts-h">Every part is one you can buy or one you can make.</h2>
          <p>The <span className="buy">motors</span> are real ones you can order. The rest is CAD, with a STEP and an STL for each part.</p>
        </div>
        <ul className="parts">
          {PARTS.map((p) => <li key={p.id} data-part={p.id} className={`${p.side}${p.buy ? " buy" : ""}`}><div><b>{p.name}</b><span>{p.note}</span></div></li>)}
        </ul>
      </div>
    </section>
  );
}
