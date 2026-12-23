import { useEffect, useRef, type ReactNode } from "react";
import { ahead, order } from "./ahead";
import { scene } from "./glide";
import { Reel, during, isTall, onScrub, pad, paint, ramp, screenFit } from "./reel";

type Props = {
  /** Frames are /film/<name>-w000.webp for wide screens and <name>-t000.webp for tall ones. */
  name: string;
  frames: number;
  /** How many screens of scrolling the sequence takes. */
  screens: number;
  /** Where the sequence starts and ends, in screens. It may start before the picture has arrived at the top. */
  from?: number;
  to?: number;
  /** The least time the whole sequence takes to play, in seconds. */
  secs?: number;
  /** Films fill the screen; a window is a picture of the app at its own shape. */
  window?: { wide: [number, number]; tall: [number, number] };
  /** Which side a film gives up first on narrow screens: 0 keeps the left, 1 the right. */
  keep?: number;
  /** And what it gives up on wide ones: 0 keeps the top, 1 the floor. */
  low?: number;
  /** On phones the picture moves down until what's this far down it (0 to 1) is clear of the words above. */
  clear?: number;
  onframe?: (el: HTMLElement, i: number) => void;
  className?: string;
  children?: ReactNode;
};

/**
 * A picture that moves with the scroll, forwards and back, and stays put while it does. Frames load when the section is close and are
 * let go of when it's far away. Children with data-beat="a b c d" (in screens) fade in from a to b and out from c to d.
 */
export function Scrub({ name, frames, screens, from = 0, to = screens, secs = 1.8, window: win, keep = 0.12, low, clear, onframe, className = "", children }: Props) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current!, canvas = el.querySelector("canvas")!;
    const beats = [...el.querySelectorAll<HTMLElement>("[data-beat]")].map((b) => ({ b, at: b.dataset.beat!.split(" ").map(Number) }));
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const url = (k: string) => (n: number) => `/film/${name}-${k}${pad(n, 3)}.webp`;
    let reel: Reel | undefined, cut = "";

    const scrub = onScrub(el, (p) => {
      if (p < -2 || p > screens + 2) { reel = undefined; cut = ""; return; }
      const tall = isTall(), k = tall ? "t" : "w";
      let t = Math.max(0, Math.min(1, (p - from) / (to - from)));
      if (still) t = t < 0.5 ? 0 : 1; // two stills instead of a moving picture
      const i = Math.round(t * (frames - 1));
      if (k !== cut) {
        cut = k;
        reel = new Reel(url(k), frames);
        reel.onframe = () => scrub.redraw();
        reel.load([i]);
      }
      if (win) {
        const [w, h] = tall ? win.tall : win.wide;
        canvas.style.aspectRatio = `${w} / ${h}`;
        const cw = canvas.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2), W = Math.min(w, Math.round(cw * dpr)), H = Math.round((W * h) / w);
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        const img = reel!.at(i);
        if (img) { const c = canvas.getContext("2d")!; c.imageSmoothingQuality = "high"; c.drawImage(img, 0, 0, W, H); }
      } else {
        const fit = screenFit(canvas.clientWidth, canvas.clientHeight, tall, keep, low), words = el.querySelector<HTMLElement>(".line");
        if (tall && clear && words) fit.y = Math.max(fit.y, words.offsetTop + words.offsetHeight + 14 - clear * fit.h);
        paint(canvas, reel!.at(i), tall, fit);
      }
      if (!win) el.style.setProperty("--out", `${ramp(p, screens, screens + 0.4)}`);
      onframe?.(el, i);
      for (const { b, at: [a0, a1, b0, b1] } of beats) {
        const v = still ? Number(p >= a0 && p < b1) : during(p, a0, a1, b0, b1);
        b.style.opacity = `${v}`;
        b.style.visibility = v < 0.01 ? "hidden" : "visible";
        b.style.transform = still ? "" : `translateY(${(p < (a1 + b0) / 2 ? 1 - ramp(p, a0, a1) : -ramp(p, b0, b1)) * 34}px)`;
      }
    }, { early: true, span: [from, Math.min(to, screens)], secs });
    const leave = scene(el.querySelector(".stop"), scrub);
    const forget = ahead(el, () => order(frames).map(url(isTall() ? "t" : "w")));
    return () => { forget(); leave?.(); scrub.stop(); };
  }, [name, frames, screens, from, to, secs, win, keep, low, clear, onframe]);

  return (
    <div ref={root} className={`${win ? "hold" : "reel"} ${className}`} style={{ "--screens": screens } as React.CSSProperties}>
      <div className="pin">
        {win ? <div className="frame"><canvas aria-hidden="true" />{children}</div> : <><canvas aria-hidden="true" />{children}</>}
      </div>
      <i className="stop" style={{ top: `${screens * 100}svh` }} />
    </div>
  );
}
