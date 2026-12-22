import type { ReactNode } from "react";
import { Header, Footer, CodeBlock } from "@/components";

/**
 * Docs (/docs): the app first, then the command-line tools it's built on (from the pyros README and
 * docs/getting-started.md). The side list is generated from SECTIONS, so a section's id and title live in one place.
 */
const SECTIONS = {
  app: "The app",
  files: "Your own robot",
  models: "Choosing an AI",
  installation: "Command line",
  quickstart: "Quickstart",
  tools: "Engineering tools",
  editors: "In your editor",
  ci: "In CI",
  cli: "Commands",
  troubleshooting: "Troubleshooting",
};

// The deterministic engineering tools (README). Each cites a textbook.
const TOOLS = [
  { name: "compute_kinematics", cite: "Lynch & Park §5 · Yoshikawa 1985", desc: "Forward kinematics, the 6×n geometric Jacobian, manipulability w(q) and condition number κ(J) — singularities surfaced before the plan blows up." },
  { name: "compute_ik", cite: "Nakamura & Hanafusa 1986", desc: "Damped least-squares inverse kinematics with joint-limit projection; reports reachability, residual error and manipulability at the solution." },
  { name: "analyze_workspace", cite: "Monte-Carlo reachability", desc: "Samples joint space for max reach, reachable envelope/volume and a global dexterity measure. Reproducible for a fixed seed." },
  { name: "static_torques", cite: "gravity term g(q), validated vs m·g·L", desc: "Per-joint holding torque against gravity from link masses — the dominant static input to motor sizing." },
  { name: "compute_dynamics", cite: "recursive Newton–Euler · Craig §6 / Featherstone", desc: "The torque to move, not just hold: τ = M(q)q̈ + C(q,q̇)q̇ + g(q), split into gravity / inertial / Coriolis per joint." },
  { name: "size_actuator", cite: "real datasheet catalog", desc: "Motor × gearbox × ratio trade study across 10 motors and 3 gearbox families — peak (80% stall safety), RMS-thermal, torque-speed curve and mass budget." },
  { name: "select_controller", cite: "PID gain seeds from pole placement", desc: "Picks across PID, computed-torque, impedance, admittance, hybrid force/position, LQR, MPC, sliding-mode — with Kp/Ki/Kd starting numbers." },
  { name: "select_planner", cite: "10-dimension trade study", desc: "RRT family, PRM, A*, Hybrid-A*, CHOMP, STOMP, TrajOpt and more, scored for your task and cited to the source papers." },
  { name: "generate_ros2_control", cite: "zero drift", desc: "One URDF in, three files out that must agree: the <ros2_control> block, controllers.yaml, and a lifecycle launcher. Mock / Gazebo / real-hardware presets." },
  { name: "generate_bom", cite: "parts list from a URDF", desc: "Sizes an actuator for every joint, then emits a bill of materials: parts, total mass and a safety-aware build checklist." },
  { name: "power_budget", cite: "battery + bus sizing", desc: "From the sized actuators, recommends a battery (Wh/Ah), minimum discharge C-rating and fuse/bus rating for a target runtime." },
  { name: "explain_concept", cite: "33 cited topics", desc: "Curated textbook lookup — TL;DR, math, key insight, pitfalls and citation — across SE(3), FK/IK, control, planning, estimation, SLAM and more." },
];

function Section({ id, children }: { id: keyof typeof SECTIONS; children: ReactNode }) {
  return <section id={id}><h2>{SECTIONS[id]}</h2>{children}</section>;
}

