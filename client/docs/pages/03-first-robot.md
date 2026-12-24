---
title: Your first robot
group: Start
summary: Find an under-rated joint in the sample arm, see why it fails, and fit an actuator that holds.
---
The IDE ships with a six-joint pick-and-place arm whose elbow is under-rated on purpose. This page takes it from failure to a working joint, which is the loop pyros is built around.

## 1. Open it

On the home screen choose **Open the sample robot**. pyros copies the arm to `pyros-samples/pick_arm` in your home folder and opens it in the Design layout, with the robot in the middle, the Inspector on the right and the Torque Budget below. The forearm is painted orange.

## 2. Read the torque budget

{{figure torque-budget}}

The bar is the largest torque the joint needs while the arm accelerates its tool at {{set.accel}} m/s², anywhere in its range. The tick is the largest torque it needs to stand still. Both are shares of the rating in the file.

| Joint | Rated | Holding | Moving | Of rating |
| --- | ---: | ---: | ---: | ---: |
| `shoulder_pan` | {{arm.shoulder_pan.rated:0}} N·m | {{arm.shoulder_pan.holding:2}} N·m | {{arm.shoulder_pan.moving:2}} N·m | {{arm.shoulder_pan.used:0}}% |
| `shoulder_lift` | {{arm.shoulder_lift.rated:0}} N·m | {{arm.shoulder_lift.holding:2}} N·m | {{arm.shoulder_lift.moving:2}} N·m | {{arm.shoulder_lift.used:0}}% |
| `elbow` | {{arm.elbow.rated:0}} N·m | {{arm.elbow.holding:2}} N·m | {{arm.elbow.moving:2}} N·m | **{{arm.elbow.used:0}}%** |
| `wrist_1` | {{arm.wrist_1.rated:0}} N·m | {{arm.wrist_1.holding:2}} N·m | {{arm.wrist_1.moving:2}} N·m | {{arm.wrist_1.used:0}}% |
| `wrist_2` | {{arm.wrist_2.rated:0}} N·m | {{arm.wrist_2.holding:2}} N·m | {{arm.wrist_2.moving:2}} N·m | {{arm.wrist_2.used:0}}% |
| `wrist_3` | {{arm.wrist_3.rated:0}} N·m | {{arm.wrist_3.holding:2}} N·m | {{arm.wrist_3.moving:2}} N·m | {{arm.wrist_3.used:0}}% |

The base joint turns about a vertical axis, so gravity asks nothing of it: its whole requirement is acceleration, which a static calculation reports as zero.

## 3. See why the elbow fails

Click the elbow's row. The Inspector gives the numbers behind the verdict at the joint's worst pose:

$$
\tau_{\text{elbow}} = \underbrace{{{elbow.gravity:2}}}_{\text{gravity}} + \underbrace{{{elbow.inertia:2}}}_{\text{inertia}} = {{elbow.total:2}}\ \mathrm{N\,m} \;>\; {{arm.elbow.rated:2}}\ \mathrm{N\,m}
$$

It can't even hold the arm still: that takes {{arm.elbow.holding:2}} N·m, which is {{arm.elbow.held:0}}% of the rating. In the source, the same finding underlines the joint's `<limit>`:

```message
joint "elbow" cannot hold the arm itself: it needs {{arm.elbow.holding:1}} N·m just holding it at its worst pose, and is rated {{arm.elbow.rated:1}} N·m ({{arm.elbow.held:0}}% of rating) — at 0 kg payload, moving at 2 m/s²
```

## 4. Fit an actuator

Below the numbers the Inspector lists actuators that fit, lightest first. A part qualifies when its peak torque covers the moving requirement with the design margin, and its continuous torque covers holding with a quarter to spare:

$$
\tau_{\text{peak}} \ge {{set.margin}} \times {{arm.elbow.moving:2}} = {{part.need_peak:2}}\ \mathrm{N\,m},
\qquad
\tau_{\text{cont}} \ge 1.25 \times {{arm.elbow.holding:2}} = {{part.need_continuous:2}}\ \mathrm{N\,m}
$$

The first is the {{part.label}}: {{part.peak:0}} N·m peak, {{part.continuous:0}} N·m continuous, {{part.mass}} kg. Press **use**. pyros writes its rating into the file and records the part and its datasheet in a comment above the joint, then solves the arm again. The elbow now stands at {{part.holding:0}}% of its continuous rating and {{part.moving:0}}% of its peak, and the orange is gone.

## 5. Give it a payload

An unloaded arm is rarely the one you need. Click the payload in the bar at the bottom of the window and set 2 kg:

{{figure torque-budget-2kg}}

With the original motors the elbow and `wrist_1` can no longer hold the load, and the base and two wrist joints hold it but can't also accelerate it. This is the figure that sizes the robot, so state the payload before you trust any percentage.

## 6. Simulate it

Press **Sim** and choose MuJoCo. The arm runs in the 3D view with every actuator limited to its rating. With the original elbow it sags; with the new one it holds. Drag a joint's slider to command it, and watch its torque against its limit.

## Your own robot

**File › Open Folder** on your ROS 2 workspace, then open the URDF or the top-level xacro. If a joint has no `<limit effort>`, pyros can't judge it and says so. [Robot files](/docs/robot-files) explains what is read and how to get the most from it.
