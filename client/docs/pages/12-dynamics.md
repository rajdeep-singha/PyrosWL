---
title: Dynamics
group: Mathematics
summary: Inverse dynamics by the recursive Newton–Euler algorithm, the mass matrix, the payload and the split of a torque into its causes.
---
The torque a joint needs has three causes: the inertia of what it accelerates, the velocity-dependent coupling between joints, and gravity. For a rigid-body chain they add up to the manipulator equation:

$$
\boldsymbol\tau = \mathbf M(\mathbf q)\,\ddot{\mathbf q} + \mathbf C(\mathbf q,\dot{\mathbf q})\,\dot{\mathbf q} + \mathbf g(\mathbf q). \tag{1}
$$

pyros evaluates it without forming $\mathbf M$ or $\mathbf C$, by the recursive Newton–Euler algorithm (Luh, Walker and Paul, 1980), in time proportional to the number of joints.

## Outward recursion

Velocities and accelerations propagate from the base to the tip. Gravity enters as an upward acceleration of the base, which makes every link feel its weight without a separate term:

$$
\boldsymbol\omega_0 = \mathbf 0,\qquad \boldsymbol\alpha_0 = \mathbf 0,\qquad \mathbf a_0 = -\mathbf g. \tag{2}
$$

For a revolute joint $i$, with $\mathbf R = {}^{i-1}\mathbf R_i$ and $\mathbf p_i$ the joint's position in its parent,

$$
\begin{aligned}
\boldsymbol\omega_i &= \mathbf R^{\mathsf T}\boldsymbol\omega_{i-1} + \dot q_i\,\hat{\mathbf z}_i,\\
\boldsymbol\alpha_i &= \mathbf R^{\mathsf T}\boldsymbol\alpha_{i-1} + \ddot q_i\,\hat{\mathbf z}_i + \dot q_i\,\bigl(\mathbf R^{\mathsf T}\boldsymbol\omega_{i-1}\bigr)\times\hat{\mathbf z}_i,\\
\mathbf a_i &= \mathbf R^{\mathsf T}\bigl[\,\mathbf a_{i-1} + \boldsymbol\alpha_{i-1}\times\mathbf p_i + \boldsymbol\omega_{i-1}\times(\boldsymbol\omega_{i-1}\times\mathbf p_i)\,\bigr].
\end{aligned} \tag{3}
$$

A prismatic joint adds no angular terms. Its linear acceleration gains the sliding and Coriolis terms $\ddot q_i\,\hat{\mathbf z}_i + 2\,\boldsymbol\omega_i\times\dot q_i\,\hat{\mathbf z}_i$.

## Inward recursion

{{figure link-forces}}

Newton's and Euler's equations at each centre of mass give the force and moment the link itself requires:

$$
\begin{aligned}
\mathbf F_i &= m_i\bigl[\,\mathbf a_i + \boldsymbol\alpha_i\times\mathbf r_i + \boldsymbol\omega_i\times(\boldsymbol\omega_i\times\mathbf r_i)\,\bigr],\\
\mathbf N_i &= \mathbf I_i\,\boldsymbol\alpha_i + \boldsymbol\omega_i\times\mathbf I_i\,\boldsymbol\omega_i.
\end{aligned} \tag{4}
$$

From the tip back to the base, each joint carries its own link and everything beyond it. With $\mathbf R = {}^{i}\mathbf R_{i+1}$,

$$
\begin{aligned}
\mathbf f_i &= \mathbf F_i + \mathbf R\,\mathbf f_{i+1},\\
\mathbf n_i &= \mathbf N_i + \mathbf R\,\mathbf n_{i+1} + \mathbf r_i\times\mathbf F_i + \mathbf p_{i+1}\times\mathbf R\,\mathbf f_{i+1}.
\end{aligned} \tag{5}
$$

The actuator supplies the component along its axis; the bearings carry the rest:

