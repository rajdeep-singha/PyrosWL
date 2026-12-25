---
title: Command line
group: Automation
summary: The engine in a terminal: check a robot, size its parts, generate packages, simulate.
---
Everything the IDE computes is also a command. The package is pure Python and runs on Windows, Linux and macOS.

```
pip install "pyros-robotics[all]"
```

`[all]` adds MuJoCo and the real-robot library. Without it, `pip install pyros-robotics` installs the engine alone. To keep pyros apart from your own Python, use the install script, which sets up `~/.pyros` and puts `pyros` on your PATH:

```
curl -fsSL https://www.getpyros.com/install.sh | bash
```

On Windows, in PowerShell:

```
irm https://www.getpyros.com/install.ps1 | iex
```

## Check a robot

```
pyros validate-urdf robot.urdf
pyros design-review robot.urdf --payload 2
pyros ci --workspace ./my_robot_ws --skip-build
```

`validate-urdf` checks one file: kinematics, inertia, geometry, control. `design-review` solves the robot and writes a cited engineering report. `ci` runs every check on a workspace; see [Continuous integration](/docs/ci).

A file exported from CAD often arrives with zero inertias, absolute mesh paths and no limits. `pyros fix-urdf` repairs what can be repaired and lists what it changed:

```
pyros fix-urdf robot.urdf --package my_robot_description
```

## Compute

| Command | Result |
| --- | --- |
| `compute-kinematics` | Tip pose, Jacobian, manipulability, condition number |
| `compute-ik` | Joint angles for a target position |
| `analyze-workspace` | Reach, bounding box, dexterity |
| `static-torques` | Holding torque of every joint at a pose |
| `compute-dynamics` | Torque at a position, velocity and acceleration, split into its terms |
| `size-for-move` | Worst-case torque and an actuator for every joint |
| `plan-trajectory` | A time-synchronised move, checked against the limits |
| `analyze-duty-cycle` | Peak and RMS torque of a repeated move |
| `size-actuator` | Motor and gearbox combinations for a torque and speed |
| `analyze-structure` | Deflection and stress of each link |
| `power-budget` | Battery, discharge rate and fuse |
| `size-drivetrain` | Wheel torque and motors for a mobile base |
| `size-multirotor` | Thrust, hover power and flight time |
| `analyze-stability` | Support polygon and margin of a legged robot |

Each accepts `--help`. The equations behind them are under [Mathematics](/docs/conventions).

```
pyros compute-dynamics pick_arm.urdf --q 0,0.5,-0.8,0,0.3,0 --qdd 1,1,1,1,1,1
pyros size-for-move pick_arm.urdf --payload 2
```

## Design and generate

```
pyros design-arm --dof 6 --payload 2 --reach 0.7 --name my_arm
pyros load-robot ur5e
pyros generate-ros2-control --urdf my_arm.urdf --hardware gazebo
pyros generate-bom --urdf my_arm.urdf
```

`design-arm` writes a URDF whose links and actuators were sized for the payload and reach. `load-robot` fetches a real robot's description with its meshes. `generate-ros2-control` writes the `<ros2_control>` block, `controllers.yaml` and a launch file that agree with each other.

## Extend a workspace

```
pyros add sensor
pyros setup nav2
pyros deploy docker
pyros migrate ./ros1_ws -o ./ros2_ws
pyros undo
```

`add` and `setup` ask what they need and show every file before they write it. `deploy` writes a Dockerfile, a systemd service, a Kubernetes manifest or a CI pipeline. `migrate` converts what it can and lists, with file and line, what is left to do by hand: treat its result as a draft.

`undo` takes back the last change of `add`, `setup` or `deploy`. If you edited one of the files since, it stops and names the file, so your edits stay. `pyros undo --force` puts the earlier text back anyway.

## Simulate and diagnose

```
pyros sim --workspace ./my_robot_ws --visual
pyros doctor
pyros analyze-bag run.mcap
pyros diagnose-qos
pyros build-explain
```

`doctor` reports the state of ROS 2, DDS, colcon and the simulators on this machine. `diagnose-qos` finds publishers and subscribers whose quality-of-service profiles can't match. `build-explain` runs a colcon build and explains its errors.
