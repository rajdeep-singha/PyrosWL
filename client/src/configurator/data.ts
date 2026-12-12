// The robot on the page is ANYbotics' open model of ANYmal B, checked by
// pyros: public/robot/anymal.json is written by site/configurator/anymal.py
// in the pyros repo. The loads are measured in MuJoCo; the ratings are the
// makers' published numbers.

export interface JointLoad {
  joint: string;        // HAA, HFE, KFE (the worst of the four legs)
  part: string;
  brand: string;
  mass: number;
  holding: number;      // N·m, standing with the payload on its back (MuJoCo)
  moving: number;       // N·m, trotting: two legs carry what four did
  continuous: number;   // N·m, the part's continuous rating
  peak: number;         // N·m, the part's peak rating
  load: number;         // %, the larger of holding/continuous and moving/peak
}

export interface KneeOption {
  part: string;
  id: string;
  brand: string;
  glb: string;
  stock: boolean;       // the part ANYmal B ships with
  chosen: boolean;      // pyros's pick: the lightest part that holds
  mass: number;         // the whole robot's, with this knee
  partMass: number;
  voltage: number;
  knee: JointLoad;
  joints: JointLoad[];
}

export interface Box { glb: string; center: number[]; half: number[] }

export type JointInfo = Record<string, { type: string; child: string; axis: number[]; lower: number; upper: number }>;

export interface Robot {
  id: string;
  payload: number;
  mass: number;
  payloadBox: Box;
  jointInfo: JointInfo;
  kneeAlts: KneeOption[];
}

export interface Fleet {
  robot: string;
  maker: string;
  holdMargin: number;
  pose: Record<string, number>;
  dims: Record<string, number>;
  focus: string;        // the leg the camera goes to
  trot: number;         // m/s
  robots: Robot[];
}

export async function loadRobots(): Promise<Fleet> {
  const r = await fetch("/robot/anymal.json");
  return r.json();
}

// Continuously a part should have 1.25× what standing asks of it.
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
  if (v === "over") return j.holding > j.continuous ? "Over its continuous rating" : "Over its peak rating";
  if (v === "near") return "Within rating, under 1.25× margin";
  return `Holds, ${margin(j).toFixed(1)}× margin`;
}

export const JOINT_LABEL: Record<string, string> = {
  HAA: "Hip abduction",
  HFE: "Hip flexion",
  KFE: "Knee",
};

export const fmtKg = (kg: number) => `${kg < 1 ? kg.toFixed(1) : kg % 1 ? kg.toFixed(1) : kg.toFixed(0)} kg`;
