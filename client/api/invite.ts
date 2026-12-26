/**
 * Invitations. An invite works once: whoever accepts it first gets the
 * downloads and seven invites of their own.
 *
 * Every link is signed, so only what's been used is stored: one small object
 * per accepted invite and per browser, in the download bucket. The emails of
 * people who ask for an invite are kept there too, under names nobody can guess.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { AwsClient } from "aws4fetch";

export const EACH = 7;
export const BROWSERS = 3;
const LINK_SECONDS = 3600;
const MAC = 20;

export interface Store {
  /** False if it's there already. Of several at once, one gets true. */
  create(key: string, value: string): Promise<boolean>;
  read(key: string): Promise<string | undefined>;
  keys(prefix: string): Promise<string[]>;
  link(path: string): Promise<string>;
}

export type Ask = { do?: unknown; code?: unknown; who?: unknown; email?: unknown };
export type Reply =
  | { state: "invite" | "used" | "personal" | "full" | "wrong" }
  | { state: "listed" | "listed before" | "not an email" }
  | { state: "in"; link: string; invites: { code: string; used: boolean }[] };

export class Invites {
  readonly store: Store;
  readonly secret: string;
  constructor(store: Store, secret: string) {
    this.store = store;
    this.secret = secret;
  }

  private mac(text: string) {
    return createHmac("sha256", this.secret).update(text).digest("hex");
  }

  /** kind: i an invite, p a personal link, c a browser's cookie. */
  sign(kind: "i" | "p" | "c", id: string, n: number | "" = "") {
    const body = `${kind}${id}${n}`;
    return body + this.mac(body).slice(0, MAC);
  }

  /** What was signed, without its kind; undefined for anything we didn't sign. */
  open(kind: "i" | "p" | "c", code: unknown): string | undefined {
    if (typeof code !== "string" || !/^[ipc][0-9a-f]{36,37}$/.test(code) || code[0] !== kind) return undefined;
    const body = code.slice(0, -MAC);
    return timingSafeEqual(Buffer.from(code.slice(-MAC)), Buffer.from(this.mac(body).slice(0, MAC))) ? body.slice(1) : undefined;
  }

  used(invite: string) {
    return this.store.read(`invites/used/${invite}`);
  }

  personOf(invite: string) {
    return this.mac(`person:${invite}`).slice(0, 16);
  }

  /** Whose browser this is. */
  me(cookie: string | undefined) {
    return this.open("c", cookie)?.slice(0, 16);
  }

  async page(id: string): Promise<Reply> {
    const invites = await Promise.all(Array.from({ length: EACH }, async (_, n) => (
      { code: this.sign("i", id, n), used: (await this.used(`${id}${n}`)) !== undefined }
    )));
    return { state: "in", link: this.sign("p", id), invites };
  }

  /** Someone without an invite asks for one. */
  private async list(given: unknown): Promise<Reply> {
    const email = typeof given === "string" ? given.trim().toLowerCase() : "";
    if (email.length > 254 || !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email)) return { state: "not an email" };
    const isNew = await this.store.create(`waitlist/${this.mac(`email:${email}`)}`, JSON.stringify({ email, at: new Date().toISOString() }));
    return { state: isNew ? "listed" : "listed before" };
  }

  async waiting(): Promise<{ email: string; at: string }[]> {
    const all = await Promise.all((await this.store.keys("waitlist/")).map((key) => this.store.read(key)));
    return all.map((entry) => JSON.parse(entry!)).sort((a, b) => a.at.localeCompare(b.at));
  }

  async answer(ask: Ask, cookie?: string): Promise<{ reply: Reply; cookie?: string }> {
    if (ask.do === "list") return { reply: await this.list(ask.email) };
    const me = this.me(cookie);
    if (me) return { reply: await this.page(me) };

    const invite = this.open("i", ask.code);
    const person = this.open("p", ask.code);
    if (invite && ask.do === "accept" && typeof ask.who === "string" && ask.who.length >= 32) {
      const who = createHash("sha256").update(ask.who).digest("hex");
      const won = await this.store.create(`invites/used/${invite}`, JSON.stringify({ who, at: new Date().toISOString() }));
      // The same browser again: its first answer got lost on the way.
      if (!won && JSON.parse((await this.used(invite)) ?? "{}").who !== who) return { reply: { state: "used" } };
      const id = this.personOf(invite);
      await this.store.create(`invites/browsers/${id}1`, "");
      return { reply: await this.page(id), cookie: this.sign("c", id, 1) };
    }
    if (invite) return { reply: { state: (await this.used(invite)) === undefined ? "invite" : "used" } };
    if (person && ask.do === "accept") {
      for (let n = 2; n <= BROWSERS; n++)
        if (await this.store.create(`invites/browsers/${person}${n}`, ""))
          return { reply: await this.page(person), cookie: this.sign("c", person, n) };
      return { reply: { state: "full" } };
    }
    return { reply: { state: person ? "personal" : "wrong" } };
  }

  /** A link to a release's file that stops working after an hour. */
  async download(path: string | null, cookie?: string) {
    if (!this.me(cookie) || !/^v\d+\.\d+\.\d+\/(SHA256SUMS|pyros-[\w.-]+)$/.test(path ?? "")) return undefined;
    return this.store.link(path!);
  }
}

