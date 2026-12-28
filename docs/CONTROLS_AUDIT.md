# Digital Twin Controls Audit

## Scope and method

Audited in the local app at `http://127.0.0.1:5000/twin.html`. Slider/number pairs were checked in both directions, including their declared endpoints, and scenario values were submitted to the simulation endpoint. The wet-scenario directional check confirmed that flood-related upper-bound inputs move the modeled results in their expected direction. Green-cover increase lowered modeled average surface temperature from **33.65°C to 31.25°C**. A 123-second Cesium playback soak completed without page or JavaScript errors.

The current Chennai Overpass response contains no mapped drainage or waterways. The two line controls therefore cannot change a line that is not present; the app now reports this explicitly instead of drawing fallback routes.

## Scenario inputs

| Input | Prior issue / before | After and verification |
|---|---|---|
| Rainfall intensity (mm/h) | Rainfall layer could fabricate an 80 mm display when rainfall was zero; map treatment did not communicate intensity reliably. | Pair stays synchronized; clamp 5–150 (step 1); submitted value changes modeled rainfall and flood result; rainfall layer uses intensity-colored cells. |
| Rainfall duration (hrs) | Timeline and input effects were not smoothly represented on the map. | Pair stays synchronized; clamp 1–24 (step 1); changes accumulated rainfall and the flood result. |
| Rainfall multiplier (×) | Rainfall was rendered with the same generic zone treatment as other layers. | Pair stays synchronized; clamp 0.5–3.0 (step 0.1); scales rainfall and the resulting risk/depth. |
| Soil saturation (%) | Model input had no distinctive map treatment. | Pair stays synchronized; clamp 10–100 (step 5); higher saturation increases runoff and modeled flood impact. |
| Antecedent rainfall (mm) | Model input had no distinctive map treatment. | Pair stays synchronized; clamp 0–250 (step 5); higher antecedent rainfall increases modeled runoff and impact. |
| Drainage improvement (%) | No real Chennai drainage lines were available to show a capacity change. | Pair stays synchronized; clamp 0–100 (step 5); higher improvement reduces modeled flood impact. The line layer correctly shows its unavailable message for this area. |
| Drainage blockage (%) | No real Chennai drainage lines were available to show blockage styling. | Pair stays synchronized; clamp 0–80 (step 5); higher blockage increases modeled flood impact. Line dimming/breaks apply when mapped lines exist; no synthetic lines are shown here. |
| Pumping capacity (m³/s) | Pump effect was not visually distinguishable in the shared zone rendering. | Pair stays synchronized; clamp 0–120 (step 5); higher capacity reduces modeled flood impact. |
| River surge (m) | No mapped waterway existed on which to display the surge adjustment. | Pair stays synchronized; clamp 0–3.0 (step 0.1); changes modeled flood impact. Waterway width/color and flow indicators require mapped waterway data. |
| Reservoir discharge (cusecs) | No mapped waterway existed on which to display discharge flow. | Pair stays synchronized; clamp 0–45,000 (step 1,000); changes modeled flood impact and mapped flow styling when waterways exist. |
| Coastal water level (m) | Model effect was difficult to distinguish from the shared polygon rendering. | Pair stays synchronized; clamp 0–2.5 (step 0.1); changes modeled flood impact. |
| Population exposure (×) | Exposure reused generic polygons rather than population-scaled markers. | Pair stays synchronized; clamp 0.5–1.5 (step 0.05); changes exposed-population results and exposure marker size. |
| Infrastructure vulnerability (×) | Vulnerability shared the generic polygon treatment. | Pair stays synchronized; clamp 0.5–1.5 (step 0.05); changes vulnerable-facility impact results. |
| Green-cover increase (%) | Zone temperatures were identical and the cooling effect could appear as zero. | Pair stays synchronized; clamp 0–50 (step 5); varies modeled surface temperature by zone and reduces heat with increased cover. Verified average temperature fell from 33.65°C to 31.25°C at the tested upper setting. |

## Buttons, timeline, views, and saved scenarios

| Control | Prior issue / before | After and verification |
|---|---|---|
| Run Simulation | Loading and completion were not clearly reflected in the map workflow. | Loading/disabled state and completion feedback use existing button/status styling; API result updates KPIs, chart, and active map layer. |
| Export | Export output did not include both requested formats. | Initiates JSON and CSV downloads from the current simulation; filenames and contents were verified. JSON included all six current zones and the displayed rainfall input; the CSV contained the matching “Anna Nagar” row and current risk/depth values. |
| Play / Pause | Playback could be hard to distinguish and had long-run flicker risk. | Label/state switches; animation updates existing geometry. A 123-second Cesium playback soak completed without page/JavaScript errors. |
| Reset (0h) | Could leave animation layers/timers active. | Stops playback, removes temporary effects, and returns the timeline to baseline. |
| Speed (0.5×, 1×, 2×, 4×) | Playback lacked the requested 4× option. | All four rates are available and alter timeline advancement. |
| 0–24h scrubber | Scrubbing did not make flood extent change clearly. | Scrub selects the simulation hour/stage; map and progress indicator update to the selected hour. |
| 2D / 3D / Compare | Layer changes and animation were not consistently represented across modes. | Each view was opened; Compare renders both map engines at the same simulation hour. Cesium viewer is reused and remains responsive after the tab is shown. |
| Map zoom + / − | Not audited before this pass. | Leaflet tile zoom changed 12 → 13 → 12 using the controls. |
| Fullscreen | The map-only fullscreen target hid its own toolbar, preventing the same button from exiting fullscreen. | Fullscreen now targets the existing map card so the controls stay available. The button entered fullscreen (390px → 500px map height at a 900px viewport) and exited it, restoring the 390px map. Leaflet and Cesium resize after either transition. |
| Layer tabs | Several tabs reused generic polygon styling or fabricated line data. | All ten tabs switch to their distinct renderer/legend. Unavailable line data produces an explicit message rather than fake geometry. |
| Save / load / delete / compare scenarios | Not audited before this pass. | UI save, load, compare, and delete passed: a temporary scenario was saved, loaded (rainfall restored to 38 mm/h after changing it), compared, and deleted. The comparison table rendered results. |

## Remaining limitation

Because the selected Chennai area currently has no mapped Overpass drainage or waterway features, line width, blockage breaks, and animated flow dashes have no line geometry to affect. These controls still affect the modeled flood result; line-specific visual effects will appear when mapped features are available. No synthetic lines are substituted.

## Screenshot evidence

- Baseline: [`twin-before-1280.png`](./screenshots/twin-before-1280.png)
- After, controls and map: [`twin-after-1280.png`](./screenshots/twin-after-1280.png)
- After, map close-up: [`twin-after-map-1280.png`](./screenshots/twin-after-map-1280.png)
- After, mobile viewport: [`twin-after-390.png`](./screenshots/twin-after-390.png)
