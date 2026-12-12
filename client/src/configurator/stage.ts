// The 3D stage: one renderer, one arm at a time, a camera the page drives.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ACTUATOR_LINK, type JointLoad, verdict } from "./data";

const COLOURS = { ok: new THREE.Color("#5fcf8a"), near: new THREE.Color("#e6b43c"), over: new THREE.Color("#e5675f") };
const RING = new THREE.Color("#8f959b");

// What each part is made of, by the material name the exporter gives it.
function finish(name: string): THREE.MeshStandardMaterial | null {
  switch (name) {
    case "link":     // the cast shell: painted aluminium, satin
      return new THREE.MeshPhysicalMaterial({ color: "#e8e7e3", roughness: 0.46, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.32 });
    case "housing":  // the actuator body: anodised, graphite
      return new THREE.MeshPhysicalMaterial({ color: "#2b2e32", roughness: 0.42, metalness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.5 });
    case "flange":   // machined aluminium
      return new THREE.MeshStandardMaterial({ color: "#c9cdd1", roughness: 0.3, metalness: 1 });
    case "cap":
      return new THREE.MeshStandardMaterial({ color: "#1a1b1d", roughness: 0.62, metalness: 0.2 });
    case "bolts":    // black oxide
      return new THREE.MeshStandardMaterial({ color: "#2a2a2c", roughness: 0.38, metalness: 0.85 });
    case "accent":   // a thin brushed ring; only the elbow's takes its verdict colour, on the Actuators step
      return new THREE.MeshStandardMaterial({ color: RING, roughness: 0.32, metalness: 0.9 });
    case "rubber":
      return new THREE.MeshStandardMaterial({ color: "#121213", roughness: 0.92, metalness: 0 });
  }
  return null;
}

// The pose every arm stands in: the upper arm raised, the forearm reaching
// out and down, the gripper pointing at the table.
export const POSE: Record<string, number> = {
  shoulder_pan_joint: 0,
  shoulder_lift_joint: -1.15,
  elbow_joint: 1.55,
  wrist_1_joint: 1.1708,     // with the two above, the tool points straight down
  wrist_2_joint: -Math.PI / 2,
  wrist_3_joint: 0,
};
export const view = { az: 0.42, el: 0.13 };   // the overview's camera, rad

const creased = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Group>>();

export function preload(url: string): Promise<THREE.Group> {
  let p = cache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then((g) => g.scene);
    cache.set(url, p);
  }
  return p;
}

export interface ArmView {
  root: THREE.Group;          // z-up to y-up
  joints: Map<string, { node: THREE.Object3D; axis: THREE.Vector3; rest: THREE.Quaternion }>;
  elbowSpin: THREE.Group;     // the elbow actuator, about its own axis
  elbowAxis: THREE.Vector3;
  elbowRadius: number;        // m
  shell: THREE.MeshStandardMaterial[];   // the cast housing round the elbow, for X-ray
  elbowAccent: THREE.MeshStandardMaterial[];
  elbowColour: THREE.Color;
}

// The cast pieces that close over the elbow actuator.
const SHELL = /^(upper_arm_link__upper_arm_link_end|forearm_link__forearm_link_start)/;