export function bucket(env: NodeJS.ProcessEnv): Store {
  const aws = new AwsClient({ accessKeyId: env.R2_ACCESS_KEY_ID!, secretAccessKey: env.R2_SECRET_ACCESS_KEY!, service: "s3", region: "auto" });
  const at = (key: string) => `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}/${key}`;
  return {
    async create(key, value) {
      const r = await aws.fetch(at(key), { method: "PUT", body: value, headers: { "If-None-Match": "*" } });
      if (!r.ok && r.status !== 412) throw new Error(`bucket: ${r.status}`);
      return r.ok;
    },
    async read(key) {
      const r = await aws.fetch(at(key));
      if (!r.ok && r.status !== 404) throw new Error(`bucket: ${r.status}`);
      return r.ok ? r.text() : undefined;
    },
    async keys(prefix) {
      const found: string[] = [];
      for (let after = ""; ;) {
        const r = await aws.fetch(`${at("")}?list-type=2&prefix=${encodeURIComponent(prefix)}&start-after=${encodeURIComponent(after)}`);
        if (!r.ok) throw new Error(`bucket: ${r.status}`);
        const page = [...(await r.text()).matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]);
        if (!page.length) return found;
        found.push(...page);
        after = page[page.length - 1];
      }
    },
    async link(path) {
      return (await aws.sign(`${at(path)}?X-Amz-Expires=${LINK_SECONDS}`, { aws: { signQuery: true } })).url;
    },
  };
}

function setUp(): Invites | undefined {
  const env = process.env;
  const ready = env.INVITE_SECRET && env.R2_ACCOUNT_ID && env.R2_BUCKET && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY;
  return ready ? new Invites(bucket(env), env.INVITE_SECRET!) : undefined;
}

const cookieOf = (request: Request) => /(?:^|;\s*)pyros=(\w+)/.exec(request.headers.get("cookie") ?? "")?.[1];

export async function POST(request: Request): Promise<Response> {
  const invites = setUp();
  if (!invites) return Response.json({ error: "Invites aren't set up." }, { status: 503 });
  const ask: Ask = (await request.json().catch(() => null)) ?? {};
  const { reply, cookie } = await invites.answer(ask, cookieOf(request));
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (cookie) headers.set("Set-Cookie", `pyros=${cookie}; Path=/api/invite; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);
  return Response.json(reply, { headers });
}

/** A download: /api/invite?file=v2.3.2/pyros-2.3.2-win32-x64.exe */
export async function GET(request: Request): Promise<Response> {
  const file = new URL(request.url, "https://www.getpyros.com").searchParams.get("file");
  const link = await setUp()?.download(file, cookieOf(request));
  return new Response(null, { status: 302, headers: { Location: link ?? "/invite", "Cache-Control": "no-store" } });
}
