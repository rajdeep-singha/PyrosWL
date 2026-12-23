---
title: The workspace
group: The IDE
summary: Layouts, the 3D view, the Inspector, the Torque Budget and the panels around them.
---
The window is arranged for one job at a time. Four layouts rearrange it, and nothing rearranges it unless you ask.

## Layouts

| Layout | Keys | What it shows |
| --- | --- | --- |
| **Design** | `Ctrl` `1` | The model tree, the robot, the Inspector and the Torque Budget. |
| **Code** | `Ctrl` `2` | Files, and the editor beside the robot. |
| **Live** | `Ctrl` `3` | A running robot: joints, topics and frames, with the 3D view following it. |
| **Review** | `Ctrl` `4` | Source control and every problem in the workspace. |

To their right, **Build** runs `colcon build`, **Launch** starts a launch file, **Sim** opens the robot in MuJoCo or Gazebo, and **Observe** connects to a running ROS 2 graph. Each long-running process is a row in the **Processes** panel, with its state, its duration and how it ended. Build errors land in Problems with a file and a line.

## The 3D view

The view draws the buffer as it stands, unsaved edits included. If the file is momentarily unreadable, it keeps the last version that could be read and says so.

Click a part to select its link, or a joint to open it in the Inspector and in the source. Every actuated joint has a slider bounded by its declared limits; **Rest** returns the robot to the pose the file describes.

| Tool | Key | What it does |
| --- | --- | --- |
| X-ray | `X` | Everything but the selected part turns to glass. |
| Explode | `E` | Separates the links at their joints, each away from the one carrying it. |
| Cut | `C` | A section plane across X, Y or Z, with the cut faces tinted. |
| Isolate | `I` | The selected part and everything it carries. |
| Whole robot | `Esc` | Ends all of these and restores the camera. |

**Displays**, in the side bar, switches visual meshes, collision shapes, link frames, joint axes and centres of mass on and off. Turn collision shapes on when a planner refuses a path that looks clear: the planner and the physics use those shapes, not the visual ones.

## Colour

Things that are fine have no colour. Orange is a joint that cannot do what is asked, or a part that belongs to one. Amber is a joint that is close: it runs above {{set.near:0}}% of its rating, or it holds the payload but has to slow down to move it.

## The Inspector

The Inspector shows the selected joint, or the one closest to its limit when nothing is selected. It gives the verdict, the holding and moving torque, the split into gravity and inertia at the worst pose, the limits, and the actuators that fit. Its fields are editable and write straight back to the file.

## The Torque Budget

One row per joint, in the order of the chain, each a bar against its rating with a mark where the design margin sits. It answers which joint to look at; the Inspector answers whether that joint is right. The numbers are the same ones the underlines report. [Worst-case torque](/docs/torque-budget) defines them.

## The model tree

**Model** lists the transform tree: which link hangs off which, through which joint, at what offset. Offsets are each joint's own `<origin>` as written, the number you can edit, rather than a composed world transform. A robot with two roots, or a link that no joint mentions, is reported here: both are valid XML and neither is one robot.
