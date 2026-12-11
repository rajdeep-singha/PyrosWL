import { useEffect, useRef } from "react";
import "@/configurator/configurator.css";
import { Director, type Shot } from "@/configurator/director";
import { loadArms } from "@/configurator/data";
import { Mark } from "@/components/layout/Mark";
import { release } from "@/release";
import { detectOS } from "@/lib/os";

const TABS = ["Payload", "Actuators", "Inside", "Build"];

// The IDE, as it looks with an arm open. fx, fy: the close-up's focus.
const SHOTS: Shot[] = [
  { img: "/assets/shots/physics.jpg", title: "Torque budget", sub: "Every joint, 400 poses", fx: 0.5, fy: 0.8,
    head: "Every joint against its rating", text: "Peak torque over the whole range of motion, with gravity, inertia and your payload, next to what the part is rated for." },
  { img: "/assets/shots/inspector.jpg", title: "Inspector", sub: "Parts that fit, by margin", fx: 0.88, fy: 0.62,
    head: "The parts that would hold it", text: "Click a joint: its torque split into terms, and the actuators from makers' datasheets that fit, ranked by margin. One click swaps one in." },
  { img: "/assets/shots/agent.jpg", title: "Agent", sub: "Any model, engine-checked", fx: 0.85, fy: 0.45,
    head: "Your model, checked by the engine", text: "Claude, GPT, Gemini or a model on your machine. It reasons; pyros supplies every number, and every file it changes comes with a diff." },
  { img: "/assets/shots/make.jpg", title: "Make it", sub: "STEP, STL and BOM", fx: 0.45, fy: 0.45,
    head: "Every part, ready to make", text: "STEP and STL for each made part, with the makers' bolt circles, and a bill of materials you can order from." },
  { img: "/assets/shots/run.jpg", title: "Run it", sub: "Gazebo, MuJoCo, ROS 2", fx: 0.5, fy: 0.78,
    head: "Then run it", text: "Build with colcon, launch, simulate in Gazebo or MuJoCo, and watch the running robot's topics, TF and logs." },
];

const Arrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12h16M14 6l6 6-6 6" />
  </svg>
);

function Header({ light }: { light?: boolean }) {
  return (
    <header className={`hd${light ? " light" : ""}`}>
      <a className="brand" href="/"><Mark light={light} /> pyros</a>
      <nav className="tabs" aria-label="Steps">
        <span className="pill" />
        {TABS.map((t, i) => <button key={t} className="tab" data-i={i}>{t}</button>)}
      </nav>
      <div className="stat" data-stat><b className="num" /><span /></div>
      {light ? (
        <a className="next" href="#cfg-email" data-cta>
          {release.live ? "Download" : "Get early access"} <Arrow />
        </a>
      ) : (
        <button className="next" data-next>Next step <Arrow /></button>
      )}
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
        say(error ? "You're already on the list." : "You're on the list. We'll email you the download.");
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
          <div className="layer front" data-el="front" style={{ background: "#0a0c11" }}><canvas data-el="gl" /></div>
          <div className="glow" />
          <div className="dip" data-el="dip" />
          <div className="halo" data-el="halo" />
          <div className="layer" data-el="stagehit" style={{ zIndex: 3 }} />
        </div>
        <Header />
        <div className="title" data-el="title" />
        <div className="budget" data-el="budget" />
        <div className="ticker" data-el="ticker"><div className="track" data-el="track" /></div>
        <div className="arrow" data-el="arrow"><Arrow /></div>
        <div className="ecards" data-el="ecards" />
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
        <div className="caption" data-el="caption" />
        <div className="mcards" data-el="mcards">
          {SHOTS.map((s, i) => (
            <button className={`mc${i === 0 ? " on" : ""}`} key={s.img} data-i={i}>
              <span className="t"><em className="num">{String(i + 1).padStart(2, "0")}</em>{s.title}<span>{s.sub}</span></span>
              <span className="sw" style={{ backgroundImage: `url(${s.img})`, backgroundSize: "320%", backgroundPosition: `${s.fx * 100}% ${s.fy * 100}%` }} />
            </button>
          ))}
        </div>
      </section>
      <section className="lightp" data-el="lightp" aria-label="Your arm">
        <Header light />
        <div className="sum" data-el="sum" />
        <div className="still" data-el="still"><img data-el="stillimg" alt="The arm you configured, three-quarter view" /></div>
        <div className="specs" data-el="specs" />
      </section>
    </div>
  );
}
