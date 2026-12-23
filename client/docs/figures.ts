/** The drawings in the docs, as SVG in the page's own colours (.docs figure in index.css). Their numbers come from the engine too. */
import type { Facts } from "./build.ts";

const W = 640;
const svg = (h: number, title: string, body: string) =>
  `<div class="draw" tabindex="0"><svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${title}">`
  + '<defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0.6 L8,4 L0,7.4 Z"/></marker>'
  + '<marker id="hot" class="hot" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0.6 L8,4 L0,7.4 Z"/></marker></defs>'
  + `${body}</svg></div>`;
const text = (x: number, y: number, s: string, cls = "", anchor = "start") => `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}">${s}</text>`;
const line = (x1: number, y1: number, x2: number, y2: number, cls = "") => `<path class="${cls}" d="M${x1},${y1} L${x2},${y2}"/>`;
const arrow = (x1: number, y1: number, x2: number, y2: number, hot = false) =>
  `<path class="${hot ? "hot" : "ink"}" marker-end="url(#${hot ? "hot" : "tip"})" d="M${x1},${y1} L${x2},${y2}"/>`;
/** A letter with a mark over it or an index under it, as in the equations beside the drawing. */
const sym = (x: number, y: number, letter: string, sub = "", cls = "") =>
  `<text x="${x}" y="${y}" class="sym ${cls}">${letter}${sub && `<tspan class="sub" dy="5">${sub}</tspan>`}</text>`;
const caption = (s: string) => `<figcaption>${s}</figcaption>`;
const n = (v: Facts[string], places: number) => Number(v).toFixed(places);

type Joint = { rated: number; holding: number; moving: number; used: number; held: number; verdict: string };

function budget(facts: Facts, key: "arm" | "arm2", what: string): string {
  const joints = Object.entries(facts[key] as unknown as Record<string, Joint>);
  const top = Math.max(125, ...joints.map(([, j]) => j.used)), x0 = 118, x = (pct: number) => x0 + (pct / top) * (W - x0 - 58);
  const row = 34, h = 40 + joints.length * row;
  const verdicts: Record<string, string> = { over: "over", "moving-over": "near", near: "near", ok: "ok", oversized: "ok" };
  const bars = joints.map(([name, j], i) => {
    const y = 34 + i * row, cls = verdicts[j.verdict];
    return `<g><title>${name}: ${n(j.moving, 2)} N·m moving, ${n(j.holding, 2)} N·m holding, rated ${n(j.rated, 0)} N·m</title>`
      + text(x0 - 12, y + 13, name, "mono", "end") + `<rect class="${cls}" x="${x0}" y="${y}" width="${(x(j.used) - x0).toFixed(1)}" height="18" rx="2"/>`
      + (j.held > 1 ? `<path class="hold" d="M${x(j.held).toFixed(1)},${y - 3} v24"/>` : "")
      + text(W - 4, y + 14, `${n(j.used, 0)}%`, "mono ink-text", "end") + "</g>";
  }).join("");
  const rated = `<path class="limit" d="M${x(100).toFixed(1)},22 V${h - 4}"/>` + text(x(100), 14, "rated torque", "", "middle");
  return svg(h, `Torque of each joint as a share of its rating, ${what}`, rated + bars)
    + caption(`Worst-case torque of the sample arm as a share of each joint's rating, ${what}. The bar is the moving torque, the tick the holding torque.`);
}

