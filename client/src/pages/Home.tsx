import { useEffect } from "react";
import { Header, Footer } from "@/components";
import { Clip } from "@/home/Clip";
import { Film } from "@/home/Film";
import { Get } from "@/home/Get";
import { glide, scene } from "@/home/glide";
import { Scrub } from "@/home/Scrub";

const ROBOTS = ["Spot", "FR3", "Go2", "UR5e", "Crazyflie 2"];
const TURN = 18; // frames per robot
/** Writes the name of the robot that's on screen. */
const nameRobot = (el: HTMLElement, i: number) => { el.querySelector(".name")!.textContent = ROBOTS[Math.floor(i / TURN)]; };

const CODE = { wide: [1600, 1000], tall: [900, 1204] } as { wide: [number, number]; tall: [number, number] };
const VIEW = { wide: [1600, 1000], tall: [900, 857] } as { wide: [number, number]; tall: [number, number] };

const WORKS_WITH = [
  ["AI", "Claude Code, Codex, Gemini, Groq, OpenRouter, Ollama"],
  ["Robot files", "URDF, xacro"],
  ["Simulation", "MuJoCo, Gazebo"],
  ["Real robots", "ROS 2"],
  ["Your computer", "Windows, Ubuntu"],
];

/** A section of words that's worth stopping at too. */
const words = (el: HTMLElement | null) => scene(el);

export function Home() {
  useEffect(glide, []);
  return (
    <div className="home">
      <Header over />
      <main>
        <Film />

        <section className="say wrap after-film" ref={words}>
          <h2>The same robot, open in pyros.</h2>
          <p>pyros reads the robot's own file, draws it, and works out the load on every joint. Orange can't hold it. Amber is close.</p>
        </section>

        <section className="ways" aria-label="Three ways to build a robot">
          <article>
            <div className="stage">
              <h2 className="giant">Write it.</h2>
              <Scrub name="type" frames={68} screens={1.5} from={-0.25} to={1.35} window={CODE} />
            </div>
            <p className="under wrap">That was a suction cup, typed onto the arm. Every change shows up on the robot and is checked as you go.</p>
          </article>
          <article>
            <div className="stage">
              <h2 className="giant">Describe it.</h2>
              <Clip name="ask" label="The AI finds two weak motors, replaces them in the file and checks the robot again" />
            </div>
            <p className="under wrap">Say what you need in plain words. The AI changes the file, and pyros does the maths. Use Claude, ChatGPT, Gemini, or a model on your own computer.
              <small>A real run that took 64 seconds, sped up.</small></p>
          </article>
          <article>
            <div className="stage">
              <h2 className="giant">Bring it.</h2>
              <Scrub name="turn" secs={2.6} frames={ROBOTS.length * TURN} screens={2.2} from={-0.2} to={2.15} window={VIEW} onframe={nameRobot}>
                <span className="name" aria-hidden="true" />
              </Scrub>
            </div>
            <p className="under wrap">Open the folder your robot is in: a dog, an arm, a hand, a drone. If it has a URDF or xacro file, it opens, whoever made it.</p>
          </article>
        </section>

        <section aria-label="Look inside the robot">
          <Scrub name="apart" secs={2.4} frames={68} screens={2.3} from={-0.35} to={2.4} keep={0.4}>
            <div className="shade left" />
            <div className="line" data-beat="-0.35 0.05 0.75 1.05"><h2>Take it apart.</h2></div>
            <div className="line" data-beat="1.1 1.4 2.4 2.9"><h2>32 joints. pyros checks every one.</h2></div>
          </Scrub>
          <div className="split inside">
            <div className="wrap">
              <Clip name="inside" label="In the app, the humanoid's parts move apart and it turns around" />
              <div className="text">
                <h2>No screwdriver.</h2>
                <p>Press Explode and the parts move away from each other. Look through the covers, or cut the robot down the middle.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="sim" aria-label="Simulate the robot">
          <Scrub name="fall" secs={2.4} frames={66} screens={2} from={0.05} to={1.95} keep={0.2} low={0.7}>
            <div className="shade top" />
            <div className="line high" data-beat="-0.4 0 0.35 0.65"><h2>35 kg at arm's length.</h2></div>
            <div className="line high" data-beat="1.2 1.5 2.1 2.6"><h2>Better here than on your floor.</h2></div>
          </Scrub>
          <div className="show">
            <div className="say wrap">
              <h2>Press Sim and find out.</h2>
              <p>The shoulder motors hit their limit and the case comes down. You see it before you've bought a single part.</p>
            </div>
            <Clip name="sim" label="In the simulation the humanoid's arms give way under a 35 kg case" />
            <p className="fine-print wrap">Physics by MuJoCo, inside the app. The falling case above was worked out with it too.</p>
          </div>
        </section>

        <section className="split fix">
          <div className="wrap">
            <div className="text">
              <h2>Then pick a motor that holds.</h2>
              <p>pyros lists real motors by maker and part number, and how much each one has to spare. Choose one, and the joint is checked again.</p>
              <small>A UR5e model holding 11 kg, more than it's built for.</small>
            </div>
            <Clip name="fix" label="Two motors are swapped and the arm goes from orange to fine" />
          </div>
        </section>

        <section className="show">
          <div className="say wrap">
            <h2>Then watch the real one move.</h2>
            <p>Connect to a robot that runs ROS 2. The picture follows it, and you can plot any number it sends.</p>
          </div>
          <Clip name="live" label="The app follows a waving humanoid and plots three of its joints" />
          <p className="fine-print wrap">Filmed with a ROS 2 test program sending the joint positions, not a physical Apollo.</p>
        </section>

        <section className="with wrap" aria-labelledby="with-h" ref={words}>
          <h2 id="with-h">Works with what you use.</h2>
          <dl>
            {WORKS_WITH.map(([what, names]) => <div key={what}><dt>{what}</dt><dd>{names}</dd></div>)}
          </dl>
        </section>

        <section className="end" id="get" aria-labelledby="get-h">
          <Scrub name="wake" frames={63} screens={1.9} from={-0.45} to={1.85} keep={0.55} low={0.7} clear={0.32}>
            <div className="shade top" />
            <div className="line high" data-beat="0.35 0.8 9 10">
              <h2 id="get-h">Build it your own&nbsp;way.</h2>
              <div className="row">
                <p>pyros is free, for Windows 10 and 11 and Ubuntu 22.04 or newer.</p>
                <Get />
              </div>
            </div>
          </Scrub>
        </section>
        <p className="credit wrap">
          The robots are open models from <a href="https://github.com/google-deepmind/mujoco_menagerie">MuJoCo Menagerie</a>: Apollo by Apptronik, Spot by
          Boston Dynamics, Go2 by Unitree, FR3 by Franka Robotics, UR5e by Universal Robots and Crazyflie 2 by Bitcraze. None of these companies is connected with pyros.
        </p>
      </main>
      <Footer />
    </div>
  );
}
