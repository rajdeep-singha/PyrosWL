import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import type { Ask, Reply } from "../../api/invite";
import { CodeBlock, Header, Footer } from "@/components";
import { Waitlist } from "@/home/Get";
import { Builds } from "./Builds";

const address = (code: string) => `${location.origin}/invite#${code}`;

/** Kept from before the first try, so that trying again after a lost answer is still the same person. */
function who() {
  const mine = localStorage.getItem("pyros-who") ?? crypto.randomUUID();
  localStorage.setItem("pyros-who", mine);
  return mine;
}

async function send(ask: Ask): Promise<Reply> {
  const r = await fetch("/api/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ask) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

const SAYS = {
  invite: ["You're invited to pyros", "This invite is for one person. Once you accept it, nobody else can use it, and you get seven invites of your own.", "Accept the invite"],
  personal: ["Open pyros in this browser", "Your personal link works in three browsers. This will be one of them.", "Open it here"],
  used: ["This invite has been used", "Each invite works once. Ask whoever sent it for another, or leave your email."],
  full: ["This link is open in three browsers already", "That's as many as a personal link allows. Use one of those, or leave your email."],
  wrong: ["You need an invite", "Open the link you were sent, or leave your email and we'll send you one."],
} as const;

export function InvitePage() {
  const code = useLocation().hash.slice(1);
  const [reply, setReply] = useState<Reply>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    send({ do: "look", code }).then(setReply, () => setFailed(true));
  }, [code]);

  const accept = async () => {
    setBusy(true);
    setFailed(false);
    try {
      setReply(await send({ do: "accept", code, who: who() }));
      history.replaceState(null, "", "/invite");
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <>
      <Header here="download" />
      <main className="page">
        <div className="wrap">
          {reply?.state === "in" ? <In {...reply} /> : reply && <Out state={reply.state} busy={busy} accept={accept} />}
          <p role="status">{failed ? "That didn't go through. Try again in a moment." : ""}</p>
        </div>
      </main>
      <Footer />
    </>
  );
}

function Out({ state, busy, accept }: { state: keyof typeof SAYS; busy: boolean; accept: () => void }) {
  const [title, text, button] = SAYS[state];
  return (
    <>
      <h1>{title}</h1>
      <p>{text}</p>
      {button ? <div className="ask-in"><button className="btn" type="button" disabled={busy} onClick={accept}>{busy ? "One moment…" : button}</button></div> : <Waitlist />}
    </>
  );
}

function In({ link, invites }: Extract<Reply, { state: "in" }>) {
  const left = invites.filter((i) => !i.used).length;
  return (
    <>
      <h1>Download the IDE</h1>
      <Builds href={(f) => `/api/invite?file=${f.path}`}>
        <section className="invites" aria-labelledby="inv-h">
          <h2 id="inv-h">{left ? `${left} ${left === 1 ? "invite" : "invites"} to give` : "All your invites are used"}</h2>
          <p>Send each link to one person. Whoever opens it first and accepts gets the IDE and seven invites of their own.</p>
          <ol>
            {invites.map((i) => i.used ? <li key={i.code} className="used">Used</li> : <li key={i.code}><CodeBlock code={address(i.code)} /></li>)}
          </ol>
          <h3>Using another computer?</h3>
          <p>Open your personal link there. It works in three browsers, this one included, so keep it to yourself.</p>
          <CodeBlock code={address(link)} />
        </section>
      </Builds>
    </>
  );
}