export const figures: Record<string, (facts: Facts) => string> = {
  "torque-budget": (f) => budget(f, "arm", "no payload"),
  "torque-budget-2kg": (f) => budget(f, "arm2", "with 2 kg at the tool"),

  /** One link between its two joints. Gravity is an upward acceleration of the base in (2), so the forces that hold the link point up. */
  "link-forces": () => svg(310, "A link with the force and moment it receives at its joint, the force that moves its centre of mass and the force it gives the next link",
    `<path class="body" d="M120,238 C96,202 112,170 150,164 L452,104 C494,96 520,122 516,152 C513,176 496,188 474,194 L176,262 C152,268 132,258 120,238 Z"/>`
    + `<circle class="joint" cx="152" cy="212" r="17"/><circle class="joint" cx="476" cy="146" r="17"/><circle class="mass" cx="312" cy="204" r="5"/>`
    + arrow(152, 212, 304, 204) + arrow(152, 212, 458, 150) + arrow(312, 204, 324, 62, true)
    + arrow(152, 212, 126, 60, true) + arrow(476, 146, 502, 34, true)
    + `<path class="hot" marker-end="url(#hot)" d="M84,176 A77,77 0 0 0 186,281"/>`
    + sym(98, 68, "f", "i", "bold") + sym(56, 262, "n", "i", "bold") + sym(514, 46, "f", "i+1", "bold") + sym(226, 230, "r", "i", "bold")
    + sym(366, 158, "p", "i+1", "bold") + sym(336, 74, "F", "i", "bold") + text(326, 197, "centre of mass"))
    + caption("The previous link holds link i with a force and a moment at its joint. They accelerate the link's own mass against gravity, and pass on what the next link needs at joint i+1."),

  /** Where a column of the Jacobian comes from. */
  "jacobian": () => svg(262, "A revolute joint whose axis points out of the page moves the tool point at right angles to its lever arm",
    `<path class="body thin" d="M120,196 L292,96 L470,150"/>`
    + `<circle class="joint" cx="120" cy="196" r="13"/><circle class="mass" cx="120" cy="196" r="3.5"/><circle class="joint" cx="292" cy="96" r="13"/><circle class="mass" cx="470" cy="150" r="6"/>`
    + `<path class="dash" d="M133,194.3 L470,150"/>` + arrow(470, 150, 456, 44, true) + `<path d="M454.1,152.1 L452,136.2 L467.9,134.1"/>`
    + sym(74, 190, "z", "i", "bold") + sym(114, 236, "p", "i", "bold") + sym(484, 162, "p", "e", "bold")
    + text(300, 204, "lever arm", "", "middle") + sym(476, 54, "z", "i", "bold hot-text") + text(499, 54, "× (", "hot-text")
    + sym(522, 54, "p", "e", "bold hot-text") + text(544, 54, "−", "hot-text") + sym(560, 54, "p", "i", "bold hot-text") + text(578, 54, ")", "hot-text"))
    + caption("Joint i turns about an axis that points out of the page. At unit rate it gives the tool point the velocity in one column of the Jacobian."),

  /** The three limits a motor is held to, with the worked example's operating point. */
  "torque-speed": (f) => {
    const s = f.size as Record<string, number>, L = 74, R = W - 26, T = 24, B = 262;
    const x = (rpm: number) => L + (rpm / (s.noload * 1.04)) * (R - L), y = (t: number) => B - (t / (s.stall * 1.12)) * (B - T);
    const cap = 0.8 * s.stall, px = x(s.rpm), corner = s.noload * 0.2;
    return svg(312, "Torque against speed for the chosen motor, with its peak and continuous limits and the operating point",
      `<path class="area" d="M${L},${B} L${L},${y(cap)} L${x(corner)},${y(cap)} L${x(s.noload)},${B} Z"/><path class="area more" d="M${L},${B} V${y(s.cont)} H${x(s.noload * (1 - s.cont / s.stall))} L${x(s.noload)},${B} Z"/>`
      + line(L, T - 6, L, B, "axis") + line(L, B, R, B, "axis") + `<path class="dash" d="M${L},${y(s.stall)} L${x(corner)},${y(cap)}"/>`
      + `<path class="ink thick" d="M${L},${y(cap)} H${x(corner)} L${x(s.noload)},${B}"/>` + line(L, y(s.cont), x(s.noload * (1 - s.cont / s.stall)), y(s.cont), "ink")
      + text(L + 10, y(cap) + 20, "0.8 × stall: peak torque") + text(L + 10, y(s.cont) - 9, "continuous torque")
      + text(x(s.noload * 0.56) + 12, y(s.stall * 0.44) - 8, "torque–speed line") + `<circle class="point" cx="${px}" cy="${y(s.tp)}" r="6"/>`
      + text(px + 14, y(s.tp) + 5, `${s.tp.toFixed(3)} N·m at ${s.rpm.toFixed(0)} rpm`, "ink-text")
      + [0, 1, 2, 3, 4].map((t) => text(L - 10, y(t) + 5, String(t), "mono", "end")).join("")
      + [0, 1000, 2000, 3000, 4000].map((r) => text(x(r), B + 20, String(r), "mono", "middle")).join("")
      + text(L - 52, T - 8, "N·m") + text(R, B + 40, "motor speed, rpm", "", "end"))
      + caption("The worked example on its motor's torque–speed plane. The peak point must lie under the line and below 80% of stall; the RMS torque must stay in the continuous region.");
  },

  /** A move long enough to cruise, and one that isn't. */
  "trapezoid": () => {
    const B = 176, T = 58;
    const move = (x0: number, a: number, c: number, name: string, cruise: boolean) => {
      const peak = cruise ? T : T + 34, end = x0 + 2 * a + c;
      return `<path class="area more" d="M${x0},${B} L${x0 + a},${peak} H${x0 + a + c} L${end},${B} Z"/><path class="ink thick" d="M${x0},${B} L${x0 + a},${peak} H${x0 + a + c} L${end},${B}"/>`
        + line(x0, T - 26, x0, B, "axis") + line(x0, B, end + 26, B, "axis") + text((x0 + end) / 2, B + 26, name, "", "middle");
    };
    return svg(216, "Velocity over time: a trapezoid for a long move, a triangle for a short one",
      `<path class="dash" d="M60,${T} H610"/>` + sym(14, T + 5, "v", "max") + move(60, 62, 138, "long move: accelerate, cruise, brake", true) + move(406, 74, 0, "short move", false)
      + sym(96, T + 72, "a", "max") + text(214, B - 50, "area = distance", "", "middle"))
      + caption("Velocity over time. A long move cruises at the speed limit; a short one turns round before reaching it.");
  },
};
