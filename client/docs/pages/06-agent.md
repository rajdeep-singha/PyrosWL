---
title: The agent
group: The IDE
summary: Which models it runs on, what it may change, and why its numbers come from the solver.
---
The agent works across the whole workspace: robot description, launch files, nodes, build files. What sets it apart from an agent in a general editor is where its numbers come from. It has the pyros engine as tools, so a torque, a gear ratio or a manipulability in its answer was computed from your file, not recalled from training data.

## Models

Choose one at the bottom of the Agent panel.

| Source | What you need |
| --- | --- |
| **Claude Code** | A Claude subscription and Claude Code on this machine. |
| **Codex** | A ChatGPT subscription and Codex on this machine. |
| **Gemini, Groq, OpenRouter** | An API key. All three have a free tier. |
| **Ollama** | A model on this machine. Nothing leaves it. |
| **Any other endpoint** | A base URL that serves the OpenAI chat-completions protocol. |

Keys are kept in the operating system's credential store, not in a settings file. Everything in pyros except the agent works without a model.

## Modes

- **Agent** reads, edits and runs checks.
- **Plan** proposes a plan and edits nothing until you press **Build it**.
- **Ask** answers questions and changes nothing.

Type `@` to add a file to the conversation. `Ctrl` `L` opens the panel from anywhere, and `Ctrl` `K` in the editor asks for an edit at the cursor, shown as a diff to accept or reject.

## What it may do

Each file is copied aside before its first edit. When the agent finishes, the changed files are listed with their diffs, and **Revert** restores exactly what was there, whether or not the folder is under version control.

Shell commands are off by default. `pyros.agent.allowShell` lets the agent run `colcon build` or `ros2` commands; without it, it can read and edit files and call the engine, and nothing else.

## Design changes, measured

**pyros: Ask for a Design Change** is narrower than the agent and stricter. A sentence is read as one of a closed set of operations, the engine performs it on a copy, and the solver compares the joints before and after:

```
can it carry 0.5 kg
make the arm 20% shorter
set the elbow effort to 40 N·m
add a revolute joint called wrist_roll after tool0
```

Common sentences like these are parsed directly, offline, and give the same result every time. A language model is consulted only when the rules can't read the whole sentence, and even then it can only select an operation. It can't write the file. A joint your robot doesn't have is refused by name.

| Verdict | Meaning |
| --- | --- |
| **Holds** | Solved, and every joint stays within its rating. |
| **Does not hold** | Solved, and at least one joint crosses its rating. The numbers say which and by how much. |
| **Not verified** | The solver could not evaluate the robot. Nothing is confirmed. |

Nothing is written until you apply it. A change also carries the rest of the workspace along: lower a joint's velocity and the entry in MoveIt's `joint_limits.yaml` that mirrored it is offered in the same change.
