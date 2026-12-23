// Real numbers, not a mock-up: pyros's torque_budget on a six-axis arm it designed for 5 kg at 0.85 m reach,
// run for every payload from 0 to 15 kg (worst of 400 poses, moved at 2 m/s²). `need` is in N·m, indexed by kg,
// and `rated` is the fitted part's rating in the same case, so need / rated is the percentage the app shows.
// `fit` is a stronger part the app's "Actuators that fit" offers for that joint, with its continuous rating.
export type Joint = { name: string; say: string; rated: number; need: number[]; fit?: { part: string; rated: number } };

export const MAX_KG = 15;

export const ARM: Joint[] = [
  { name: "shoulder_pan_joint", say: "the base", rated: 73, need: [25.02, 25.42, 26.05, 26.73, 27.4, 28.07, 28.74, 29.41, 30.09, 32.08, 34.23, 36.38, 38.52, 40.67, 42.82, 44.97] },
  { name: "shoulder_lift_joint", say: "the shoulder", rated: 330, need: [90.11, 101.09, 112.08, 123.06, 134.04, 145.02, 156, 166.98, 177.96, 188.94, 199.92, 210.9, 221.88, 232.86, 243.84, 254.82] },
  { name: "elbow_joint", say: "the elbow", rated: 92, need: [32.26, 38.92, 46.16, 53.39, 60.62, 67.85, 75.08, 82.31, 89.55, 96.78, 104.01, 111.24, 118.47, 125.7, 132.94, 140.17], fit: { part: "Harmonic Drive SHA32A-101-SG", rated: 178 } },
  { name: "wrist_1_joint", say: "wrist 1", rated: 43, need: [6.42, 9.52, 12.84, 16.27, 19.7, 23.21, 26.73, 30.25, 33.76, 37.28, 40.8, 44.31, 47.83, 51.34, 54.86, 58.38], fit: { part: "Harmonic Drive SHA25A-101-SG", rated: 81 } },
  { name: "wrist_2_joint", say: "wrist 2", rated: 43, need: [2.46, 5.37, 8.29, 11.21, 14.15, 17.08, 20.02, 22.96, 25.89, 28.83, 31.77, 34.7, 37.64, 40.57, 43.51, 46.45], fit: { part: "Harmonic Drive SHA25A-101-SG", rated: 81 } },
  { name: "wrist_3_joint", say: "wrist 3", rated: 21, need: [0, 0.39, 0.78, 1.18, 1.57, 1.96, 2.35, 2.74, 3.14, 3.53, 3.92, 4.31, 4.7, 5.1, 5.49, 5.88] },
];

/** Share of its motor's rating a joint uses at a payload, as the app shows it. */
export const pct = (j: Joint, kg: number) => Math.round((j.need[kg] / j.rated) * 100);
export const stateOf = (p: number) => (p > 100 ? "over" : p >= 85 ? "near" : "ok");
