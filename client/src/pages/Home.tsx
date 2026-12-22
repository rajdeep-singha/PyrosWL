import { useState } from "react";
import { Header, Footer } from "@/components";
import { Clip } from "@/home/Clip";
import { Get } from "@/home/Get";
import { Load } from "@/home/Load";

const VIEWS = [
  { id: "solid", label: "Solid" },
  { id: "explode", label: "Exploded" },
  { id: "xray", label: "X-ray" },
];

// From the bill of materials pyros wrote for the 14 kg version of the arm.
const BUY = [
  ["Harmonic Drive SHA40A-101-SG", "shoulder lift", "1 × 10.7 kg"],
  ["Harmonic Drive SHA32A-101-SG", "elbow", "1 × 5.9 kg"],
  ["Harmonic Drive SHA25A-101-SG", "wrist 1 and wrist 2", "2 × 2.95 kg"],
  ["Harmonic Drive SHA20A-51-SG", "shoulder pan and wrist 3", "2 × 2 kg"],
];
const MAKE = [
  ["Base housing", "12× M3 on Ø84 mm to the first joint", "CNC turned"],
  ["Shoulder", "16× M3 on Ø62 mm, 12× M6 on Ø158 mm", "5-axis machined"],
  ["Upper arm", "Ø63 mm tube, bonded and pinned", "machined ends"],
  ["Tool flange", "ISO 9409-1-50-4-M6", "CNC machined"],
];

const WITH = [
  ["Your robot's files", "URDF and xacro, checked as you type and drawn in 3D beside the code."],
  ["Your AI", "Claude Code, Codex, an OpenRouter, Gemini or Groq key, or a model on your own machine with Ollama."],
  ["Your simulator", "MuJoCo comes with it. Gazebo opens from the same button if you have it."],
  ["ROS 2", "Build, launch and watch a running robot: topics, frames, plots and logs."],
];

const Bom = ({ title, rows }: { title: string; rows: string[][] }) => (
  <div>
    <h3>{title}</h3>
    <ul>{rows.map(([part, note, right]) => <li key={part}><b>{part}</b><span className="num">{right}</span><span>{note}</span></li>)}</ul>
  </div>
);

export function Home() {
  const [view, setView] = useState("explode");
  return (
    <>
      <Header />
      <main>
        <section className="hero" aria-labelledby="hero-h">
          <div className="wrap hero-text">
            <h1 id="hero-h">See which joint fails before you build it.</h1>
            <div>
              <p>
                pyros is a code editor for robots. Open your robot's file and it works out the load on every joint, checks it
                against the real motor, and offers stronger ones that fit.
              </p>
              <Get />
            </div>
          </div>
          <figure className="stage">
            <div className="wrap">
              <div className="app">
                <Clip className="desk" name="fix" w={2400} h={1500}
                  label="pyros with a six-axis arm open. The elbow is at 113% of its motor's rating, in red. One click fits a stronger motor and it drops to 58%." />
                <Clip className="phone" name="fix-phone" w={960} h={1222}
                  label="The arm in pyros. The elbow's load bar goes from red, 113%, to green, 58%, when a stronger motor is fitted." />
              </div>
              <figcaption>At 10 kg, the elbow needs 113% of what its motor can hold. One click fits a stronger motor, and it drops to 58%.</figcaption>
            </div>
          </figure>
        </section>

        <section className="sec wrap" id="load" aria-labelledby="load-h"><Load /></section>

        <section className="sec wrap two flip" aria-labelledby="sim-h">
          <div className="say">
            <h2 id="sim-h">Then make it lift.</h2>
            <p>
              Press Sim and the arm runs in MuJoCo, right in the 3D view, with the payload on its flange. Drag a joint and
              watch the torque it takes, live, against the motor's limit.
            </p>
          </div>
          <div className="show app">
            <Clip name="sim" w={1620} h={1268} label="The arm in a MuJoCo simulation inside pyros, lifting and turning a 10 kg payload while a chart traces its torque." />
          </div>
        </section>

        <section className="sec wrap two" aria-labelledby="ask-h">
          <div className="say">
            <h2 id="ask-h">Ask for a change. Get a straight answer.</h2>
            <p>
              Here the agent was asked to make an arm carry 14 kg. A quick part swap wouldn't have worked, so it said so and
              gave three ways that would.
            </p>
            <p>The model does the thinking. Every torque, part and strength figure comes from the pyros engine, whichever model you use.</p>
          </div>
          <div className="show plane">
            <div className="app answer">
              <img src="/media/agent.webp" width={600} height={1010} loading="lazy"
                alt="The agent's answer in pyros: lower the payload, shorten the reach, or limit how long the arm holds 14 kg. Below it: checked by the pyros engine." />
            </div>
          </div>
        </section>

        <section className="sec wrap" aria-labelledby="parts-h">
          <div className="two flip">
            <div className="say">
              <h2 id="parts-h">Parts you can buy, and parts you can make.</h2>
              <p>
                When pyros designs an arm, the motors are real ones with a datasheet. The rest is CAD you can send to a machine
                shop, with a STEP and an STL for every part.
              </p>
              <div className="seg" role="group" aria-label="View">
                {VIEWS.map((v) => (
                  <button key={v.id} type="button" aria-pressed={view === v.id} className={view === v.id ? "on" : ""} onClick={() => setView(v.id)}>{v.label}</button>
                ))}
              </div>
            </div>
            <div className="show app views">
              {VIEWS.map((v) => (
                <img key={v.id} src={`/shots/view-${v.id}.webp`} alt={`The arm in pyros's 3D view, ${v.label.toLowerCase()}.`} aria-hidden={view !== v.id}
                  loading="lazy" className={view === v.id ? "on" : ""} />
              ))}
            </div>
          </div>
          <div className="bom"><Bom title="To buy" rows={BUY} /><Bom title="To make" rows={MAKE} /></div>
        </section>

        <section className="sec wrap" aria-labelledby="with-h">
          <h2 id="with-h">It works with what you have.</h2>
          <div className="with">{WITH.map(([t, d]) => <div key={t}><h3>{t}</h3><p>{d}</p></div>)}</div>
        </section>

        <section className="close" id="get" aria-labelledby="get-h">
          <div className="wrap hero-text">
            <h2 id="get-h">Physical AI needs physical engineering.</h2>
            <div>
              <p>pyros is free, for Windows 10 and 11 and Ubuntu 22.04 or newer.</p>
              <Get light />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
