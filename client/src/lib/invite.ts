import type { Ask, Reply } from "../../api/invite";

export async function ask(what: Ask): Promise<Reply> {
  const r = await fetch("/api/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(what) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
