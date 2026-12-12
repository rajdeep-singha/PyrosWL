// The robot on the page is a real pyros design: public/robot/humanoid.json is
// written by the pyros engine (site/configurator/humanoid.py in the pyros repo).

export interface JointLoad {
  joint: string;        // hip_pitch, knee, … (both sides alike)
  part: string;
  brand: string;
  mass: number;
  holding: number;      // N·m, continuous: walking crouched, the robot on one leg
  moving: number;       // N·m, peak: on a stair, at 1.5 g, with pyros's 1.25 margin
  continuous: number;   // N·m, the part's continuous rating
  peak: number;         // N·m, the part's peak rating
  load: number;         // %, the larger of holding/continuous and moving/peak
}

export interface KneeOption {
  part: string;
  id: string;
  brand: string;
  glb: string;
  chosen: boolean;
  mass: number;         // the whole robot's, re-solved with this knee
  partMass: number;
  voltage: number;
  knee: JointLoad;
  joints: JointLoad[];
}

export interface Tote { glb: string; center: number[]; half: number[] }

export type JointInfo = Record<string, { type: string; child: string; axis: number[]; lower: number; upper: number }>;

export interface Robot {
  id: string;
  payload: number;
  mass: number;
  battery: number;      // Wh
  runtime: number;      // h
  speed: number;        // m/s
  glb: string;
  tote: Tote;
  jointInfo: JointInfo;
  joints: JointLoad[];
  brands: string[];
  bom: { part: string; qty: number }[];
  kneeAlts: KneeOption[];
}

export interface Humanoids {
  height: number;
  holdMargin: number;
  pose: Record<string, number>;
  dims: Record<string, number>;
  robots: Robot[];
}

export async function loadRobots(): Promise<Humanoids> {
  const r = await fetch("/robot/humanoid.json");
  return r.json();
}

// The peak need already carries pyros's margin (1.5 g × 1.25 on a stair);
// continuously a part should have 1.25× what walking asks of it.
export const HOLD_MARGIN = 1.25;

export type Verdict = "ok" | "near" | "over";

export function verdict(j: JointLoad): Verdict {
  if (j.holding > j.continuous || j.moving > j.peak) return "over";
  if (j.continuous < HOLD_MARGIN * j.holding) return "near";
  return "ok";
}

export function margin(j: JointLoad): number {
  return Math.min(j.continuous / Math.max(j.holding, 1e-9), j.moving ? j.peak / j.moving : Infinity);
}

export function verdictText(j: JointLoad): string {
  const v = verdict(j);
  if (v === "over") return "Can't hold it";
  if (v === "near") return "Holds, with too little margin";
  return `Holds, ${margin(j).toFixed(1)}× margin`;
}

export const JOINT_LABEL: Record<string, string> = {
  hip_pitch: "Hip pitch",
  hip_roll: "Hip roll",
  hip_yaw: "Hip yaw",
  knee: "Knee",
  ankle_pitch: "Ankle pitch",
  ankle_roll: "Ankle roll",
  waist_yaw: "Waist",
  shoulder_pitch: "Shoulder pitch",
  shoulder_roll: "Shoulder roll",
  shoulder_yaw: "Shoulder yaw",
  elbow: "Elbow",
};

export const fmtKg = (kg: number) => `${kg < 1 ? kg.toFixed(1) : kg % 1 ? kg.toFixed(1) : kg.toFixed(0)} kg`;
