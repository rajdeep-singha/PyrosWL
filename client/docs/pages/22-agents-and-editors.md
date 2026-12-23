---
title: Other agents and editors
group: Automation
summary: The solvers over the Model Context Protocol, and the diagnostics in any editor with a language client.
---
You can use the engine without the pyros IDE. Two servers come with the Python package: `pyros-mcp` for AI agents and `pyros-lsp` for editors.

## Agents: the Model Context Protocol

`pyros-mcp` offers the engine as tools to any MCP client. Every tool is deterministic, returns JSON with a schema version, and works without an account or a key.

For Claude Code:

```
claude mcp add pyros "$(which pyros-mcp)"
```

For Claude Desktop, Cursor and Windsurf, add it to their MCP configuration:

```
{
  "mcpServers": {
    "pyros": { "command": "/absolute/path/to/pyros-mcp" }
  }
}
```

Use the absolute path that `which pyros-mcp` prints. Most clients don't inherit your shell's PATH, and this is the usual reason the tools don't appear.

| Group | Tools |
| --- | --- |
| Kinematics and dynamics | `kinematics`, `inverse_kinematics`, `analyze_workspace`, `static_torques`, `compute_dynamics`, `torque_budget` |
| Sizing | `size_actuator`, `size_for_move`, `size_drivetrain`, `size_multirotor`, `size_camera`, `power_budget`, `analyze_duty_cycle` |
| Structure and stability | `analyze_structure`, `analyze_stability`, `check_design` |
| Design | `design_arm`, `design_cobot`, `design_quadruped`, `design_humanoid`, `design_drone`, `design_mobile_base` and others |
| Control and planning | `select_controller`, `select_planner`, `plan_trajectory`, `controllers_from_urdf`, `generate_ros2_control_bundle` |
| Validation | `validate_urdf`, `fix_urdf`, `urdf_diff`, `ci` |
| Diagnosis | `doctor`, `diagnose_qos`, `build_explain`, `launch_graph`, `scan_logs`, `analyze_bag` |

Ask for something that has to be computed, for example: *A six-axis arm with 700 mm reach carries 2 kg. Which shoulder actuator holds it, and with what margin?*

## Editors: the language server

`pyros-lsp` speaks the Language Server Protocol over standard input and output. Any client works; associate it with URDF and xacro files.

For Neovim 0.11 or newer:

```
vim.lsp.config("pyros", {
  cmd = { "pyros-lsp" },
  filetypes = { "urdf", "xacro" },
  root_markers = { "pyros.toml", ".git" },
})
vim.lsp.enable("pyros")
```

It provides diagnostics, hover, completion, rename, quick fixes, formatting and the document outline. The 3D view, the Inspector and simulation are part of the IDE.
