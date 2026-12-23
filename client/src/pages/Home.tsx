import { Header, Footer } from "@/components";
import { Apart } from "@/home/Apart";
import { Clip } from "@/home/Clip";
import { Film } from "@/home/Film";
import { Get } from "@/home/Get";

export function Home() {
  return (
    <div className="home">
      <Header over />
      <main>
        <Film />

        <section className="sim" aria-labelledby="sim-h">
          <div className="say">
            <h2 id="sim-h">Then make it lift.</h2>
            <p>Press Sim and the same arm runs in MuJoCo, with the weight on its flange. Drag a joint and watch the torque it takes, live, against the motor's limit.</p>
          </div>
          <Clip name="sim" w={1620} h={1268} label="The arm in a MuJoCo simulation inside pyros, lifting and turning a 10 kg payload while a chart traces its torque." />
        </section>

        {/* Quoted from a recorded run of the agent on this arm. */}
        <section className="ask wrap" aria-labelledby="ask-h">
          <h2 id="ask-h">It tells you when your idea won't work.</h2>
          <p className="lead">We asked the agent in pyros to make this arm carry 14 kg, gripper included.</p>
          <blockquote>
            <p>“Even with stronger wrists, the gripper would still be overloaded. And a full redesign at 14 kg and this reach doesn't close at the shoulder.”</p>
          </blockquote>
          <div className="ways">
            <p>Then it gave three ways that would work.</p>
            <ol>
              <li>Lower the payload and keep the 0.85 m reach.</li>
              <li>Keep 14 kg and shorten the reach.</li>
              <li>Keep the current arm and limit how long it holds 14 kg.</li>
            </ol>
          </div>
          <p className="after">The AI does the thinking. Every torque, part and strength figure comes from the pyros engine, whichever model you use.</p>
        </section>

        <Apart />

        <section className="with wrap" aria-label="What it works with">
          <p>
            Open your own <b>URDF</b> or <b>xacro</b>. Simulate in <b>MuJoCo</b> or <b>Gazebo</b>. Build, launch and watch <b>ROS 2</b>.
            Think with <b>Claude</b>, <b>Codex</b>, <b>Gemini</b>, or a model on <b>your own machine</b>.
          </p>
        </section>

        <section className="close" id="get" aria-labelledby="get-h">
          <picture>
            <source media="(max-aspect-ratio: 4/5)" srcSet="/film/tc.webp" width={900} height={1800} />
            <img src="/film/wc.webp" width={1920} height={1200} loading="lazy" alt="The arm holding a 10 kg stack of steel discs above its elbow, every joint's ring lit green." />
          </picture>
          <div className="beat">
            <h2 id="get-h">Physical AI needs physical engineering.</h2>
            <p>pyros is free, for Windows 10 and 11 and Ubuntu 22.04 or newer.</p>
            <Get />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
