## Demonstration of Three-phase AC Generation

### Theory:
---
A three-phase alternating voltage system consists of three sinusoidal voltages of equal magnitude and frequency, separated from each other by a phase difference of 120°. Such a system forms the basis of modern electrical power generation because it provides smooth and continuous power transfer. In this experiment, a simple model of a three-phase generator is constructed using a rotating neodymium magnet and three identical coils arranged symmetrically at 120°.

The working of this setup is based on Faraday’s Law of Electromagnetic Induction, which states that an electromotive force is induced in a coil whenever the magnetic flux linked with it changes with time. The magnetic flux through a coil is given by:

$$\phi = BA\cos\theta$$

where $B$ is the magnetic field, $A$ is the area of the coil and $\theta$ is the angle between the magnetic field and the normal to the plane of the coil.

The induced EMF in a coil of $N$ turns is given by:

$$\varepsilon = -N\frac{d\phi}{dt}$$

When the magnet rotates at a steady angular speed $\omega$, the induced voltage is sinusoidal:

$$V = V_m\sin(\omega t), \qquad V_m = NBA\omega$$

Since the three coils are placed at 120° from each other, each coil experiences the same variation of magnetic flux but at different time intervals. This results in three alternating voltages having identical amplitudes and frequencies but differing in phase by 120°. The instantaneous voltages induced in the three coils can be represented as:

$$V_1 = V_m\sin(\omega t)$$

$$V_2 = V_m\sin(\omega t - 120^\circ)$$

$$V_3 = V_m\sin(\omega t - 240^\circ)$$

The induced voltages are observed using a Cathode Ray Oscilloscope (CRO), which displays the variation of voltage with time. When the outputs of the three coils are connected to different channels of the CRO, three sinusoidal waveforms are obtained. These waveforms have equal amplitudes and frequencies, and the phase difference of 120° can be verified by comparing their peaks and zero crossings.

#### Star connection

One end of each coil is joined to a common neutral point (N), as shown below.

<p align="center"><img src="simulation/images/Star_connection.webp" alt="Star connection of the three coils with a common neutral point" width="560" style="max-width:100%;height:auto;"></p>
<p align="center"><em>Fig. 1: Star connection of the three coils with a common neutral point</em></p>

In a balanced three-phase system, the voltage across each coil is called the phase voltage, while the voltage measured between any two live ends is known as the line voltage. For a balanced star-connected system, the relation between line voltage and phase voltage is given by:

$$V_L = \sqrt{3}\,V_{ph}$$
