import { useEffect, useRef, useState, type FormEvent } from "react";
import "@/home/home.css";
import { Tour, camFor, camCss, type Focus } from "@/home/tour";
import { Mark } from "@/components/layout/Mark";
import { release } from "@/release";
import { detectOS } from "@/lib/os";

// Every picture on this page is a screenshot of pyros, taken from the IDE as it runs.
// The arm is one pyros designed (6 axes, Harmonic Drive actuators), asked to carry 14 kg.
type Step = { img: string; focus: Focus; head: string; text: string; alt: string };

const STEPS: Step[] = [
  {
    img: "/shots/tour-1.webp",
    focus: { x: 0.455, y: 0.06, w: 0.37, h: 0.66 },
    head: "Say what it has to do",
    text: "Fourteen kilograms on the flange, moved at 2 m/s². Before you apply it, pyros shows what changes: two joints go from fine to over their rating.",
    alt: "The Load case settings in pyros, with 14 kg typed in and a preview saying two joints will go over their rating.",
  },
  {
    img: "/shots/tour-2.webp",
    focus: { x: 0.19, y: 0.58, w: 0.62, h: 0.38 },
    head: "It finds what won't hold",
    text: "Every joint, over 400 poses, against the continuous rating on its maker's datasheet. Wrist 1 needs 141% of what its actuator can give, wrist 2 needs 116%.",
    alt: "The Torque Budget panel: wrist_1_joint at 141% and wrist_2_joint at 116%, in red.",
  },
  {
    img: "/shots/tour-3.webp",
    focus: { x: 0.79, y: 0.04, w: 0.21, h: 0.56 },
    head: "Ask, and get a straight answer",
    text: "Asked to swap in stronger parts, the agent said why that alone wouldn't work, and gave three ways that would. Use Claude, Codex or the model you already pay for: it reasons, and every number comes from pyros.",
    alt: "The agent panel explaining why it didn't just swap the wrist actuators, and listing three options.",
  },
  {
    img: "/shots/tour-4.webp",
    focus: { x: 0.19, y: 0.58, w: 0.62, h: 0.38 },
    head: "Rebuilt from real parts, checked again",
    text: "A shorter reach and stronger wrists: every joint is back within its rating. The new URDF, the CAD for every part and a ROS 2 package land in your folder, each change with a diff and a revert.",
    alt: "The Torque Budget panel after the rebuild, every joint in green.",
  },
  {
    img: "/shots/tour-5.webp",
    focus: { x: 0.46, y: 0.05, w: 0.355, h: 0.66 },
    head: "Then run it",
    text: "Simulate it in MuJoCo, right in the 3D view, with the 14 kg on the flange and each joint's torque traced as it moves. Or open it in Gazebo.",
    alt: "The arm simulated in MuJoCo inside pyros, carrying a 14 kg payload, with a live torque trace.",
  },
];

const VIEWS = [
  { id: "solid", label: "Solid", img: "/shots/view-solid.webp" },
  { id: "explode", label: "Explode", img: "/shots/view-explode.webp" },
  { id: "xray", label: "X-ray", img: "/shots/view-xray.webp" },
];

// From the arm's bill of materials, as pyros wrote it.
const BUY = [
  ["2", "Harmonic Drive SHA20A-51-SG", "shoulder pan, wrist 3", "2 kg"],
  ["1", "Harmonic Drive SHA40A-101-SG", "shoulder lift", "10.7 kg"],
  ["1", "Harmonic Drive SHA32A-101-SG", "elbow", "5.9 kg"],
  ["2", "Harmonic Drive SHA25A-101-SG", "wrist 1, wrist 2", "2.95 kg"],
];
const MAKE = [
  ["base housing", "CNC turned, 6061-T6", "Ø160 mm flange, 12× M3 on Ø84 mm to the first joint"],
  ["shoulder", "5-axis machined, 6061-T6", "16× M3 on Ø62 mm, 12× M6 on Ø158 mm, every screw through a counterbore"],
  ["upper arm link", "machined ends, Ø63 mm tube", "tube bonded in a 57 mm socket and pinned with 2× M5"],
  ["tool flange", "CNC machined, 6061-T6", "ISO 9409-1-50-4-M6"],
];

