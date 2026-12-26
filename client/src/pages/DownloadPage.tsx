import { Header, Footer } from "@/components";
import { Waitlist } from "@/home/Get";
import { release } from "@/release";
import { Builds } from "./Builds";

export function DownloadPage() {
  return (
    <>
      <Header here="download" />
      <main className="page">
        <div className="wrap">
          <h1>{release.live ? "Download the IDE" : "Get the pyros IDE"}</h1>
          {release.live ? <Builds href={(f) => f.file} /> : (
            <>
              <p>We're letting people in a few at a time. Leave your email and we'll send you an invite.</p>
              <Waitlist />
              <p className="fine">Already accepted one? <a className="link" href="/invite">Open your downloads and invites</a>.</p>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
