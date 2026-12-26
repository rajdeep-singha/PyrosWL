/**
 * Make invites and see who used theirs.
 *
 *     node scripts/invites.ts @asha @li    a link for each of them
 *     node scripts/invites.ts emails       a link for everyone who left an email since last time
 *     node scripts/invites.ts              who accepted, and how many they passed on
 *
 * Needs INVITE_SECRET (~/.pyros-invites.env) and the bucket's settings
 * (~/.pyros-r2.env). Who got which link is kept in ~/.pyros-invites.csv.
 */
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
let names = process.argv.slice(2);
const overview = !names.length;
if (names[0] === "emails") {
  const had = new Set(given.map(([name]) => name));
  names = (await invites.waiting()).map((w) => w.email).filter((email) => !had.has(email));
  if (!names.length) console.log("Nobody new.");
}

for (const name of names) {
  const link = `https://www.getpyros.com/invite#${invites.sign("i", randomBytes(8).toString("hex"), 0)}`;
  appendFileSync(list, `${name.replaceAll(",", " ")},${link}\n`, { mode: 0o600 });
  console.log(`${name}  ${link}`);
}
if (overview) {
  for (const [name, link] of given) {
    const invite = invites.open("i", link?.split("#")[1]);
    if (!invite) continue;
    const accepted = (await invites.used(invite)) !== undefined;
    const id = invites.personOf(invite);
    const passedOn = accepted ? (await Promise.all(Array.from({ length: EACH }, (_, n) => invites.used(`${id}${n}`)))).filter((u) => u !== undefined).length : 0;
    console.log(`${name}  ${accepted ? `accepted, ${passedOn} of ${EACH} invites used` : "not yet"}`);
  }
}
