---
title: Assumptions and references
group: Mathematics
summary: What the model leaves out, what each omission means for a design, and the literature it rests on.
---
Every figure in pyros rests on the assumptions below. They are the usual ones for sizing a robot, and each has a direction: knowing which way it errs is what makes a margin meaningful.

## Assumptions

| Assumption | Consequence |
| --- | --- |
| Links are rigid. | Deflection doesn't change the torque. Check slender links with [the cantilever model](/docs/structure-and-power). |
| Joints have no friction in the torque budget. | Real torque is higher, most of all for strain-wave gears at low temperature. The design margin covers it. |
| Gearbox efficiency applies in motor sizing, not in the torque budget. | The budget is a requirement at the joint. An integrated actuator's rating is already at its output. |
| Inertial frames are aligned with their link frames. | A rotated `<inertial><origin rpy>` is not applied to the tensor. Exporters write zero almost without exception. |
| Velocity is zero in the worst-case search. | Coriolis and centrifugal torque are left out there, and included when you evaluate a trajectory. |
| The worst pose is found by a search. | The result is a lower bound: a higher peak can be missed. |
| Limbs move one at a time. | A joint that carries several limbs bears the weight of all of them, but the acceleration of one. |
| The base is fixed. | A mobile robot's own acceleration is not added to its arm, and the legs of a walking robot are worked out without the weight they stand under. |
| Floating and planar joints are treated as fixed. | Their motion doesn't contribute. |
| Masses in the file are right. | This is the assumption that most often fails. Motors are frequently missing from exported masses, and pyros can't know. |

## When not to rely on it

pyros sizes and checks; it doesn't certify. Before a robot works near people, its forces, speeds and stopping distances have to be measured on the machine and assessed against the standard that applies, such as ISO 10218 for industrial robots or ISO/TS 15066 for collaborative ones.

## References

1. J. J. Craig, *Introduction to Robotics: Mechanics and Control*, 3rd ed., Pearson, 2005. Chapter 6 for the Newton–Euler recursion.
2. R. Featherstone, *Rigid Body Dynamics Algorithms*, Springer, 2008.
3. J. Y. S. Luh, M. W. Walker and R. P. C. Paul, "On-Line Computational Scheme for Mechanical Manipulators," *Journal of Dynamic Systems, Measurement, and Control*, 102(2), 1980.
4. K. M. Lynch and F. C. Park, *Modern Robotics: Mechanics, Planning, and Control*, Cambridge University Press, 2017. Chapter 5 for the Jacobian.
5. T. Yoshikawa, "Manipulability of Robotic Mechanisms," *International Journal of Robotics Research*, 4(2), 1985.
6. Y. Nakamura and H. Hanafusa, "Inverse Kinematic Solutions with Singularity Robustness for Robot Manipulator Control," *Journal of Dynamic Systems, Measurement, and Control*, 108(3), 1986.
7. B. Siciliano, L. Sciavicco, L. Villani and G. Oriolo, *Robotics: Modelling, Planning and Control*, Springer, 2009.
8. A. Hughes, *Electric Motors and Drives*, Newnes. The DC-machine model.
9. G. F. Franklin, J. D. Powell and A. Emami-Naeini, *Feedback Control of Dynamic Systems*, Pearson. Pole placement.
10. J. G. Leishman, *Principles of Helicopter Aerodynamics*, Cambridge University Press, 2006. Momentum theory and the figure of merit.
11. E. Todorov, T. Erez and Y. Tassa, "MuJoCo: A Physics Engine for Model-Based Control," *IROS*, 2012.
