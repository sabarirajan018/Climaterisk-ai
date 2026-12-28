# CommunityShield AI — Flood & Heat Prediction Methodology

## Stage 1: SCS Curve Number Rainfall-Runoff Model

For each zone, surface runoff $Q$ (mm) is computed from total rainfall $P$ (mm) using the Soil Conservation Service (SCS) Curve Number method, adjusted for soil saturation and antecedent rainfall:

1. **Base Curve Number ($CN_{\text{base}}$)**: Derived from zone imperviousness / land-cover factor.
2. **Antecedent Moisture Condition (AMC) Adjustment**:
   - Soil saturation ($S_{\text{sat}} \in [0, 100]\%$) and 5-day antecedent rainfall ($P_{\text{ant}}$, mm) shift the effective Curve Number $CN_{\text{eff}}$ between dry (AMC-I), normal (AMC-II), and wet (AMC-III) conditions, clamped to $[30, 99]$.
3. **Potential Maximum Retention ($S$, mm)**:
   $$S = \frac{25400}{CN_{\text{eff}}} - 254$$
4. **Initial Abstraction ($I_a$, mm)**:
   $$I_a = 0.2 \cdot S$$
5. **Direct Runoff ($Q$, mm)**:
   $$Q = \begin{cases} \dfrac{(P - I_a)^2}{P - I_a + S} & \text{if } P > I_a \\ 0 & \text{if } P \le I_a \end{cases}$$

## River & Coastal Surge Integration

- **GloFAS Ensemble (Open-Meteo Flood API)**: Uses `river_discharge_mean`, `river_discharge_median`, `river_discharge_p25`, `river_discharge_p75`, `river_discharge_max`, and `river_discharge_min` to represent riverine flood uncertainty.
- **Drainage & Pumping**: Mapped OSM drainage capacity (`drainage_network`), blockage (`drain_blockage`), and pumping capacity (`pumping_capacity`) reduce or retain net ponding volume.
- **Zone Consistency**: Risk score, estimated depth (m), and population exposure are derived from the same per-zone runoff and retention calculation so that a zone with 0 mm rainfall and normal discharge reports `Low (0%)` risk and 0 m depth.

## Stage 2 (Planned — Requires 30 m Copernicus DEM)

- Compute D8 flow direction and flow accumulation from Copernicus 30 m DEM.
- Estimate topographic depression ponding depth per grid cell.

## Stage 3 (Planned — Critical Zones Only)

- 2D hydrodynamic modeling (LISFLOOD-FP or HEC-RAS 2D) for calibrated critical basins.