export function DocsPage() {
  return (
    <>
      <Header here="docs" />
      <div className="wrap docs">
        <aside>
          <nav aria-label="Docs">{Object.entries(SECTIONS).map(([id, title]) => <a key={id} href={`#${id}`}>{title}</a>)}</nav>
        </aside>
        <main>
          <h1>Docs</h1>
          <p>
            pyros comes in two forms: an app for building robots, and the command-line tools underneath it. Both run on your
            own machine and use the same engine, so they give the same numbers.
          </p>

          <Section id="app">
            <p><a className="link" href="/download">Download the app</a> for Windows or Linux, then try it on the sample robot:</p>
            <ol className="steps">
              <li>On the home screen, choose <strong>Open the sample robot</strong>. pyros copies a six-joint arm into <code>pyros-samples</code> in your home folder.</li>
              <li>Look at <strong>Torque Budget</strong>, below the 3D view. The elbow's bar is red: it needs 121% of what its motor can give.</li>
              <li>Click the elbow's row. The <strong>Inspector</strong> on the right shows the numbers, and the actuators that fit.</li>
              <li>Press <strong>use</strong> on one. pyros writes the new rating into the file, and the elbow turns green at 64%.</li>
              <li>Press <strong>Sim</strong> at the top and choose MuJoCo to run the arm in the 3D view.</li>
            </ol>
            <p>
              Torques are only as good as the load you state. Click the payload at the bottom left to set what the arm carries
              and how fast it moves it.
            </p>
          </Section>

          <Section id="files">
            <p>
              Open the folder your robot is in. pyros reads URDF and xacro, draws the robot beside the code, and checks it as
              you type. When you save, it recalculates every joint.
            </p>
            <p>
              A joint is judged against the <code>effort</code> in its <code>&lt;limit&gt;</code>, so put the real motor's
              rating there. A joint with no rating can't be checked, and pyros says so.
            </p>
          </Section>

          <Section id="models">
            <p>
              The Agent panel uses the AI you already have: Claude Code or Codex with your subscription, an OpenRouter, Gemini
              or Groq key, any OpenAI-compatible address, or a model on your own machine with Ollama. Pick it at the bottom of
              the panel. Everything else in pyros works without one.
            </p>
          </Section>

          <Section id="installation">
            <p>The command-line tools are a Python package for macOS, Linux and Windows. They need no account and no API key.</p>
            <CodeBlock code={`pip install "pyros-robotics[all]"`} />
            <p>
              To keep it apart from your own Python, use the install script instead. It sets up <code>~/.pyros</code> and
              puts <code>pyros</code> on your PATH. On macOS or Linux:
            </p>
            <CodeBlock code="curl -fsSL https://www.getpyros.com/install.sh | bash" />
            <p>On Windows, in PowerShell:</p>
            <CodeBlock code="irm https://www.getpyros.com/install.ps1 | iex" />
            <p>Check that it worked:</p>
            <CodeBlock code={`pyros --version\npyros status`} />
          </Section>

          <Section id="quickstart">
            <p>This runs every tool on a small three-link arm:</p>
            <CodeBlock code={`pyros robotics-demo`} />
            <p>The results go to <code>./pyros-demo-output/</code>. Open <code>showcase.md</code> first; it links to the rest.</p>
            <p>Then run it on your own robot, or ask the agent:</p>
            <CodeBlock code={`# Run the full report on your URDF\npyros robotics-demo --urdf path/to/my_robot.urdf --out my-report\n\n# Design a robot from a spec — writes a dynamics-ready URDF\npyros design-arm --dof 6 --payload 5 --reach 0.8\n\n# Or load a real robot with real CAD meshes and engineer it\npyros load-robot panda          # also: ur5e, ur10e\npyros load-robot panda --sim    # open it in the MuJoCo 3D viewer\n\n# Just talk to it\npyros\n> design the actuation for a 6-DOF arm that lifts 2 kg`} />
          </Section>

          <Section id="tools">
            <p>Each tool calculates its answer and cites its source. You can call them from the command line, or from an AI agent over MCP.</p>
            <dl>
              {TOOLS.map((t) => <div key={t.name}><dt>{t.name}<span>{t.cite}</span></dt><dd>{t.desc}</dd></div>)}
            </dl>
            <p>For example:</p>
            <CodeBlock code={`pyros compute-kinematics path/to/my_robot.urdf\npyros size-actuator --peak 4 --rms 1 --speed-rpm 60\npyros select-controller --task trajectory_tracking --plant-dof 6 \\\n    --model-available full --actuator-type torque\npyros select-planner --dof 7 --time-budget-ms 500 \\\n    --optimality-required asymptotic_optimal --narrow-passages\npyros generate-bom --urdf my_robot.urdf\npyros explain-concept "impedance control"`} />
          </Section>

          <Section id="editors">
            <p>pyros has an MCP server, so Claude Desktop, Claude Code, Cursor and Windsurf can use its tools. Add it to their MCP settings:</p>
            <CodeBlock code={`{\n  "mcpServers": {\n    "pyros": { "command": "pyros-mcp" }\n  }\n}`} />
            <p>Or, for Claude Code:</p>
            <CodeBlock code={`claude mcp add pyros "$(which pyros-mcp)"`} />
            <p>
              Then ask, for example, "Size the actuators for the arm in ~/work/robot_ws and pick a controller."
              For torque warnings on the URDF itself in VS Code, Cursor or Neovim, use <code>pyros-lsp</code>.
            </p>
          </Section>

          <Section id="ci">
            <p>This checks every URDF on every pull request, and blocks the merge if one fails:</p>
            <CodeBlock code={`name: pyros-ci\non: [pull_request]\njobs:\n  pyros:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-python@v5\n        with: { python-version: "3.12" }\n      - run: pip install pyros-robotics\n      - run: pyros ci --json --skip-build > pyros-ci.json`} />
            <p>
              <code>validate-urdf</code> and <code>ci</code> exit with <code>0</code> when clean, <code>1</code> for warnings
              and <code>2</code> for errors. Both print JSON with <code>--json</code>.
            </p>
          </Section>

          <Section id="cli">
            <p>None of these need an AI model:</p>
            <CodeBlock code={`# Repair a CAD-exported URDF (zero inertias, bad mesh paths, joint limits)\npyros fix-urdf robot.urdf --package my_robot_description\n\n# Deep-validate a URDF (kinematic, dynamic, geometry, control checks)\npyros validate-urdf robot.urdf\npyros validate-urdf robot.urdf --json\n\n# Run all health checks against a workspace\npyros ci -w ./my_robot_ws\n\n# Launch the MuJoCo viewer offline (no auth, no LLM, no network)\npyros sim-offline -w ./my_robot_ws\n\n# Forensics on running / past systems\npyros doctor                 # environment health\npyros analyze-bag run.mcap   # rosbag2 summary\npyros diagnose-qos           # DDS/QoS mismatch checks\npyros build-explain          # colcon errors → plain English`} />
            <p>ROS 2 and Gazebo are installed separately. On macOS and Windows, running them in a container is easiest:</p>
            <CodeBlock code={`pyros doctor --install-plan --profile full\npyros bootstrap --profile mujoco\npyros sim -w ./my_robot_ws --container`} />
          </Section>

          <Section id="troubleshooting">
            <p>Check your setup, then save a report with your system, Python, ROS, MuJoCo and Gazebo versions in one file:</p>
            <CodeBlock code={`pyros doctor --install-plan\npyros report --json -o pyros-report.json`} />
            <p>Send that file along when you report a problem.</p>
          </Section>
        </main>
      </div>
      <Footer />
    </>
  );
}
