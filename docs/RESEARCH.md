# CommunityShield AI — Research Findings

## Scope and method

This is the Step 0 inventory for the live-data and simulation upgrade. It records
the current implementation before changing application code. Findings below are
based on the eight HTML pages, all three JavaScript files, Flask routes, service
modules, simulation modules, bundled data, configuration, and README reviewed in
the workspace. "Verified" describes behavior visible in source; it does not mean
that a live external provider was contacted during this review.

## Page and feature inventory

| Page | Features | Current source and status |
|---|---|---|
| `index.html` — Overview | City selector, weather/AQI cards, flood-risk gauge and explanation, risk map with Flood/Heat/Water layers, rainfall trend, forecast, alert preview, reports/shelters counters, nearest shelter | Weather and AQI request Flask endpoints backed by Open-Meteo and in-memory cache; failures use hard-coded sample values. Risk calls the local heuristic endpoint. The map uses simulated zone scores. Alerts/reports use SQLite, while shelters use Overpass plus bundled sample fallback. Charts use provider output or bundled fallback values. |
| `alerts.html` — Alerts | Alert list, level filters/counts, refresh | Reads SQLite `alerts` through `/api/alerts`; records are seeded with Chennai-specific demo alerts when the table is empty. The non-Chennai response is an empty city-specific-feed placeholder. Alerts are not generated from weather or discharge. |
| `shelters.html` — Shelters | Shelter list/map, distance sorting, capacity/amenities, directions | Chennai-area shelters are queried from Overpass; non-Chennai shelters use the location-aware infrastructure service. If live lookup fails, bundled or generated sample shelters are returned. Directions link to Google Maps; there is no route engine. |
| `reports.html` — Reports | Submit reports, location/hazard/description, GPS coordinates, report feed | SQLite-backed. Server validates fields, escapes text, and limits submissions in process memory to five per IP per hour. The report form still starts with Chennai coordinates and a Velachery placeholder. |
| `resilience.html` — Resilience | Summary cards, per-zone resilience chart/table | `/api/resilience` runs the simulation for the selected location's generated zone list. Zone scores are simulated; warning-reach and shelter-readiness summary values are fixed sample benchmarks. |
| `resources.html` — Resource Optimization | Zone-level resource estimates and CSV dispatch manifest | `/api/resources` and the manifest endpoint use the simulation's selected-location zones and population-exposure outputs. Values are planning estimates, not live inventory or dispatch orders. |
| `twin.html` — Digital Twin | Simulation sliders/presets, saved scenarios, 2D/3D/Compare map views, timeline/playback, impact KPIs, charts, JSON export | Flask simulation engine and fixed hydrology approximations; scenario definitions and runs are SQLite-backed/in-process-cached. GIS infrastructure may come from Overpass or local sample/fallback data. CesiumJS is loaded from its public CDN; ion terrain/imagery/buildings are enabled when the configured token is present. |
| `analytics.html` — Historical Analytics | Monthly rainfall chart, benchmarks, event timeline | Bundled `data/communityshield.json` historical rainfall, including Chennai historical events. These are historical/sample records, not a live API feed. |

### Shared browser behavior

- `js/api.js` is the browser API client. It calls Flask same-origin (or
  `127.0.0.1:5000` for file/port-8000 use) and supplies hard-coded fallback
  weather, AQI, risk, zones, alerts, shelters, and analytics data.
- `js/app.js` handles the shared shell, city selection, sidebar, search, last
  updated label, status pill, notification badge, and city labels. Status is
  inferred from response flags/source text; it is not one server-side session
  status endpoint. The UI can choose sample status before cached status when
  both flags are present.
- `js/digital-twin.js` manages Leaflet, Cesium, map layers, scenario controls,
  timelines, and charts. It creates a single Cesium viewer per page and calls
  `resize()` after fullscreen, but no general resize-on-tab-shown handling was
  found.

## Data-source and status inventory

