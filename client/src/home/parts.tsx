import { useState, type FormEvent } from "react";

export const Arrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12h16M14 6l6 6-6 6" />
  </svg>
);

/** The email form shown until the downloads are up. */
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
    <>
      <p>We're letting people in a few at a time. Leave your email and we'll send you the download.</p>
      <form onSubmit={submit}>
        <input type="email" required placeholder="you@company.com" aria-label="Email" />
        <button className="pill" type="submit">Get early access <Arrow /></button>
      </form>
      <p className="msg" role="status">{msg}</p>
    </>
  );
}
