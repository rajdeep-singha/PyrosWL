// The arms on the page are real pyros designs: public/robot/arms.json is
// written by the pyros engine (site/configurator/export.py in the pyros repo).

export interface JointLoad {
  joint: string;
  part: string;
  brand: string;
  mass: number;
  holding: number;      // N·m, the payload held still at the worst pose
  moving: number;       // N·m, moved at 2 m/s²
  continuous: number;   // N·m, the part's continuous rating
  peak: number;         // N·m, the part's peak rating
  load: number;         // %, the larger of holding/continuous and moving/peak
}

export interface ElbowOption {
  part: string;
  id: string;
  glb: string;
  chosen: boolean;
  mass: number;
  elbow: JointLoad;
  joints: JointLoad[];
}

export interface Arm {
  id: string;
  payload: number;
  reach: number;
  mass: number;
  glb: string;
  joints: JointLoad[];
  jointInfo: Record<string, { type: string; child: string; axis: number[]; lower: number; upper: number }>;
  brands: string[];
  bom: { part: string; qty: number }[];
  made: number;
  gripper: string | null;
  strengthOk: boolean;
  elbowAlts: ElbowOption[];
}

export interface Arms { reach: number; arms: Arm[] }

export async function loadArms(): Promise<Arms> {
  const r = await fetch("/robot/arms.json");
  return r.json();
}

// pyros's own margins: a part holds 1.25× the holding torque continuously
// and reaches 1.4× the moving torque at its peak.
export const HOLD_MARGIN = 1.25;
export const PEAK_MARGIN = 1.4;

export type Verdict = "ok" | "near" | "over";

export function verdict(j: JointLoad): Verdict {
  if (j.holding > j.continuous || j.moving > j.peak) return "over";
  if (j.continuous < HOLD_MARGIN * j.holding || j.peak < PEAK_MARGIN * j.moving) return "near";
  return "ok";
}

export function verdictText(j: JointLoad): string {
  const v = verdict(j);
  if (v === "over") return "Can't hold it";
  if (v === "near") return "Holds, with too little margin";
  const m = Math.min(j.continuous / Math.max(j.holding, 1e-9), j.peak / Math.max(j.moving, 1e-9));
  return `Holds, ${m.toFixed(1)}× margin`;
}

export const JOINT_LABEL: Record<string, string> = {
  shoulder_pan_joint: "Base",
  shoulder_lift_joint: "Shoulder",
  elbow_joint: "Elbow",
  wrist_1_joint: "Wrist 1",
  wrist_2_joint: "Wrist 2",
  wrist_3_joint: "Wrist 3",
};

// Which link carries which joint's actuator (an actuator's housing sits on
// the link before its joint).
export const ACTUATOR_LINK: Record<string, string> = {
  base_link_inertia: "shoulder_pan_joint",
  shoulder_link: "shoulder_lift_joint",
  upper_arm_link: "elbow_joint",
  forearm_link: "wrist_1_joint",
  wrist_1_link: "wrist_2_joint",
  wrist_2_link: "wrist_3_joint",
};

export const fmtKg = (kg: number) => `${kg < 1 ? kg.toFixed(1) : kg % 1 ? kg.toFixed(1) : kg.toFixed(0)} kg`;
