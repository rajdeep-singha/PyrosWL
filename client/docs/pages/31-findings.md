---
title: Finding codes
group: Reference
summary: Every problem pyros reports, by code, with its severity and meaning.
---
Each finding has a stable code, shown after its message. List a code under `ignore` in [the settings](/docs/settings) to suppress it.

## Torque

These need a saved file, because the solver reads the robot from disk.

| Code | Severity | Meaning |
| --- | --- | --- |
| `torque.over-rating` | Error | The joint can't hold the payload, or can't make the motion you stated |
| `torque.moving-over-rating` | Warning | It holds the payload but has to slow down to move it at the assumed acceleration |
| `torque.near-rating` | Warning | At or above {{set.near:0}}% of the rating |
| `torque.oversized` | Hint | At or below {{set.oversized:0}}% of the rating |
| `torque.not-checked` | Warning | The robot couldn't be solved, so no joint is judged. The message says why. |

## Structure

| Code | Severity | Meaning |
| --- | --- | --- |
| `xml.parse` | Error | The file is not well-formed XML |
| `value.not-a-number` | Error | Text, or the wrong count of numbers, where numbers belong |
| `value.not-finite` | Error | `nan` or `inf` |
| `robot.empty` | Error | A robot without links |
| `robot.loop` | Error | A joint that closes a loop. A URDF is a tree. |
| `link.two-parents` | Error | Two joints with the same child |
| `link.unnamed`, `joint.unnamed` | Error | An element without a name |
| `joint.type-missing`, `joint.type-unknown` | Error | No joint type, or one URDF doesn't have |
| `joint.mimic-unknown` | Error | It mimics a joint that doesn't exist, or itself |
| `joint.limit-missing` | Error | A revolute or prismatic joint without `<limit>` |
| `joint.limit-inverted` | Error | `lower` is above `upper` |
| `joint.limit-degrees` | Warning | A range that looks like degrees |
| `joint.velocity-nonpositive` | Warning | A speed limit of zero or less |
| `joint.effort-missing` | Warning | No `effort`, so the joint can't be judged |
| `joint.effort-nonpositive` | Error | A rating of zero or less |
| `joint.parent-missing`, `joint.child-missing` | Error | The joint names a link that doesn't exist |
| `joint.duplicate`, `link.duplicate` | Error | Two elements with one name |
| `name.shared-link-joint` | Error | A link and a joint share a name. Legal in URDF, fatal in SDF: Gazebo won't load the robot. |
| `link.detached` | Warning | A link no joint connects |
| `joint.axis-zero` | Error | An axis of zero length |
| `joint.axis-not-normalized` | Warning | An axis that isn't a unit vector |
| `joint.origin-missing` | Hint | No `<origin>`: the joint sits at its parent's frame |
| `joint.origin-outlier` | Warning | An offset far larger than the robot's others, often a misplaced decimal |
| `origin.rpy-degrees` | Warning | Angles that look like degrees in a field of radians |

## Inertia and geometry

| Code | Severity | Meaning |
| --- | --- | --- |
| `inertial.missing` | Information | A link without `<inertial>` |
| `inertial.mass-missing` | Warning | An `<inertial>` without a mass |
| `inertial.mass-nonpositive` | Error | A mass of zero or less |
| `inertial.not-positive-definite` | Error | A tensor no rigid body can have |
| `inertial.implausible-extent` | Warning | A tensor that implies a body much larger or smaller than the link's shape |
| `shape.visual-collision-mismatch` | Warning | Visual and collision geometry differ in size, so planning is about another shape than the one drawn |
| `mesh.missing` | Error | A mesh file that isn't there |
| `mesh.package-unresolved` | Error | A `package://` path whose package can't be found |

## Controllers, planning and launch

| Code | Severity | Meaning |
| --- | --- | --- |
| `controller.yaml` | Error | The file isn't valid YAML |
| `controller.unknown-joint` | Error | A joint the robot doesn't have |
| `controller.fixed-joint` | Error | A fixed joint given to a controller |
| `controller.not-commanded` | Warning | A joint without a command interface in `<ros2_control>` |
| `controller.unknown-frame` | Error | A `base_frame_id` that isn't a link |
| `controller.wheel-mismatch` | Warning | A wheel radius or separation that disagrees with the geometry |
| `moveit.unknown-joint` | Warning | A `joint_limits.yaml` entry for a joint the robot doesn't have |
| `moveit.limit-exceeds-urdf` | Warning | A planning limit above the URDF's |
| `launch.unknown-package` | Error | A package neither the workspace nor ROS has. A warning where no ROS is installed to ask. |
| `launch.missing-file` | Error | A file the package doesn't have |
| `launch.not-installed` | Error | A file in the source tree that `colcon build` never installs |

## Sensors and the Gazebo bridge

| Code | Severity | Meaning |
| --- | --- | --- |
| `sensor.unknown-link` | Error | The sensor is attached to a link that doesn't exist |
| `sensor.unknown-frame` | Warning | Its `gz_frame_id` is not a frame of the robot |
| `sensor.unsupported-type` | Warning | A type Gazebo Harmonic loads and never runs |
| `sensor.unknown-type` | Warning | A type Gazebo Harmonic doesn't have |
| `sensor.no-frame-id` | Warning | No `gz_frame_id`, so messages carry Gazebo's own scoped name |
| `sensor.no-topic` | Information | A default topic that depends on the world's name |
| `sensor.update-rate` | Warning | A missing rate, or one no real device has |
| `sensor.imu-massless` | Warning | An IMU on a link without mass |
| `sensor.no-world-system` | Warning | The world doesn't load the system this sensor needs |
| `bridge.yaml` | Error | The bridge configuration isn't valid YAML |
| `bridge.type-mismatch` | Error | A pair of message types the bridge can't convert |
| `bridge.sensor-type-mismatch` | Error | A sensor's topic bridged as another type |
| `bridge.direction` | Warning | A sensor topic bridged from ROS to Gazebo |
| `gazebo.classic-plugin` | Warning | A plugin for Gazebo Classic, which reached its end of life in January 2025 |
