// The 3D stage: one renderer, one arm at a time, a camera the page drives.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ACTUATOR_LINK, type JointLoad, verdict } from "./data";

const COLOURS = { ok: new THREE.Color("#4ade80"), near: new THREE.Color("#fbbf24"), over: new THREE.Color("#f87171") };

// The pose every arm stands in: the upper arm raised, the forearm reaching
// out and down, the gripper pointing at the table.
export const POSE: Record<string, number> = {
  shoulder_pan_joint: 0,
  shoulder_lift_joint: -0.62,
  elbow_joint: 1.18,
  wrist_1_joint: 1.0,
  wrist_2_joint: 0,
  wrist_3_joint: 0,
};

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
  // Rings: each actuator's accent, coloured by the engine's verdict.
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const owner = visualOwner(mesh);
    if (!owner || !/accent/.test(owner.visual)) return;
    const joint = ACTUATOR_LINK[owner.link];
    const l = joint ? loadBy.get(joint) : undefined;
    if (!l) return;
    const m = (mesh.material as THREE.MeshStandardMaterial).clone();
    m.color.copy(COLOURS[verdict(l)]);
    m.emissive.copy(COLOURS[verdict(l)]).multiplyScalar(0.55);
    m.roughness = 0.35;
    mesh.material = m;
    if (joint === "elbow_joint") elbowAccent.push(m);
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
  const arm: ArmView = { root, joints, elbowSpin, elbowAxis, elbowRadius, shell, elbowAccent };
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
      : name === "wrist_1_joint" ? 0.06 * Math.sin(t * 0.7 + 1.1)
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
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight("#ffffff", 2.4);
    key.position.set(-0.8, 3.8, 1.7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -1.5; key.shadow.camera.right = 1.5;
    key.shadow.camera.top = 1.5; key.shadow.camera.bottom = -1.5;
    key.shadow.radius = 10;
    key.shadow.bias = -0.0004;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight("#7dd3fc", 2.2);
    rim.position.set(1.8, 1.2, -2.4);
    this.scene.add(rim);
    const fill = new THREE.DirectionalLight("#a5b4fc", 0.35);
    fill.position.set(2, 0.4, 2);
    this.scene.add(fill);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.42 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    // a pool of light on the floor, in the option's colour
    const g = document.createElement("canvas");
    g.width = g.height = 256;
    const cx = g.getContext("2d")!;
    const grad = cx.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.35)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    cx.fillStyle = grad;
    cx.fillRect(0, 0, 256, 256);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(g), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
    this.pool.rotation.x = -Math.PI / 2;
    this.pool.position.y = 0.001;
    this.scene.add(this.pool);
  }
  private pool: THREE.Mesh;

  /** The floor's pool of light, in an option's colour. */
  setTint(colour: string) {
    (this.pool.material as THREE.MeshBasicMaterial).color.set(colour);
  }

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

  private place() {
    const box = this.armBox;
    const size = new THREE.Vector3(); box.getSize(size);
    const center = new THREE.Vector3(); box.getCenter(center);
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    // distance at which the arm spans carW of the width and at most carH of the height
    const visibleW = size.x / this.carW;
    const distW = visibleW / this.camera.aspect / 2 / Math.tan(fov / 2);
    const distH = size.y / this.carH / 2 / Math.tan(fov / 2);
    const dist = Math.max(distW, distH);
    const e = this.elbow();
    const z = THREE.MathUtils.clamp(this.zoom, 0, 1);
    const target = center.clone().lerp(e, z);
    const d = dist / (1 + 1.23 * z + this.push * 2.2);
    this.camera.position.set(target.x - 0.0 * d, target.y + d * 0.06, target.z + d);
    this.camera.lookAt(target);
    // where the target sits on screen: the arm's centre at centerY; the
    // elbow, zoomed, at focusX
    const sx = THREE.MathUtils.lerp(0.5, this.focusX, z);
    const sy = THREE.MathUtils.lerp(this.centerY, 0.5, z);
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
      for (const m of this.arm.elbowAccent) m.emissiveIntensity = 1 + 1.6 * g;
    }
    this.place();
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
