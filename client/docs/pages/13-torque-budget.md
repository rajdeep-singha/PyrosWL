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

The arm starts from rest, so the term $\dot{\mathbf J}\dot{\mathbf q}$ is zero. Near a singularity a small move of the tool can swing the elbow at many times the tool's acceleration, which no controller does. So the whole move is slowed until no joint of the arm accelerates faster than the tool was meant to:

$$
\ddot{\mathbf q} \leftarrow \ddot{\mathbf q}\,\min\!\left(1,\ \frac{a}{\max_k \lVert\ddot{\mathbf p}_k\rVert}\right), \tag{2}
$$

where $\mathbf p_k$ is the origin of joint $k$.

## The search

For every joint pyros looks for two maxima over the whole range of the robot, the torque to stand still and the torque of six moves:

$$
\begin{aligned}
\tau_i^{\text{hold}} &= \max_{\mathbf q}\,\bigl\lvert g_i(\mathbf q)\bigr\rvert,\\
\tau_i^{\text{move}} &= \max_{\mathbf q,\,\ddot{\mathbf x}}\,\bigl\lvert\, [\mathbf M(\mathbf q)\,\ddot{\mathbf q}(\ddot{\mathbf x})]_i + g_i(\mathbf q) \,\bigr\rvert.
\end{aligned} \tag{3}
$$

At rest, torque is linear in acceleration, so a move and its reverse need one solution between them:

$$
\boldsymbol\tau(-\ddot{\mathbf q}) = 2\,\mathbf g(\mathbf q) - \boldsymbol\tau(\ddot{\mathbf q}). \tag{4}
$$

It starts from several thousand configurations drawn uniformly within the joint limits, from a fixed seed so that results repeat. The worst of them, for each joint, are then climbed to a maximum. Turning one joint while the others stay still, a holding torque has the form

$$
g_i(q_j) = a + b\cos q_j + c\sin q_j, \tag{5}
$$

so three evaluations give its exact maximum on that line, and the climb takes the joints in turn until nothing improves. The moving torque has no such form and is climbed by trying smaller and smaller steps.

Velocity is zero in the search. Peak acceleration happens at the start and the end of a move, where velocity vanishes, and the Coriolis term is small beside it for ordinary motions. To include it, evaluate a specific move: see [Trajectories and control](/docs/trajectories-and-control).

A search can miss the highest peak, so both figures are lower bounds. The holding torque is the firmer of the two. `physics_samples` sets the least number of starting configurations.

## Branching robots

A robot is solved whole. Every joint carries all that hangs beyond it: a waist carries both arms, and a camera on the first link weighs on the joint under it although it isn't on the way to the tool.

Limbs are moved one at a time, first the tool and then each other limb that has joints of its own, up to {{const.limbs}} of them, while the weight of the whole robot is carried. The payload stays at the tool point throughout. A joint reports the move that asks the most of it. Two arms accelerating in the same instant would ask a shared waist for more.

## Robots on legs

The body is held still in all of this, so a leg is worked out as if it hung from it. Standing, the same leg also carries the robot's weight, and that is not in these figures. pyros therefore gives a leg no verdict when it is strong enough to hang: the budget says that the weight isn't counted, the status bar shows no tick, and no motor is suggested. A leg that can't even hold itself is still marked. Legs are recognised by the names of their joints and links, such as hip, thigh, knee, calf, femur, tibia and ankle.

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
\text{utilisation} = \max\!\left(\frac{\tau^{\text{move}}}{\tau_{\max}},\ \frac{\tau^{\text{hold}}}{\tau_{\text{cont}}}\right). \tag{6}
$$

The peak rating is measured against moments, the continuous rating against holding, because heat accumulates while a joint stands still under load. The distinction in rows three and four is deliberate as well. If you state the motion, missing it is a failure. If pyros assumed it, the joint may still be the right one, and the finding only tells you where a controller will have to slow down.

## Suggested ratings

Where a joint is over its rating, pyros suggests

$$
\tau_{\text{suggested}} = {{set.margin}}\ \tau^{\text{move}}. \tag{7}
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

Torques in N·m. The elbow and `wrist_1` can't hold 2 kg. `wrist_2` and `wrist_3` hold it but have to slow down, and so does the base joint, just. Raising the elbow alone would not be enough, and because a larger motor adds mass that every joint below it carries, the arm should be solved again after each change.
