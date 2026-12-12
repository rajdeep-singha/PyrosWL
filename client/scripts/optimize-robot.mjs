// Compress the configurator's robot (public/robot/*.glb) in place: welded,
// deduplicated, simplified (the robot's CAD meshes only), quantised and
// meshopt-compressed. The .glb files come from pyros
// (site/configurator/anymal.py in the pyros repo); run this after it.
//
//   node scripts/optimize-robot.mjs
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, prune, weld, quantize, meshopt, simplify } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const dir = new URL("../public/robot/", import.meta.url).pathname;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });

for (const f of readdirSync(dir).filter((f) => f.endsWith(".glb"))) {
  const path = join(dir, f);
  const before = statSync(path).size;
  const doc = await io.read(path);
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === "EXT_meshopt_compression")) continue;
  await doc.transform(
    dedup(),
    weld(),
    ...(f.startsWith("anymal") ? [simplify({ simplifier: MeshoptSimplifier, ratio: 0.3, error: 0.0008 })] : []),
    prune({ keepLeaves: true }),
    quantize(),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  await io.write(path, doc);
  console.log(`${f}: ${(before / 1024).toFixed(0)} KB → ${(statSync(path).size / 1024).toFixed(0)} KB`);
}
