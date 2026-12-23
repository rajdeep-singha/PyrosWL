// What visitors read: pyros is an IDE, there's no note about a Mac version, and the logo has the site's colours.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const under = (dir: string, ext: string) => (readdirSync(join(root, dir), { recursive: true }) as string[])
  .filter((f) => f.endsWith(ext)).map((f) => join(dir, f));

/** The words of a source file: no comments, no class names, no addresses. */
const words = (path: string) => read(path)
  .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(^|\s)\/\/.*$/gm, "$1")
  .replace(/className=("[^"]*"|\{[^}]*\})/g, "")
  .replace(/^import .*$/gm, "")
  .replace(/["'`(]\/(app|film|shots)\/[^"'`)]*/g, "")
  .replace(/https?:\/\/\S+/g, "")
  .replaceAll("\\u00a0", " ");

// App.tsx and main.tsx have no words in them, only React's name for the root.
const PAGES = ["index.html", ...under("src", ".tsx").filter((p) => !/(App|main)\.tsx$/.test(p)), ...under("docs/pages", ".md")];

test("pyros is called an IDE, never an app", () => {
  const found = PAGES.flatMap((p) => words(p).split("\n").filter((l) => /\bapps?\b/i.test(l)).map((l) => `${p}: ${l.trim().slice(0, 100)}`));
  assert.deepEqual(found, []);
  assert.match(words("index.html"), /\bIDE\b/);
  assert.match(words("src/home/Film.tsx"), /\bIDE\b/);
});

test("nothing says there's no Mac version", () => {
  const found = PAGES.filter((p) => /\bno mac\b|\bmac\b.{0,30}\b(yet|later|soon)\b/i.test(words(p)));
  assert.deepEqual(found, []);
});

test("the home page names standards and versions instead of everyday words", () => {
  const home = words("src/pages/Home.tsx");
  for (const old of ["Works with what you use", "Your computer", "Real robots", "does the maths", "draws it, and works out the load", "any number it sends"])
    assert.ok(!home.includes(old), old);
  for (const now of ["URDF", "ros2_control", "MoveIt 2", "Nav2", "ROS 2", "MuJoCo", "Gazebo Harmonic", "Model Context Protocol", "arm64"])
    assert.ok(home.includes(now), now);
});

test("the logo has the colours of the site, not the old blue and purple", () => {
  for (const path of ["public/logo.svg", "public/favicon.svg", "src/components/layout/Mark.tsx"]) {
    const hexes = read(path).match(/#[0-9a-f]{6}\b/gi) ?? [];
    const cold = hexes.filter((h) => { const [r, , b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return b > Math.max(r + 6, 40); });
    assert.deepEqual(cold, [], path);
  }
  assert.match(read("public/logo.svg"), /#FF5A2E/i, "the orange joint");
  assert.match(read("src/components/layout/Mark.tsx"), /#FF5A2E/i);
});
