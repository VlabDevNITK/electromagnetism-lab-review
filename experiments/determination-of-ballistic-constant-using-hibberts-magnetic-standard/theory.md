## Determination of Ballistic Constant using Hibbert’s Magnetic Standard

### Theory:
---
Hibbert’s Magnetic Standard (HMS) consists of a permanent magnetic block of hard steel with a cylindrical groove cut around a central north pole and surrounded by a circular south pole, so that the magnetic flux is directed outward across the groove. A hollow thin brass cylinder, having a definite number of turns $N$ of fine insulated copper wire wound on it and provided with terminals on the top, is held in the lifted position by a lever arrangement. On pressing the lever, the cylinder drops freely through the cylindrical groove and each turn of the coil cuts a definite number of lines of flux.

<p align="center"><img src="simulation/images/HMS_Circuit_Diagram.png" alt="Hibbert's Magnetic Standard showing the brass cylinder, coil and poles" width="460" style="max-width:100%;height:auto;"></p>
<p align="center"><em>Fig. 1: Hibbert’s Magnetic Standard</em></p>

A ballistic galvanometer is a sensitive moving-coil instrument that measures the quantity of charge passing through it during a short interval. A mirror attached to the suspension reflects a spot of light on to a scale, and the first throw of the spot is proportional to the charge.

<p align="center"><img src="simulation/images/ballistic-galvanometer-circuit_diagram.webp" alt="Construction of the ballistic galvanometer with lamp, mirror and scale" width="460" style="max-width:100%;height:auto;"></p>
<p align="center"><em>Fig. 2: Ballistic galvanometer</em></p>

The ballistic galvanometer (BG), the HMS and a resistance box (R) are connected in series through a commutator. The tapping key $K_2$ is connected across the galvanometer.

<p align="center"><img src="simulation/images/lab_circuit_Connection.webp" alt="Circuit connecting the HMS, resistance box, commutator, tapping key and ballistic galvanometer" width="620" style="max-width:100%;height:auto;"></p>
<p align="center"><em>Fig. 3: Circuit diagram</em></p>

A suitable resistance $R_1$ is introduced and the brass cylinder is suddenly released. The magnetic flux linked with the coil changes and an emf is induced across the ends of the coil. This produces a kick $\theta_{R_1}$ in the galvanometer. The resistance is changed to $R_2$ and the corresponding kick is noted as $\theta_{R_2}$.

The magnitude of the induced emf is:

$$e = \frac{\text{change in flux}}{\text{time}} = \frac{N\phi}{t}$$

where $N$ is the number of turns and $\phi$ is the flux linked with each turn of the coil.

If $R$ is the resistance in the resistance box and $G$ is the remaining resistance of the circuit (galvanometer and HMS coil), the current is:

$$I = \frac{e}{R+G} = \frac{N\phi}{(R+G)\,t}$$

Therefore, the quantity of charge flowing through the galvanometer is:

$$q = It = \frac{N\phi}{R+G} \qquad (1)$$

But we have:

$$q = K\theta$$

where $K$ is the ballistic constant and $\theta$ is the corrected kick. Using this in equation (1) for the two resistances:

$$R_1 + G = \frac{N\phi}{K\theta_{R_1}} \qquad (2)$$

$$R_2 + G = \frac{N\phi}{K\theta_{R_2}} \qquad (3)$$

Subtracting equation (3) from equation (2):

$$R_1 - R_2 = \frac{N\phi}{K}\left(\frac{\theta_{R_2}-\theta_{R_1}}{\theta_{R_1}\theta_{R_2}}\right)$$

$$K = \frac{N\phi}{R_1-R_2}\left(\frac{\theta_{R_2}-\theta_{R_1}}{\theta_{R_1}\theta_{R_2}}\right)$$

#### Corrected kick

Because of damping, the observed first throw is slightly smaller than the true throw. The corrected kick is found by noting the consecutive deflections. If $\theta_1$ is the first throw and $\theta_3$ is the next throw on the same side, then:

$$\theta = \theta_1\left(\frac{\theta_1}{\theta_3}\right)^{1/4}$$

The value of $N\phi$ is supplied by the manufacturer of the HMS. Knowing $N$, $\phi$, $\theta_{R_1}$, $\theta_{R_2}$, $R_1$ and $R_2$, the ballistic constant can be evaluated.
