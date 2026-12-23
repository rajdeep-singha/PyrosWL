import { useEffect, useRef } from "react";
import { Get } from "./Get";
import { scene } from "./glide";
import { GROUND, Reel, during, isTall, onScrub, pad, paint, ramp, screenFit, type Fit } from "./reel";

type Cut = "w" | "t";
const FRAMES = 90;
// In screens scrolled: the camera starts to pull back at T0 and the whole window is in view at T1.
const T0 = 0.12, T1 = 1.75, END = 2.25, REST = 2;

/**
 * The IDE's window, the 3D view inside it, and where the film's frame lies so that its robot covers the IDE's robot exactly, all in the
 * window's own points. The IDE was photographed with its camera where the film's camera stands.
 */
const IDE = {
  w: { w: 1440, h: 900, view: { x: 300, y: 67, w: 840, h: 504 }, film: { x: 320.5, y: 50, w: 840 }, tall: 1200 / 1920 },
  t: { w: 620, h: 900, view: { x: 0, y: 67, w: 620, h: 811 }, film: { x: 20.5, y: -96, w: 620 }, tall: 1800 / 900 },
};

/** The opening loop: the robot reaches out with the case, holds it there, and draws it back. 0 is close, 1 is stretched out. */
function reach(s: number) {
  const rest = 1.1, out = 4.4, hold = 2.8, back = 3.6;
  s %= rest + out + hold + back;
  return s < rest + out + hold ? ramp(s, rest, rest + out) : 1 - ramp(s, rest + out + hold, rest + out + hold + back);
}

/** A robot in a room. Scrolling pulls the camera back until the room turns out to be the 3D view of the real IDE. */
export function Film() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current!;
    const $ = <T extends HTMLElement>(q: string) => el.querySelector<T>(q)!;
    const canvas = $<HTMLCanvasElement>("canvas"), ide = $(".ide"), words = $(".open"), shade = $(".shade");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reels: Partial<Record<Cut, Reel>> = {};
    const get = (k: Cut) => (reels[k] ??= (() => {
      const r = new Reel((i) => `/film/${k}h${pad(i, 3)}.webp`, FRAMES);
      r.onframe = () => scrub.redraw();
      r.load([still ? FRAMES - 1 : 0]);
      return r;
    })());
    let u = still ? 1 : 0, at = 0;

    const draw = (p: number) => {
      at = p;
      const k = isTall() ? "t" : "w", reel = get(k), a = IDE[k];
      const vw = canvas.clientWidth, vh = canvas.clientHeight, side = Math.min(48, Math.max(10, vw * 0.026));
      let t = Math.max(0, Math.min(1, (p - T0) / (T1 - T0)));
      if (still) t = t < 0.3 ? 0 : 1; // two stills instead of a moving camera

      // where the window ends up, and how much bigger it must be for its view to fill the screen
      const s1 = Math.min((vw - 2 * side) / a.w, (vh - 2 * Math.min(side, vh * 0.05)) / a.h);
      const s0 = Math.max(s1, vw / a.view.w, vh / a.view.h);
      const e = t * t * (3 - 2 * t), s = s0 * (s1 / s0) ** e;
      const k0 = s0 === s1 ? 1 - e : (s - s1) / (s0 - s1);
      const mid = { x: a.view.x + a.view.w / 2, y: a.view.y + a.view.h / 2 };
      const cx = a.w / 2 + (mid.x - a.w / 2) * k0, cy = a.h / 2 + (mid.y - a.h / 2) * k0;
      const ox = vw / 2 - cx * s, oy = vh / 2 - cy * s;
      ide.style.width = `${a.w}px`;
      ide.style.height = `${a.h}px`;
      ide.style.transform = `translate(${ox}px, ${oy}px) scale(${s})`;
      ide.style.visibility = t === 0 ? "hidden" : "visible";

      // the film slides from filling the screen to lying exactly over the IDE's own drawing, which then takes over
      const full = screenFit(vw, vh, k === "t"), settle = ramp(t, 0, 0.6);
      const ox0 = vw / 2 - mid.x * s0, oy0 = vh / 2 - mid.y * s0;
      const from = { x: (full.x - ox0) / s0, y: (full.y - oy0) / s0, w: full.w / s0 };
      const mix = (key: "x" | "y" | "w") => from[key] + (a.film[key] - from[key]) * settle;
      const fit: Fit = { x: ox + mix("x") * s, y: oy + mix("y") * s, w: mix("w") * s, h: mix("w") * a.tall * s };
      const view: Fit = { x: ox + a.view.x * s, y: oy + a.view.y * s, w: a.view.w * s, h: a.view.h * s };

      // scrolling finishes the reach, so the arms are always out when the IDE takes over
      const h = Math.round((u + (1 - u) * ramp(p, 0, T0 + 0.35)) * (FRAMES - 1));
      paint(canvas, reel.at(h), k === "t", t === 0 ? full : fit, t === 0 ? undefined : view, 1 - ramp(t, 0.62, 0.94));

      const v = during(p, -2, -1, 0.1, 0.5);
      words.style.opacity = shade.style.opacity = `${v}`;
      words.style.visibility = v < 0.01 ? "hidden" : "visible";
      words.style.transform = `translateY(${(v - 1) * 40}px)`;
    };

    const scrub = onScrub(el, draw, { span: [0, T1], secs: 2 }), leave = scene($(".stop"), scrub);
    // the loop waits for half of its frames, then runs only while it's on screen
    let raf = 0, clock = 0, before = 0;
    const play = (now: number) => {
      raf = requestAnimationFrame(play);
      const step = Math.min(now - before, 50);
      before = now;
      if (at >= T0 + 0.35 || !reels[isTall() ? "t" : "w"]?.mostly) return;
      clock += step / 1000;
      const was = u;
      u = reach(clock);
      if (u !== was) scrub.redraw();
    };
    if (!still) raf = requestAnimationFrame(play);
    return () => { leave?.(); scrub.stop(); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section className="film" ref={root} style={{ height: `${(END + 1) * 100}svh`, background: GROUND }} aria-labelledby="hero-h">
      <div className="pin">
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet="/app/window-phone.webp" />
          <img className="ide" src="/app/window.webp" alt="The pyros window: the robot's parts on the left, the robot in 3D with its overloaded arms in orange, and the joint's numbers on the right." />
        </picture>
        <canvas aria-hidden="true" />
        <div className="shade" />
        <div className="open">
          <h1 id="hero-h"><span>The future is physical&nbsp;AI.</span> <span>We help you build&nbsp;it.</span></h1>
          <div className="row">
            <p>pyros is an IDE for robots. Write one, describe one or bring your own, and every joint is solved against its actuator before you build it.</p>
            <Get />
          </div>
        </div>
      </div>
      <i className="stop" style={{ top: `${REST * 100}svh` }} />
    </section>
  );
}
