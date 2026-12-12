import { useEffect, useRef } from "react";
import "@/configurator/configurator.css";
import { Director, type Shot } from "@/configurator/director";
import { loadRobots } from "@/configurator/data";
import type { Shots } from "@/configurator/director";
import { Mark } from "@/components/layout/Mark";
import { release } from "@/release";
import { detectOS } from "@/lib/os";

const STEPS = ["Payload", "Knee", "Inside", "Build"];

// The IDE. fx, fy: where the close-up looks.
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

function Header() {
  return (
    <header className="hd" data-el="hd">
      <a className="brand" href="/"><Mark /> pyros</a>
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
    void Promise.all([loadRobots(), fetch("/robot/shots.json").then((r) => r.json() as Promise<Shots>)]).then(([data, meta]) => {
      if (dead || !ref.current) return;
      d = new Director(ref.current, data, meta, SHOTS, { live: release.live, primary: { label: primary.label, file: primary.file } });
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
      {/* the stage stays put; the sections scroll over it */}
      <div className="fixed" aria-hidden="true">
        <div className="plate" data-el="plate">
          <img className="ph" data-el="heroBack" alt="" style={{ visibility: "hidden" }} />
          <img className="ph" data-el="heroFront" alt="" />
        </div>
        <div className="closeplate" data-el="closeplate">
          <img className="ph" data-el="kneeImg" alt="" />
        </div>
        <div className="disc" data-el="disc"><img data-el="discImg" alt="" /></div>
        <div className="dip" data-el="dip" />
        <div className="veil" data-el="veil" />
        <div className="inside" data-el="inside">
          <div className="frame" data-el="frame">
            {SHOTS.map((s, i) => (
              <div className="shot" key={s.img} style={{ visibility: i === 0 ? "visible" : "hidden" }}>
                <img src={s.img} alt="" />
              </div>
            ))}
          </div>
          <div className="shade" />
        </div>
      </div>
      <div className="cursor" data-el="cursor" aria-hidden="true"><Arrow /></div>
      <Header />
      <button className="nextbtn" data-el="next"><span data-el="nextlabel">Next: the knee</span> <Arrow /></button>

      <section className="s1" data-el="s1" aria-label="ANYmal B, and what it carries">
        <div className="hero" data-el="hero">
          <span className="label">ANYmal B · checked by pyros</span>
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
        <div className="tickwrap" data-el="tickwrap">
          <span className="label">What it carries</span>
          <div className="ticker" data-el="ticker" />
        </div>
        <div className="scrollcue" data-el="cue"><span className="label">Scroll</span><i /></div>
      </section>

      <section className="s2" data-el="s2" aria-label="The knee">
        <div className="pin">
          <div className="knee" data-el="knee">
            <span className="label">The knee</span>
            <h2>Choose its drive</h2>
            <p>The knee works hardest. pyros stands the robot in MuJoCo with the load on its back, measures the knee, and checks each part against its maker&apos;s rating.</p>
            <div className="opts" data-el="opts" />
          </div>
        </div>
      </section>

      <section className="s3" data-el="s3" aria-label="Inside pyros">
        <div className="pin">
          <div className="incopy">
            <span className="label">Inside pyros</span>
            <h2 data-el="inhead">{SHOTS[0].head}</h2>
            <p data-el="intext">{SHOTS[0].text}</p>
          </div>
          <div className="feats" data-el="feats">
            {SHOTS.map((s, i) => (
              <button className={`feat${i === 0 ? " on" : ""}`} key={s.img} data-i={i}>
                <span className="num">{String(i + 1).padStart(2, "0")}</span><span className="ft">{s.title}</span><i />
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="s4" data-el="s4" aria-label="Your robot">
        <div className="build">
          <div className="top">
            <div className="sum" data-el="sum" />
            <div className="finish"><img data-el="finimg" alt="ANYmal B as you configured it" /></div>
          </div>
          <div className="cards" data-el="cards" />
          <div className="specs" data-el="specs" />
        </div>
      </section>
    </div>
  );
}
