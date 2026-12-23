---
title: Structure, power and mobility
group: Mathematics
summary: Link deflection and stress, battery and fuse, wheeled drivetrains, multirotors and static stability.
---
These calculations are first-order engineering models: closed forms with stated coefficients, fast enough to run on every design change. They tell you whether a design is plausible and which term dominates. They don't replace a finite-element analysis or a thrust stand.

## Link stiffness and strength

A link is treated as a cantilever of length $L$ with the load $P$ at its end, which is the conservative case. For a tube of outer and inner diameters $D$ and $d$,

$$
I = \frac{\pi}{64}\left(D^4 - d^4\right),\qquad
\delta = \frac{P L^3}{3 E I},\qquad
\sigma = \frac{P L}{I}\,\frac{D}{2},\qquad
\text{SF} = \frac{\sigma_y}{\sigma}. \tag{1}
$$

The check passes with a safety factor of at least {{const.sf:0}} on yield and a deflection of at most $L/{{const.deflect}}$. It fails outright below a factor of 1 or beyond three times that deflection.

| Material | $E$, GPa | $\sigma_y$, MPa |
| --- | ---: | ---: |
| Aluminium 6061-T6 | {{materials.aluminum.E}} | {{materials.aluminum.yield:0}} |
| Mild steel | {{materials.steel.E:0}} | {{materials.steel.yield:0}} |
| Carbon-fibre laminate, typical | {{materials.carbon-fiber.E:0}} | {{materials.carbon-fiber.yield:0}} |
| Titanium Ti-6Al-4V | {{materials.titanium.E:0}} | {{materials.titanium.yield:0}} |
| ABS, printed | {{materials.abs.E}} | {{materials.abs.yield:0}} |

*Example.* A 400 mm aluminium tube, 50 mm across with a 2 mm wall, carrying 60 N: $I = {{beam.I:2}}\ \mathrm{cm^4}$, $\delta = {{beam.mm:2}}$ mm, which is $L/{{beam.ratio:0}}$, and $\sigma = {{beam.mpa:1}}$ MPa. Arm links are usually limited by stiffness, not strength, and this one has a wide margin on both.

## Battery and fuse

Joints don't all peak at once. The supply is sized for the larger of the single biggest load and a share of the sum, with a diversity factor $k = {{const.diversity}}$ that is common practice for multi-axis drives:

$$
\begin{aligned}
P &= \max\!\left(\max_j P_j,\ k\sum_j P_j\right), & E &= \frac{P_{\text{cont}}\,t}{1 - {{const.reserve:0}}\%}, \\[8pt]
C_{\min} &= \frac{I_{\text{peak}}}{E/V}, & I_{\text{fuse}} &= 1.25\,I_{\text{cont}}.
\end{aligned} \tag{2}
$$

Here $t$ is the runtime and $C_{\min}$ the discharge rating the cells need to deliver the peak. Each joint's $P_j$ and current come from the winding model on [Actuator sizing](/docs/actuators).

## Wheeled drivetrains

The worst case is accelerating up the steepest grade. With mass $m$, grade $\theta$, rolling resistance $C_{rr} = {{const.crr}}$, $n$ driven wheels of radius $r$ and efficiency $\eta = {{const.drive_eff}}$,

$$
F = m a + m g\sin\theta + C_{rr}\,m g\cos\theta,\qquad
\tau_{\text{wheel}} = \frac{F\,r}{n\,\eta},\qquad
\omega_{\text{wheel}} = \frac{v}{r}. \tag{3}
$$

*Example.* A 30 kg base with two driven 75 mm wheels, 1 m/s² up a 5° ramp and a top speed of 1.5 m/s: $F = {{cart.force:1}}$ N, {{cart.torque:2}} N·m at each wheel, {{cart.omega:0}} rad/s, {{cart.watts:0}} W per motor.

## Multirotors

Momentum theory gives the least power that holds a weight $T = mg$ on rotors of total disk area $A$. Dividing by the figure of merit and the drive's efficiency gives what the battery supplies:

$$
P_{\text{hover}} = \frac{1}{\eta_{\text{fm}}\,\eta_{\text{drive}}}\,\frac{T^{3/2}}{\sqrt{2\rho A}} + P_{\text{avionics}},\qquad
t = \frac{0.85\,E}{P_{\text{hover}}}, \tag{4}
$$

with $\rho = {{const.rho}}\ \mathrm{kg/m^3}$, $\eta_{\text{fm}} = {{const.fom}}$, $\eta_{\text{drive}} = {{const.esc}}$, $P_{\text{avionics}} = 8 + 3m$ watts and 15% of the battery kept in reserve. Motors are sized for the maximum thrust, twice the weight by default, not for hover.

*Example.* A 1.4 kg quadrotor on 240 mm propellers with an 81.3 Wh battery hovers on {{quad.watts:0}} W, for {{quad.minutes:0}} minutes.

## Static stability

A legged robot stands if its centre of mass, projected on the ground, lies inside the convex hull of its feet. With $\mathbf c$ that projection and $\partial\mathcal S$ the edge of the support polygon, the margin is

$$
s = \pm\min_{\mathbf x\in\partial\mathcal S}\lVert\mathbf c - \mathbf x\rVert, \tag{5}
$$

positive inside and negative outside. It is a static criterion: a trotting robot is not statically stable and doesn't need to be.

## Mass and inertia of generated parts

When pyros writes a link, or checks one an agent wrote, inertia is computed from the geometry. With mass $m$, a box of sides $x, y, z$, a cylinder of radius $r$ and length $h$ along z, and a sphere have

$$
\begin{aligned}
\text{box:}\quad & I_{xx} = \tfrac{m}{12}(y^2+z^2),\quad I_{yy} = \tfrac{m}{12}(x^2+z^2),\quad I_{zz} = \tfrac{m}{12}(x^2+y^2),\\
\text{cylinder:}\quad & I_{xx} = I_{yy} = \tfrac{m}{12}(3r^2+h^2),\quad I_{zz} = \tfrac12 m r^2,\\
\text{sphere:}\quad & I_{xx} = I_{yy} = I_{zz} = \tfrac25 m r^2.
\end{aligned} \tag{6}
$$

A drafted mass is kept if it lies between {{const.mass_lo}} and {{const.mass_hi:0}} times the shape's volume at {{const.density:0}} kg/m³, the effective density of a hollow aluminium structure, and is recomputed otherwise.