const MODELS = [
  ["Claude Code", "with your Claude subscription"],
  ["Codex", "with your ChatGPT subscription"],
  ["Your own key", "OpenRouter, Gemini, Groq, or any OpenAI-compatible endpoint"],
  ["On your machine", "any model Ollama runs"],
];

const Arrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12h16M14 6l6 6-6 6" />
  </svg>
);

const goAccess = () => document.getElementById("access")?.scrollIntoView({ behavior: "smooth" });

function Access() {
  const [msg, setMsg] = useState("");
  const os = detectOS();
  const primary = os === "windows" ? release.windows[0] : release.linux[0];
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.querySelector("input")!;
    setMsg("Sending…");
    try {
      const { supabase } = await import("@/lib/supabase");
      const { error } = await supabase.from("waitlist").insert([{ email: input.value }]);
      if (error && error.code !== "23505") throw error;
      setMsg(error ? "You're already on the list." : "Thanks. We'll email you when your download is ready.");
      input.value = "";
    } catch {
      setMsg("That didn't go through. Try again in a moment.");
    }
  };
  return (
    <section className="access" id="access" aria-labelledby="access-h">
      <div className="wrapx">
        <span className="label">Linux and Windows</span>
        <h2 id="access-h">Build the next one in pyros.</h2>
        {release.live ? (
          <div className="row">
            <a className="pill" href={primary.file}>Download for {primary.label} <Arrow /></a>
            <a className="textlink" href="/docs">Other downloads and the docs</a>
          </div>
        ) : (
          <>
            <p>We're letting people in a few at a time. Leave your email and we'll send you the download.</p>
            <form onSubmit={submit}>
              <input type="email" required placeholder="you@company.com" aria-label="Email" />
              <button className="pill" type="submit">Get early access <Arrow /></button>
            </form>
            <p className="msg" role="status">{msg}</p>
          </>
        )}
      </div>
    </section>
  );
}

