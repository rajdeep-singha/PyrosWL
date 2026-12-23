---
title: Kinematics
group: Mathematics
summary: Forward kinematics, the geometric Jacobian, manipulability, conditioning, damped inverse kinematics and the reachable workspace.
---
## Forward kinematics

Each joint contributes a fixed transform from its URDF origin, followed by its own motion. In homogeneous form,

$$
{}^{i-1}\mathbf T_i(q_i) = \begin{cases}
\begin{bmatrix} \mathbf R_{o,i} & \mathbf p_{o,i} \\ \mathbf 0^{\mathsf T} & 1 \end{bmatrix}
\begin{bmatrix} \mathbf R(\hat{\mathbf z}_i, q_i) & \mathbf 0 \\ \mathbf 0^{\mathsf T} & 1 \end{bmatrix}
& \text{revolute,} \\[18pt]
\begin{bmatrix} \mathbf R_{o,i} & \mathbf p_{o,i} + \mathbf R_{o,i}\,q_i\hat{\mathbf z}_i \\ \mathbf 0^{\mathsf T} & 1 \end{bmatrix}
& \text{prismatic.} \end{cases} \tag{1}
$$

The pose of link $k$ in the base frame is the product along the chain, $\,{}^0\mathbf T_k = \prod_{i=1}^{k} {}^{i-1}\mathbf T_i(q_i)$.

## The geometric Jacobian

The Jacobian maps joint rates to the velocity of the tip, $[\,\mathbf v^{\mathsf T}\ \boldsymbol\omega^{\mathsf T}\,]^{\mathsf T} = \mathbf J(\mathbf q)\,\dot{\mathbf q}$. With every vector expressed in the base frame, and $\mathbf p_e$ the position of the tip, its columns are

$$
\mathbf J_i = \begin{bmatrix} \hat{\mathbf z}_i \times (\mathbf p_e - \mathbf p_i) \\ \hat{\mathbf z}_i \end{bmatrix}
\ \text{(revolute)},\qquad
\mathbf J_i = \begin{bmatrix} \hat{\mathbf z}_i \\ \mathbf 0 \end{bmatrix}
\ \text{(prismatic)}. \tag{2}
$$

{{figure jacobian}}

This is the convention of KDL and Pinocchio's `LOCAL_WORLD_ALIGNED` frame, so results compare directly. By the principle of virtual work the same matrix maps a wrench at the tip to joint torques, $\boldsymbol\tau = \mathbf J^{\mathsf T}\mathbf w$.

## Manipulability and conditioning

Let $\sigma_1 \ge \dots \ge \sigma_r$ be the singular values of $\mathbf J$. Yoshikawa's manipulability is the volume of the velocity ellipsoid, up to a constant:

$$
w(\mathbf q) = \prod_{k=1}^{r}\sigma_k \;=\; \sqrt{\det\!\left(\mathbf J\mathbf J^{\mathsf T}\right)} \quad \text{for } n \ge 6. \tag{3}
$$

pyros uses the product, which stays meaningful for arms with fewer than six joints, where the determinant is identically zero. The condition number compares the best and worst directions:

$$
\kappa(\mathbf q) = \frac{\sigma_{\max}}{\sigma_{\min}}. \tag{4}
$$

| $\kappa$ | Reading |
| --- | --- |
| below 50 | Well conditioned |
| 50 to 200 | Borderline: errors and noise are amplified |
| above 200 | Near a singularity |

Both mix metres and radians, so compare them across poses of one robot, not between robots. For the sample arm at $\mathbf q = (0,\,-0.6,\,1.2,\,0.4,\,0.5,\,0)$, $w = {{kin.w:5}}$ and $\kappa = {{kin.kappa:1}}$.

## Inverse kinematics

Position targets are solved by damped least squares (Levenberg–Marquardt). With the error $\mathbf e = \mathbf p_{\text{target}} - \mathbf p_e(\mathbf q)$ and $\mathbf J_v$ the three linear rows of the Jacobian, each iteration takes the step

$$
\Delta\mathbf q = \mathbf J_v^{\mathsf T}\left(\mathbf J_v\mathbf J_v^{\mathsf T} + \lambda^2\mathbf 1\right)^{-1}\mathbf e, \qquad \lambda = {{const.ik_damping}}\ \mathrm m. \tag{5}
$$

The damping $\lambda$ bounds the step where $\mathbf J_v$ loses rank and an exact inverse would diverge. The step is scaled so that no joint moves more than {{const.ik_step}} rad, and the result is projected onto the joint limits. Iteration stops at an error below {{const.ik_tol_mm:1}} mm or after {{const.ik_iters}} steps.

The solver reports whether it converged, the remaining error, the manipulability at the solution and any joint resting on a limit. It fixes position only: orientation is left free. From the zero pose, the target $(0.25,\ 0.10,\ 0.30)$ m takes the sample arm {{kin.ik_iters}} iterations and leaves {{kin.ik_mm:3}} mm.

```
pyros compute-ik pick_arm.urdf --x 0.25 --y 0.10 --z 0.30
```

## Workspace

The reachable set is estimated by sampling. pyros draws {{const.ws_samples}} configurations uniformly within the joint limits, from a fixed seed so that results repeat, and reports the largest distance from the base, the bounding box of the tip positions, the mean of $w$ and the fraction of samples with $w < 10^{-3}$, which counts as singular. The sample arm reaches {{kin.reach:3}} m, and {{kin.horizontal:3}} m horizontally.

A sampled maximum is a lower bound: the true reach is at least this.