/** Build an arm from its glTF: pose it, colour each actuator's ring by its load. */
export function makeArm(src: THREE.Group, info: Record<string, { axis: number[]; child: string }>,
  loads: JointLoad[]): ArmView {
  const scene = src.clone(true);
  const root = new THREE.Group();
  root.rotation.x = -Math.PI / 2;
  root.add(scene);
  const byName = new Map<string, THREE.Object3D>();
  scene.traverse((o) => { byName.set(o.name, o); if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const joints: ArmView["joints"] = new Map();
  for (const [name, j] of Object.entries(info)) {
    const node = byName.get(`L__${j.child}`);
    if (!node || !(name in POSE)) continue;
    joints.set(name, { node, axis: new THREE.Vector3(...j.axis).normalize(), rest: node.quaternion.clone() });
  }
  const loadBy = new Map(loads.map((l) => [l.joint, l]));
  // The files carry no normals (they're smaller without): make them here,
  // smooth across curved faces and sharp at the machined edges.
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.geometry.attributes.normal) return;
    let g = creased.get(mesh.geometry);
    if (!g) { g = toCreasedNormals(mesh.geometry, THREE.MathUtils.degToRad(35)); creased.set(mesh.geometry, g); }
    mesh.geometry = g;
  });
  const made = new Map<string, THREE.MeshStandardMaterial>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as THREE.Material).name;
    if (!made.has(name)) { const m = finish(name); if (m) { m.name = name; made.set(name, m); } }
    const m = made.get(name);
    if (m) mesh.material = m;
  });
  const shell: THREE.MeshStandardMaterial[] = [];
  const elbowAccent: THREE.MeshStandardMaterial[] = [];
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const owner = visualOwner(mesh);
    if (!owner || !SHELL.test(`${owner.link}__${owner.visual}`)) return;
    const m = (mesh.material as THREE.MeshStandardMaterial).clone();
    m.transparent = true;    // always: switching it would recompile the shader mid-move
    mesh.material = m;
    shell.push(m);
  });
  // The elbow's ring, which turns its verdict's colour on the Actuators step.
  const elbowLoad = loadBy.get("elbow_joint");
  const elbowColour = elbowLoad ? COLOURS[verdict(elbowLoad)].clone() : RING.clone();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const owner = visualOwner(mesh);
    if (!owner || !/accent/.test(owner.visual) || ACTUATOR_LINK[owner.link] !== "elbow_joint") return;
    const m = (mesh.material as THREE.MeshStandardMaterial).clone();
    mesh.material = m;
    elbowAccent.push(m);
  });
  // The elbow actuator: every visual on the upper arm that isn't the arm itself.
  const upper = byName.get("L__upper_arm_link")!;
  const elbowJoint = byName.get("J__elbow_joint")!;
  const elbowSpin = new THREE.Group();
  elbowSpin.position.copy(elbowJoint.position);
  upper.add(elbowSpin);
  const parts: THREE.Object3D[] = [];
  upper.children.forEach((c) => {
    if (c === elbowSpin || c === elbowJoint) return;
    if (/^V__upper_arm_link__upper_arm_link/.test(c.name)) return;
    parts.push(c);
  });
  for (const p of parts) {
    elbowSpin.attach(p);
  }
  const box = new THREE.Box3();
  parts.forEach((p) => box.expandByObject(p));
  const size = new THREE.Vector3();
  box.getSize(size);
  const elbowAxis = new THREE.Vector3(...info.elbow_joint.axis).normalize();
  const elbowRadius = Math.max(size.x, size.z, size.y) / 2;
  const arm: ArmView = { root, joints, elbowSpin, elbowAxis, elbowRadius, shell, elbowAccent, elbowColour };
  pose(arm, 0);
  return arm;
}

function visualOwner(o: THREE.Object3D): { link: string; visual: string } | null {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    const m = /^V__(.+?)__(.*)$/.exec(p.name);
    if (m) return { link: m[1], visual: m[2] };
  }
  return null;
}

const q = new THREE.Quaternion();
/** Stand the arm in POSE, breathing slightly with time `t` (s). */
export function pose(arm: ArmView, t: number) {
  for (const [name, j] of arm.joints) {
    const base = POSE[name] ?? 0;
    const breathe = name === "shoulder_lift_joint" ? 0.035 * Math.sin(t * 0.7)
      : name === "elbow_joint" ? -0.05 * Math.sin(t * 0.7 + 0.6)
      : name === "wrist_1_joint" ? 0.035 * Math.sin(t * 0.7 + 1.1)
      : name === "shoulder_pan_joint" ? 0.08 * Math.sin(t * 0.35) : 0;
    q.setFromAxisAngle(j.axis, base + breathe);
    j.node.quaternion.copy(j.rest).multiply(q);
  }
}

