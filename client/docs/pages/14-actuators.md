---
title: Actuator sizing
group: Mathematics
summary: Gearing, the three limits of a motor, the winding model, and how parts are chosen from the catalogue.
---
Two kinds of part can drive a joint. An **integrated actuator** is a motor, reducer and drive in one housing, rated at its output. A **motor with a gearbox** is chosen as a pair. pyros carries {{count.actuators}} integrated actuators and {{count.motors}} motors with {{count.boxes}} gearbox families, each entry traced to its maker's datasheet.

## Integrated actuators

The Inspector offers the lightest parts that satisfy both limits, with a quarter of headroom on holding:

$$
\tau_{\text{peak}} \ge {{set.margin}}\,\tau^{\text{move}},\qquad \tau_{\text{cont}} \ge 1.25\,\tau^{\text{hold}}. \tag{1}
$$

Lightest first, because mass at a joint is torque at every joint before it: an oversized wrist can push a shoulder past its own limit. Choosing a part sets the joint's effort limit to the part's peak torque and records its name, both ratings and its datasheet in a comment, so the next reader finds a decision instead of a bare number. From then on, holding is judged against the continuous rating.

## Motor and gearbox

The joint needs a peak torque $\tau_p$, an RMS torque $\tau_{\text{rms}}$ and a speed $\omega$. Through a gearbox of ratio $N$ and efficiency $\eta$, the motor sees

$$
\tau_{m,p} = \frac{\tau_p}{\eta N},\qquad
\tau_{m,\text{rms}} = \frac{\tau_{\text{rms}}}{\eta N},\qquad
\omega_m = N\omega,\qquad
\eta = \eta_{\text{stage}}^{\,s}, \tag{2}
$$

where $s$ is the number of stages that ratio takes.

| Gearbox | Efficiency per stage | Backlash | Ratios |
| --- | ---: | ---: | --- |
| Planetary | {{boxes.planetary.eta}} | {{boxes.planetary.backlash}}′ | {{boxes.planetary.ratios}} |
| Harmonic | {{boxes.harmonic.eta}} | {{boxes.harmonic.backlash}}′ | {{boxes.harmonic.ratios}} |
| Cycloidal | {{boxes.cycloid.eta}} | {{boxes.cycloid.backlash}}′ | {{boxes.cycloid.ratios}} |

A combination is accepted when it passes three limits, with $\tau_s$ the motor's stall torque, $\tau_c$ its continuous torque and $\omega_0$ its no-load speed:

$$
\underbrace{\tau_{m,p} \le {{const.stall}}\,\tau_s}_{\text{peak}},\qquad
\underbrace{\tau_{m,\text{rms}} \le \tau_c}_{\text{heat}},\qquad
\underbrace{\tau_{m,p} \le \tau_s\left(1 - \frac{\omega_m}{\omega_0}\right)}_{\text{torque–speed line}}. \tag{3}
$$

Each limit catches a different mistake. The first keeps a peak away from stall. The second is about temperature: a motor that manages the peak can still overheat holding a load. The third rejects a high ratio that has the torque but can't reach the speed.

{{figure torque-speed}}

## The winding

For brushed and brushless motors, current, voltage and copper loss follow from the DC-machine model. At stall the back-EMF is zero, so the datasheet's own figures give the winding resistance. With $k_t$ the torque constant and $V$ the nominal voltage,

$$
R = \frac{V k_t}{\tau_s},\qquad
I = \frac{\tau_{m,p}}{k_t},\qquad
V_{\text{term}} = k_t\,\omega_m + IR,\qquad
P_{\text{Cu}} = I^2 R. \tag{4}
$$

With a bus voltage stated, a motor whose $V_{\text{term}}$ exceeds it is rejected even if its nominal voltage matches. Actuators with internal gearing publish torque at the output and $k_t$ at the motor; the internal ratio is accounted for in $R$ and $I$.

## Ranking

Combinations that pass are ordered by

$$
\text{fitness} = \frac{h_{\text{heat}}\,\sqrt{h_{\text{peak}}\,h_{\text{speed}}}}{m + 0.4}, \tag{5}
$$

with $m$ the motor's mass in kilograms and $h$ the margin left on each limit, $1 - \text{load}/\text{limit}$. Heat counts most, because it is the limit that ends a motor's life quietly.

## Worked example

A joint needs 5 N·m peak and 2 N·m RMS at 30 rpm.

```
pyros size-actuator --peak 5 --rms 2 --speed-rpm 30
```

Of {{size.tried}} combinations, {{size.passing}} pass. The first is the {{size.motor}} with a {{size.box}} gearbox of {{size.ratio}}:1. Its motor has $\tau_s = {{size.stall}}$ N·m, $\tau_c = {{size.cont}}$ N·m and $\omega_0 = {{size.noload:0}}$ rpm, so

$$
\begin{aligned}
\tau_{m,p} &= \frac{5}{{{size.eta}} \times {{size.ratio}}} = {{size.tp:3}}\ \mathrm{N\,m} &&\text{peak margin } {{size.peak:0}}\%,\\[8pt]
\tau_{m,\text{rms}} &= \frac{2}{{{size.eta}} \times {{size.ratio}}} = {{size.tr:3}}\ \mathrm{N\,m} &&\text{thermal margin } {{size.thermal:0}}\%,\\[8pt]
\omega_m &= {{size.ratio}} \times 30 = {{size.rpm:0}}\ \mathrm{rpm} &&\text{speed margin } {{size.speed:0}}\%.
\end{aligned}
$$

It draws {{size.amps:2}} A at {{size.vterm:2}} V at that point, through a winding of {{size.resistance:3}} Ω.

## Prismatic joints

A linear joint is sized as a rotary motor on a screw of lead $\ell$ and efficiency $\eta$. A force $F$ at speed $v$ becomes

$$
\tau = \frac{F\,\ell}{2\pi\eta},\qquad \omega = \frac{2\pi v}{\ell}, \tag{6}
$$

with $\ell = {{const.lead_mm:0}}$ mm and $\eta = {{const.screw}}$ by default, which is an ordinary ball screw. The result then goes through equations (2) and (3).