$$
\tau_i = \mathbf n_i\cdot\hat{\mathbf z}_i \ \text{(revolute)},\qquad \tau_i = \mathbf f_i\cdot\hat{\mathbf z}_i \ \text{(prismatic)}. \tag{6}
$$

## The mass matrix

Column $j$ of $\mathbf M$ is the torque needed for a unit acceleration of joint $j$ alone, at rest and without gravity. It is found by $n$ passes of the same recursion and symmetrised to remove rounding error:

$$
\mathbf M\,\mathbf e_j = \operatorname{RNEA}(\mathbf q,\ \mathbf 0,\ \mathbf e_j)\big|_{\mathbf g=\mathbf 0},\qquad
\mathbf M \leftarrow \tfrac12\left(\mathbf M + \mathbf M^{\mathsf T}\right). \tag{7}
$$

The result is symmetric and positive definite for any physically valid robot, and pyros's tests assert both.

## Splitting a torque

The Inspector shows where a torque comes from. Three evaluations separate the terms of equation (1):

$$
\begin{aligned}
\mathbf g(\mathbf q) &= \operatorname{RNEA}(\mathbf q,\mathbf 0,\mathbf 0),\\
\mathbf M\ddot{\mathbf q} &= \operatorname{RNEA}(\mathbf q,\mathbf 0,\ddot{\mathbf q}) - \mathbf g(\mathbf q),\\
\mathbf C\dot{\mathbf q} &= \operatorname{RNEA}(\mathbf q,\dot{\mathbf q},\ddot{\mathbf q}) - \operatorname{RNEA}(\mathbf q,\mathbf 0,\ddot{\mathbf q}).
\end{aligned} \tag{8}
$$

The terms carry signs and can oppose each other, so they are never added as magnitudes. At the sample elbow's worst pose, gravity takes {{elbow.gravity:2}} N·m and inertia {{elbow.inertia:2}} N·m of the {{elbow.total:2}} N·m total. A static calculation at the same joint would report {{arm.elbow.holding:2}} N·m, {{elbow.below:0}}% below what the motor has to deliver.

## The payload

Whatever is fixed to a link beside the way to the tool, such as a camera or a gripper's fingers, is combined with it in the same way as the payload below.

A payload $m_p$ is a point mass fixed to the link that holds it, at the tool point $\mathbf r_p$. The link's mass, centre of mass and inertia are replaced by those of the combined body, with $\mathbf d_\ell = \mathbf r_i - \mathbf r_c$ and $\mathbf d_p = \mathbf r_p - \mathbf r_c$:

$$
m_c = m_i + m_p,\qquad
\mathbf r_c = \frac{m_i\,\mathbf r_i + m_p\,\mathbf r_p}{m_c},
$$

$$
\mathbf I_c = \mathbf I_i
+ m_i\left(\mathbf d_\ell^{\mathsf T}\mathbf d_\ell\,\mathbf 1 - \mathbf d_\ell\,\mathbf d_\ell^{\mathsf T}\right)
+ m_p\left(\mathbf d_p^{\mathsf T}\mathbf d_p\,\mathbf 1 - \mathbf d_p\,\mathbf d_p^{\mathsf T}\right). \tag{9}
$$

The tool point is chosen in this order:

1. A frame named as the tool centre point, such as `tcp` or `fr3_hand_tcp`.
2. The point midway between the ends of a modelled gripper.
3. The arm's last frame, moved {{const.offset_z}} m outward along its z axis for a tool that isn't in the file.

Each case adds a lateral eccentricity of {{const.offset_x}} m. A payload centred exactly on the wrist axes would load the last joints with nothing, and a wrist sized for nothing fails on the first real part.

## A check by hand

For a single link of mass $m$ on a horizontal axis, with its centre of mass at distance $\ell$ and inertia $I$ about it, equations (2) to (6) reduce to the pendulum:

$$
\tau = \left(I + m\ell^2\right)\ddot q + m g \ell\cos q. \tag{10}
$$

This closed form is one of the engine's own tests.
