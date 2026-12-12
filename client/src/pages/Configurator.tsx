import { useEffect, useRef } from "react";
import "@/configurator/configurator.css";
import { Director, type Shot } from "@/configurator/director";
import { loadArms } from "@/configurator/data";
import { Mark } from "@/components/layout/Mark";
import { release } from "@/release";
import { detectOS } from "@/lib/os";

const STEPS = ["Payload", "Actuators", "Inside", "Build"];

// The IDE, as it looks with an arm open. fx, fy: where the close-up looks.
const SHOTS: Shot[] = [
  { img: "/assets/shots/physics.jpg", title: "Torque budget", fx: 0.62, fy: 0.8,
    head: "Every joint, against its rating",
    text: "Peak torque over the whole range of motion, with gravity, inertia and the payload, next to what the motor is rated for." },
  { img: "/assets/shots/inspector.jpg", title: "Inspector", fx: 0.88, fy: 0.62,
    head: "The parts that would hold it",
    text: "Click a joint to see its torque split into terms, and the actuators from makers' datasheets that fit, ranked by margin." },
  { img: "/assets/shots/agent.jpg", title: "Agent", fx: 0.85, fy: 0.45,
    head: "Bring your own model",
    text: "Claude, GPT, Gemini, or one running on your machine. The model reasons; every number comes from pyros, and every change arrives as a diff." },
  { img: "/assets/shots/make.jpg", title: "Make it", fx: 0.6, fy: 0.45,
    head: "Parts you can make",
    text: "STEP and STL for every machined part, drilled to the makers' bolt circles, and a bill of materials you can order from." },
  { img: "/assets/shots/run.jpg", title: "Run it", fx: 0.62, fy: 0.78,
    head: "Then run it",
    text: "Build with colcon, launch it, simulate in Gazebo or MuJoCo, and watch the running robot's topics, transforms and logs." },
];

const Arrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12h16M14 6l6 6-6 6" />
  </svg>
);

function Header({ light }: { light?: boolean }) {
  return (
    <header className={`hd${light ? " light" : ""}`}>
      <a className="brand" href="/"><Mark light={light} /> pyros</a>
      <nav className="steps" aria-label="Steps">
        {STEPS.map((t, i) => (
          <button key={t} className="step" data-i={i}><span className="num">{String(i + 1).padStart(2, "0")}</span>{t}</button>
        ))}
        <span className="bar" />
      </nav>
      <div className="right">
        <a className="plain" href="/docs">Docs</a>
        <button className="pill" data-cta>{release.live ? "Download" : "Get early access"} <Arrow /></button>
      </div>
    </header>
  );
}

export function Configurator() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let d: Director | null = null;
    let dead = false;
    const os = detectOS();
    const primary = os === "windows" ? release.windows[0] : release.linux[0];
    void loadArms().then((arms) => {
      if (dead || !ref.current) return;
      d = new Director(ref.current, arms, SHOTS, { live: release.live, primary: { label: primary.label, file: primary.file } });
      void d.start();
    });
    const root = ref.current!;
    const onSignup = async (e: Event) => {
      const form = (e as CustomEvent<HTMLFormElement>).detail;
      const input = form.querySelector("input")!;
      const msg = root.querySelector<HTMLElement>("[data-el=msg]");
      const say = (t: string) => { if (msg) msg.textContent = t; };
      say("Sending…");
      try {
        const { supabase } = await import("@/lib/supabase");
        const { error } = await supabase.from("waitlist").insert([{ email: input.value }]);
        if (error && error.code !== "23505") throw error;
        say(error ? "You're already on the list." : "Thanks. We'll email you when your download is ready.");
        input.value = "";
      } catch {
        say("That didn't go through. Try again in a moment.");
      }
    };
    root.addEventListener("signup", onSignup);
    return () => { dead = true; d?.destroy(); root.removeEventListener("signup", onSignup); };
  }, []);

  return (
    <div className="cfg" ref={ref}>
      <section aria-label="Configure an arm">
        <div className="stage" data-el="stagewrap">
          <div className="layer back" data-el="back"><canvas data-el="snap" /></div>
          <div className="layer front" data-el="front"><canvas data-el="gl" /></div>
          <div className="dip" data-el="dip" />
          <div className="layer" data-el="stagehit" style={{ zIndex: 3 }} />
        </div>
        <Header />

        <div className="hero" data-el="hero">
          <h1>Physical AI needs<br />physical engineering.</h1>
          <p>
            pyros is an IDE for building robots. It sizes every motor against real parts, draws the CAD, writes the
            URDF and the parts list, and runs it all in simulation. Use it with Claude, or any model you like.
          </p>
          <div className="row">
            <button className="pill" data-cta>{release.live ? "Download" : "Get early access"} <Arrow /></button>
            <a className="textlink" href="/docs">Read the docs</a>
          </div>
        </div>

        <div className="ticker" data-el="ticker">
          <span className="label" data-el="ticklabel">Payload at 0.8 m reach</span>
          <div className="track" data-el="track" />
        </div>

        <div className="veil" data-el="veil" />
        <div className="elbow" data-el="elbow">
          <span className="label">The elbow</span>
          <h2>Choose its actuator</h2>
          <p>pyros loads each one through 400 poses with the payload moving, and checks it against the maker's rating.</p>
          <div className="opts" data-el="opts" />
        </div>

        <div className="arrow" data-el="arrow"><Arrow /></div>

        <div className="inside" data-el="inside">
          <div className="frame" data-el="frame">
            {SHOTS.map((s, i) => (
              <div className="shot" key={s.img} style={{ visibility: i === 0 ? "visible" : "hidden" }}>
                <img src={s.img} alt={`pyros: ${s.title}`} />
              </div>
            ))}
          </div>
          <div className="shade" />
        </div>
        <div className="incopy" data-el="incopy">
          <span className="label">Inside pyros</span>
          <h2 data-el="inhead" />
          <p data-el="intext" />
          <div className="dashes" data-el="dashes">{SHOTS.map((s) => <i key={s.img} />)}</div>
          <div className="feats" data-el="feats">
            {SHOTS.map((s, i) => (
              <button className="feat" key={s.img} data-i={i}><span className="num">{String(i + 1).padStart(2, "0")}</span>{s.title}</button>
            ))}
          </div>
        </div>

        <button className="ghostbtn next" data-next><span data-el="nextlabel">Next: Actuators</span> <Arrow /></button>
      </section>

      <section className="lightp" data-el="lightp" aria-label="Your arm">
        <Header light />
        <div className="sum" data-el="sum" />
        <div className="still" data-el="still"><img data-el="stillimg" alt="The arm you configured" /></div>
        <div className="specs" data-el="specs" />
      </section>
    </div>
  );
}
