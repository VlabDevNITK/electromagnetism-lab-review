Two parallel metal plates connected to a voltage supply carry equal and opposite charges, +Q and −Q. An electric field exists in the space around them. In this experiment the field is studied by hanging a light gold foil from an insulating rod and observing the force on it.

<p align="center"><img src="Simulation/images/Parallel-Plate%20Diagram.png" alt="Two parallel plates of area A and separation d connected to a supply of voltage V" width="480" style="max-width:100%;height:auto;"></p>
<p align="center"><em>Fig. 1: Two parallel plates of area A and separation d connected to a supply of voltage V</em></p>

#### Field between the plates

When the separation $d$ is small compared with the size of the plates, the field in the middle of the gap is uniform. It is directed from the positive plate to the negative plate and has the magnitude

$$E = \frac{V}{d}$$

The same field can be written in terms of the charge on the plates. By Gauss's law,

$$E = \frac{\sigma}{\varepsilon_0\varepsilon_r} = \frac{Q}{\varepsilon_0\varepsilon_r A}$$

where $\sigma$ is the surface charge density, $A$ is the area of each plate and $\varepsilon_r$ is the relative permittivity of the medium.

- **Fixed voltage:** the supply holds $V$. A larger area draws more charge from the supply, but the central field $V/d$ does not change.
- **Fixed charge:** the leads are unplugged, so $Q$ stays the same. A larger area spreads the same charge out, so the field decreases.

#### Material of the plates

The plates may be aluminium, copper, iron or silver. Charge moves freely in every metal, so it spreads over the surface until the whole plate is at one potential. The field outside then depends only on $V$ and on the shape and position of the plates, not on the metal. The conductivity decides only how fast the charge settles, which is far too quick to see.

#### Field at the edges and outside

Real plates are finite. At their edges the field lines bulge outwards, and some lines run from the back of one plate around to the back of the other. This is called the fringing field. Outside the plates the effects of the two opposite charges largely cancel, so the field is weak and dies away with distance. At any point the field is the Coulomb sum over the charge on both plates:

$$\vec E(\vec r) = \frac{1}{4\pi\varepsilon_0\varepsilon_r}\int \frac{\sigma\,(\vec{r}-\vec{r}^{\,\prime})}{\left|\vec{r}-\vec{r}^{\,\prime}\right|^{3}}\,dA^{\prime}$$

#### Force on the foil

**Charged foil.** A foil with charge $q$ experiences the force

$$\vec F = q\vec E$$

A positive foil is pushed towards the negative plate and a negative foil towards the positive plate. A foil of mass $m$ hangs at rest at an angle $\theta$ to the vertical, where

$$\tan\theta = \frac{qE\cos\varphi}{mg}$$

Here $\varphi$ is the angle through which the foil is turned about the rod. The foil can bend only across its face, so a foil that is edge-on to the plates ($\varphi = 90^\circ$) does not swing.

**Contact with a plate.** A foil lying on a plate takes the charge that was on that part of the surface, $q = \varepsilon_0\varepsilon_r E a$, where $a$ is the area of the foil. The charge has the same sign as the plate, so the foil is repelled. If the voltage is high enough, the foil reaches the other plate, changes its sign and is driven back, and it keeps moving between the plates.

**Neutral foil.** The field induces equal and opposite charges on a neutral foil. In a uniform field the two forces cancel. Near an edge the field is not uniform, and the foil is drawn weakly towards the stronger field.

**Reversing the wiring.** Interchanging the leads interchanges the signs of the plates. The field reverses, and so does the force on the same foil charge.

#### Assumptions of the simulation

- The supply is not earthed, so the plates are at $+V/2$ and $-V/2$. The bench and other objects do not disturb the field.
- The charge on the plates is calculated by requiring each plate to be at a single potential. It crowds towards the edges, as on a real conductor.
- The foil is small enough not to change the charge on the plates, except for the pull of the charge that it induces in the nearer plate.
- The air does not break down. At 30 kV and 5 cm the field between the plates is 600 kV/m, below the 3000 kV/m at which air sparks. Any discharge at the sharp edges of the plates is not included.
- The insulation is perfect, so the foil keeps its charge until it touches a plate or is discharged.
- The relative permittivity changes the electrical quantities only. The buoyancy and extra drag of a denser medium are not included.
