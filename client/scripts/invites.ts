/**
 * Make invites and see who used theirs.
 *
 *     node scripts/invites.ts @asha @li    a link for each of them
 *     node scripts/invites.ts emails       mail one to everyone who left an email since last time
 *     node scripts/invites.ts              who accepted, and how many they passed on
 *
 * Needs INVITE_SECRET (~/.pyros-invites.env) and the bucket's settings
 * (~/.pyros-r2.env). Who got which link is kept in ~/.pyros-invites.csv.
 * Mails go out through the Mail app of the Mac this runs on.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { bucket, EACH, Invites } from "../api/invite.ts";

const home = (name: string) => join(homedir(), name);
process.loadEnvFile(home(".pyros-invites.env"));
process.loadEnvFile(home(".pyros-r2.env"));
const invites = new Invites(bucket(process.env), process.env.INVITE_SECRET!);
const list = home(".pyros-invites.csv");
const given = existsSync(list) ? readFileSync(list, "utf8").trim().split("\n").map((line) => line.split(",")) : [];
const names = process.argv.slice(2);

const MAILS_A_DAY = 240; // the mail provider allows 250 to 500, depending on the plan
const MAIL = `on run {person, link}
  tell application "Mail"
    set m to make new outgoing message with properties {visible:false, sender:"pyros <admin@getpyros.com>", subject:"Your pyros download for Windows and Linux", content:"Hi,

Here is your pyros download, for Windows and Linux:

" & link & "

Accept the invite there and you'll see the downloads for both. The link works for one person, so please don't post it. You also get 7 invites for people you trust.

The Windows installer isn't signed yet, so Windows shows a warning: click More info, then Run anyway.

Then open your own robot and tell me which number looks wrong. Just reply to this mail.

pyros
https://www.getpyros.com"}
    tell m to make new to recipient at end of to recipients with properties {address:person}
    if not (send m) then error "not sent"
  end tell
end run`;
const osascript = (script: string, ...args: string[]) => execFileSync("osascript", ["-", ...args], { input: script, timeout: 60_000 });

function invite(name: string) {
  const link = `https://www.getpyros.com/invite#${invites.sign("i", randomBytes(8).toString("hex"), 0)}`;
  appendFileSync(list, `${name.replaceAll(",", " ")},${link},${new Date().toISOString()}\n`, { mode: 0o600 });
  return link;
}

if (names[0] === "emails") {
  const had = new Set(given.map(([name]) => name));
  const today = given.filter(([name, , at]) => name.indexOf("@") > 0 && Date.now() - Date.parse(at) < 86_400_000).length;
  const people = (await invites.waiting()).filter((w) => !had.has(w.email)).slice(0, Math.max(0, MAILS_A_DAY - today));
  // Nobody is noted as invited while Mail can't be used at all.
  if (people.length) osascript(`tell application "Mail" to get name of account "Getpyros"`);
  for (const { email } of people) {
    // Noted first: better one mail too few than the same one every minute.
    const link = invite(email);
    try {
      osascript(MAIL, email, link);
      console.log(`${new Date().toISOString()}  ${email}  sent`);
    } catch (e) {
      console.error(`${new Date().toISOString()}  ${email}  NOT SENT: ${e}`);
    }
  }
} else {
  for (const name of names) console.log(`${name}  ${invite(name)}`);
}
if (!names.length) {
  for (const [name, link] of given) {
    const invite = invites.open("i", link?.split("#")[1]);
    if (!invite) continue;
    const accepted = (await invites.used(invite)) !== undefined;
    const id = invites.personOf(invite);
    const passedOn = accepted ? (await Promise.all(Array.from({ length: EACH }, (_, n) => invites.used(`${id}${n}`)))).filter((u) => u !== undefined).length : 0;
    console.log(`${name}  ${accepted ? `accepted, ${passedOn} of ${EACH} invites used` : "not yet"}`);
  }
}
