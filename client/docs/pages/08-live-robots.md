---
title: Live robots
group: The IDE
summary: Observe a running ROS 2 system, plot its topics, and find where the machine disagrees with its URDF.
---
**Observe** connects to a running ROS 2 graph. The 3D view follows the real joints, and the Live Robot view compares what the robot is doing with what its file says.

## How it connects

A small bridge runs on ROS's own Python with `rclpy` and streams the graph to the IDE. The IDE itself needs no ROS. It is found in this order:

1. The container named in `pyros.ros.container`, for ROS 2 in Docker on Windows.
2. The setup script in `pyros.ros.setup`, for example `/opt/ros/jazzy/setup.bash`.
3. The environment the IDE was started in.
4. The newest installation under `/opt/ros`, or `C:\dev\ros2_*` on Windows.

By itself the bridge subscribes only to `/joint_states`, `/tf`, `/tf_static` and `/rosout`. Other topics are subscribed when you echo, measure or plot them. Subscribing to everything would pull every camera over the network, and a tool that loads the robot it observes changes what it observes.

## Panels

| Panel | Contents |
| --- | --- |
| **Topics** | Every topic with its type, publishers, subscribers and rate. Click one to read its latest message as YAML. |
| **TF** | The transform tree, with each frame's offset, rate and age. |
| **Plot** | Any numeric field of any message, such as `/odom` `pose.pose.position.x`, over a window of 10 seconds or more. |
| **Log** | `/rosout`, filtered by severity, node and text. |

## Where the robot and the file disagree

These are listed first, and marked on the joint or link they concern for as long as you observe:

- A joint beyond its URDF limit.
- A joint in the file that isn't published, or a published joint the file doesn't have. Usually the robot running is not the one in this file.
- `/joint_states` or a transform that has stopped for more than one second.
- A frame whose parent in TF contradicts the URDF.
- A fixed frame, such as a camera mount, that TF places more than 2 mm or 0.01 rad from where the URDF does.
- Two publishers for one frame. Lookups through it jump between them, so this one is an error.

## Commanding a robot

The Control panel drives a robot that pyros started in Gazebo: a stick for a mobile base or a drone, a slider per joint for an arm, stand and crouch for a legged robot. Its commands are ordinary ROS 2 messages to the robot's own controllers.
