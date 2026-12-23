---
title: Worst-case torque
group: Mathematics
summary: The load case, the search over poses, and the rules that turn a torque into a verdict.
---
A joint's torque depends on the pose, so a single pose proves nothing. The torque budget asks for the largest torque each joint sees anywhere in its range, for one stated load case.

## The load case

| Setting | Default | Meaning |
| --- | --- | --- |
| `payload_kg` | {{set.payload:0}} kg | The mass held at the tool point. |
| `tool_accel` | {{set.accel:0}} m/s² | How hard that mass is accelerated, in every direction, from every pose. |
| `move_accel` | unset | Instead of `tool_accel`: every joint accelerating at this many rad/s² at once. |

These settings decide every figure on the screen. A brisk pick-and-place move is about 2 m/s². A robot designed by pyros records the payload it was designed for in its own file, and that is used until you state another.

Why accelerate the tool rather than the joints? A fixed joint acceleration asks a one-metre arm for four times the tool acceleration it asks of a 25 cm one. A task is specified at the tool, so the default is too.

## From tool acceleration to joint accelerations

At each pose the tool point is pushed along one axis of the base frame, $\ddot{\mathbf x} = \pm a\,\hat{\mathbf e}_k$ for $k \in \{x, y, z\}$. The joint accelerations that achieve it are found from the linear Jacobian of the tool point, inverted with damping:

$$
\ddot{\mathbf q} = \mathbf J_v^{\mathsf T}\left(\mathbf J_v\mathbf J_v^{\mathsf T} + \lambda^2\mathbf 1\right)^{-1}\ddot{\mathbf x},\qquad \lambda = {{const.damping}}\ \mathrm m. \tag{1}
$$

The arm starts from rest, so the term $\dot{\mathbf J}\dot{\mathbf q}$ is zero. Near a singularity the damping keeps equation (1) from demanding an acceleration that would take unbounded torque. The effect is what a careful operator would choose: at full stretch the shoulder is asked for little and the wrist for more.

## The search

pyros draws $N = {{set.samples}}$ configurations uniformly within the joint limits, from a fixed seed. For each one it evaluates the holding torque and the torque of six moves:

$$
\tau_i^{\text{hold}} = \max_{\mathbf q}\,\bigl\lvert g_i(\mathbf q)\bigr\rvert,\qquad
\tau_i^{\text{move}} = \max_{\mathbf q,\,\ddot{\mathbf x}}\,\bigl\lvert\, [\mathbf M(\mathbf q)\,\ddot{\mathbf q}(\ddot{\mathbf x})]_i + g_i(\mathbf q) \,\bigr\rvert. \tag{2}
$$

At rest, torque is linear in acceleration, so a move and its reverse need one solution between them:

$$
\boldsymbol\tau(-\ddot{\mathbf q}) = 2\,\mathbf g(\mathbf q) - \boldsymbol\tau(\ddot{\mathbf q}). \tag{3}
$$

Velocity is zero in the search. Peak acceleration happens at the start and the end of a move, where velocity vanishes, and the Coriolis term is small beside it for ordinary motions. To include it, evaluate a specific move: see [Trajectories and control](/docs/trajectories-and-control).

A sampled maximum is a lower bound on the true one. For the sample arm with 2 kg, ten times as many poses raise the figures of the shoulder lift, elbow and wrists by {{finer.low:0}} to {{finer.high:0}}%, and that of the base joint, which sees only acceleration, by {{finer.pan:0}}%. The design margin exists partly for this. `physics_samples` raises the number of poses, at a proportional cost in time.

## Branching robots

A robot with two arms or four legs has several root-to-tip chains. Each is solved by itself, up to sixteen of them. A joint shared by several chains, such as a waist, reports the chain that asks the most of it, and the hover text says how many branches it carries. When all of them load together the real requirement is higher.

## Verdicts

Let $\tau_{\max}$ be the joint's effort limit, and $\tau_{\text{cont}}$ the continuous rating of its actuator where the file records the part. The first rule that applies decides:

| Condition | Verdict | Shown as |
| --- | --- | --- |
| $\tau^{\text{hold}} > \tau_{\max}$ | It can't hold the payload | Error |
| $\tau^{\text{hold}} > \tau_{\text{cont}}$ | It holds the payload only for moments | Error |
| $\tau^{\text{move}} > \tau_{\max}$, the motion stated by you | It can't make the motion | Error |
| $\tau^{\text{move}} > \tau_{\max}$, the motion assumed | It holds, but has to slow down at its worst pose | Warning |
| utilisation at or above {{set.near:0}}% | Little margin | Warning |
| utilisation at or below {{set.oversized:0}}% | Larger than the job needs | Hint |

where

$$
\text{utilisation} = \max\!\left(\frac{\tau^{\text{move}}}{\tau_{\max}},\ \frac{\tau^{\text{hold}}}{\tau_{\text{cont}}}\right). \tag{4}
$$

The peak rating is measured against moments, the continuous rating against holding, because heat accumulates while a joint stands still under load. The distinction in rows three and four is deliberate as well. If you state the motion, missing it is a failure. If pyros assumed it, the joint may still be the right one, and the finding only tells you where a controller will have to slow down.

## Suggested ratings

Where a joint is over its rating, pyros suggests

$$
\tau_{\text{suggested}} = {{set.margin}}\ \tau^{\text{move}}. \tag{5}
$$

The margin of {{set.margin}} covers what the rigid-body model leaves out, friction and transmission loss above all, and the payload growing later. For the sample elbow it gives {{set.margin}} × {{arm.elbow.moving:2}} = {{arm.elbow.suggested:2}} N·m.

## The sample arm with 2 kg

| Joint | Rated | Holding | Moving | Utilisation | Suggested |
| --- | ---: | ---: | ---: | ---: | ---: |
| `shoulder_pan` | {{arm2.shoulder_pan.rated:0}} | {{arm2.shoulder_pan.holding:2}} | {{arm2.shoulder_pan.moving:2}} | {{arm2.shoulder_pan.used:0}}% | {{arm2.shoulder_pan.suggested:1}} |
| `shoulder_lift` | {{arm2.shoulder_lift.rated:0}} | {{arm2.shoulder_lift.holding:2}} | {{arm2.shoulder_lift.moving:2}} | {{arm2.shoulder_lift.used:0}}% | {{arm2.shoulder_lift.suggested:1}} |
| `elbow` | {{arm2.elbow.rated:0}} | {{arm2.elbow.holding:2}} | {{arm2.elbow.moving:2}} | {{arm2.elbow.used:0}}% | {{arm2.elbow.suggested:1}} |
| `wrist_1` | {{arm2.wrist_1.rated:0}} | {{arm2.wrist_1.holding:2}} | {{arm2.wrist_1.moving:2}} | {{arm2.wrist_1.used:0}}% | {{arm2.wrist_1.suggested:1}} |
| `wrist_2` | {{arm2.wrist_2.rated:0}} | {{arm2.wrist_2.holding:2}} | {{arm2.wrist_2.moving:2}} | {{arm2.wrist_2.used:0}}% | {{arm2.wrist_2.suggested:1}} |
| `wrist_3` | {{arm2.wrist_3.rated:0}} | {{arm2.wrist_3.holding:2}} | {{arm2.wrist_3.moving:2}} | {{arm2.wrist_3.used:0}}% | {{arm2.wrist_3.suggested:1}} |

Torques in N·m. The elbow and `wrist_1` are over: they can't hold 2 kg. `wrist_2` and `wrist_3` hold it but have to slow down. Raising the elbow alone would not be enough, and because a larger motor adds mass that every joint below it carries, the arm should be solved again after each change.