export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(18, 1, 0.05, 50);
  arm: ArmView | null = null;
  // driven by the page
  zoom = 0;            // 0 the whole arm, 1 the elbow
  push = 0;            // the dolly into the elbow before the cabin opens
  focusX = 0.5;        // where the elbow lands on screen at full zoom, × width
  carW = 0.55;         // the arm's width, × viewport width
  carH = 0.46;         // its height at most, × viewport height
  centerY = 0.46;      // the arm's centre, × viewport height
  centerX = 0.5;       // and × viewport width
  focusY = 0.5;        // where the elbow lands vertically at full zoom, × height
  spin = 0;            // the elbow actuator's turn, rad
  ghost = 0;           // 0 solid, 1 the elbow's housing X-rayed
  private w = 1;
  private h = 1;
  private clock = performance.now();
  private armBox = new THREE.Box3();
  private floor: THREE.Mesh;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.62;
    // a studio: one big soft key from the front left, a fill, and a light behind for the edges
    const key = new THREE.DirectionalLight("#ffffff", 2.3);
    key.position.set(-1.1, 4.2, 1.7);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 9 });
    key.shadow.radius = 9;
    key.shadow.blurSamples = 16;
    key.shadow.bias = -0.0005;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight("#ffffff", 0.45);
    fill.position.set(2.6, 1.0, 1.8);
    this.scene.add(fill);
    const back = new THREE.DirectionalLight("#ffffff", 1.7);
    back.position.set(0.6, 2.4, -3.2);
    this.scene.add(back);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.6 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    // the floor the arm stands on: a faint pool of the key's light, fading to black
    const g = document.createElement("canvas");
    g.width = g.height = 256;
    const cx = g.getContext("2d")!;
    const grad = cx.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.4)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    cx.fillStyle = grad;
    cx.fillRect(0, 0, 256, 256);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(g), transparent: true, depthWrite: false, color: "#ffffff", opacity: 0.075 }));
    this.pool.rotation.x = -Math.PI / 2;
    this.pool.position.y = 0.001;
    this.scene.add(this.pool);
  }
  private pool: THREE.Mesh;

  setArm(arm: ArmView) {
    if (this.arm) this.scene.remove(this.arm.root);
    this.arm = arm;
    this.scene.add(arm.root);
    pose(arm, 0);
    arm.root.position.set(0, 0, 0);
    arm.root.updateMatrixWorld(true);
    const own = new THREE.Box3().setFromObject(arm.root);
    // Every arm stands on the floor with its base where the first one's
    // was, and the camera keeps the first one's framing: a heavier arm
    // looks heavier.
    if (!this.offset) {
      const c = new THREE.Vector3();
      own.getCenter(c);
      this.offset = new THREE.Vector3(-c.x, 0, -c.z);
    }
    arm.root.position.set(this.offset.x, -own.min.y, this.offset.z);
    arm.root.updateMatrixWorld(true);
    if (this.armBox.isEmpty()) this.armBox.setFromObject(arm.root);
  }
  private offset: THREE.Vector3 | null = null;

  resize(w: number, h: number) {
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
  }

  /** The elbow's world position. */
  elbow(out = new THREE.Vector3()): THREE.Vector3 {
    return this.arm ? this.arm.elbowSpin.getWorldPosition(out) : out.set(0, 0, 0);
  }

  /** Screen position (CSS px) of a world point. */
  toScreen(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.camera);
    return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h };
  }

  /** The elbow actuator's radius on screen, px. */
  elbowRadiusPx(): number {
    if (!this.arm) return 40;
    const e = this.elbow();
    const a = this.toScreen(e);
    const up = this.camera.up.clone().normalize().multiplyScalar(this.arm.elbowRadius);
    const b = this.toScreen(e.clone().add(up));
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private place(t: number) {
    const box = this.armBox;
    const size = new THREE.Vector3(); box.getSize(size);
    const center = new THREE.Vector3(); box.getCenter(center);
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const z = THREE.MathUtils.clamp(this.zoom, 0, 1);
    // The overview is three-quarter and drifts a little; the zoom swings
    // round to look straight down the elbow's axis.
    const k = 1 - THREE.MathUtils.smoothstep(z, 0, 1);
    const az = view.az * k + 0.05 * Math.sin(t * 0.13) * k;
    const el = view.el * k + 0.03 * (1 - k);
    // distance at which the arm spans carW of the width and at most carH of the height
    const projW = Math.abs(size.x * Math.cos(az)) + Math.abs(size.z * Math.sin(az));
    const distW = projW / this.carW / this.camera.aspect / 2 / Math.tan(fov / 2);
    const distH = (size.y + size.z * Math.sin(el)) / this.carH / 2 / Math.tan(fov / 2);
    const dist = Math.max(distW, distH);
    const e = this.elbow();
    const target = center.clone().lerp(e, z);
    const d = dist / (1 + 1.23 * z + this.push * 2.2);
    this.camera.position.set(target.x + d * Math.sin(az) * Math.cos(el), target.y + d * Math.sin(el), target.z + d * Math.cos(az) * Math.cos(el));
    this.camera.lookAt(target);
    // where the target sits on screen: the arm's centre at (centerX, centerY);
    // the elbow, zoomed, at (focusX, 0.5)
    const sx = THREE.MathUtils.lerp(this.centerX, this.focusX, z);
    const sy = THREE.MathUtils.lerp(this.centerY, this.focusY, z);
    this.camera.setViewOffset(this.w, this.h, (0.5 - sx) * this.w, (0.5 - sy) * this.h, this.w, this.h);
    this.camera.updateProjectionMatrix();
  }

  frame(now = performance.now()) {
    const t = (now - this.clock) / 1000;
    if (this.arm) {
      pose(this.arm, t);
      this.arm.elbowSpin.quaternion.setFromAxisAngle(this.arm.elbowAxis, this.spin);
      const g = THREE.MathUtils.clamp(this.ghost, 0, 1);
      for (const m of this.arm.shell) {
        m.opacity = 1 - 0.9 * g;
        m.depthWrite = g < 0.4;
      }
      for (const m of this.arm.elbowAccent) {
        m.color.copy(RING).lerp(this.arm.elbowColour, g);
        m.emissive.copy(this.arm.elbowColour).multiplyScalar(0.35 * g);
        m.metalness = 0.9 * (1 - g);
      }
    }
    this.place(t);
    this.renderer.render(this.scene, this.camera);
  }

  /** Copy the last frame into a 2D canvas (call right after frame()). */
  snapshot(into: HTMLCanvasElement) {
    const src = this.renderer.domElement;
    into.width = src.width; into.height = src.height;
    const g = into.getContext("2d")!;
    g.clearRect(0, 0, into.width, into.height);
    g.drawImage(src, 0, 0);
  }
}

