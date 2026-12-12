// The 3D stage: one renderer, one robot at a time, a camera the page drives.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type Box, type JointInfo, type JointLoad, verdict } from "./data";

const COLOURS = { ok: new THREE.Color("#5fcf8a"), near: new THREE.Color("#e6b43c"), over: new THREE.Color("#e5675f") };
const RING = new THREE.Color("#8f959b");

// What each part is made of, by the material name the exporter gives it.
function finish(name: string): THREE.MeshStandardMaterial | null {
  switch (name) {
    case "shell":    // the body's panels: pyros white, satin
      return new THREE.MeshPhysicalMaterial({ color: "#e4e3df", roughness: 0.4, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.3 });
    case "cover":    // the legs' moulded protectors
      return new THREE.MeshPhysicalMaterial({ color: "#d6d6d2", roughness: 0.5, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.45 });
    case "alloy_dark":
      return new THREE.MeshStandardMaterial({ color: "#7d8288", roughness: 0.4, metalness: 0.7 });
    case "dark":
      return new THREE.MeshPhysicalMaterial({ color: "#2a2d31", roughness: 0.45, metalness: 0.4, clearcoat: 0.2, clearcoatRoughness: 0.5 });
    case "alloy":    // the drives' bodies: bead-blasted aluminium
      return new THREE.MeshStandardMaterial({ color: "#c4c8cc", roughness: 0.38, metalness: 0.75 });
    case "accent_sky": // pyros sky, on the drives' caps and the frame's trim
      return new THREE.MeshPhysicalMaterial({ color: "#7dd3fc", roughness: 0.4, metalness: 0.05, clearcoat: 0.3, clearcoatRoughness: 0.4 });
    case "copper":
      return new THREE.MeshStandardMaterial({ color: "#b8734c", roughness: 0.35, metalness: 0.9 });
    case "estop":
      return new THREE.MeshStandardMaterial({ color: "#b81f19", roughness: 0.4, metalness: 0 });
    case "estop_ring":
      return new THREE.MeshStandardMaterial({ color: "#d9a632", roughness: 0.45, metalness: 0 });
    case "payload":  // a hard case, graphite
      return new THREE.MeshStandardMaterial({ color: "#2e3237", roughness: 0.55, metalness: 0.1 });
    case "payload_lid":
      return new THREE.MeshStandardMaterial({ color: "#3a3f45", roughness: 0.5, metalness: 0.1 });
    case "visor":    // smoked glass over the cameras
      return new THREE.MeshPhysicalMaterial({ color: "#07080a", roughness: 0.08, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
    case "hand":
      return new THREE.MeshStandardMaterial({ color: "#202226", roughness: 0.62, metalness: 0.1 });
    case "rubber":
      return new THREE.MeshStandardMaterial({ color: "#111214", roughness: 0.92, metalness: 0 });
    case "tote":
      return new THREE.MeshStandardMaterial({ color: "#3a4d60", roughness: 0.62, metalness: 0 });
    case "tote_lid":
      return new THREE.MeshStandardMaterial({ color: "#2f4152", roughness: 0.55, metalness: 0 });
    case "housing":  // the actuator body: anodised, graphite
      return new THREE.MeshPhysicalMaterial({ color: "#2b2e32", roughness: 0.42, metalness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.5 });
    case "flange":   // machined aluminium
      return new THREE.MeshStandardMaterial({ color: "#c9cdd1", roughness: 0.3, metalness: 1 });
    case "cap":
      return new THREE.MeshStandardMaterial({ color: "#1a1b1d", roughness: 0.62, metalness: 0.2 });
    case "bolts":    // black oxide
      return new THREE.MeshStandardMaterial({ color: "#2a2a2c", roughness: 0.38, metalness: 0.85 });
    case "accent":   // a thin brushed ring; the knee's takes its verdict colour on the Actuators step
      return new THREE.MeshStandardMaterial({ color: RING, roughness: 0.32, metalness: 0.9 });
  }
  return null;
}

export const view = { az: 0.62, el: 0.12 };   // the overview's camera, rad (0: straight at its front)

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Group>>();
const creased = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

export function preload(url: string): Promise<THREE.Group> {
  let p = cache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then((g) => g.scene);
    cache.set(url, p);
  }
  return p;
}

type Joint = { node: THREE.Object3D; axis: THREE.Vector3; rest: THREE.Quaternion; kind: string };

export interface RobotView {
  root: THREE.Group;          // y-up, facing +z, standing on the floor
  joints: Map<string, Joint>;
  pose: Record<string, number>;
  foot: THREE.Object3D;       // a foot's centre; the page stands it on the floor
  footRadius: number;
  knee: THREE.Group;          // the focus knee's actuator, about its own axis
  kneeAxis: THREE.Vector3;
  kneeRadius: number;         // m
  shell: THREE.MeshStandardMaterial[];   // that leg's covers, for X-ray
  kneeAccent: THREE.MeshStandardMaterial[];
  kneeColour: THREE.Color;
}

function owner(o: THREE.Object3D): { link: string; visual: string } | null {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    const m = /^V__(.+?)__(.*)$/.exec(p.name);
    if (m) return { link: m[1], visual: m[2] };
  }
  return null;
}

