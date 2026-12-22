import { useEffect, useRef, useState } from "react";
import { ARM, MAX_KG } from "./arm";

const SCALE = 160; // the bar's full width, in % of rating; the white line in the CSS is at 100

const list = (names: string[]) => (names.length < 2 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The app's Torque Budget with a payload to drag. Every number is the engine's (see arm.ts). */
export function Load() {
  const [kg, setKg] = useState(5);
  const [fitted, setFitted] = useState<string[]>([]);
  const touched = useRef(false);
  const panel = useRef<HTMLDivElement>(null);

  // The first time it's on screen it loads itself from 5 to 10 kg, the way the clip above does. Any touch stops that.
  useEffect(() => {
    const el = panel.current!;
    let timer = 0;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      if (touched.current) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setKg(10); return; }
      let k = 5;
      timer = window.setInterval(() => {
        if (touched.current || k >= 10) { clearInterval(timer); return; }
        setKg(++k);
      }, 380);
    }, { threshold: 0.6 });
    seen.observe(el);
    return () => { seen.disconnect(); clearInterval(timer); };
  }, []);

  const rows = ARM.map((j) => {
    const swapped = fitted.includes(j.name) && j.fit;
    const rated = swapped ? j.fit!.rated : j.rated;
    const pct = Math.round((j.need[kg] / rated) * 100);
    const state = pct > 100 ? "over" : pct >= 85 ? "near" : "ok";
    return { ...j, rated, pct, state, offer: swapped ? undefined : j.fit };
  });
  const over = rows.filter((r) => r.state === "over");
  const worst = rows.reduce((a, b) => (b.pct > a.pct ? b : a));
  const next = rows.filter((r) => r.state !== "ok" && r.offer).sort((a, b) => b.pct - a.pct)[0];

  let said = `At ${kg} kg every joint holds. ${upper(worst.say)} works hardest, at ${worst.pct}% of its motor's rating.`;
  if (over.length === 1) said = `At ${kg} kg, ${over[0].say} needs ${over[0].pct}% of what its motor can hold. That's the joint that fails.`;
  else if (over.length > 1) said = `At ${kg} kg, ${list(over.map((r) => r.say))} are all past what their motors can hold.`;
  else if (worst.state === "near") said = `At ${kg} kg it still holds, but ${worst.say} is at ${worst.pct}% with no margin left.`;

  const touch = () => { touched.current = true; };

  return (
    <div className="load">
      <div className="say">
        <h2 id="load-h">Put more weight on it.</h2>
        <p>pyros designed this arm to carry 5 kg. Drag the payload and see which joint gives up first.</p>
        <div className="dial">
          <label htmlFor="kg">Payload <output htmlFor="kg">{kg} kg</output></label>
          <input id="kg" type="range" min={0} max={MAX_KG} step={1} value={kg} onPointerDown={touch} onKeyDown={touch}
            onChange={(e) => { touch(); setKg(+e.target.value); }}
            style={{ "--at": `${(kg / MAX_KG) * 100}%` } as React.CSSProperties} />
          <div className="ends"><span>0 kg</span><span>{MAX_KG} kg</span></div>
        </div>
        <p className="said" role="status">{said}</p>
      </div>
      <div className="app budget" ref={panel}>
        <header><b>Torque Budget</b><span>worst of 400 poses, moved at 2 m/s²</span></header>
        <ul>
          {rows.map((r) => (
            <li key={r.name} className={`is-${r.state}`} style={{ "--c": `var(--${r.state})` } as React.CSSProperties}>
              <span className="name">{r.name}</span>
              <span className="track"><i style={{ width: `${Math.min(100, (r.pct / SCALE) * 100)}%` }} /></span>
              <span className="need">{r.need[kg].toFixed(1)} N·m</span>
              <span className="pct">{r.pct}%</span>
            </li>
          ))}
        </ul>
        <div className="fit">
          {next ? (
            <>
              <p>{next.offer!.part}<small>fits {next.name}, rated {next.offer!.rated} N·m</small></p>
              <button type="button" onClick={() => { touch(); setFitted([...fitted, next.name]); }}>Use it</button>
            </>
          ) : fitted.length ? (
            <>
              <p>{fitted.length === 1 ? "1 stronger motor fitted" : `${fitted.length} stronger motors fitted`}<small>{worst.pct <= 100 ? "every joint holds" : "still over"}</small></p>
              <button type="button" className="undo" onClick={() => setFitted([])}>Undo</button>
            </>
          ) : <p>No stronger parts needed<small>the white line is each motor's rating</small></p>}
        </div>
      </div>
    </div>
  );
}
