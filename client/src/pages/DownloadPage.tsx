import "@/home/home.css";
import { Mark } from "@/components/layout/Mark";
import { Arrow, Waitlist } from "@/home/parts";
import { detectOS } from "@/lib/os";
import { release, type Download } from "@/release";

function Files({ title, files, here }: { title: string; files: Download[]; here: boolean }) {
  return (
    <section className="dlgroup" aria-label={title}>
      <span className="label">{title}{here && <b> · this computer</b>}</span>
      <ul>
        {files.map((f) => (
          <li key={f.name}>
            <div>{f.label}<span>{f.note}</span></div>
            <span className="num dim">{f.mb} MB</span>
            {release.live
              ? <a className="textlink num" href={f.file} aria-label={`Download ${f.name}`}>{f.kind}</a>
              : <span className="num dim">{f.kind}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DownloadPage() {
  const os = detectOS();
  const mine = os === "windows" ? release.windows[0] : os === "linux" ? release.linux[0] : undefined;
  const windows = <Files key="w" title="Windows" files={release.windows} here={os === "windows"} />;
  const linux = <Files key="l" title="Linux" files={release.linux} here={os === "linux"} />;
  return (
    <div className="home">
      <header className="hd solid">
        <a className="brand" href="/"><Mark /> pyros</a>
        <nav className="links" aria-label="Main">
          <a href="/#tour">How it works</a>
          <a href="/docs">Docs</a>
        </nav>
      </header>

      <main className="wrapx dl">
        <div className="access dlhead">
          <span className="label">Version {release.version}</span>
          <h1>{release.live ? "Download pyros." : "Get pyros."}</h1>
          {release.live ? (
            <>
              <p>Free, for Linux and Windows. It brings its own Python; ROS 2 and Gazebo are used when you have them.</p>
              {mine && (
                <div className="row">
                  <a className="pill" href={mine.file}>Download for {mine.label} <Arrow /></a>
                </div>
              )}
            </>
          ) : <Waitlist />}
        </div>

        {os === "linux" ? [linux, windows] : [windows, linux]}

        {release.live && (
          <>
            <section className="dlnotes" aria-label="Installing">
              <div>
                <h2>On Windows</h2>
                <p>The installer isn't signed yet, so Windows will warn you about it. Choose More info, then Run anyway.</p>
              </div>
              <div>
                <h2>On Ubuntu</h2>
                <p>Install the .deb from the folder you saved it in:</p>
                <code>sudo apt install ./{release.linux[0].name}</code>
                <p>The .tar.gz won't start on Ubuntu 23.10 or newer until you run this in its folder:</p>
                <code>sudo chown root chrome-sandbox && sudo chmod 4755 chrome-sandbox</code>
              </div>
              <div>
                <h2>On a Mac</h2>
                <p>There's no Mac app yet. The command-line tools run today:</p>
                <code>pip install pyros-robotics</code>
              </div>
            </section>
            <p className="bnote">
              To check a download, compare it with <a className="textlink" href={release.sums}>SHA256SUMS</a>.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