| Data | Current implementation | Status/limitations |
|---|---|---|
| Weather/forecast/rainfall trend | Open-Meteo Forecast API from Flask `/api/weather`; ten-minute in-memory cache | `open-meteo`, `cached`, or bundled sample fallback. No persistent cache. |
| AQI/PM2.5 | Open-Meteo Air Quality API from Flask `/api/airquality`; ten-minute in-memory cache | Same cache/status limitations as weather. |
| Flood discharge | No Open-Meteo Flood API call found | Not available to risk/scenario model. |
| Elevation/slope | Open-Meteo Elevation through `api/services/elevation.py`; one-hour in-memory cache | Fallback elevations are representative, not measurements for every zone. |
| Shelters, waterways, roads, buildings | Overpass API in both `api/app.py` and `api/services/infrastructure.py` | Two query paths and separate in-memory caches. TTLs observed are 30 minutes, not 24 hours. Some generated capacities/amenities are estimates. |
| Search/reverse geocoding | Open-Meteo geocoding first for names; Nominatim search as fallback and for reverse lookup | Thirty-minute in-memory cache. Generic hard-coded User-Agent. No explicit Nominatim request throttle. Errors are caught and fallbacks returned. |
| Alerts | SQLite table seeded with three Chennai demo records; city-specific alert feed absent elsewhere | Demo/local records, not live weather alerts. Expiry is derived as 24 hours from record creation. |
| Community reports | SQLite table seeded with one Chennai example | User-submitted local data mixed with seed data; report limiting is process-local. |
| Zones and resilience/resources | Chennai static zone definitions near Chennai; otherwise six synthetic sectors around selected coordinates | Simulated/representative geography and populations, not an authoritative city zone dataset. |
| Flood-risk gauge | Heuristic in `api/services/flood_prediction.py` using rain, humidity, elevation, slope and proximity to waterway | No discharge or scenario soil saturation input. The score can include elevation/slope/proximity/humidity risk even with no rain. |
| Digital Twin depths/impacts | `api/simulation/hydrology.py`, flood model, impact/resource/response modules | Simulated estimates. Inputs include hard-coded defaults such as rainfall, antecedent rain, soil saturation, reservoir discharge, and coastal level. |
| Analytics history | `data/communityshield.json` | Bundled Chennai rainfall series and event descriptions; not city-aware historical data. Nov 2020 is 410 mm in the dataset. |
| Cesium | Browser requests `/api/public-config` and receives the configured Cesium ion token | This exposes the token to browsers by design. That conflicts with the new "never expose a key to the browser" requirement; see security/configuration findings below. |

## Hard-coded city, coordinate, zone, and sample-value inventory

This is a grouped inventory of the hard-coded values found; it is not a claim
that every individual numeric constant in rendering/style code is geographic
data.

- **Default city and center:** Chennai, latitude `13.0827`, longitude `80.2707`
  appear in `js/api.js`, `api/app.py`, and `api/services/zones_builder.py`.
  Chennai proximity checks also determine whether the static Chennai zones and
  infrastructure are used.
- **Initial map centers:** Overview and Digital Twin initialize Leaflet around
  Chennai coordinates; Shelters also has a Chennai initial center. The map
  recenters when selected-location events load successfully.
- **Chennai zones:** `api/app.py` contains a six-zone summary list and
  `api/simulation/flood_model.py` contains the six detailed GIS zones:
  Anna Nagar, T. Nagar, Adyar, Velachery, Mylapore, and Perambur, with fixed
  centers, populations, elevations, slopes, drainage/exposure factors,
  representative polygon bounds, named roads, facilities, waterways,
  drainage lines, and infrastructure coordinates. `js/api.js` duplicates a
  simplified Chennai-zone fallback. `zones_builder.py` imports the simulation
  zones for locations within 25 km and synthesizes sectors elsewhere.
- **Other named-city coordinates:** The offline geocoder's fallback directory
  contains Chennai, Mumbai, Bengaluru, Delhi, Kochi, Hyderabad, Kolkata,
  Guwahati, Patna, Bhubaneswar, Pune, Ahmedabad, Jaipur, Srinagar, and
  Joshimath with fixed coordinates.
- **Report defaults:** `reports.html` uses a Velachery placeholder and
  `13.0827, 80.2707` defaults; its browser submit fallback repeats the Chennai
  coordinates.
- **Weather/AQI fallbacks:** Hard-coded sample readings include temperature
  `30.8°C`, humidity `81%`, wind `14.2 km/h`, rainfall `48.5 mm` / `164 mm`,
  AQI `84`, PM2.5 `27.6`, and fixed dated forecast/trend values in
  `js/api.js` and `api/app.py`.
- **Risk fallback:** Browser fallback uses score `56` / High; server heuristic
  uses a fixed default humidity/elevation/slope/waterway distance if fields are
  absent. The model's moderate threshold is 25.
- **Alerts/reports/shelters:** SQLite seeds Chennai alert records and one
  Velachery report. Browser fallback repeats Chennai alerts and a sample
  report. `data/communityshield.json` contains eight Chennai shelter entries,
  some explicitly marked sample; client and infrastructure modules also
  synthesize fallback shelter records.
