---
title: Robot files
group: The IDE
summary: How pyros reads URDF and xacro, what it checks while you type and when you save, and what each field means to the solver.
---
pyros works on the file itself. There is no import step and no separate project format: what you edit is what is solved, simulated and launched.

## What is read

| Element | Use |
| --- | --- |
| `<inertial>` | Mass, centre of mass and inertia tensor of each link, for the dynamics and the simulation. |
| `<joint>` `<origin>`, `<axis>` | The kinematic tree. |
| `<limit effort>` | The actuator's rating, in N·m for a revolute joint and N for a prismatic one. Every torque verdict is measured against it. |
| `<limit lower upper>` | The range searched for the worst pose. A continuous joint is searched over ±π. |
| `<limit velocity>` | The speed an actuator must reach when one is sized for the joint. |
| `<visual>`, `<collision>` | The 3D view, contacts in simulation, and the check that the two agree. |
| `<ros2_control>`, `<gazebo>` | Interfaces and sensors, checked against the joints and links they name. |

Put the real motor's rating in `effort`. Exporters often write a placeholder such as 100 or 1000, and a robot full of placeholders passes every check without meaning anything.

## xacro

Macros, properties, conditionals and includes are expanded before analysis, by an evaluator that runs only arithmetic and never arbitrary Python from the file. Findings are mapped back: the solver says `left_shoulder`, and the finding sits on the `${prefix}_shoulder` line you wrote.

`$(find my_robot_description)` resolves without a sourced ROS environment. pyros looks for the package in your workspace by the name in its `package.xml`; an installed or sourced package wins when there is one. If the file needs arguments, set them once with **pyros: Set xacro arguments**.

## When checks run

**While you type**, the structural checks read the buffer: well-formed XML, missing or inverted limits, dangling parents and children, duplicate names, masses that aren't positive, inertia tensors that no rigid body can have, zero axes, angles that look like degrees.

**When you save**, the solver runs. Meshes and includes resolve relative to the file on disk, so torque figures always belong to a saved file. The status bar says which state you are in, and says why when the solver could not run. A file without underlines is never silently an unchecked one.

An inertia tensor has to be positive definite, and its principal moments have to satisfy the triangle inequality:

$$
I_1 > 0,\quad I_2 > 0,\quad I_3 > 0,\qquad I_1 + I_2 \ge I_3 \ \text{ for every ordering.}
$$

A tensor that breaks this describes no physical mass distribution. Solvers don't refuse it; they return plausible nonsense, which is why it is an error here. See [Finding codes](/docs/findings) for the full list.

## Editing

| Command | What it knows |
| --- | --- |
| Completion | Link names in `parent` and `child`, joint names in `mimic` and `transmission`, joint types, and skeletons for each element. |
| Ghost text | The rest of the joint you have just opened, in grey: parent, child, origin, axis, limits, and an effort sized by the solver. Press Tab to accept. No model is involved. |
| Go to definition, find references | From any mention of a link or joint to where it is declared, in the URDF and in the controller, MoveIt and RViz files that use it. |
| Rename | The link or joint and every mention of it across the workspace, in one change. |
| Quick fix | Adds a missing limit, swaps inverted ones, fits an actuator from the catalogue, corrects a misspelt joint in a controller file. |
| Format | Reindents. It never reorders attributes or rewrites numbers. |

Rename deserves a note. A joint name is also read by the controller manager from `controllers.yaml` and by MoveIt from the SRDF and `joint_limits.yaml`. Renamed in the URDF alone, the robot loads and its controller then fails to configure. pyros edits all of them together, and only where the name is used as a joint or link.

## Files beside the robot

- **`controllers.yaml`** is checked for joints that don't exist, fixed joints, wrong frames, and wheel radii or separations that disagree with the wheel geometry.
- **`joint_limits.yaml`** overrides the URDF when MoveIt plans, so a limit above the URDF's rating is a warning.
- **Launch files** are read as Python. A package that doesn't exist, a file it doesn't have, or a file that is never installed is reported before `ros2 launch` finds out.
- **`ros_gz_bridge` configurations** are checked for message pairs the bridge can't make and sensor topics bridged in the wrong direction.
