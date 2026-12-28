# CommunityShield AI

CommunityShield AI is a full-stack climate-risk, early-warning, and flood-resilience web platform for a selected location in India. It combines a responsive dashboard, external environmental data, SQLite-backed community reports, GIS maps, flood-risk estimates, and digital-twin flood simulations.

## Website Features

### Overview Dashboard
- Live flood-risk, rainfall, air-quality, report, shelter, and weather summaries
- Interactive climate-risk map with flood, heat, water, drainage, and shelter layers
- 5-day forecast and 7-day rainfall trend
- Recent alert feed and nearest emergency shelter
- Automatic fallback to bundled offline data when external services are unavailable

### Alerts and Early Warning
- Active flood, cyclone, and infrastructure alert feed
- Severity-based alert display
- Direct links to the full alert and shelter views

### Shelters and Safe Routes
- Emergency shelters from OpenStreetMap Overpass when available
- Shelter capacity, amenity, and location details
- Interactive relief-camp map
- Known Chennai relief locations and clearly marked sample shelters as fallback

### Community Incident Reports
- Citizen report form with location, hazard type, description, and coordinates
- Browser geolocation support
- Hazard types for severe flooding, waterlogging, drain overflow, road blockage, power outage, medical emergency, and other incidents
- Reports stored in SQLite and shown in a live feed

### Flood Risk and Location Intelligence
- Address search and reverse geocoding
- Elevation and slope estimation
- Nearby infrastructure analysis
- Location-based flood-risk zones
- Rainfall, river-discharge, terrain, and soil-saturation heuristic
- An explicit confidence level and limitations; the estimate is not calibrated or an official forecast

### Digital Twin / Scenario Laboratory
- Hydrological flood simulation controls for rainfall, soil saturation, drainage, pumping, river surge, coastal water, population, infrastructure, and green cover
- Preset scenarios plus custom scenario save, load, delete, and comparison
- Time-progressed 24-hour simulation with playback and speed controls
- 2D, 3D, and baseline-comparison views
- CesiumJS 3D globe loads on demand; Cesium ion can supply World Terrain, aerial imagery, and OSM 3D buildings
- Map layers for flood risk, depth, rainfall, drainage, exposure, heat, infrastructure, and shelters
- Zone-level impacts, population exposure, affected roads, vulnerable facilities, impacted shelters, and result charts
- JSON and CSV export support
- 3D depth colors use blue (0–0.15 m), light blue (0.15–0.5 m), yellow (0.5–1 m), orange (1–2 m), and red (>2 m)
- Simulation results are estimates: rainfall, soil saturation, runoff coefficient, drainage/pumping, terrain slope/elevation, and river/coastal surge are combined by the SCS Curve Number-inspired runoff and storage-routing method in `api/simulation/hydrology.py`
- Community reports and shelter markers can be selected as 3D map layers; water-stress data is not supplied unless a future source is configured

### Resource Optimization
- Recommended rescue boats, sludge pumps, ration packs, and drinking water by zone
- Uses active scenario allocations when a digital-twin scenario is synchronized
- CSV dispatch-manifest download

### Historical and Resilience Analytics
- Chennai monthly rainfall data for 2015–2024
- Extreme-event timeline
- Zone resilience assessment and breakdown
- Early-warning reach and shelter-readiness benchmarks

## Quick Start

### Install dependencies

```bash
python -m pip install -r api/requirements.txt
```

### Run the application

From the project root:

```bash
python api/app.py
```

Open <http://127.0.0.1:5000>.

On Windows, double-click `run_api.bat` to start the same unified Flask server.

Press `Ctrl+C` to stop the server.

### Optional CesiumJS 3D terrain and buildings

The Digital Twin loads the official CesiumJS CDN bundle only when 3D or Compare
view is selected. Without an ion token it uses OpenStreetMap imagery on an
ellipsoid and keeps the Leaflet 2D map available. To enable Cesium World Terrain,
satellite imagery, and available OpenStreetMap 3D buildings, copy
`.env.example` to `.env`, set a restricted browser `CESIUM_ION_TOKEN`, and
restart Flask.

The pinned browser bundle is loaded from
`cdn.jsdelivr.net/npm/cesium@1.119.0/Build/Cesium/`. Configure
`CESIUM_BASE_URL` in the page loader so Cesium widgets and workers resolve from
that same pinned package.

Cesium ion browser tokens are visible to website visitors by design. Use only a
least-privilege browser token restricted to the development/production origins
and required assets; never use a private/server token. `/api/public-config`
returns this intentionally public browser token. Other credentials are not
returned to the browser. The root `.env` is ignored by Git; never commit token
values. Revoke any token pasted into chat or otherwise exposed.

### Environment configuration

The `.env.example` file lists supported variables without secret values.
Open-Meteo Forecast, Air Quality, Flood, Elevation, and Geocoding APIs do not
require a key for the current non-commercial use. Set `NOMINATIM_USER_AGENT`
to a genuine identifying application string that includes a contact URL or
email before using Nominatim search/reverse geocoding; calls are serialized to
at most one per second. Without this setting, the app skips Nominatim and uses
available Open-Meteo/bundled fallbacks. `OVERPASS_URL`, `DATABASE_PATH`, and
`PORT` can be set for deployment; `OSRM_BASE_URL` is reserved for a future
configured route service.

