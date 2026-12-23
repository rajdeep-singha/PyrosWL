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

/** What pyros speaks: the layer, the standards, and what it does with them. */
const STACK = [
  ["Robot description", "URDF, xacro", "Macros, includes and arguments are expanded before analysis, and each finding maps back to the source line that produced it."],
  ["Middleware", "ROS 2", "An rclpy bridge on your own installation reads /joint_states, /tf and /rosout, and echoes or plots any other topic on request."],
  ["Control and planning", "ros2_control, MoveIt\u00a02, Nav2", "Controller files, joint limits and launch files are checked against the robot they drive. Nav2 parameters are generated per platform."],
  ["Physics", "MuJoCo, Gazebo Harmonic", "MuJoCo is bundled and integrates implicitly at 500 Hz. Gazebo runs the same robot through ros_gz."],
  ["Agents", "Claude Code, Codex, Gemini, Ollama", "Or any OpenAI-compatible endpoint. The solvers are exposed as tools over the Model Context Protocol."],
  ["Platforms", "Windows, Ubuntu", "Windows 10 and 11 on x64. Ubuntu 22.04 and newer on x64 and arm64."],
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
          <p>pyros parses the URDF, builds the kinematic tree and solves the Newton–Euler equations for the worst-case torque at every joint. Orange exceeds its actuator's rating. Amber is within 15% of it.</p>
        </section>

        <section className="ways" aria-label="Three ways to build a robot">
          <article>
            <div className="stage">
              <h2 className="giant">Write it.</h2>
              <Scrub name="type" frames={68} screens={1.5} from={-0.25} to={1.35} window={CODE} />
            </div>
            <p className="under wrap">That was a suction cup, typed onto the arm as one link and one joint. The kinematic tree is parsed again on every keystroke, and joint torques are solved again on every save.</p>
          </article>
          <article>
            <div className="stage">
              <h2 className="giant">Describe it.</h2>
              <Clip name="ask" label="The AI finds two weak motors, replaces them in the file and checks the robot again" />
            </div>
            <p className="under wrap">State the requirement. The agent edits the URDF, and a deterministic rigid-body solver, not the language model, produces every number. Run it on Claude, GPT, Gemini or a local model.
              <small>A real run that took 64 seconds, sped up.</small></p>
          </article>
          <article>
            <div className="stage">
              <h2 className="giant">Bring it.</h2>
              <Scrub name="turn" secs={2.6} frames={ROBOTS.length * TURN} screens={2.2} from={-0.2} to={2.15} window={VIEW} onframe={nameRobot}>
                <span className="name" aria-hidden="true" />
              </Scrub>
            </div>
            <p className="under wrap">Open the workspace your robot lives in: quadruped, manipulator, hand or multirotor. pyros expands its xacro, resolves its package:// meshes and solves each kinematic chain from root to tip.</p>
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
              <Clip name="inside" label="In the IDE, the humanoid's links move apart and it turns around" />
              <div className="text">
                <h2>No screwdriver.</h2>
                <p>Explode separates the links along the kinematic tree. X-ray shows the drivetrain behind the covers, and a section plane cuts the assembly on any axis.</p>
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
              <h2>Then let physics decide.</h2>
              <p>MuJoCo integrates the full rigid-body dynamics with every actuator held to its rated effort. The shoulders saturate and the case comes down, before you've bought a single part.</p>
            </div>
            <Clip name="sim" label="In the simulation the humanoid's arms give way under a 35 kg case" />
            <p className="fine-print wrap">Simulated with MuJoCo, inside the IDE. The falling case above was computed with it too.</p>
          </div>
        </section>

        <section className="split fix">
          <div className="wrap">
            <div className="text">
              <h2>Then pick a motor that holds.</h2>
              <p>The Inspector sizes production actuators against the joint's peak and continuous torque, each traced to its datasheet. Choose one: pyros writes its rating into the URDF and solves the joint again.</p>
              <small>A UR5e model holding 11 kg. Its rated payload is 5 kg.</small>
            </div>
            <Clip name="fix" label="Two motors are swapped and the arm goes from orange to fine" />
          </div>
        </section>

        <section className="show">
          <div className="say wrap">
            <h2>Then watch the real one move.</h2>
            <p>pyros joins the ROS 2 graph and mirrors the hardware from /joint_states and /tf. Plot any numeric field of any topic, and see where the machine disagrees with its URDF.</p>
          </div>
          <Clip name="live" label="The IDE mirrors a waving humanoid and plots three of its joints" />
          <p className="fine-print wrap">Filmed with a ROS 2 test program sending the joint positions, not a physical Apollo.</p>
        </section>

        <section className="with wrap" aria-labelledby="with-h" ref={words}>
          <h2 id="with-h">Native to the robotics stack.</h2>
          <dl>
            {STACK.map(([layer, names, how]) => <div key={layer}><dt>{layer}</dt><dd>{names}</dd><dd className="how">{how}</dd></div>)}
          </dl>
          <a className="link" href="/docs/dynamics">Read the mathematics</a>
        </section>

        <section className="end" id="get" aria-labelledby="get-h">
          <Scrub name="wake" frames={63} screens={1.9} from={-0.45} to={1.85} keep={0.55} low={0.7} clear={0.32}>
            <div className="shade top" />
            <div className="line high" data-beat="0.35 0.8 9 10">
              <h2 id="get-h">Build it your own&nbsp;way.</h2>
              <div className="row">
                <p>The pyros IDE is free, for Windows 10 and 11 and Ubuntu 22.04 or newer.</p>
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
