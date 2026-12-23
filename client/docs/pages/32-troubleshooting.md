---
title: Troubleshooting
group: Reference
summary: The questions that come up most, and how to report a problem with everything needed to solve it.
---
## Windows warns about the installer

The installer isn't code-signed yet, so SmartScreen doesn't recognise its publisher. Choose **More info**, then **Run anyway**. To be sure of the file first, compare its SHA-256 digest as described under [Install](/docs/install).

## No torque figures

The status bar gives the reason. The usual ones:

- **Unsaved changes.** The solver reads the saved file. Save it.
- **A xacro file that needs arguments.** Set them with **pyros: Set xacro arguments**.
- **A missing include or package.** Open the workspace folder rather than the single file, so that `$(find …)` can resolve.
- **No `effort` in the joint's limit.** There is nothing to measure against. Enter the actuator's rating.

## Every joint is fine, and the robot isn't

Check the two inputs that matter most. The payload is 0 kg until you state one. And many exported files carry placeholder ratings and masses without motors. See [Assumptions](/docs/assumptions).

## The 3D view is slow

On a virtual machine or a remote desktop the view falls back to a software renderer. Set `pyros.view.quality` to `low`, which turns shadows and reflections off.

## ROS 2 isn't found

Point `pyros.ros.setup` at your setup script, for example `/opt/ros/jazzy/setup.bash`, or start pyros from a terminal where ROS 2 is sourced. If ROS 2 runs in Docker, name the container in `pyros.ros.container`.

## The agent doesn't answer

Open the model list at the bottom of the panel. It shows which sources are ready and what the others need: a sign-in, a key, or a running Ollama. Without any model, everything else in pyros still works.

## Report a problem

In the IDE, **Help › Report Issue** opens an email to [pyroscli@gmail.com](mailto:pyroscli@gmail.com) with your version filled in. From the command line, this writes your system, Python, ROS and simulator versions to one file you can attach:

```
pyros report --json -o pyros-report.json
```

Add the robot file if you may share it. A finding you believe is wrong is as useful to us as a crash.