- **Simulated non-Chennai zones:** `zones_builder.py` creates six sectors with
  fixed relative offsets, representative populations, drainage/exposure
  factors, and square polygon bounds. Their displayed names are composed from
  the selected location; these are synthetic, not surveyed city boundaries.
- **Scenario defaults:** Twin controls and `api/simulation/hydrology.py` define
  sample/default rainfall, duration, soil saturation, antecedent rainfall,
  drainage, pumping, river surge/discharge, coastal level, population and
  infrastructure factors, and green cover. Simulation scoring constants and
  generic response/resource assumptions are also fixed.
- **Historical values:** The JSON data file contains rainfall arrays for 2015,
  2018, 2020, 2021, 2023, and 2024. The 2020 November value is `410 mm`; the
  2024 chart peak is `420 mm`. The record benchmark `494 mm`, average annual
  rainfall `1,400 mm`, and event details are fixed bundled values.
- **Emergency number:** `112` is bundled in `data/communityshield.json` and
  stored in localStorage by the shared shell.

## External API call patterns and observed caching/rate limits

| Provider | Endpoint/pattern found | Current control |
|---|---|---|
| Open-Meteo Forecast | `https://api.open-meteo.com/v1/forecast` with current weather, hourly precipitation, daily forecast, `past_days=7`, `forecast_days=5`, and `Asia/Kolkata` timezone | Flask process-local cache, 600 seconds. Requests use a 6-second timeout and hard-coded generic User-Agent. No API key is used. |
| Open-Meteo Air Quality | `https://air-quality-api.open-meteo.com/v1/air-quality` requesting `pm2_5,us_aqi` | Flask process-local cache, 600 seconds; 5-second timeout; generic User-Agent. |
| Open-Meteo Elevation | `https://api.open-meteo.com/v1/elevation` | Service-local memory cache, 3,600 seconds; no SQLite persistence. |
| Open-Meteo geocoding | `https://geocoding-api.open-meteo.com/v1/search` for non-PIN text queries | Service-local memory cache, 1,800 seconds; 5-second timeout. |
| Open-Meteo Flood/GloFAS | `https://flood-api.open-meteo.com/v1/flood` | No request found; no river discharge field is included in the observed risk inputs. |
| Overpass | `https://overpass-api.de/api/interpreter`; one query in Flask targets a fixed Chennai bounding box and another service query uses a location-centered radius | Flask shelter cache is 1,800 seconds; infrastructure service cache is also 1,800 seconds. Both are in-process only. Timeouts are 5–6 seconds. No shared global request throttle found. |
| Nominatim search/reverse | `https://nominatim.openstreetmap.org/search` and `/reverse` | Service-local memory cache, 1,800 seconds; 5-second timeout. User-Agent is a hard-coded generic project string. No one-request-per-second scheduler, cross-worker coordination, or configurable identification/contact was found. |

The code catches many provider failures and returns bundled/sample results.
Overpass fallback data is sometimes written back to the same short-lived
in-memory cache, so it is served as sample data until expiry rather than
repeatedly retrying on each request. No API provider-specific official quota or
rate-limit policy is encoded in the code; current behavior is not evidence that
the public provider permits unrestricted use. Nominatim requires application
operators to follow its current usage policy; implementation must enforce the
requested one-request-per-second maximum and provide a real configured
User-Agent before production use.

## Simulation rendering review

### Verified implementation details

- `api/simulation/flood_model.py` stores rectangular, hand-authored polygon rings
  for Chennai. `zones_builder.py` creates square sector polygons for other
  locations. These are representative zones, not terrain-derived flood
  boundaries.
- The client derives an animation shape by uniformly scaling each zone polygon
  around a computed center. It does not sample a terrain/elevation grid or
  compute a terrain-following inundation boundary.
- Leaflet flood overlays are created as polygons and updated by calling
  `setLatLngs` and style updates during `requestAnimationFrame`. This reuses
  overlay objects for those frame updates, but recomputes scaled coordinates
  each frame. Rendering is not explicitly throttled to ten updates per second.
- Cesium zone and simulation polygons are added with a ground height and
  extruded depth, including `CLAMP_TO_GROUND` and relative-to-ground extrusion
  settings. The flood animation updates existing flood entities, but
  `renderCesium3D()` calls `entities.removeAll()` and repopulates map entities
  when the selected layer/simulation is rendered.
- The flow effect uses real returned waterway/drainage line coordinates when
  available. Chennai has bundled line definitions; non-Chennai has no bundled
  equivalent when Overpass provides none. The code creates traveling Cesium
  point markers and animated Leaflet dash offsets from those lines.
