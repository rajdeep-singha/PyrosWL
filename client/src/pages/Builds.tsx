import type { ReactNode } from "react";
import { CodeBlock } from "@/components";
import { detectOS } from "@/lib/os";
import { release, type Download } from "@/release";

type Href = (f: { path: string; file: string }) => string;

const Big = ({ f, href, children }: { f: Download; href: Href; children: string }) => (
  <a className="btn" href={href(f)} aria-label={`Download ${f.name}`}>{children} <span className="num">{f.kind} · {f.mb} MB</span></a>
);

const More = ({ files, href }: { files: [Download, string][]; href: Href }) => (
  <ul>
    {files.map(([f, label]) => (
      <li key={f.name}><a href={href(f)} aria-label={`Download ${f.name}`}><span>{label}</span><span className="num">{f.kind} · {f.mb} MB</span></a></li>
    ))}
  </ul>
);

/** The release's files and the first steps. `href` says where a file is fetched from. */
export function Builds({ href, children }: { href: Href; children?: ReactNode }) {
  const os = detectOS();
  const [exe, zip] = release.windows;
  const [deb, debArm, tar, tarArm] = release.linux;

  const windows = (
    <section key="w" className={`os${os === "windows" ? " mine" : ""}`} aria-labelledby="win-h">
      <h2 id="win-h">Windows</h2>
      <p>Windows 10 and 11. No administrator rights needed.</p>
      <Big f={exe} href={href}>Download for Windows</Big>
      <More href={href} files={[[zip, "Runs from any folder"]]} />
      <h3>If Windows warns you</h3>
      <p>The installer isn't signed yet, so Windows shows a warning. Choose More info, then Run anyway.</p>
    </section>
  );
  const linux = (
    <section key="l" className={`os${os === "linux" ? " mine" : ""}`} aria-labelledby="lin-h">
      <h2 id="lin-h">Linux</h2>
      <p>Ubuntu 22.04 and newer, and Debian.</p>
      <Big f={deb} href={href}>Download for Ubuntu</Big>
      <More href={href} files={[[debArm, "Ubuntu on arm64: Jetson, Raspberry Pi"], [tar, "Any other Linux, x64"], [tarArm, "Any other Linux, arm64"]]} />
      <h3>Install it</h3>
      <p>In the folder you saved it to:</p>
      <CodeBlock code={`sudo apt install ./${deb.name}`} />
      <p>On Ubuntu 23.10 or newer, the .tar.gz also needs this, once, in its folder:</p>
      <CodeBlock code="sudo chown root chrome-sandbox && sudo chmod 4755 chrome-sandbox" />
    </section>
  );

  return (
    <>
      <p>Version {release.version}, free. The engine, Python and MuJoCo are bundled. ROS 2 and Gazebo are used where you have them installed.</p>
      <div className="oses">{os === "linux" ? [linux, windows] : [windows, linux]}</div>
      {children}
      <section className="first" aria-labelledby="first-h">
        <h2 id="first-h">Your first five minutes</h2>
        <ol>
          <li><h3>Open the sample robot</h3><p>It's on the home screen. Its elbow is under-rated on purpose: the worst-case move needs 131% of the rated torque.</p></li>
          <li><h3>Click the elbow's bar</h3><p>The Inspector splits the torque into gravity and inertia, and lists production actuators that hold it.</p></li>
          <li><h3>Press use</h3><p>pyros writes the new rating into the URDF and solves the arm again: 68% of continuous. Now open your own robot.</p></li>
        </ol>
      </section>
      <p className="fine">
        To verify a download, compare its hash with <a className="link" href={href(release.sums)}>SHA256SUMS</a>. The same engine runs in a terminal
        on Windows, Linux and macOS: see <a className="link" href="/docs/cli">the command line</a>.
      </p>
    </>
  );
}
