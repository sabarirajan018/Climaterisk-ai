# Digital Twin Map Layer Status

All layers use the current selected location and simulation result. Overlays and effects are simulated estimates, not validated predictions. Existing map tabs, controls, and layout are unchanged.

| Tab | Data source | Rendering / legend | Status in the selected Chennai area |
|---|---|---|---|
| Flood Risk | Selected-city simulation zones and GeoJSON | Filled zone boundaries colored by risk category; risk-category legend | Draws six zone boundaries. |
| Flood Depth | Zone-level estimated depth from the same simulation result | Shallow-to-deep cyan/navy ramp with stronger contour-like polygon edges | Draws six boundaries; color varies with per-zone estimated depth. |
| Rainfall | Scenario rainfall and zone simulation values | Rain-intensity cells with low-to-high intensity colors | Draws when zone values are present; zero rainfall is represented as zero, not replaced with a fabricated amount. |
| Drainage | Selected-city OpenStreetMap Overpass `waterway=drain` / `waterway=ditch` features | Drainage lines styled by capacity and blockage; capacity/status legend | No mapped drainage lines returned for this area. Shows “Drainage network not mapped for this area.” |
| Exposure | Simulated exposed population per selected-city zone | Population-sized point markers; exposure-range legend | Draws zone exposure markers from the simulation output. |
| 3D Heatwave | Weather base temperature plus modeled green-cover and zone imperviousness adjustments | 2D heat-intensity cells; Cesium terrain-aware heat shading; cool-to-hot legend | Draws modeled surface temperatures that vary by zone. This is a model estimate, not a surface-temperature observation. |
| Infrastructure | Selected-city mapped facilities and configured local sample fallback | Distinct infrastructure/resource markers; infrastructure legend | Draws available facilities/resources. Chennai’s configured sample fallback is clearly treated as sample data if live mapped features are absent. |
| Shelters | Selected-city shelter service response, using live/cache/sample source status | Distinct shelter markers above flood effects | Draws available shelter markers; unavailable data gets an explicit status. |
| Reports | Community reports returned for the selected city | Distinct report markers | Draws available report markers; otherwise shows “No community reports are available for this city.” |
| Waterways | OpenStreetMap Overpass `waterway=river`, `canal`, `stream`, and `drain` features | Flowing blue/cyan lines with simulated dashes; surge/discharge-sensitive styling | No mapped waterways returned for this area. Shows the existing water-stress note with the additional “no mapped waterways” context. No synthetic lines are drawn. |

## Shared behavior and known data gap

- Risk and depth use the same zone geometry and selected-city zone list.
- Flood animation updates existing boundaries rather than rebuilding the same shapes each frame.
- Flow dashes are added only when mapped drainage or waterway line data exists.
- Legend entries are selected per active layer and omitted when that layer has no data.
- The current Chennai Overpass response has no mapped drainage or waterway features. Their line-specific visual controls cannot be demonstrated until source data becomes available; the unavailable messages are intentional and should not be read as a renderer failure.