- Timeline interpolation updates the visual hour between discrete simulation
  steps; scenario and location change handlers stop playback and clear effect
  layers. Hiding the document also stops the animation and clears temporary
  effects. Playback uses a `requestAnimationFrame` loop and a boolean state
  flag; no separate interval timer was observed.
- Compare mode shows Leaflet and Cesium panes, with the current simulation
  shared, while a baseline outline may be added in Cesium. It is not a
  side-by-side independent pair of hour-specific simulation states.
- The current water status message explicitly says water-stress data is not
  configured. There is no configured water-stress feed in the service code.

### Likely causes / evidence limits

- **Blocky/rectangular 2D and flat 3D areas:** directly explained by the
  rectangular representative source polygons and uniform polygon scaling;
  neither view derives boundaries from terrain.
- **Depth chart values look nearly identical:** depth is computed from a
  simplified zone-level runoff/storage approximation, then rounded to two
  decimals. The chart faithfully plots those values but does not calculate
  terrain-grid depth.
- **Possible Cesium flicker/z-fighting:** ground-clamped polygons and a
  separately extruded overlay may contend with terrain at their bases. The
  source configuration makes this a credible risk, but a specific flicker
  reproduction was not established from source inspection alone.
- **Animation jank/performance:** each animation frame recomputes polygon
  coordinate arrays and updates Leaflet layer geometry and Cesium entity
  properties. This is avoidable recurring work; no 10-fps throttle is applied.
  Whether it causes a measurable frame-rate problem depends on runtime/device.
- **Rebuilds:** complete Cesium entity collections are rebuilt during
  `renderCesium3D()` on layer/simulation renders; the ordinary animation frame
  path updates flood entities rather than rebuilding the whole collection.
  Thus "layers rebuilt every frame" is not supported by the inspected code.
- **Cleanup:** explicit cleanup exists for playback, location/scenario changes,
  and document visibility. This reduces—but does not prove the absence of—
  stale frame/callback races around asynchronous timeline fetches. Browser
  reproduction is needed to verify any remaining glitch.

## Configuration and security finding

- Root `.gitignore` already excludes `.env` and `.env.*` while allowing
  `.env.example`.
- The current `.env.example` contains a credential value instead of an empty
  variable template. This is a credential-exposure issue; the value is
  intentionally not reproduced here. Treat it as compromised and revoke/rotate
  it. The user has also included credentials in prior chat messages; those
  should likewise be revoked.
- `api/api_keys.py` reads optional values from `.env` and currently names
  Cesium ion, Mapbox, and OpenWeather variables. Flask `/api/public-config`
  returns the Cesium and Mapbox token values to browser JavaScript.
- The requested rule "never expose a key to the browser" conflicts with the
  current Cesium ion browser SDK setup, which uses an ion token client-side for
  authorized terrain, imagery, and buildings. Do not silently add or replace
  a credential. Before implementing Cesium ion-backed assets under that
  constraint, the user must choose among a restricted public browser token,
  no ion-protected assets, or a separately approved server-side asset proxy.
- No Open-Meteo key is currently required for the observed non-commercial
  requests. No paid provider should be added without explicit approval.

## Work implications for Tasks 1–7

1. Establish one environment-backed configuration module and a SQLite response
   cache with provider-specific TTLs and explicit live/cached/sample metadata.
2. Move weather, AQI, Flood API, and Overpass requests behind Flask; make
   Nominatim identity configurable and serialize its requests to at most one
   per second. Clarify fallback versus stale-cache behavior and retain errors
   visibly in response metadata.
3. Add flood discharge as an explicit risk input and make the model's zero-rain,
   normal-discharge case Low; expose input values, confidence, and limitations.
   The model is still an uncalibrated estimate unless validated labels become
   available.
4. Remove city-specific content leakage from selected-location pages and
   centralize per-city zone data. Mark generated zones/populations as
   representative; don't imply that synthetic polygons are authoritative.
5. Improve rendering without changing page chrome: keep simulation objects,
   avoid per-frame geometry reconstruction where practical, throttle updates,
   use terrain-aware sample inputs only when available, and handle both panes
   and lifecycle cleanup consistently. Do not claim validated prediction.
6. Preserve current Cesium viewer-once behavior and attribution; resize after
   a hidden view becomes visible. Resolve the token exposure/product
   constraint before using protected ion services.
7. Keep resources/resilience tied to the same simulation zone/population
   result and maintain parity between UI and CSV.
8. Task 8 additions remain out of scope until Tasks 1–7 pass their checks.