export function Home() {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState("solid");

  useEffect(() => {
    const t = new Tour(ref.current!, STEPS.map((s) => s.focus));
    const v = ref.current!.querySelector("video");
    if (v && matchMedia("(prefers-reduced-motion: reduce)").matches) v.pause();
    return () => t.destroy();
  }, []);

  return (
    <div className="home" ref={ref}>
      <header className="hd">
        <a className="brand" href="/"><Mark /> pyros</a>
        <nav className="links" aria-label="Main">
          <a href="#tour">How it works</a>
          <a href="#inside">The parts</a>
          <a href="#models">Models</a>
          <a href="/docs">Docs</a>
        </nav>
        <button className="pill" onClick={goAccess}>{release.live ? "Download" : "Get early access"} <Arrow /></button>
      </header>

      <section className="hhero" aria-labelledby="hero-h">
        <div className="wrapx htext">
          <span className="label">The IDE for building robots</span>
          <h1 id="hero-h">Physical AI needs{" "}<br />physical engineering.</h1>
          <p>
            pyros checks every joint against real parts, draws the CAD, writes the URDF and the bill of materials, and runs it
            in simulation. Bring Claude, Codex or any model: it reasons, pyros does the physics.
          </p>
          <div className="row">
            <button className="pill" onClick={goAccess}>{release.live ? "Download" : "Get early access"} <Arrow /></button>
            <a className="textlink" href="#tour">See it work</a>
          </div>
        </div>
        <figure className="hwin">
          <video src="/shots/orbit.mp4" poster="/shots/orbit-poster.webp" autoPlay muted loop playsInline
            aria-label="pyros with a six-axis arm open: the URDF, the arm in 3D, every joint's torque against its rating, and the agent." />
        </figure>
        <p className="wrapx hcap">A six-axis arm pyros designed, carrying 14 kg. Every picture on this page is the IDE itself.</p>
      </section>

      <section className="tour" id="tour" aria-label="How it works" style={{ height: `${(STEPS.length + 1) * 100}vh` }}>
        <div className="tstick">
          <div className="tcopy">
            <div className="tdots" aria-hidden="true">{STEPS.map((s) => <i key={s.img} />)}</div>
            {STEPS.map((s, k) => (
              <div className={`tstep${k === 0 ? " on" : ""}`} key={s.img}>
                <span className="num">{String(k + 1).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")}</span>
                <h2>{s.head}</h2>
                <p>{s.text}</p>
              </div>
            ))}
            <div className="tprog" aria-hidden="true"><i /></div>
          </div>
          <div className="tframe">
            {STEPS.map((s, k) => (
              <img className="tshot" key={s.img} src={s.img} alt={s.alt} loading={k < 2 ? "eager" : "lazy"} decoding="async"
                style={{ visibility: k === 0 ? "visible" : "hidden" }} />
            ))}
          </div>
        </div>
        {/* phones: the same steps, one under the other */}
        <ol className="mtour">
          {STEPS.map((s, k) => (
            <li key={s.img}>
              <div className="mframe"><img src={s.img} alt={s.alt} loading="lazy" decoding="async" style={{ transform: camCss(camFor(s.focus)) }} /></div>
              <span className="num">{String(k + 1).padStart(2, "0")}</span>
              <h2>{s.head}</h2>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="inside" id="inside" aria-labelledby="inside-h">
        <div className="wrapx igrid">
          <div className="icopy">
            <span className="label">The parts</span>
            <h2 id="inside-h">Parts you can make, and parts you can buy.</h2>
            <p>
              Each part is real CAD: cast and machined housings, screws on the actuator makers' bolt circles, a STEP and an
              STL for every one. Open the arm up to see how it goes together.
            </p>
            <div className="seg" role="tablist" aria-label="View">
              {VIEWS.map((v) => (
                <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? "on" : ""} onClick={() => setView(v.id)}>{v.label}</button>
              ))}
            </div>
          </div>
          <div className="iview">
            {VIEWS.map((v) => (
              <img key={v.id} src={v.img} alt={`The arm in pyros's 3D view, ${v.label.toLowerCase()}.`} loading="lazy" className={view === v.id ? "on" : ""} />
            ))}
          </div>
        </div>
        <div className="wrapx bom">
          <div className="bcol">
            <span className="label">Buy</span>
            <table>
              <tbody>
                {BUY.map(([q, part, where, kg]) => (
                  <tr key={part}><td className="num">{q}×</td><td>{part}<span>{where}</span></td><td className="num r">{kg}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bcol">
            <span className="label">Make</span>
            <table>
              <tbody>
                {MAKE.map(([part, how, note]) => (
                  <tr key={part}><td>{part}<span>{note}</span></td><td className="r dim">{how}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="bnote">From the arm's bill of materials, as pyros wrote it, with a link to each maker's datasheet.</p>
        </div>
      </section>

      <section className="hmodels" id="models" aria-labelledby="models-h">
        <div className="wrapx">
          <span className="label">Models</span>
          <h2 id="models-h">The model reasons. pyros answers.</h2>
          <p>
            Torques, parts, strength checks and simulations come from the pyros engine, not from a model's memory, so they
            don't change with the model you pick. Every file it touches arrives as a diff you can revert.
          </p>
          <ul className="mlist">
            {MODELS.map(([m, how]) => <li key={m}><b>{m}</b><span>{how}</span></li>)}
          </ul>
        </div>
      </section>

      <Access />

      <footer className="ft">
        <div className="wrapx">
          <span className="brand"><Mark size={18} /> pyros</span>
          <nav aria-label="Footer"><a href="/docs">Docs</a><a href="#tour">How it works</a><a href="#access">Early access</a></nav>
          <span className="dim">© {new Date().getFullYear()} pyros</span>
        </div>
      </footer>
    </div>
  );
}
