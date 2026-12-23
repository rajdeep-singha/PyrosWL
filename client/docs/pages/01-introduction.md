---
title: Introduction
group: Start
summary: What pyros is, what it computes, and what it leaves to you.
---
pyros is an integrated development environment for robots. It opens the robot description you already have, a URDF or xacro file in a ROS 2 workspace, and treats it as an engineering model: every link has a mass and an inertia tensor, every joint has an axis, limits and an actuator, and all of it can be solved.

The central question it answers is whether each joint can do its job. For a stated payload and a stated motion, pyros searches the robot's range for the pose that asks the most of each joint, solves the rigid-body dynamics there, and compares the result with the effort limit written in the file. A joint that fails is underlined in the source, painted in the 3D view and listed with the actuators that would hold it.

## How it fits together

| Part | What it does |
| --- | --- |
| **The engine** | A Python package with the kinematics, dynamics, sizing and checking code. Deterministic: the same file gives the same numbers, and no language model takes part. |
| **The language server** | Runs the engine on the file you are editing and reports what it finds, with a source position for every finding. |
| **The IDE** | The editor, the 3D view, the Inspector, simulation, ROS 2 tooling and the agent, around that server. |
| **The command line** | The same engine in a terminal and in continuous integration: `pip install pyros-robotics`. |
| **The tool server** | The same engine again, offered to AI agents over the Model Context Protocol. |

Because all five share one engine, a torque in the Inspector, in a pull request check and in an agent's answer is the same number.

## What is computed

- [Forward and inverse kinematics](/docs/kinematics), the geometric Jacobian, manipulability and conditioning.
- [Inverse dynamics](/docs/dynamics) by the recursive Newton–Euler algorithm, the joint-space mass matrix, and the split of each torque into gravity, inertia and Coriolis terms.
- [The worst-case torque](/docs/torque-budget) of every joint over its range, holding and moving a payload.
- [Actuator sizing](/docs/actuators) against peak torque, continuous torque and the torque–speed line, from makers' datasheets.
- [Structure, energy and mobility](/docs/structure-and-power): link deflection and stress, battery and fuse, wheeled drivetrains, multirotors, static stability.
- [Trajectories and control](/docs/trajectories-and-control): time-synchronised moves, thermal duty cycles, PID starting gains.

Each of these pages states the equations the engine evaluates, the constants it uses and a worked example. A test solves the equations as written here and compares them with the engine of pyros {{version}}.

## What it doesn't model

A model is useful when its limits are known. Joint friction, gearbox efficiency in the torque budget, link flexibility and thermal transients are outside the rigid-body model; the design margin of {{set.margin}} is there to cover them. The full list is on [Assumptions and references](/docs/assumptions).

> **Three answers, not two.** A design check in pyros ends in *holds*, *does not hold* or *not verified*. The third means the solver could not evaluate the robot. It is never shown as a pass, because an unchecked joint and a sound one are different things.

## Where to go next

New to pyros: [install the IDE](/docs/install), then follow [Your first robot](/docs/first-robot). Interested in the numbers: start at [Conventions](/docs/conventions). Automating checks: see [Continuous integration](/docs/ci).