### Windows launch scripts

- `run_api.bat` starts the complete application on port `5000`.
- `run_web.bat` starts a static server on port `8000`. The Flask server is recommended because it serves both the frontend and API.

## Technology Stack

- **Backend:** Python, Flask, Flask-CORS
- **Database:** SQLite
- **Frontend:** HTML, CSS, JavaScript
- **Maps:** Leaflet, Leaflet Heat, OpenStreetMap
- **Charts:** Chart.js
- **Prediction:** scikit-learn and joblib
- **Simulation:** Python hydrology and impact modules with NumPy
- **Live APIs:** Open-Meteo Weather/Air Quality and OpenStreetMap Overpass
- **Production server:** Gunicorn

## Production Deployment

A `Procfile` is included at the project root:

```text
web: gunicorn --chdir api app:app
```

- **Build command:** `pip install -r api/requirements.txt`
- **Start command:** `gunicorn --chdir api app:app`
- **Health check:** `GET /health`

## Live Data Sources

1. Weather, rainfall, and forecast: Open-Meteo Forecast API at `GET /api/weather`.
2. Air quality: Open-Meteo Air Quality API at `GET /api/airquality`.
3. River discharge: Open-Meteo Flood API (GloFAS) at `GET /api/flood`.
4. Shelters and infrastructure: OpenStreetMap Overpass API at `GET /api/shelters` and `GET /api/infrastructure`.
5. Alerts and citizen reports: SQLite-backed endpoints at `GET /api/alerts`, `GET /api/reports`, and `POST /api/reports`.
6. Interactive basemaps: OpenStreetMap with Leaflet and Leaflet Heat.

External provider responses are cached in SQLite: weather/AQI for 10 minutes,
river discharge for 60 minutes, Overpass for 24 hours, elevation for one hour,
and geocoding for 30 minutes. On provider failure, the app serves an available
cached response with `cached: true`; otherwise it labels bundled fallbacks as
sample data. `GET /api/status` reports the environmental provider status.

## Main API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Server and model status |
| `GET` | `/api/status` | Environmental feed and cache status |
| `GET` | `/api/weather` | Weather and rainfall |
| `GET` | `/api/flood` | GloFAS river discharge |
| `GET` | `/api/airquality` | US AQI and PM2.5 |
| `GET` | `/api/geocode` | Search locations |
| `GET` | `/api/reverse-geocode` | Convert coordinates to a place name |
| `GET` | `/api/elevation` | Elevation and slope |
| `GET` | `/api/infrastructure` | Nearby infrastructure |
| `GET` | `/api/risk` | Location flood-risk assessment |
| `GET` | `/api/zones` | Generated location risk zones |
| `POST` | `/api/simulate` or `/api/scenario` | Run a flood scenario |
| `GET` | `/api/simulate/baseline` | Baseline simulation |
| `GET` | `/api/simulate/zones` | Baseline zone results |
| `POST` | `/api/simulate/timeline` | Run a time-progressed scenario |
| `GET` | `/api/simulate/results/<id>` | Retrieve simulation results |
| `GET/POST/DELETE` | `/api/scenarios` and `/api/scenarios/<id>` | Manage saved scenarios |
| `POST` | `/api/scenarios/compare` | Compare saved scenarios |
| `GET` | `/api/alerts` | Retrieve active alerts |
| `GET/POST` | `/api/reports` | Retrieve or submit community reports |
| `GET` | `/api/shelters` | Retrieve nearby shelters |
| `GET` | `/api/resilience` | Retrieve resilience assessments |
| `GET` | `/api/resources` | Retrieve resource allocations |
| `GET` | `/api/resources/manifest.csv` | Download the dispatch manifest |
| `GET` | `/api/analytics` | Historical rainfall and event analytics |

## Offline and Fallback Behavior

When external APIs are unavailable, the application uses cached or clearly identified fallback data:

- Flood risk uses an uncalibrated rainfall/discharge/terrain/soil heuristic; it is not an official forecast.
- Weather and air-quality endpoints fall back to bundled Chennai baseline values.
- Shelter requests fall back to 3 known Chennai relief locations and 5 marked sample shelters.
- Resilience benchmarks include early-warning reach of 89% and shelter readiness of 94%.
- Historical analytics include bundled 2015–2024 Chennai rainfall data and major extreme events.
- Live UI data requests display `"Sample data (offline)"` when applicable.

## Project Structure

```text
CommunityShield/
├── api/
│   ├── app.py
│   ├── db.py
│   ├── communityshield.db
│   ├── requirements.txt
│   ├── services/
│   └── simulation/
├── css/
│   └── styles.css
├── js/
│   ├── api.js
│   ├── app.js
│   └── digital-twin.js
├── index.html
├── alerts.html
├── shelters.html
├── reports.html
├── resilience.html
├── resources.html
├── twin.html
├── analytics.html
├── run_api.bat
└── run_web.bat
```