/** Build the robot from its glTF and its payload: materials, the case on its back, the knee ready to turn. */
export function makeRobot(src: THREE.Group, payload: THREE.Group | null, d: {
  info: JointInfo; pose: Record<string, number>; dims: Record<string, number>; box: Box | null; knee: JointLoad | null;
  focus: string;
}): RobotView {
  const FOCUS = d.focus;
  const scene = src.clone(true);
  const model = new THREE.Group();
  model.rotation.x = -Math.PI / 2;     // URDF z-up to y-up
  model.add(scene);
  const root = new THREE.Group();
  root.rotation.y = -Math.PI / 2;      // facing +z: its left toward +x
  root.add(model);
  const byName = new Map<string, THREE.Object3D>();
  scene.traverse((o) => { byName.set(o.name, o); if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  if (payload && d.box) {
    const t = payload.clone(true);
    t.position.set(d.box.center[0], d.box.center[1], d.box.center[2]);
    t.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    byName.get("L__base")?.add(t);
  }
  const joints: RobotView["joints"] = new Map();
  for (const [name, j] of Object.entries(d.info)) {
    if (j.type !== "revolute") continue;
    const node = byName.get(`L__${j.child}`);
    if (!node) continue;
    const kind = name.replace(/^(LF|RF|LH|RH)_/, "");
    joints.set(name, { node, axis: new THREE.Vector3(...j.axis).normalize(), rest: node.quaternion.clone(), kind });
  }
  // Materials by name, one of each; the CAD meshes carry no normals, so
  // they get creased ones (smooth on curves, sharp at edges).
  const made = new Map<string, THREE.MeshStandardMaterial>();
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  for (const mesh of meshes) {
    const own = owner(mesh);
    if (own && !own.visual.startsWith("payload") && (own.visual.startsWith("act_") || !mesh.geometry.attributes.normal)) {
      let g = creased.get(mesh.geometry);
      if (!g) { g = toCreasedNormals(mesh.geometry, THREE.MathUtils.degToRad(35)); creased.set(mesh.geometry, g); }
      mesh.geometry = g;
    } else if (!mesh.geometry.attributes.normal) {
      mesh.geometry.computeVertexNormals();
    }
    const name = (mesh.material as THREE.Material).name;
    if (!made.has(name)) { const m = finish(name); if (m) { m.name = name; made.set(name, m); } }
    const m = made.get(name);
    if (m) mesh.material = m;
  }
  // the focus leg's covers, for X-ray; its knee's ring, for the verdict
  const thighLink = `${FOCUS}_THIGH`, shankLink = `${FOCUS}_SHANK`;
  const shell: THREE.MeshStandardMaterial[] = [];
  const kneeAccent: THREE.MeshStandardMaterial[] = [];
  for (const mesh of meshes) {
    const own = owner(mesh);
    if (!own) continue;
    if ((own.link === thighLink || own.link === shankLink) && !own.visual.startsWith("act_")) {
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      m.transparent = true;    // always: switching it would recompile the shader mid-move
      mesh.material = m;
      shell.push(m);
    }
    if (own.link === thighLink && own.visual === "act_knee_accent") {
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      mesh.material = m;
      kneeAccent.push(m);
    }
  }
  const kneeColour = d.knee ? COLOURS[verdict(d.knee)].clone() : RING.clone();
  // the knee actuator, gathered to turn about its axis
  const thigh = byName.get(`L__${thighLink}`)!;
  const kneeJoint = byName.get(`J__${FOCUS}_KFE`)!;
  const knee = new THREE.Group();
  knee.position.copy(kneeJoint.position);
  thigh.add(knee);
  const parts = thigh.children.filter((c) => /__act_knee_/.test(c.name));
  parts.forEach((p) => knee.attach(p));
  const box = new THREE.Box3();
  parts.forEach((p) => box.expandByObject(p));
  const size = new THREE.Vector3();
  box.getSize(size);
  const robot: RobotView = {
    root, joints, pose: d.pose, foot: byName.get(`P__${FOCUS}_foot`)!, footRadius: d.dims.foot,
    knee, kneeAxis: new THREE.Vector3(...d.info[`${FOCUS}_KFE`].axis).normalize(),
    kneeRadius: Math.max(size.x, size.y, size.z) / 2, shell, kneeAccent, kneeColour,
  };
  pose(robot, 0);
  return robot;
}

const q = new THREE.Quaternion();
const v = new THREE.Vector3();
/** Stand the robot in its pose, breathing slightly with time `t` (s), its feet on the floor. */
export function pose(r: RobotView, t: number) {
  const b = Math.sin(t * 0.8);
  for (const [name, j] of r.joints) {
    let a = r.pose[name] ?? 0;
    const s = Math.sign(a) || 1;
    if (j.kind === "KFE") a += 0.03 * b * s;
    else if (j.kind === "HFE") a += 0.015 * b * s;
    q.setFromAxisAngle(j.axis, a);
    j.node.quaternion.copy(j.rest).multiply(q);
  }
  r.root.updateMatrixWorld(true);
  r.foot.getWorldPosition(v);
  r.root.position.y += r.footRadius - v.y;
  r.root.updateMatrixWorld(true);
}

export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(18, 1, 0.05, 50);
  robot: RobotView | null = null;
  // driven by the page
  zoom = 0;            // 0 the whole robot, 1 the knee
  push = 0;            // the dolly into the knee before the IDE opens
  focusX = 0.5;        // where the knee lands on screen at full zoom, × width
  focusY = 0.5;        // and × height
  carW = 0.4;          // the robot's width, × viewport width, at most
  carH = 0.8;          // its height, × viewport height, at most
  centerX = 0.5;       // its centre on screen, × width
  centerY = 0.5;       // and × height
  spin = 0;            // the knee actuator's turn, rad
  ghost = 0;           // 0 solid, 1 the knee's covers X-rayed
  private w = 1;
  private h = 1;
  private clock = performance.now();
  private box = new THREE.Box3();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    // a studio: a big soft key from the front left, a fill, and a light behind for the edges
    const key = new THREE.DirectionalLight("#ffffff", 2.4);
    key.position.set(2.2, 4.6, 2.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 0.5, far: 12 });
    key.shadow.radius = 9;
    key.shadow.blurSamples = 16;
    key.shadow.bias = -0.0005;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight("#ffffff", 0.5);
    fill.position.set(-2.8, 1.2, 1.6);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight("#ffffff", 1.9);
    rim.position.set(-1.0, 2.6, -3.4);
    this.scene.add(rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.6 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    // a faint pool of light on the floor, fading to black
    const g = document.createElement("canvas");
    g.width = g.height = 256;
    const cx = g.getContext("2d")!;
    const grad = cx.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.4)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    cx.fillStyle = grad;
    cx.fillRect(0, 0, 256, 256);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(g), transparent: true, depthWrite: false, color: "#ffffff", opacity: 0.07 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.001;
    this.scene.add(pool);
  }

  setRobot(r: RobotView) {
    if (this.robot) this.scene.remove(this.robot.root);
    this.robot = r;
    this.scene.add(r.root);
    pose(r, 0);
    // the camera keeps the first robot's framing: a heavier one looks heavier
    if (this.box.isEmpty()) this.box.setFromObject(r.root);
  }

  resize(w: number, h: number) {
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
  }

  /** The focus knee's world position. */
  focus(out = new THREE.Vector3()): THREE.Vector3 {
    return this.robot ? this.robot.knee.getWorldPosition(out) : out.set(0, 0, 0);
  }

  /** Screen position (CSS px) of a world point. */
  toScreen(p: THREE.Vector3): { x: number; y: number } {
    const s = p.clone().project(this.camera);
    return { x: (s.x + 1) / 2 * this.w, y: (1 - s.y) / 2 * this.h };
  }

  /** The knee actuator's radius on screen, px. */
  focusRadiusPx(): number {
    if (!this.robot) return 40;
    const e = this.focus();
    const a = this.toScreen(e);
    const up = this.camera.up.clone().normalize().multiplyScalar(this.robot.kneeRadius);
    const b = this.toScreen(e.clone().add(up));
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private place(t: number) {
    const size = new THREE.Vector3(); this.box.getSize(size);
    const center = new THREE.Vector3(); this.box.getCenter(center);
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const z = THREE.MathUtils.clamp(this.zoom, 0, 1);
    // The overview is three-quarter and drifts a little; the zoom swings
    // round to look along the knee's axis, at its actuator's face.
    const k = 1 - THREE.MathUtils.smoothstep(z, 0, 1);
    const az = (view.az + 0.05 * Math.sin(t * 0.13)) * k + (Math.PI / 2 - 0.18) * (1 - k);
    const el = view.el * k + 0.04 * (1 - k);
    const projW = Math.abs(size.x * Math.cos(az)) + Math.abs(size.z * Math.sin(az));
    const distW = projW / this.carW / this.camera.aspect / 2 / Math.tan(fov / 2);
    const distH = (size.y + size.z * Math.abs(Math.sin(el))) / this.carH / 2 / Math.tan(fov / 2);
    const dist = Math.max(distW, distH);
    const target = center.clone().lerp(this.focus(), z);
    const d = dist / (1 + 2.3 * z + this.push * 1.6);
    this.camera.position.set(target.x + d * Math.sin(az) * Math.cos(el), target.y + d * Math.sin(el), target.z + d * Math.cos(az) * Math.cos(el));
    this.camera.lookAt(target);
    const sx = THREE.MathUtils.lerp(this.centerX, this.focusX, z);
    const sy = THREE.MathUtils.lerp(this.centerY, this.focusY, z);
    this.camera.setViewOffset(this.w, this.h, (0.5 - sx) * this.w, (0.5 - sy) * this.h, this.w, this.h);
    this.camera.updateProjectionMatrix();
  }

  frame(now = performance.now()) {
    const t = (now - this.clock) / 1000;
    const r = this.robot;
    if (r) {
      pose(r, t);
      r.knee.quaternion.setFromAxisAngle(r.kneeAxis, this.spin);
      const g = THREE.MathUtils.clamp(this.ghost, 0, 1);
      for (const m of r.shell) {
        m.opacity = 1 - 0.88 * g;
        m.depthWrite = g < 0.4;
      }
      for (const m of r.kneeAccent) {
        m.color.copy(RING).lerp(r.kneeColour, g);
        m.emissive.copy(r.kneeColour).multiplyScalar(0.4 * g);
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

/** A still of a robot on a light ground, three-quarter view, for the Build section. */
export async function lightStill(robot: RobotView, w: number, h: number): Promise<string> {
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
  key.position.set(1.6, 5, 2.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 8;
  Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5 });
  scene.add(key);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.12 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  scene.add(robot.root);
  pose(robot, 0);
  const box = new THREE.Box3().setFromObject(robot.root);
  const size = new THREE.Vector3(); box.getSize(size);
  const c = new THREE.Vector3(); box.getCenter(c);
  const cam = new THREE.PerspectiveCamera(20, w / h, 0.05, 50);
  const dist = size.length() / 2 / Math.sin(THREE.MathUtils.degToRad(10)) * 0.84;
  cam.position.set(c.x + dist * 0.62, c.y + dist * 0.22, c.z + dist * 0.75);
  cam.lookAt(c);
  r.render(scene, cam);
  scene.remove(robot.root);
  // crop to what was drawn, the shadow included, so the robot fills its box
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
