import { Header, Footer, CodeBlock } from "@/components";
import { Waitlist } from "@/home/Get";
import { detectOS } from "@/lib/os";
import { release, type Download } from "@/release";

const Big = ({ f, children }: { f: Download; children: string }) => (
  <a className="btn" href={f.file} aria-label={`Download ${f.name}`}>{children} <span className="num">{f.kind} · {f.mb} MB</span></a>
);

const More = ({ files }: { files: [Download, string][] }) => (
  <ul>
    {files.map(([f, label]) => (
      <li key={f.name}><a href={f.file} aria-label={`Download ${f.name}`}><span>{label}</span><span className="num">{f.kind} · {f.mb} MB</span></a></li>
    ))}
  </ul>
);

export function DownloadPage() {
  const os = detectOS();
  const [exe, zip] = release.windows;
  const [deb, debArm, tar, tarArm] = release.linux;

  const windows = (
    <section key="w" className={`os${os === "windows" ? " mine" : ""}`} aria-labelledby="win-h">
      <h2 id="win-h">Windows</h2>
      <p>Windows 10 and 11. No administrator rights needed.</p>
      <Big f={exe}>Download for Windows</Big>
      <More files={[[zip, "Runs from any folder"]]} />
      <h3>If Windows warns you</h3>
      <p>The installer isn't signed yet, so Windows shows a warning. Choose More info, then Run anyway.</p>
    </section>
  );
  const linux = (
    <section key="l" className={`os${os === "linux" ? " mine" : ""}`} aria-labelledby="lin-h">
      <h2 id="lin-h">Linux</h2>
      <p>Ubuntu 22.04 and newer, and Debian.</p>
      <Big f={deb}>Download for Ubuntu</Big>
      <More files={[[debArm, "Ubuntu on arm64: Jetson, Raspberry Pi"], [tar, "Any other Linux, x64"], [tarArm, "Any other Linux, arm64"]]} />
      <h3>Install it</h3>
      <p>In the folder you saved it to:</p>
      <CodeBlock code={`sudo apt install ./${deb.name}`} />
      <p>On Ubuntu 23.10 or newer, the .tar.gz also needs this, once, in its folder:</p>
      <CodeBlock code="sudo chown root chrome-sandbox && sudo chmod 4755 chrome-sandbox" />
    </section>
  );

  return (
    <>
      <Header here="download" />
      <main className="page">
        <div className="wrap">
          <h1>{release.live ? "Download the IDE" : "Get the pyros IDE"}</h1>
          {release.live ? (
            <>
              <p>Version {release.version}, free. The engine, Python and MuJoCo are bundled. ROS 2 and Gazebo are used where you have them installed.</p>
              <div className="oses">{os === "linux" ? [linux, windows] : [windows, linux]}</div>
              <section className="first" aria-labelledby="first-h">
                <h2 id="first-h">Your first five minutes</h2>
                <ol>
                  <li><h3>Open the sample robot</h3><p>It's on the home screen. Its elbow is under-rated on purpose: the worst-case move needs 121% of the rated torque.</p></li>
                  <li><h3>Click the elbow's bar</h3><p>The Inspector splits the torque into gravity and inertia, and lists production actuators that hold it.</p></li>
                  <li><h3>Press use</h3><p>pyros writes the new rating into the URDF and solves the arm again: 64% of continuous. Now open your own robot.</p></li>
                </ol>
              </section>
              <p className="fine">
                To verify a download, compare its hash with <a className="link" href={release.sums}>SHA256SUMS</a>. The same engine runs in a terminal
                on Windows, Linux and macOS: see <a className="link" href="/docs/cli">the command line</a>.
              </p>
            </>
          ) : (
            <>
              <p>We're letting people in a few at a time. Leave your email and we'll send you the download.</p>
              <Waitlist />
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
