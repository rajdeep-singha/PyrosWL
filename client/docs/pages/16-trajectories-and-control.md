---
title: Trajectories and control
group: Mathematics
summary: Time-synchronised trapezoidal moves, the thermal torque of a duty cycle, and PID gains from a desired response.
---
## Trapezoidal moves

A joint moving a distance $D$ under a speed limit $v$ and an acceleration limit $a$ accelerates, cruises and brakes. If the move is too short to reach $v$, it brakes halfway:

$$
T = \begin{cases}
\dfrac{D}{v} + \dfrac{v}{a} & D \ge v^2/a,\\[2ex]
2\sqrt{\dfrac{D}{a}} & D < v^2/a.
\end{cases} \tag{1}
$$

{{figure trapezoid}}

The joints of a move start and stop together. The slowest sets the duration $T_{\max}$, and every other profile is stretched in time by $s = T_i/T_{\max} \le 1$, which lowers its velocity by $s$ and its acceleration by $s^2$:

$$
q_i(t) = \tilde q_i(st),\qquad \dot q_i(t) = s\,\dot{\tilde q}_i(st),\qquad \ddot q_i(t) = s^2\,\ddot{\tilde q}_i(st). \tag{2}
$$

The full inverse dynamics, Coriolis terms included, are then evaluated at every sample of the move. A joint is accepted if its largest torque stays below 80% of its limit.

## Duty cycles

A motor fails in two ways: at once, when a peak exceeds what it can deliver, or slowly, when the average heat exceeds what it can shed. Copper loss grows with the square of torque, so the thermal measure is the root mean square over a full cycle, including the time $t_d$ spent holding the final pose:

$$
\tau_{\text{rms}} = \sqrt{\frac{1}{T + t_d}\left(\int_0^T \tau(t)^2\,dt + \tau_{\text{hold}}^2\,t_d\right)}. \tag{3}
$$

The peak is compared with the peak rating, $\tau_{\text{rms}}$ with the continuous rating.

*Example.* The sample arm moves from its zero pose to $(1.2,\,0.6,\,-0.8,\,0.5,\,0.4,\,0)$ and holds for a second. The move takes {{duty.T:1}} s. `shoulder_lift` peaks at {{duty.peak:1}} N·m and averages {{duty.rms:1}} N·m RMS, close to its peak, because holding an outstretched arm is work without motion.

```
pyros analyze-duty-cycle pick_arm.urdf --from 0,0,0,0,0,0 --to 1.2,0.6,-0.8,0.5,0.4,0 --dwell 1
```

## PID starting gains

Near a pose, a joint behaves as a second-order system with reflected inertia $M$, damping $b$ and stiffness $k$. With a PID controller the closed loop is $M\ddot q + (b + K_d)\dot q + (k + K_p)q + K_i\!\int\! q = 0$. Matching it to a response of natural frequency $\omega_n$ and damping ratio $\zeta$ gives

$$
K_p = M\omega_n^2 - k,\qquad
K_d = 2\zeta M\omega_n - b,\qquad
K_i = \frac{K_p}{\tau_i}. \tag{4}
$$

With $M = 0.8$ kg·m², $b = 0.1$ N·m·s/rad, $k = 2$ N·m/rad, $\omega_n = 10$ rad/s and $\zeta = 1$, the gains are $K_p = {{pid.kp:0}}$ and $K_d = {{pid.kd:1}}$. $M$ is the joint's diagonal entry of the [mass matrix](/docs/dynamics) plus its motor's reflected inertia; it varies with the pose, so take the largest.

These are starting values. They assume an actuator that delivers the commanded torque without delay, and are meant to be tuned from, not shipped.

## Choosing a controller or a planner

`pyros select-controller` scores nine architectures, from PID to model predictive control, against the task: contact, model quality, actuator type, uncertainty. `pyros select-planner` scores eleven planners on degrees of freedom, time budget, optimality and narrow passages. Both print the score of every candidate and the reason for each rejection, with the literature behind it.
