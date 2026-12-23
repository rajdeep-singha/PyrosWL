---
title: Simulation
group: The IDE
summary: How a URDF becomes a MuJoCo model, which constants are used, and when to use Gazebo.
---
**Sim** runs the robot in the 3D view. MuJoCo is bundled and needs nothing else; Gazebo Harmonic is offered when it is installed.

## From URDF to MuJoCo

pyros converts the buffer as it stands, unsaved edits included. Links become bodies with the file's own inertial data, collision elements become contact geometry, and each actuated joint becomes a servo limited to its declared effort.

| Setting | Value |
| --- | --- |
| Time step | {{sim.ms}} ms ({{sim.hz:0}} Hz) |
| Integrator | `implicitfast`: semi-implicit, with joint damping and actuator gains integrated implicitly |
| Gravity | {{const.g}} m/s² along −z |
| Joint damping | 0.5 N·m·s/rad |
| Contact | Point contact with friction, on a floor at z = 0 |

Revolute and prismatic joints are position servos. Their stiffness comes from the effort limit, so that the full rating is reached at a tracking error of 0.05 rad:

$$
k_p = \operatorname{clip}\!\left(\frac{\tau_{\max}}{0.05},\ 100,\ 6000\right),\qquad
k_v = \frac{k_p}{10},\qquad
\tau = \operatorname{clip}\bigl(k_p\,(q_d - q) - k_v\,\dot q,\ -\tau_{\max},\ \tau_{\max}\bigr)
$$

The clip on the torque is what makes the simulation a test of the actuators: a joint can't produce more than its rating, however far it lags. Continuous joints, such as wheels, are velocity servos under the same limit.

A geared joint also feels its motor's rotor, multiplied by the square of the gear ratio. URDF has no field for it, so pyros adds an armature inertia derived from the servo's damping and the time step $\Delta t$:

$$
I_a = \tfrac12\,\frac{\tau_{\max}}{10 \times 0.05}\,\Delta t
$$

For the sample arm's elbow, rated {{sim.force:0}} N·m, that gives $k_p = {{sim.kp:0}}$ N·m/rad, $k_v = {{sim.kv:0}}$ N·m·s/rad and $I_a = {{sim.armature}}$ kg·m².

## Running it

The bar above the robot has pause, step, reset, a real-time factor from 0.1 to 4 and a gravity switch. Each joint's slider is now its target. The number beside it is where the joint actually is, and it turns amber when the joint falls short.

The torque chart draws the last ten seconds of the busiest joint, or of the one you select, against its limit. The payload you set for the torque checks is attached at the same point, so the simulated arm carries what the figures carry.

## In ROS 2

Where pyros finds a ROS 2 installation, the simulated robot is published to it: `/joint_states` and `/tf` at 30 Hz, `/tf_static` and `/robot_description` latched. RViz, your own nodes and pyros's Topics, TF and Plot panels see it as they would see hardware. A robot that is already publishing `/joint_states` is never published over. `pyros.sim.publishToRos` turns this off.

## Gazebo

Use Gazebo Harmonic for sensors, worlds and full bringup with `ros2_control`. **Run Robot in Sim** builds the robot's package with colcon, starts Gazebo without its window, and draws the robot in the 3D view. pyros also checks a robot's sensors before launch: a type Harmonic doesn't run, a frame that doesn't exist, a world without the system the sensor needs.

## Reading the result

Simulation and the torque budget answer different questions. The budget searches the whole range for the worst pose, at a stated acceleration and zero velocity. The simulation follows one motion, with velocity, contact and servo behaviour included. A joint can pass a particular motion and still fail the budget, which means you haven't simulated the pose that breaks it.
