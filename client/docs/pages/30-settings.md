---
title: Settings
group: Reference
summary: The load case, thresholds and behaviour, and the order in which they are read.
---
## Where they come from

Later sources override earlier ones:

1. The defaults below.
2. `pyproject.toml`, under `[tool.pyros.lsp]`.
3. `pyros.toml`, under `[lsp]`.
4. The IDE's settings, where you have set a value yourself.

Put the load case in `pyros.toml`, because it belongs to the robot and not to whoever has it open. A setting you haven't touched in the IDE never overrides the project's file.

```
# pyros.toml
[lsp]
payload_kg = 5.0
tool_accel = 2.0
ignore = ["torque.oversized"]
```

## The load case and thresholds

| Setting | Default | Meaning |
| --- | ---: | --- |
| `payload_kg` | {{set.payload:0}} | Payload at the tool point, kg |
| `tool_accel` | {{set.accel:0}} | Acceleration of the payload, m/s² |
| `move_accel` | unset | Joint-space rule instead: rad/s² on every joint at once |
| `margin` | {{set.margin}} | Factor on suggested ratings |
| `near_rating_frac` | 0.85 | Share of the rating from which a joint is flagged as close |
| `oversized_frac` | 0.25 | Share of the rating below which it is flagged as oversized |
| `physics_samples` | {{set.samples}} | Least number of poses the search for the worst case starts from |
| `physics_enabled` | true | Run the solver. Structural checks always run. |
| `ignore` | none | [Finding codes](/docs/findings) to suppress |
| `xacro_args` | none | Arguments for each xacro file, keyed by its path |

In the IDE the same names carry the prefix `pyros.`, as in `pyros.payload_kg`.

## IDE behaviour

| Setting | Default | Meaning |
| --- | --- | --- |
| `pyros.showRobotOnOpen` | on | Open the 3D view with the robot's file |
| `pyros.view.quality` | auto | Rendering quality: auto, high or low |
| `pyros.ghostText` | on | Suggest the next lines of a robot in grey |
| `pyros.sim.publishToRos` | on | Publish the simulated robot to ROS 2 when it is found |
| `pyros.ros.setup` | empty | ROS 2 setup script to use |
| `pyros.ros.container` | empty | Docker container to run ROS 2 in |
| `pyros.live.followInPane` | on | Move the 3D view with the observed robot |
| `pyros.agent.allowShell` | off | Let the agent run shell commands |
| `pyros.updates.check` | on | Ask once a day whether there is a newer version |

## Keys

| Keys | Action |
| --- | --- |
| `Ctrl` `1` to `Ctrl` `4` | Design, Code, Live, Review |
| `Ctrl` `L` | Ask the agent |
| `Ctrl` `K` | Edit at the cursor with the agent |
| `Ctrl` `I` | Ask for a measured change to this robot |
| `Ctrl` `Enter`, `Ctrl` `Backspace` | Accept or reject an edit shown in the editor |
| `X`, `E`, `C`, `I` | In the 3D view: X-ray, Explode, Cut, Isolate |
| `Space` | In a simulation: pause or play |