/** A still of an arm on a light ground, three-quarter view, for the Build panel. */
export async function lightStill(src: THREE.Group, info: Record<string, { axis: number[]; child: string }>,
  loads: JointLoad[], w: number, h: number): Promise<string> {
  const canvas = document.createElement("canvas");
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  r.setSize(w, h, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(r);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.9;
  const key = new THREE.DirectionalLight("#ffffff", 2.2);
  key.position.set(-0.7, 5, 1.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 8;
  Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5 });
  scene.add(key);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.12 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const arm = makeArm(src, info, loads);
  scene.add(arm.root);
  pose(arm, 0);
  arm.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(arm.root);
  const c = new THREE.Vector3(); box.getCenter(c);
  arm.root.position.set(-c.x, -box.min.y, -c.z);
  arm.root.updateMatrixWorld(true);
  box.setFromObject(arm.root);
  const size = new THREE.Vector3(); box.getSize(size); box.getCenter(c);
  const cam = new THREE.PerspectiveCamera(20, w / h, 0.05, 50);
  const radius = size.length() / 2;
  const dist = radius / Math.sin(THREE.MathUtils.degToRad(10)) * 0.86;
  cam.position.set(c.x + dist * 0.55, c.y + dist * 0.42, c.z + dist * 0.72);
  cam.lookAt(c);
  r.render(scene, cam);
  // crop to what was drawn, the shadow included, so the arm fills its box
  const g = document.createElement("canvas");
  g.width = canvas.width; g.height = canvas.height;
  const cx = g.getContext("2d", { willReadFrequently: true })!;
  cx.drawImage(canvas, 0, 0);
  const px = cx.getImageData(0, 0, g.width, g.height).data;
  let x0 = g.width, y0 = g.height, x1 = 0, y1 = 0;
  for (let y = 0; y < g.height; y += 2)
    for (let x = 0; x < g.width; x += 2)
      if (px[(y * g.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const pad = Math.round(g.width * 0.03);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(g.width, x1 + pad); y1 = Math.min(g.height, y1 + pad);
  const out = document.createElement("canvas");
  out.width = Math.max(1, x1 - x0); out.height = Math.max(1, y1 - y0);
  out.getContext("2d")!.drawImage(g, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  const url = out.toDataURL("image/png");
  r.dispose();
  pmrem.dispose();
  return url;
}
