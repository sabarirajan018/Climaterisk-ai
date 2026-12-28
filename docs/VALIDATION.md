# CommunityShield AI — Model Validation & Backtesting

> Status: Template — awaiting observed flood-extent polygons and gauged water-level records for historical events.

## Current implementation validation

- JavaScript syntax was checked with `node --check` for `js/api.js`,
  `js/app.js`, and `js/digital-twin.js`.
- Automated Python unit tests could not be executed in this environment because
  the available Python launchers exited without starting the interpreter.

## Historical Events to Backtest

| City | Event | Date | Observed Peak Rainfall | Observed Extent Source | Status |
|---|---|---|---|---|---|
| Chennai | 2015 South India Floods | Nov–Dec 2015 | — | Pending | Not run |
| Chennai | Cyclone Michaung | Dec 2023 | — | Pending | Not run |
| Mumbai | July 2005 / Monsoon Events | — | — | Pending | Not run |
| Bengaluru | Sept 2022 Urban Floods | Sep 2022 | — | Pending | Not run |

## Skill Scores (Per Alert Threshold)

| Threshold | Hit Rate (POD) | False Alarm Rate (FAR) | Critical Success Index (CSI) | Sample Size |
|---|---|---|---|---|
| Moderate | — | — | — | 0 |
| High | — | — | — | 0 |
| Critical | — | — | — | 0 |
