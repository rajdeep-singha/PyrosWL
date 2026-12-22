import { useState, type FormEvent } from "react";
import { release } from "@/release";
import { detectOS } from "@/lib/os";

/** The button for the visitor's own computer, or both when it's neither Windows nor Linux. */
export function Get({ light }: { light?: boolean }) {
  const os = detectOS();
  const btn = `btn${light ? " light" : ""}`;
  if (!release.live) return <Waitlist />;
  const mine = os === "windows" ? release.windows[0] : os === "linux" ? release.linux[0] : undefined;
  return (
    <div className="get">
      {mine
        ? <><a className={btn} href={mine.file}>Download for {os === "windows" ? "Windows" : "Ubuntu"} <span className="num">{mine.mb} MB</span></a>
            <a className="link" href="/download">Other downloads</a></>
        : <><a className={btn} href="/download">Download for Windows or Linux</a>
            {os === "mac" && <span>No Mac app yet.</span>}</>}
    </div>
  );
}

/** The email form shown while there's nothing to download (`base` is empty in release.ts). */
export function Waitlist() {
  const [msg, setMsg] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.querySelector("input")!;
    setMsg("Sending…");
    try {
      const { supabase } = await import("@/lib/supabase");
      const { error } = await supabase.from("waitlist").insert([{ email: input.value }]);
      if (error && error.code !== "23505") throw error;
      setMsg(error ? "You're already on the list." : "Thanks. We'll email you when your download is ready.");
      input.value = "";
    } catch {
      setMsg("That didn't go through. Try again in a moment.");
    }
  };
  return (
    <div className="ask-mail">
      <form onSubmit={submit}>
        <input type="email" required placeholder="you@company.com" aria-label="Email" />
        <button className="btn" type="submit">Get early access</button>
      </form>
      <p role="status">{msg}</p>
    </div>
  );
}
