/**
 * CommunityShield AI — Digital Twin / Urban Flood Simulation Controller
 * Reuses window.API, window.riskColor, and window.debounce.
 */

(function () {
  const DEFAULTS = {
    rain_intensity: 38,
    rain_duration: 6,
    rain_mult: 1.0,
    soil_saturation: 65,
    antecedent_rain: 45,
    drain_pct: 0,
    drain_blockage: 15,
    pump_capacity: 25,
    surge: 0.0,
    reservoir_discharge: 5000,
    coastal_level: 0.6,
    pop_exposure: 1.0,
    infra_vulnerability: 1.0,
    green_cover_pct: 0
  };

  const TIMELINE_HOURS = [0, 3, 6, 12, 18, 24];

  const state = {
    params: { ...DEFAULTS },
    baseline: null,
    currentSim: null,
    timelineSteps: null,
    activeHourIdx: 0,
    playTimer: null,
    animationFrame: null,
    animationHour: 0,
    speed: 1,
    activeMapLayer: 'risk',
    viewMode: '2d',
    selectedZoneId: null,
    scenarios: [],
    shelters: [],
    reports: []
  };

  let map = null;
  let cesiumViewer = null;
  let cesiumLoadPromise = null;
  let gisLayers = {};
  let floodEffectLayers = [];
  let flowEffectLayers = [];
  let cesiumFloodEffects = [];
  let cesiumFlowMarkers = [];
  let heatLayerMarkers = [];
  const charts = {};

  function getParamsFromDOM() {
    const out = {};
    Object.keys(DEFAULTS).forEach((k) => {
      const el = document.getElementById(`ctrl_${k}`);
      out[k] = el ? parseFloat(el.value) : DEFAULTS[k];
    });
    return out;
  }

  function hasNumber(value) {
    return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
  }

  function applyParamsToDOM(params) {
    Object.keys(DEFAULTS).forEach((k) => {
      const val = params[k] !== undefined ? params[k] : DEFAULTS[k];
      state.params[k] = val;
      const slider = document.getElementById(`ctrl_${k}`);
      const num = document.getElementById(`num_${k}`);
      if (slider) slider.value = val;
      if (num) num.value = val;
    });
  }

  function initControls() {
    const units = {
      rain_intensity: 'mm/h', rain_duration: 'hours', rain_mult: 'x',
      soil_saturation: '%', antecedent_rain: 'mm', drain_pct: '%',
      drain_blockage: '%', pump_capacity: 'm³/s', surge: 'm',
      reservoir_discharge: 'cusecs', coastal_level: 'm', pop_exposure: 'x',
      infra_vulnerability: 'x', green_cover_pct: '%'
    };
    Object.keys(DEFAULTS).forEach((k) => {
      const slider = document.getElementById(`ctrl_${k}`);
      const num = document.getElementById(`num_${k}`);
      if (!slider || !num) return;
      const unit = units[k] || '';
      const range = document.createElement('span');
      range.style.cssText = 'font-size:10.5px;color:var(--muted);white-space:nowrap;';
      range.textContent = `${slider.min}–${slider.max} ${unit}`;
      num.insertAdjacentElement('afterend', range);

      const syncAndRun = window.debounce(() => {
        stopPlayback();
        clearAnimationLayers();
        state.params = getParamsFromDOM();
        state.timelineSteps = null;
        runSimulation(TIMELINE_HOURS[state.activeHourIdx]);
      }, 180);

      slider.addEventListener('input', () => {
        num.value = slider.value;
        syncAndRun();
      });
      num.addEventListener('change', () => {
        const min = parseFloat(slider.min);
        const max = parseFloat(slider.max);
        let v = parseFloat(num.value);
        if (Number.isNaN(v)) v = DEFAULTS[k];
        v = Math.min(max, Math.max(min, v));
        num.value = v;
        slider.value = v;
        syncAndRun();
      });
    });

    document.getElementById('runSimBtn').addEventListener('click', () => {
      stopPlayback();
      clearAnimationLayers();
      state.params = getParamsFromDOM();
      state.timelineSteps = null;
      runSimulation(TIMELINE_HOURS[state.activeHourIdx], { play: true });
    });

    document.getElementById('resetBtn').addEventListener('click', () => {
      if (!window.confirm('Reset all simulation controls to baseline? Unsaved changes will be discarded.')) return;
      stopPlayback();
      clearAnimationLayers();
      applyParamsToDOM(DEFAULTS);
      state.activeHourIdx = 0;
      document.getElementById('timelineSlider').value = 0;
      document.getElementById('timelineHourLabel').textContent = '0h';
      state.timelineSteps = null;
      document.querySelectorAll('.preset-chip').forEach((c) => c.classList.remove('on'));
      runSimulation(0);
    });
  }

  function initMap() {
    const container = document.getElementById('mapContainer');
    if (typeof L === 'undefined') {
      container.innerHTML =
        '<div class="map-fallback" style="height:390px;"><strong>GIS Map unavailable offline</strong><span>Leaflet CDN failed to load. Zone analytics and charts remain active.</span></div>';
      return;
    }

    const location = API.getLocation();
    map = L.map('map', { zoomControl: false, preferCanvas: true }).setView([location.lat, location.lon], 11);
    L.control.zoom({ position: 'topleft' }).addTo(map);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    gisLayers = {
      zones: L.layerGroup().addTo(map),
      waterways: L.layerGroup().addTo(map),
      roads: L.layerGroup().addTo(map),
      infra: L.layerGroup().addTo(map),
      shelters: L.layerGroup().addTo(map),
      heatmap: L.layerGroup().addTo(map),
      reports: L.layerGroup().addTo(map),
      floodEffects: L.layerGroup().addTo(map),
      flowEffects: L.layerGroup().addTo(map)
    };
    map.createPane('floodEffectPane').style.zIndex = '430';
    map.getPane('floodEffectPane').style.pointerEvents = 'none';
    map.createPane('flowEffectPane').style.zIndex = '440';
    map.getPane('flowEffectPane').style.pointerEvents = 'none';

    setTimeout(() => map.invalidateSize(), 300);
  }

  function loadCesium() {
    if (typeof Cesium !== 'undefined') return Promise.resolve(Cesium);
    if (cesiumLoadPromise) return cesiumLoadPromise;

    cesiumLoadPromise = (async () => {
      const base = 'https://cdn.jsdelivr.net/npm/cesium@1.119.0/Build/Cesium/';
      window.CESIUM_BASE_URL = base;
      if (!document.querySelector('link[data-cesium-widgets]')) {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = `${base}Widgets/widgets.css`;
        css.dataset.cesiumWidgets = 'true';
        document.head.appendChild(css);
      }

      const configResponse = await fetch(`${API.BASE}/api/public-config`, { cache: 'no-store' });
      if (!configResponse.ok) throw new Error(`Cesium config request failed (${configResponse.status})`);
      const config = await configResponse.json();
      ionTokenConfigured = Boolean(config.cesium_ion_token);
      const script = document.createElement('script');
      script.src = `${base}Cesium.js`;
      await new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = () => reject(new Error('CesiumJS CDN could not be loaded'));
        document.head.appendChild(script);
      });
      if (config.cesium_ion_token) Cesium.Ion.defaultAccessToken = config.cesium_ion_token;
      return Cesium;
    })();

    return cesiumLoadPromise;
  }

  async function initCesium() {
    const el = document.getElementById('cesiumContainer');
    if (!el || cesiumViewer) return cesiumViewer;
    el.innerHTML = '<div class="map-fallback" style="height:390px;"><strong>Loading 3D globe…</strong><span>Connecting to CesiumJS and terrain services.</span></div>';
    try {
      const C = await loadCesium();
      el.innerHTML = '';
      cesiumViewer = new Cesium.Viewer('cesiumContainer', {
        baseLayer: new Cesium.ImageryLayer(
          new Cesium.OpenStreetMapImageryProvider({ url: 'https://tile.openstreetmap.org/' })
        ),
        baseLayerPicker: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        animation: false,
        timeline: false,
        fullscreenButton: false,
        infoBox: true,
        selectionIndicator: true,
        requestRenderMode: true,
        maximumRenderTimeChange: Infinity
      });
      cesiumViewer.selectedEntityChanged.addEventListener((entity) => {
        if (entity && entity.zoneId) selectZone(entity.zoneId);
      });
      cesiumViewer.scene.globe.depthTestAgainstTerrain = true;
      const loc = API.getLocation();
      cesiumViewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(loc.lon, loc.lat, 3500),
        orientation: { heading: 0, pitch: Cesium.Math.toRadians(-35), roll: 0 },
        duration: 3
      });
      if (configHasIonToken()) {
        const terrainTask = C.createWorldTerrainAsync({ requestVertexNormals: true, requestWaterMask: true })
          .then((terrain) => {
            if (cesiumViewer) {
              cesiumViewer.terrainProvider = terrain;
              cesiumViewer.scene.requestRender();
            }
          });
        const imageryTask = C.createWorldImageryAsync({ style: C.IonWorldImageryStyle.AERIAL })
          .then((imagery) => {
            if (cesiumViewer) {
              cesiumViewer.imageryLayers.removeAll();
              cesiumViewer.imageryLayers.addImageryProvider(imagery);
              cesiumViewer.scene.requestRender();
            }
          });
        const buildingTask = C.createOsmBuildingsAsync()
          .then((buildings) => {
            if (cesiumViewer) {
              cesiumViewer.scene.primitives.add(buildings);
              cesiumViewer.scene.requestRender();
            }
          });
        Promise.allSettled([terrainTask, imageryTask, buildingTask]).then((results) => {
          if (!cesiumViewer) return;
          const names = ['terrain', 'satellite imagery', '3D buildings'];
          const failed = results.reduce((items, result, index) => {
            if (result.status === 'rejected') items.push(names[index]);
            return items;
          }, []);
          setCesiumStatus(failed.length
            ? `Some Cesium ion services are unavailable (${failed.join(', ')}); available map layers remain active.`
            : 'Cesium World Terrain, satellite imagery, and available 3D buildings loaded.');
        });
      } else {
        setCesiumStatus('3D globe is active. Set a restricted CESIUM_ION_TOKEN for terrain and 3D buildings.');
      }
      return cesiumViewer;
    } catch (err) {
      el.innerHTML = `<div class="map-fallback" style="height:390px;"><strong>3D globe unavailable</strong><span>${err.message}. Switch back to 2D; Leaflet remains available.</span></div>`;
      cesiumViewer = null;
      cesiumLoadPromise = null;
      throw err;
    }
  }

  let ionTokenConfigured = false;
  function configHasIonToken() {
    return ionTokenConfigured;
  }

  function setCesiumStatus(message) {
    const status = document.getElementById('cesiumStatus');
    if (status) status.textContent = message;
  }

  const designColor = (token) => getComputedStyle(document.documentElement).getPropertyValue(token).trim();

  function depthColor() {
    return designColor('--water');
  }

  function interpolateColor(value, min, max, colors) {
    const ratio = max <= min ? 0 : clamp((value - min) / (max - min), 0, 1);
    const scaled = ratio * (colors.length - 1);
    const index = Math.min(colors.length - 2, Math.floor(scaled));
    const blend = scaled - index;
    const from = colors[index].match(/[a-f\d]{2}/gi).map((part) => parseInt(part, 16));
    const to = colors[index + 1].match(/[a-f\d]{2}/gi).map((part) => parseInt(part, 16));
    const rgb = from.map((channel, i) => Math.round(channel + (to[i] - channel) * blend));
    return `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
  }

  function depthRampColor() {
    return designColor('--water');
  }

  function heatRampColor(temp, minTemp = 25, maxTemp = 42) {
    return interpolateColor(temp, minTemp, maxTemp, [
      designColor('--low'),
      designColor('--moderate'),
      designColor('--high'),
      designColor('--critical')
    ]);
  }

  function renderCesium3D(sim) {
    if (!cesiumViewer || !sim || typeof Cesium === 'undefined') return;
    cesiumViewer.entities.removeAll();
    cesiumFloodEffects = [];
    cesiumFlowMarkers = [];
    const mode = state.activeMapLayer;
    const layers = sim.layers || {};
    if (mode === 'water') {
      setCesiumStatus((layers.waterways || []).length
        ? 'Mapped waterways · simulated flow indicators'
        : 'Water-stress data is not configured; no mapped waterways are available for this area.');
    } else if (['risk', 'depth', 'rainfall', 'exposure'].includes(mode) && !(sim.zones || []).length) {
      setCesiumStatus('Zone data not available for this city.');
    } else if (mode === 'drainage') {
      setCesiumStatus((layers.drainage_network || []).length
        ? 'Mapped drainage network · simulated capacity and blockage styling'
        : 'Drainage network not mapped for this area.');
    } else if (mode === 'heatwave' && !(sim.zones || []).some((zone) => hasNumber(zone.surface_temp_c))) {
      setCesiumStatus('Heat data not available for this city.');
    } else if (mode === 'incidents') {
      setCesiumStatus((state.reports || []).length
        ? 'Showing submitted community reports; review status is not stored by the current API.'
        : 'No community reports are available for this city.');
    } else if (mode === 'shelters' && !state.shelters.length) {
      setCesiumStatus('Shelter data not available for this city.');
    } else if (mode === 'infra' && !(layers.critical_infrastructure || []).length && !(layers.emergency_resources || []).length) {
      setCesiumStatus('Infrastructure data not available for this city.');
    } else if (!ionTokenConfigured) {
      setCesiumStatus('3D globe is active. Set a restricted CESIUM_ION_TOKEN for terrain and 3D buildings.');
    } else {
      setCesiumStatus('');
    }
    const zonesById = Object.fromEntries((sim.zones || []).map((z) => [z.id, z]));
    const zoneFeatures = sim.geojson && sim.geojson.features ? sim.geojson.features : [];
    const zoneValues = sim.zones || [];
    const maxDepth = Math.max(0.01, ...zoneValues.map((zone) => Number(zone.estimated_depth_m || 0)));
    const heatTemps = zoneValues.map((zone) => zone.surface_temp_c).filter(hasNumber).map(Number);
    const minHeat = heatTemps.length ? Math.min(...heatTemps) : 25;
    const maxHeat = heatTemps.length ? Math.max(...heatTemps, minHeat + 1) : 26;
    const wantsZones = ['risk', 'depth', 'rainfall', 'heatwave'].includes(mode);
    const colorForZone = (zone) => {
      if (mode === 'depth') return depthRampColor(Number(zone.estimated_depth_m || 0), maxDepth);
      if (mode === 'rainfall') {
        return designColor('--water');
      }
      if (mode === 'heatwave') {
        return heatRampColor(Number(zone.surface_temp_c || sim.heatwave?.simulated_temp_c || 0), minHeat, maxHeat);
      }
      return window.riskColor(Number(zone.score || 0));
    };

    if (wantsZones) {
      zoneFeatures.forEach((feature) => {
        const ring = feature.geometry && feature.geometry.coordinates && feature.geometry.coordinates[0];
        if (!Array.isArray(ring) || !ring.length) return;
        const zone = { ...(zonesById[feature.properties.id] || {}), ...feature.properties };
        const depth = Number(zone.estimated_depth_m || 0);
        const color = Cesium.Color.fromCssColorString(colorForZone(zone)).withAlpha(mode === 'depth' ? 0.7 : 0.48);
        const flat = ring.flat();
        const entity = cesiumViewer.entities.add({
          name: escapeHtml(`${zone.name || 'Risk zone'} — ${zone.level || 'Estimated'}`),
          description: escapeHtml(`SIMULATED ESTIMATE\nRisk: ${zone.score ?? 'n/a'}% (${zone.level || 'unclassified'})\nEstimated depth: ${depth.toFixed(2)} m\nPopulation exposed: ${Number(zone.population_exposed || 0).toLocaleString('en-IN')}\nSimulation time: T+${sim.time_hour || 0} h`).replace(/\n/g, '<br>'),
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
            height: 0,
            extrudedHeight: mode === 'heatwave'
              ? Math.max(1, (Number(zone.surface_temp_c || 25) - 24) * 8)
              : depth,
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            extrudedHeightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
            material: color,
            outline: true,
            outlineColor: Cesium.Color.WHITE.withAlpha(0.55)
          }
        });
        entity.zoneId = zone.id;
      });
    }

    if (mode === 'exposure') {
      zoneValues.forEach((zone) => {
        const population = Number(zone.population_exposed || 0);
        const color = zoneColorForLayer(zone, 'exposure');
        addCesiumPoint(
          zone.lng,
          zone.lat,
          `${zone.name} · exposed population`,
          `${population.toLocaleString('en-IN')} people (simulated estimate)`,
          color,
          clamp(Math.round(population / 2500), 8, 24)
        );
      });
    }

    const orderedZones = (sim.zones || []).slice().sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
    const featureById = Object.fromEntries(zoneFeatures.map((feature) => [feature.properties.id, feature]));
    if (mode === 'risk' || mode === 'depth') orderedZones.forEach((zone, index) => {
      const feature = featureById[zone.id];
      if (!feature || Number(zone.score || 0) < 15) return;
      const entity = cesiumViewer.entities.add({
        name: escapeHtml(`Simulated flood impact — ${zone.name}`),
        description: `SIMULATED ESTIMATE\nDepth at peak: ${Number(zone.estimated_depth_m || 0).toFixed(2)} m`,
        polygon: {
          hierarchy: toCesiumHierarchy(feature, 0.02),
          height: 0.5,
          heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
          extrudedHeight: 0.5,
          extrudedHeightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
          material: Cesium.Color.fromCssColorString(designColor('--water')).withAlpha(0),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString(designColor('--water')).withAlpha(0)
        }
      });
      entity.show = false;
      cesiumFloodEffects.push({
        entity,
        feature,
        zone,
        startHour: orderedZones.length > 1 ? (index / (orderedZones.length - 1)) * 10 : 0
      });
    });

    if (mode === 'risk' || mode === 'depth' || mode === 'infra') {
      (layers.flood_prone_roads || []).forEach((road) => {
        const zone = zonesById[road.zone_id];
        if (!Array.isArray(road.coords) || road.coords.length < 2) return;
        cesiumViewer.entities.add({
          name: escapeHtml(`Flood-prone road: ${road.name}`),
          description: `Estimated road exposure. Flood depth: ${Number(zone && zone.estimated_depth_m || 0).toFixed(2)} m.`,
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArray(road.coords.flatMap((point) => [point[1], point[0]])),
            width: 4,
            material: Cesium.Color.fromCssColorString(depthColor(Number(zone && zone.estimated_depth_m || 0)))
          }
        });
      });
    }

    if (mode === 'risk' || mode === 'infra') {
      (layers.buildings || []).forEach((building) => {
        if (!Array.isArray(building.footprint) || building.footprint.length < 3) return;
        const flat = building.footprint.flatMap((point) => [point[1], point[0]]);
        cesiumViewer.entities.add({
          name: escapeHtml(building.name || 'Building footprint'),
          description: `OpenStreetMap building footprint; estimated exposure level ${building.exposure_level || 'unknown'}; simulation depth ${Number(building.flood_depth_m || 0).toFixed(2)} m.`,
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
            height: 0,
            extrudedHeight: Math.max(6, Number(building.height_m || 10)),
            material: Cesium.Color.fromCssColorString(window.riskColor(building.exposure_level || 'Low')).withAlpha(0.76),
            outline: true,
            outlineColor: Cesium.Color.BLACK
          }
        });
      });
      (layers.critical_infrastructure || []).forEach((item) => {
        addCesiumPoint(item.lng, item.lat, item.name, `${item.type || 'Infrastructure'}`, designColor('--text'));
      });
      (layers.emergency_resources || []).forEach((item) => {
        addCesiumPoint(item.lng, item.lat, item.name, item.asset || 'Emergency resource', designColor('--text'));
      });
    }

    const params = sim.params || {};
    if (mode === 'water' || mode === 'risk') {
      const width = 3 + Number(params.surge || 0) * 1.5 + Number(params.reservoir_discharge || 0) / 25000;
      (layers.waterways || []).forEach((waterway) => addCesiumLine(waterway.coords, waterway.name, designColor('--water'), width));
    }
    if (mode === 'drainage' || mode === 'risk' || mode === 'water') {
      if (mode !== 'water') {
        const capacity = Number(params.drain_pct || 0);
        const blockage = Number(params.drain_blockage || 0);
        const width = 1.5 + capacity * 0.035;
        const color = blockage >= 50 ? designColor('--critical') : blockage >= 25 ? designColor('--high') : designColor('--water');
        (layers.drainage_network || []).forEach((drain) =>
          addCesiumLine(drain.coords, drain.name, color, width, blockage >= 25)
        );
      }
      if (mode === 'drainage') {
        (state.reports || []).filter((report) => /drain|block/i.test(report.hazard || '')).forEach((report) => {
          addCesiumPoint(report.lng, report.lat, `Reported blockage — ${report.location || ''}`,
            `${report.hazard || 'Drainage report'}\n${report.description || ''}`, designColor('--critical'), 12);
        });
      }
    }
    if (['risk', 'water', 'drainage'].includes(mode)) {
      const routes = mode === 'water'
        ? layers.waterways || []
        : mode === 'drainage'
          ? layers.drainage_network || []
          : [...(layers.waterways || []), ...(layers.drainage_network || [])];
      routes.forEach((route, index) => {
        const coords = route.coords;
        if (!Array.isArray(coords) || coords.length < 2) return;
        const marker = cesiumViewer.entities.add({
          name: escapeHtml(`Simulated flow indicator — ${route.name || 'mapped waterway'}`),
          position: Cesium.Cartesian3.fromDegrees(Number(coords[0][1]), Number(coords[0][0]), 20),
          point: {
            pixelSize: 9,
            color: Cesium.Color.fromCssColorString(designColor('--water')),
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 1
          }
        });
        cesiumFlowMarkers.push({ entity: marker, coords, index });
      });
    }

    if (mode === 'shelters' || mode === 'risk') {
      (state.shelters || []).forEach((shelter) => {
        const amenities = (shelter.amenities || []).join(', ') || 'Not listed';
        addCesiumPoint(shelter.lng, shelter.lat, shelter.name,
          `Estimated occupancy (unverified): ${shelter.capacity_pct ?? 'n/a'}%\nAmenities: ${amenities}`, designColor('--shelter'), 13);
      });
    }

    if (mode === 'incidents') {
      (state.reports || []).forEach((report) => {
        if (!Number.isFinite(Number(report.lat)) || !Number.isFinite(Number(report.lng))) return;
        addCesiumPoint(report.lng, report.lat, `${report.hazard || 'Community report'} — ${report.location || ''}`,
          `Reported incident<br>Hazard: ${report.hazard || 'Not specified'}<br>${report.description || ''}<br>Status: Review status is not tracked by the current report API.`,
          designColor('--critical'), 12);
      });
    }

    (layers.evacuation_routes || []).forEach((route) => {
      if (mode !== 'shelters' && mode !== 'risk') return;
      addCesiumLine(route.coords, `Evacuation estimate: ${route.from_zone} → ${route.to_shelter}`, designColor('--text'), 3);
    });

    if (state.viewMode === 'compare' && state.baseline && state.baseline.geojson) {
      state.baseline.geojson.features.forEach((feature) => {
        const ring = feature.geometry && feature.geometry.coordinates && feature.geometry.coordinates[0];
        if (!Array.isArray(ring) || !ring.length) return;
        const flat = ring.flat();
        cesiumViewer.entities.add({
          name: escapeHtml(`Baseline: ${feature.properties.name}`),
          description: `Baseline simulated flood-risk estimate: ${feature.properties.score}%`,
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
            height: 0,
            extrudedHeight: 1,
            material: Cesium.Color.TRANSPARENT,
            outline: true,
            outlineColor: Cesium.Color.WHITE.withAlpha(0.85)
          }
        });
      });
    }
    updateFloodEffects(state.animationHour);
    cesiumViewer.scene.requestRender();
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function addCesiumPoint(lng, lat, name, description, color, size = 10) {
    if (!Number.isFinite(Number(lng)) || !Number.isFinite(Number(lat))) return;
    const safeDescription = escapeHtml(description).replace(/&lt;br\s*\/?&gt;/gi, '<br>').replace(/\n/g, '<br>');
    cesiumViewer.entities.add({
      name: escapeHtml(name),
      description: safeDescription,
      position: Cesium.Cartesian3.fromDegrees(Number(lng), Number(lat), 20),
      point: {
        pixelSize: size,
        color: Cesium.Color.fromCssColorString(color),
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 2,
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND
      }
    });
  }

  function addCesiumLine(coords, name, color, width, dashed = false) {
    if (!Array.isArray(coords) || coords.length < 2) return;
    const flat = coords.flatMap((point) => [point[1], point[0]]);
    cesiumViewer.entities.add({
      name: escapeHtml(name || 'Map feature'),
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArray(flat),
        width,
        clampToGround: true,
        material: dashed
          ? new Cesium.PolylineDashMaterialProperty({ color: Cesium.Color.fromCssColorString(color) })
          : Cesium.Color.fromCssColorString(color)
      }
    });
  }

  function zoneColorForLayer(props, layerType) {
    if (layerType === 'depth') {
      return depthColor(Number(props.estimated_depth_m || 0));
    }
    if (layerType === 'drainage') {
      const dr = props.effective_drainage || 0.4;
      if (dr >= 0.4) return designColor('--water');
      return designColor('--high');
    }
    if (layerType === 'exposure') {
      const pop = props.population_exposed || 0;
      if (pop >= 30000) return designColor('--critical');
      if (pop >= 15000) return designColor('--high');
      if (pop >= 5000) return designColor('--moderate');
      return designColor('--low');
    }
    return window.riskColor(props.score);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function floodColor() {
    return designColor('--water');
  }

  function outerRings(feature) {
    const geometry = feature && feature.geometry;
    if (!geometry || !geometry.coordinates) return [];
    if (geometry.type === 'Polygon') return [geometry.coordinates[0] || []];
    if (geometry.type === 'MultiPolygon') return geometry.coordinates.map((polygon) => polygon[0] || []);
    return [];
  }

  function featureCenter(feature) {
    const points = outerRings(feature).flat();
    if (!points.length) return null;
    const center = points.reduce((sum, point) => [sum[0] + point[0], sum[1] + point[1]], [0, 0]);
    return [center[0] / points.length, center[1] / points.length];
  }

  function floodFootprint(feature) {
    const center = featureCenter(feature);
    const points = outerRings(feature).flat();
    if (!center || !points.length) return null;
    const cosLat = Math.max(0.1, Math.cos(center[1] * Math.PI / 180));
    const halfWidth = Math.max(...points.map(([lng]) => Math.abs(lng - center[0]))) * 111320 * cosLat * 0.78;
    const halfHeight = Math.max(...points.map(([, lat]) => Math.abs(lat - center[1]))) * 110574 * 0.78;
    return {
      lat: center[1],
      lng: center[0],
      major: Math.max(10, halfWidth),
      minor: Math.max(10, halfHeight),
      radius: Math.max(10, Math.sqrt(halfWidth * halfHeight))
    };
  }

  function toCesiumHierarchy(feature, scale = 1) {
    if (typeof Cesium === 'undefined') return null;
    const rings = outerRings(feature);
    if (!rings.length) return null;
    const center = featureCenter(feature);
    if (!center) return null;
    const points = rings[0].map(([lng, lat]) => [
      center[0] + (lng - center[0]) * scale,
      center[1] + (lat - center[1]) * scale
    ]);
    return new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromDegreesArray(points.flat()));
  }

  function clearAnimationLayers() {
    if (gisLayers.floodEffects) gisLayers.floodEffects.clearLayers();
    if (gisLayers.flowEffects) gisLayers.flowEffects.clearLayers();
    floodEffectLayers = [];
    flowEffectLayers = [];
    cesiumFloodEffects.forEach((entity) => {
      if (cesiumViewer && entity) cesiumViewer.entities.remove(entity);
    });
    cesiumFlowMarkers.forEach((entity) => {
      if (cesiumViewer && entity) cesiumViewer.entities.remove(entity);
    });
    cesiumFloodEffects = [];
    cesiumFlowMarkers = [];
  }

  function createFloodEffects(sim) {
    if (!map || !gisLayers.floodEffects) return;
    gisLayers.floodEffects.clearLayers();
    floodEffectLayers = [];
    if (!['risk', 'depth'].includes(state.activeMapLayer)) return;
    const features = sim.geojson && sim.geojson.features || [];
    const zones = (sim.zones || []).slice().sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
    const featureById = Object.fromEntries(features.map((feature) => [feature.properties.id, feature]));
    zones.forEach((zone, index) => {
      const feature = featureById[zone.id];
      const footprint = floodFootprint(feature);
      if (!feature || !footprint || Number(zone.score || 0) < 15) return;
      const ring = outerRings(feature)[0];
      const original = ring.map(([lng, lat]) => [lat, lng]);
      const center = original.reduce((sum, point) => [sum[0] + point[0] / original.length, sum[1] + point[1] / original.length], [0, 0]);
      const maxDepth = Math.max(0.01, ...zones.map((item) => Number(item.estimated_depth_m || 0)));
      const color = depthRampColor(Number(zone.estimated_depth_m || 0), maxDepth);
      const glow = L.polygon(original, {
        pane: 'floodEffectPane', color: designColor('--water'), weight: 10, opacity: 0.42,
        fillOpacity: 0, interactive: false
      }).addTo(gisLayers.floodEffects);
      const fill = L.polygon(original, {
        pane: 'floodEffectPane', color, weight: 3, opacity: 1,
        fillColor: color, fillOpacity: 0.64, interactive: false
      }).addTo(gisLayers.floodEffects);
      floodEffectLayers.push({
        zone, footprint, original, center, glow, fill,
        startHour: zones.length > 1 ? (index / (zones.length - 1)) * 10 : 0
      });
    });
  }

  function createFlowEffects(sim, mode) {
    if (!map || !gisLayers.flowEffects) return;
    gisLayers.flowEffects.clearLayers();
    flowEffectLayers = [];
    const layers = sim.layers || {};
    const routes = mode === 'water'
      ? (layers.waterways || []).map((route) => ({ ...route, flowType: 'waterway' }))
      : mode === 'drainage'
        ? (layers.drainage_network || []).map((route) => ({ ...route, flowType: 'drainage' }))
        : [
            ...(layers.waterways || []).map((route) => ({ ...route, flowType: 'waterway' })),
            ...(layers.drainage_network || []).map((route) => ({ ...route, flowType: 'drainage' }))
          ];
    routes.forEach((route) => {
      if (!Array.isArray(route.coords) || route.coords.length < 2) return;
      const blocked = route.flowType === 'drainage' && Number((sim.params || {}).drain_blockage || 0) >= 25;
      const path = L.polyline(route.coords, {
        pane: 'flowEffectPane',
        renderer: L.svg(),
        color: route.flowType === 'waterway' ? designColor('--water') : blocked ? designColor('--high') : designColor('--text'),
        weight: route.flowType === 'waterway' ? 4 : 2.5 + Number((sim.params || {}).drain_pct || 0) * 0.035,
        opacity: route.flowType === 'waterway' ? 0.95 : Math.max(0.2, 1 - Number((sim.params || {}).drain_blockage || 0) / 100),
        dashArray: blocked ? '2 10' : '2 14',
        lineCap: 'round',
        interactive: false
      }).addTo(gisLayers.flowEffects);
      flowEffectLayers.push({ path, index: flowEffectLayers.length, flowType: route.flowType });
    });
  }

  function updateProgress(hour) {
    const progress = clamp(Number(hour) || 0, 0, 24);
    const bar = document.getElementById('floodProgressBar');
    const label = document.getElementById('floodStageLabel');
    const timelineLabel = document.getElementById('timelineHourLabel');
    if (bar) bar.style.width = `${(progress / 24) * 100}%`;
    if (timelineLabel) timelineLabel.textContent = `${progress.toFixed(1)}h`;
    if (label) {
      const stage = progress === 0 ? 'Baseline' :
        progress < 6 ? 'Runoff buildup' :
        progress < 12 ? 'Ponding' :
        progress < 18 ? 'Flood propagation' : 'Peak impact';
      label.textContent = `${stage} · ${progress.toFixed(1)}h of 24h`;
    }
  }

  let lastCesiumFrameTime = 0;

  function updateFloodEffects(hour, frameTime = 0) {
    const currentHour = clamp(Number(hour) || 0, 0, 24);
    floodEffectLayers.forEach((effect) => {
      const progress = clamp((currentHour - effect.startHour) / Math.max(1, 24 - effect.startHour), 0, 1);
      const qProgress = Math.round(progress * 50) / 50;
      if (effect._lastProgress === qProgress) return;
      effect._lastProgress = qProgress;

      const scale = 0.04 + qProgress * 0.96;
      const depth = Number(effect.zone.estimated_depth_m || 0) * qProgress;
      const color = depthRampColor(depth, Math.max(0.01, Number(effect.zone.estimated_depth_m || 0)));
      const scaled = effect.original.map(([lat, lng]) => [
        effect.center[0] + (lat - effect.center[0]) * scale,
        effect.center[1] + (lng - effect.center[1]) * scale
      ]);
      effect.glow.setLatLngs(scaled);
      effect.fill.setLatLngs(scaled);

      const glowEl = effect.glow.getElement && effect.glow.getElement();
      if (glowEl) {
        glowEl.style.strokeOpacity = qProgress > 0 ? '0.5' : '0';
      } else {
        effect.glow.setStyle({ opacity: qProgress > 0 ? 0.5 : 0 });
      }
      const fillEl = effect.fill.getElement && effect.fill.getElement();
      if (fillEl) {
        fillEl.style.fill = color;
        fillEl.style.stroke = color;
        fillEl.style.fillOpacity = String((qProgress * 0.68).toFixed(2));
        fillEl.style.strokeOpacity = String(qProgress.toFixed(2));
      } else {
        effect.fill.setStyle({ color, fillColor: color, fillOpacity: qProgress * 0.68, opacity: qProgress });
      }
    });

    const activeParams = (state.currentSim && state.currentSim.params) || {};
    const discharge = Number(activeParams.reservoir_discharge || 0);
    flowEffectLayers.forEach(({ path, index, flowType }) => {
      const element = path.getElement();
      if (!element) return;
      const flowRate = flowType === 'drainage'
        ? (1 + Number(activeParams.drain_pct || 0) / 100) * (1 - Number(activeParams.drain_blockage || 0) / 100)
        : (1 + discharge / 10000 + Number(activeParams.surge || 0) / 3);
      const offset = -Math.round((currentHour * flowRate + frameTime / 140 + index * 6) % 40);
      if (element._lastDashOffset !== offset) {
        element._lastDashOffset = offset;
        element.style.strokeDashoffset = String(offset);
      }
    });

    const pulseOpacity = (0.36 + Math.sin(frameTime / 2400) * 0.06).toFixed(2);
    heatLayerMarkers.forEach((marker) => {
      const el = marker.getElement && marker.getElement();
      if (el && el.style.fillOpacity !== pulseOpacity) {
        el.style.fillOpacity = pulseOpacity;
      }
    });

    const shouldUpdateCesium = frameTime === 0 || currentHour === 0 || currentHour >= 24 || (frameTime - lastCesiumFrameTime >= 100);
    if (shouldUpdateCesium) {
      lastCesiumFrameTime = frameTime;
      cesiumFloodEffects.forEach((item) => {
        const { entity, zone, startHour } = item;
        const progress = clamp((currentHour - startHour) / Math.max(1, 24 - startHour), 0, 1);
        const qProgress = Math.round(progress * 50) / 50;
        if (item._lastProgress === qProgress) return;
        item._lastProgress = qProgress;

        const depth = Number(zone.estimated_depth_m || 0) * qProgress;
        const shouldShow = qProgress > 0.005;
        if (entity.show !== shouldShow) entity.show = shouldShow;
        if (entity.polygon && shouldShow) {
          entity.polygon.extrudedHeight = 0.5 + depth;
          if (entity.polygon.material && entity.polygon.material.color) {
            const baseColor = item._baseColor || (item._baseColor = Cesium.Color.fromCssColorString(floodColor(Number(zone.estimated_depth_m || 0))));
            entity.polygon.material.color = baseColor.withAlpha(qProgress * 0.68);
          }
        }
      });
      cesiumFlowMarkers.forEach(({ entity, coords, index }) => {
        if (coords.length < 2) return;
        const params = (state.currentSim && state.currentSim.params) || {};
        const flowRate = 1 + Number(params.reservoir_discharge || 0) / 10000 + Number(params.surge || 0) / 3;
        const position = ((currentHour / 24 * flowRate + frameTime / 6000 + index * 0.19) % 1) * (coords.length - 1);
        const segment = Math.floor(position);
        const ratio = position - segment;
        const from = coords[segment];
        const to = coords[Math.min(segment + 1, coords.length - 1)];
        const lat = Number(from[0]) + (Number(to[0]) - Number(from[0])) * ratio;
        const lng = Number(from[1]) + (Number(to[1]) - Number(from[1])) * ratio;
        entity.position = Cesium.Cartesian3.fromDegrees(lng, lat, 20);
      });
    }
    if (cesiumViewer && cesiumFlowMarkers.length + cesiumFloodEffects.length > 0) cesiumViewer.scene.requestRender();
    updateProgress(currentHour);
  }

  function updateMapLegend(mode, sim) {
    const legend = document.querySelector('.legend');
    if (!legend) return;
    const entries = {
      risk: [[designColor('--critical'), 'Critical'], [designColor('--high'), 'High'], [designColor('--moderate'), 'Moderate'], [designColor('--low'), 'Low'], [designColor('--water'), 'Mapped waterways'], [designColor('--shelter'), 'Shelters']],
      depth: [[designColor('--water'), 'Shallow'], [designColor('--water'), 'Moderate depth'], [designColor('--water'), 'Deep'], [designColor('--water'), 'Deepest']],
      rainfall: [[designColor('--water'), 'Low rainfall'], [designColor('--water'), 'Moderate rainfall'], [designColor('--water'), 'Heavy rainfall'], [designColor('--water'), 'Highest rainfall']],
      drainage: [[designColor('--water'), 'Available capacity'], [designColor('--high'), 'Restricted / blocked'], [designColor('--critical'), 'Severely blocked']],
      exposure: [[designColor('--low'), 'Under 5,000'], [designColor('--moderate'), '5,000–14,999'], [designColor('--high'), '15,000–29,999'], [designColor('--critical'), '30,000+ exposed']],
      heatwave: [[designColor('--low'), 'Cooler surface'], [designColor('--moderate'), 'Warm'], [designColor('--high'), 'Hot'], [designColor('--critical'), 'Hottest surface']],
      infra: [[designColor('--text'), 'Critical infrastructure'], [designColor('--text'), 'Emergency resources']],
      shelters: [[designColor('--shelter'), 'Shelter location']],
      incidents: [[designColor('--critical'), 'Community report']],
      water: [[designColor('--water'), 'Mapped waterways'], [designColor('--water'), 'Simulated flow']]
    };
    let activeEntries = [...(entries[mode] || entries.risk)];
    const layers = (sim && sim.layers) || {};
    if (mode === 'risk' && !(layers.waterways || []).length) {
      activeEntries = activeEntries.filter((entry) => entry[1] !== 'Mapped waterways');
    }
    if ((mode === 'water' && !(layers.waterways || []).length)
      || (mode === 'drainage' && !(layers.drainage_network || []).length)
      || (mode === 'shelters' && !state.shelters.length)
      || (mode === 'incidents' && !state.reports.length)
      || (mode === 'infra' && !(layers.critical_infrastructure || []).length && !(layers.emergency_resources || []).length)
      || (mode === 'rainfall' && !(sim && sim.zones || []).length)
      || (mode === 'heatwave' && !(sim && sim.zones || []).some((zone) => hasNumber(zone.surface_temp_c)))) {
      activeEntries = [];
    }
    [...legend.children].forEach((row, index) => {
      const entry = activeEntries[index];
      row.style.display = entry ? 'flex' : 'none';
      if (!entry) return;
      const swatch = row.querySelector('i');
      if (swatch) swatch.style.background = entry[0];
      const label = row.querySelector('span');
      if (label) label.textContent = entry[1];
      else row.lastChild.textContent = ` ${entry[1]}`;
    });
  }

  function mapFeatureIcon(color, symbol, shape = 'circle') {
    const radius = shape === 'square' || shape === 'diamond' ? '4px' : '50%';
    const transform = shape === 'diamond' ? 'rotate(45deg)' : 'none';
    return L.divIcon({
      className: 'map-feature-marker',
      html: `<span style="display:grid;place-items:center;width:26px;height:26px;border:2px solid var(--text);border-radius:${radius};background:${color};box-shadow:0 0 12px ${color}aa;color:var(--text);font-size:15px;font-weight:700;transform:${transform};">${symbol}</span>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13]
    });
  }

  function renderGISMap(sim) {
    if (!map || !sim) return;

    Object.values(gisLayers).forEach((group) => group.clearLayers());
    clearAnimationLayers();
    heatLayerMarkers = [];
    const zones = sim.zones || [];
    const zonesById = Object.fromEntries(zones.map((zone) => [zone.id, zone]));
    const mode = state.activeMapLayer;
    const layersData = sim.layers || {};
    const maxDepth = Math.max(0.01, ...zones.map((zone) => Number(zone.estimated_depth_m || 0)));
    const maxRain = Math.max(1, ...zones.map((zone) => Number(zone.rain_total_mm || 0)));
    const heatTemps = zones.map((zone) => zone.surface_temp_c).filter(hasNumber).map(Number);
    const minHeat = heatTemps.length ? Math.min(...heatTemps) : 25;
    const maxHeat = heatTemps.length ? Math.max(...heatTemps, minHeat + 1) : 26;
    const zoneFeatures = sim.geojson && sim.geojson.features || [];
    updateMapLegend(mode, sim);

    if (mode === 'water' && !(layersData.waterways || []).length) {
      setCesiumStatus('Water-stress data is not configured; no mapped waterways are available for this area.');
    } else if (['risk', 'depth', 'rainfall', 'exposure'].includes(mode) && !zones.length) {
      setCesiumStatus('Zone data not available for this city.');
    } else if (mode === 'drainage' && !(layersData.drainage_network || []).length) {
      setCesiumStatus('Drainage network not mapped for this area.');
    } else if (mode === 'heatwave' && !zones.some((zone) => Number.isFinite(Number(zone.surface_temp_c)))) {
      setCesiumStatus('Heat data not available for this city.');
    } else if (mode === 'infra' && !(layersData.critical_infrastructure || []).length && !(layersData.emergency_resources || []).length) {
      setCesiumStatus('Infrastructure data not available for this city.');
    } else if (mode === 'shelters' && !state.shelters.length) {
      setCesiumStatus('Shelter data not available for this city.');
    } else if (mode === 'incidents' && !state.reports.length) {
      setCesiumStatus('No community reports are available for this city.');
    } else {
      setCesiumStatus('');
    }

    // 1. GeoJSON Zone Boundaries
    if (['risk', 'depth'].includes(mode) && zoneFeatures.length) {
      L.geoJSON(sim.geojson, {
        renderer: L.svg(),
        style: (feature) => {
          const p = feature.properties || {};
          const depth = Number(p.estimated_depth_m || 0);
          const col = mode === 'depth'
            ? depthRampColor(depth, maxDepth)
            : window.riskColor(Number(p.score || 0));
          const isSelected = state.selectedZoneId === p.id;
          return {
            color: isSelected ? designColor('--text') : col,
            weight: isSelected ? 3 : mode === 'depth' ? 2 : 1.6,
            fillColor: col,
            fillOpacity: mode === 'depth' ? 0.2 + Math.min(depth / maxDepth, 1) * 0.4 : 0.42
          };
        },
        onEachFeature: (feature, layer) => {
          const z = zonesById[feature.properties.id] || feature.properties;
          const sheltersTxt = (z.nearby_shelters || []).map((s) => s.name).join(', ') || 'None within 4 km';
          const infraTxt = (z.vulnerable_facilities || []).join(', ') || 'None flagged';

          layer.bindPopup(`
            <div style="font-family:Inter,sans-serif; min-width:200px;">
              <strong style="font-size:14px;">${escapeHtml(z.name)}</strong><br>
              <span>Risk: <b>${z.score}% (${escapeHtml(z.level)})</b></span><br>
              <span>Est. Water Depth: <b>${z.estimated_depth_m} m</b></span><br>
              <span>Pop. Exposed: <b>${Number(z.population_exposed).toLocaleString('en-IN')}</b></span><br>
              <span>Vulnerable Infra: ${escapeHtml(infraTxt)}</span><br>
              <span>Nearby Shelters: ${escapeHtml(sheltersTxt)}</span>
            </div>
          `);

          layer.on('click', () => {
            selectZone(z.id);
          });
        }
      }).addTo(gisLayers.zones);
    }

    if (mode === 'rainfall') {
      zones.forEach((zone) => {
        const rain = Number(zone.rain_total_mm || 0);
        const color = designColor('--water');
        L.circle([zone.lat, zone.lng], {
          radius: 450 + (rain / maxRain) * 950,
          color, weight: 2, opacity: 0.95, fillColor: color, fillOpacity: 0.34
        }).bindTooltip(`${escapeHtml(zone.name)} · ${rain.toFixed(1)} mm simulated rainfall`)
          .addTo(gisLayers.heatmap);
      });
    }

    if (mode === 'heatwave') {
      zones.forEach((zone) => {
        if (!hasNumber(zone.surface_temp_c)) return;
        const temp = Number(zone.surface_temp_c);
        const color = heatRampColor(temp, minHeat, maxHeat);
        const marker = L.circleMarker([zone.lat, zone.lng], {
          radius: 22, color: designColor('--text'), weight: 2, fillColor: color, fillOpacity: 0.42
        }).bindTooltip(`${escapeHtml(zone.name)} · ${temp.toFixed(1)}°C modelled surface temperature`)
          .addTo(gisLayers.heatmap);
        heatLayerMarkers.push(marker);
      });
    }

    if (mode === 'exposure') {
      zones.forEach((zone) => {
        const population = Number(zone.population_exposed || 0);
        L.circleMarker([zone.lat, zone.lng], {
          radius: clamp(7 + Math.sqrt(population / 1000), 8, 25),
          color: designColor('--text'), weight: 2, fillColor: zoneColorForLayer(zone, 'exposure'), fillOpacity: 0.88
        }).bindTooltip(`${escapeHtml(zone.name)} · ${population.toLocaleString('en-IN')} exposed (simulated)`)
          .addTo(gisLayers.zones);
      });
    }

    // 2. Waterways & Drainage Network
    if (mode === 'water' || mode === 'risk') {
      const surge = Number((sim.params || {}).surge || 0);
      const discharge = Number((sim.params || {}).reservoir_discharge || 0);
      const lineWidth = 3 + surge * 1.5 + discharge / 25000;
      (layersData.waterways || []).forEach((route) => {
        L.polyline(route.coords, { color: designColor('--water'), weight: lineWidth, opacity: 0.95 })
          .bindTooltip(`<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22a7 7 0 0 0 7-7c0-4-7-13-7-13S5 11 5 15a7 7 0 0 0 7 7Z"/></svg> ${escapeHtml(route.name)}`)
          .addTo(gisLayers.waterways);
      });
    }

    if (mode === 'drainage' || mode === 'risk') {
      const params = sim.params || {};
      const blockage = Number(params.drain_blockage || 0);
      const color = blockage >= 50 ? designColor('--critical') : blockage >= 25 ? designColor('--high') : designColor('--water');
      (layersData.drainage_network || []).forEach((route) => {
        L.polyline(route.coords, {
          color,
          weight: 1.8 + Number(params.drain_pct || 0) * 0.035,
          dashArray: blockage >= 25 ? '2,8' : '10,4',
          opacity: Math.max(0.2, 1 - blockage / 100)
        }).bindTooltip(`<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22a7 7 0 0 0 7-7c0-4-7-13-7-13S5 11 5 15a7 7 0 0 0 7 7Z"/></svg> ${escapeHtml(route.name)} · ${blockage}% scenario blockage`)
          .addTo(gisLayers.waterways);
      });
    }

    // 3. Flood-prone roads
    if (mode === 'risk' || mode === 'depth' || mode === 'infra') {
      (layersData.flood_prone_roads || []).forEach((r) => {
        const z = zonesById[r.zone_id];
        const roadCol = depthRampColor(Number(z && z.estimated_depth_m || 0), maxDepth);
        L.polyline(r.coords, { color: roadCol, weight: 3.5, opacity: 0.85 })
          .bindTooltip(`<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 3-3 18m17-18 3 18M12 3v3m0 4v4m0 4v3"/></svg> ${r.name} (${z ? z.estimated_depth_m + ' m' : ''})`)
          .addTo(gisLayers.roads);
      });
    }

    // 5. Critical Infrastructure & Emergency Resources
    if (mode === 'infra' || mode === 'risk') {
      (layersData.critical_infrastructure || []).forEach((inf) => {
        L.marker([inf.lat, inf.lng], { icon: mapFeatureIcon(designColor('--text'), '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>', 'square') })
          .bindPopup(`<b>${escapeHtml(inf.name)}</b><br>Type: ${escapeHtml(inf.type || 'Infrastructure')}`)
          .addTo(gisLayers.infra);
      });

      (layersData.emergency_resources || []).forEach((er) => {
        L.marker([er.lat, er.lng], { icon: mapFeatureIcon(designColor('--text'), '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>', 'diamond') })
          .bindPopup(`<b>${escapeHtml(er.name)}</b><br>${escapeHtml(er.asset || 'Emergency resource')}`)
          .addTo(gisLayers.infra);
      });
    }

    // 6. Shelters Layer
    if (mode === 'shelters' || mode === 'risk') {
      (state.shelters || []).forEach((shelter) => {
        L.marker([shelter.lat, shelter.lng], { icon: mapFeatureIcon(designColor('--shelter'), '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9M9 21v-7h6v7"/></svg>') })
          .bindPopup(`<b>${escapeHtml(shelter.name)}</b><br>Occupancy: ${shelter.capacity_pct}% · ${shelter.dist_km} km`)
          .addTo(gisLayers.shelters);
      });
    }

    if (mode === 'incidents') {
      (state.reports || []).forEach((report) => {
          if (!Number.isFinite(Number(report.lat)) || !Number.isFinite(Number(report.lng))) return;
          L.marker([report.lat, report.lng], { icon: mapFeatureIcon(designColor('--critical'), '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4m0 4h.01"/><circle cx="12" cy="12" r="10"/></svg>') })
            .bindPopup(`<b>${escapeHtml(report.hazard || 'Community report')}</b><br>${escapeHtml(report.location || '')}<br>${escapeHtml(report.description || '')}<br>Status: Review status not tracked`)
            .addTo(gisLayers.reports);
      });
    }

    createFloodEffects(sim);
    if (mode === 'risk' || mode === 'water' || mode === 'drainage') createFlowEffects(sim, mode);
    updateFloodEffects(state.animationHour);
  }

  function renderKPIs(sim) {
    const k = sim.kpis || {};
    document.getElementById('kpiCritical').textContent = `${k.high_critical_count ?? 0} / ${k.total_zones ?? (sim.zones || []).length}`;
    if ((k.high_critical_count ?? 0) === 0) {
      const inspector = document.getElementById('zoneInspector');
      if (inspector && !inspector.dataset.selected) {
        inspector.innerHTML = '<strong>0 High/Critical zones:</strong> No zone currently exceeds the 50% risk threshold. Polygon colors and the map legend show each zone at its current estimated risk level.';
      }
    }
    document.getElementById('kpiPeople').textContent = Number(k.population_at_risk ?? 0).toLocaleString('en-IN');
    document.getElementById('kpiAvgRisk').textContent = `${k.avg_risk ?? 0}%`;
    document.getElementById('kpiMaxDepth').textContent = `${k.max_depth_m ?? 0} m`;
    document.getElementById('kpiRoads').textContent = k.affected_roads ?? 0;
    document.getElementById('kpiFacilities').textContent = k.vulnerable_facilities ?? 0;
    document.getElementById('kpiShelters').textContent = k.affected_shelters ?? 0;
    if (sim.time_hour !== undefined) updateProgress(sim.time_hour);
  }

  function renderZonesAnalysis(sim) {
    const zones = (sim.zones || []).slice().sort((a, b) => b.score - a.score);
    const emptyMessage = document.querySelector('[data-zone-empty]');
    if (emptyMessage) emptyMessage.style.display = zones.length ? 'none' : '';
    const baseById = state.baseline ? Object.fromEntries((state.baseline.zones || []).map((z) => [z.id, z])) : {};

    document.getElementById('zoneListContainer').innerHTML = zones.map((z) => {
      const baseScore = baseById[z.id] ? baseById[z.id].score : z.score;
      const delta = z.score - baseScore;
      const deltaTxt = delta > 0 ? `+${delta}%` : `${delta}%`;

      return `
        <button type="button" class="zone-card-btn ${state.selectedZoneId === z.id ? 'selected' : ''}" data-clickable data-zone="${z.id}">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <strong style="font-size:14.5px;">${z.name}</strong>
            <span class="badge badge--${String(z.level).toLowerCase()}">${z.level} · ${z.score}%</span>
          </div>
          <div class="bar risk-bar" data-risk="${z.level}" style="margin:8px 0;"><i style="width:${z.score}%;"></i></div>
          <div style="font-size:12px; color:var(--muted); display:grid; grid-template-columns:1fr 1fr; gap:4px;">
            <span>Baseline: <strong>${baseScore}%</strong> (${deltaTxt})</span>
            <span>Est. Depth: <strong>${Number(z.estimated_depth_m).toFixed(2)} m</strong></span>
            <span>Exposed: <strong>${Number(z.population_exposed).toLocaleString('en-IN')}</strong></span>
            <span>Roads / Infra: <strong>${z.affected_roads_count} / ${z.vulnerable_facilities_count}</strong></span>
          </div>
          <div style="font-size:11.5px; color:var(--text); margin-top:8px; line-height:1.4;">
            ${z.recommended_response}
          </div>
        </button>
      `;
    }).join('');

    document.querySelectorAll('.zone-card-btn').forEach((btn) => {
      btn.addEventListener('click', () => selectZone(btn.dataset.zone));
    });
  }

  function selectZone(zoneId) {
    state.selectedZoneId = zoneId;
    if (!state.currentSim) return;
    const z = (state.currentSim.zones || []).find((item) => item.id === zoneId);
    if (!z) return;

    const baseZ = state.baseline ? (state.baseline.zones || []).find((item) => item.id === zoneId) : null;
    const panel = document.getElementById('zoneInspector');
    panel.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <strong style="font-size:15px;"><svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg> ${z.name} — Zone Inspector</strong>
        <span class="badge badge--sim">SIMULATED DATA</span>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:10px; font-size:12.5px;">
        <div>Baseline vs Sim: <strong>${baseZ ? baseZ.score : z.score}% → ${z.score}%</strong></div>
        <div>Est. Flood Depth: <strong>${Number(z.estimated_depth_m).toFixed(2)} m</strong></div>
        <div>Exposed Pop: <strong>${Number(z.population_exposed).toLocaleString('en-IN')}</strong></div>
        <div>Affected Roads: <strong>${(z.affected_roads || []).join(', ') || 'None'}</strong></div>
        <div>Critical Infra: <strong>${(z.vulnerable_facilities || []).join(', ') || 'None'}</strong></div>
        <div>Response: <strong>${z.recommended_response}</strong></div>
      </div>
    `;

    renderZonesAnalysis(state.currentSim);
    renderGISMap(state.currentSim);
    if (map) map.flyTo([z.lat, z.lng], 13, { duration: 0.6 });
  }

  function upsertChart(id, cfg) {
    if (typeof Chart === 'undefined') return;
    const canvas = document.getElementById(id);
    if (!canvas) return;
    if (charts[id]) {
      charts[id].data = cfg.data;
      charts[id].update();
    } else {
      charts[id] = new Chart(canvas.getContext('2d'), cfg);
    }
  }

  function renderCharts(sim) {
    if (typeof Chart === 'undefined') {
      document.querySelectorAll('.twin-chart-box').forEach((box) => {
        box.innerHTML = '<div class="map-fallback" style="height:210px;"><strong>Chart unavailable offline</strong></div>';
      });
      return;
    }

    const zones = (sim.zones || []).slice().sort((a, b) => b.score - a.score);
    const baseMap = state.baseline ? Object.fromEntries((state.baseline.zones || []).map((z) => [z.id, z])) : {};

    // 1. Baseline vs Scenario Risk Ranking
    upsertChart('chartRiskCompare', {
      type: 'bar',
      data: {
        labels: zones.map((z) => z.name),
        datasets: [
          {
            label: 'Baseline (%)',
            data: zones.map((z) => (baseMap[z.id] ? baseMap[z.id].score : z.score)),
            backgroundColor: designColor('--glass-border'),
            borderRadius: 6
          },
          {
            label: 'Simulated (%)',
            data: zones.map((z) => z.score),
            backgroundColor: zones.map((z) => window.riskColor(z.level)),
            borderRadius: 6
          }
        ]
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: designColor('--text') } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: designColor('--muted') } },
          y: { grid: { color: designColor('--glass-border') }, ticks: { color: designColor('--muted') }, max: 100, beginAtZero: true }
        }
      }
    });

    // 2. Flood Depth Comparison
    upsertChart('chartDepth', {
      type: 'bar',
      data: {
        labels: zones.map((z) => z.name),
        datasets: [{
          label: 'Est. Flood Depth (m)',
          data: zones.map((z) => z.estimated_depth_m),
          backgroundColor: designColor('--water'),
          borderRadius: 6
        }]
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { color: designColor('--muted') } },
          y: { grid: { color: designColor('--glass-border') }, ticks: { color: designColor('--muted'), callback: (value) => Number(value).toFixed(2) }, beginAtZero: true }
        }
      }
    });

    // 3. Population Exposure
    upsertChart('chartPop', {
      type: 'bar',
      data: {
        labels: zones.map((z) => z.name),
        datasets: [{
          label: 'Population Exposed',
          data: zones.map((z) => z.population_exposed),
          backgroundColor: zones.map((z) => window.riskColor(z.level)),
          borderRadius: 6
        }]
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { color: designColor('--muted') } },
          y: { grid: { color: designColor('--glass-border') }, ticks: { color: designColor('--muted') }, beginAtZero: true }
        }
      }
    });

    // 4. Rainfall vs Risk
    upsertChart('chartRainRisk', {
      type: 'line',
      data: {
        labels: zones.map((z) => z.name),
        datasets: [
          {
            label: 'Total Rain (mm)',
            data: zones.map((z) => z.rain_total_mm),
            borderColor: designColor('--water'),
            backgroundColor: `${designColor('--water')}26`,
            yAxisID: 'yRain',
            tension: 0.35
          },
          {
            label: 'Risk (%)',
            data: zones.map((z) => z.score),
            borderColor: designColor('--critical'),
            yAxisID: 'yRisk',
            tension: 0.35
          }
        ]
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: designColor('--text') } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: designColor('--muted') } },
          yRain: { type: 'linear', position: 'left', min: 0, beginAtZero: true, ticks: { color: designColor('--water') }, grid: { color: designColor('--glass-border') } },
          yRisk: { type: 'linear', position: 'right', max: 100, beginAtZero: true, ticks: { color: designColor('--critical') }, grid: { display: false } }
        }
      }
    });
  }

  function applySimulationOutput(sim, options = {}) {
    state.currentSim = sim;
    if (!options.preserveAnimationHour && !state.playTimer) {
      state.animationHour = clamp(Number(sim.time_hour ?? state.animationHour), 0, 24);
    }
    renderKPIs(sim);
    if (!options.skipLayerRebuild) {
      renderGISMap(sim);
      if (state.viewMode !== '2d') renderCesium3D(sim);
    }
    renderZonesAnalysis(sim);
    renderCharts(sim);

    const hw = sim.heatwave;
    const hwEl = document.getElementById('heatwaveReadout');
    if (hw && hwEl) {
      const zoneTemps = (sim.zones || []).map((zone) => zone.surface_temp_c).filter((value) => Number.isFinite(value));
      if (!zoneTemps.length) {
        hwEl.textContent = 'Heat data not available for this city.';
      } else {
      const cooling = Number(hw.cooling_from_green_c);
      const temperature = Number(hw.simulated_temp_c);
      const coolingText = Number.isFinite(cooling) ? `${cooling.toFixed(1)}°C` : '—';
      const temperatureText = Number.isFinite(temperature) ? `${temperature.toFixed(1)}°C` : '—';
      hwEl.innerHTML = `<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 14.8V5a3 3 0 0 0-6 0v9.8a5 5 0 1 0 6 0Z"/><path d="M11 11v6"/></svg> <span class="badge badge--sim">SIMULATED DATA</span> Peak Temp: <strong>${temperatureText}</strong> (${escapeHtml(hw.heat_level || 'Estimate')}) · <svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 7 8h-4l4 5h-6v5h-2v-5H5l4-5H5l7-8Z"/></svg> Green-Cover Cooling: <strong>${coolingText}</strong> · <svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h1m4 0h1m-6 4h1m4 0h1m-6 4h1m4 0h1M10 21v-3h4v3"/></svg> Mapped Building Footprints: <strong>${(sim.layers && sim.layers.buildings ? sim.layers.buildings.length : 0)}</strong>`;
      }
    }

    if (document.getElementById('scenarioModeSwitch').checked) {
      API.setActiveScenario(sim, 'Active Digital Twin Scenario');
    }
  }

  async function runSimulation(timeHour = 24, options = {}) {
    const button = document.getElementById('runSimBtn');
    const stageLabel = document.getElementById('floodStageLabel');
    if (button) {
      button.disabled = true;
      button.textContent = 'Running Simulation...';
    }
    if (stageLabel) stageLabel.textContent = 'Calculating simulation…';
    try {
      const sim = await API.simulateAdvanced(state.params, timeHour);
      applySimulationOutput(sim);
      if (button) button.textContent = options.play ? 'Simulation Complete · Playing' : 'Simulation Complete';
      if (options.play) await startPlayback();
      else if (stageLabel) stageLabel.textContent = `Simulation complete · T+${timeHour}h`;
    } catch (err) {
      if (button) button.textContent = 'Simulation Failed';
      if (stageLabel) stageLabel.textContent = `Simulation failed: ${err.message}`;
    } finally {
      if (button) {
        if (options.play && state.playTimer) {
          button.disabled = true;
          button.textContent = '✓ Simulation Complete · Playing';
        } else {
          setTimeout(() => {
            button.disabled = false;
            button.textContent = 'Run Simulation';
          }, 1200);
        }
      }
    }
  }

  // ---------------- Timeline Playback ----------------
  async function ensureTimeline() {
    if (state.timelineSteps) return state.timelineSteps;
    const res = await API.simulateTimeline(state.params);
    state.timelineSteps = res.steps || [];
    return state.timelineSteps;
  }

  async function applyTimelineIndex(idx, options = {}) {
    state.activeHourIdx = idx;
    const hr = TIMELINE_HOURS[idx];
    if (!options.duringPlayback) {
      state.animationHour = hr;
    }
    document.getElementById('timelineSlider').value = idx;
    document.getElementById('timelineHourLabel').textContent = `${hr}h`;

    const steps = await ensureTimeline();
    const step = steps[idx];
    if (step) {
      applySimulationOutput({ ...state.currentSim, ...step, params: state.params }, {
        preserveAnimationHour: Boolean(options.duringPlayback),
        skipLayerRebuild: Boolean(options.duringPlayback)
      });
    }
  }

  async function startPlayback() {
    await ensureTimeline();
    if (state.activeHourIdx >= TIMELINE_HOURS.length - 1) await applyTimelineIndex(0);
    state.playTimer = true;
    document.getElementById('playBtn').textContent = 'Pause';
    const runButton = document.getElementById('runSimBtn');
    if (runButton) {
      runButton.disabled = true;
      runButton.textContent = '✓ Simulation Playing';
    }
    let previousFrame = performance.now();
    const animate = (now) => {
      if (!state.playTimer) return;
      const delta = Math.min(100, Math.max(0, now - previousFrame));
      previousFrame = now;
      state.animationHour = Math.min(24, state.animationHour + delta * state.speed * (24 / 6000));
      const targetIndex = TIMELINE_HOURS.reduce((found, hour, index) => hour <= state.animationHour ? index : found, 0);
      if (targetIndex !== state.activeHourIdx) {
        applyTimelineIndex(targetIndex, { duringPlayback: true });
      }
      updateFloodEffects(state.animationHour, now);
      if (state.animationHour >= 24) {
        state.animationHour = 24;
        updateFloodEffects(24, now);
        stopPlayback();
        return;
      }
      state.animationFrame = requestAnimationFrame(animate);
    };
    state.animationFrame = requestAnimationFrame(animate);
  }

  function stopPlayback() {
    if (state.animationFrame) cancelAnimationFrame(state.animationFrame);
    state.animationFrame = null;
    state.playTimer = null;
    document.getElementById('playBtn').textContent = 'Play';
    const runButton = document.getElementById('runSimBtn');
    if (runButton) runButton.disabled = false;
    if (runButton && state.currentSim) runButton.textContent = '✓ Simulation Complete';
  }

  function initTimeline() {
    const slider = document.getElementById('timelineSlider');
    slider.addEventListener('input', () => {
      stopPlayback();
      const hr = parseInt(slider.value, 10);
      const idx = TIMELINE_HOURS.reduce((best, step, i) =>
        Math.abs(step - hr) < Math.abs(TIMELINE_HOURS[best] - hr) ? i : best, 0);
      applyTimelineIndex(idx);
    });

    document.getElementById('playBtn').addEventListener('click', async () => {
      if (state.playTimer) {
        stopPlayback();
        return;
      }
      await startPlayback();
    });

    document.getElementById('timeResetBtn').addEventListener('click', () => {
      stopPlayback();
      applyTimelineIndex(0);
    });

    document.getElementById('speedSelect').addEventListener('change', (e) => {
      state.speed = parseFloat(e.target.value) || 1;
      updateProgress(state.animationHour);
    });
  }

  // ---------------- Presets, Custom Scenarios & Compare ----------------
  async function refreshScenarios() {
    const res = await API.getScenarios();
    state.scenarios = res.scenarios || [];

    const presetsBar = document.getElementById('presetsBar');
    const presets = state.scenarios.filter((s) => s.is_preset);
    presetsBar.innerHTML = presets.map((p) =>
      `<button type="button" class="preset-chip" data-preset="${p.id}" title="${p.description}">${p.name}</button>`
    ).join('');

    presetsBar.querySelectorAll('.preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopPlayback();
        clearAnimationLayers();
        presetsBar.querySelectorAll('.preset-chip').forEach((b) => b.classList.remove('on'));
        btn.classList.add('on');
        const found = state.scenarios.find((s) => s.id === btn.dataset.preset);
        if (found) {
          applyParamsToDOM(found.params);
          state.timelineSteps = null;
          runSimulation(TIMELINE_HOURS[state.activeHourIdx]);
        }
      });
    });

    // Populate saved & compare dropdowns
    const customSelect = document.getElementById('savedScenarioSelect');
    const custom = state.scenarios.filter((s) => !s.is_preset);
    customSelect.innerHTML = '<option value="">-- Load Saved Scenario --</option>' +
      custom.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');

    const optsHtml = state.scenarios.map((s) => `<option value="${s.id}">${s.name}</option>`).join('');
    document.getElementById('compareASelect').innerHTML = optsHtml;
    document.getElementById('compareBSelect').innerHTML = optsHtml;
    if (state.scenarios.length > 1) {
      document.getElementById('compareBSelect').selectedIndex = 1;
    }
  }

  function initScenariosUI() {
    document.getElementById('saveScenarioBtn').addEventListener('click', async () => {
      const nameInput = document.getElementById('scenarioNameInput');
      const name = nameInput.value.trim();
      if (!name) {
        nameInput.focus();
        return;
      }
      await API.saveScenario(name, 'Custom Digital Twin scenario', state.params);
      nameInput.value = '';
      await refreshScenarios();
    });

    document.getElementById('savedScenarioSelect').addEventListener('change', (e) => {
      const found = state.scenarios.find((s) => s.id === e.target.value);
      if (found) {
        stopPlayback();
        clearAnimationLayers();
        applyParamsToDOM(found.params);
        state.timelineSteps = null;
        runSimulation(TIMELINE_HOURS[state.activeHourIdx]);
      }
    });

    document.getElementById('deleteScenarioBtn').addEventListener('click', async () => {
      const id = document.getElementById('savedScenarioSelect').value;
      if (!id) return;
      await API.deleteScenario(id);
      await refreshScenarios();
    });

    document.getElementById('compareBtn').addEventListener('click', async () => {
      const idA = document.getElementById('compareASelect').value;
      const idB = document.getElementById('compareBSelect').value;
      const cmp = await API.compareScenarios(idA, idB);
      const b = cmp.baseline.kpis;
      const a = cmp.scenario_a.kpis;
      const s = cmp.scenario_b.kpis;

      document.getElementById('compareTableBody').innerHTML = `
        <tr><td>High/Critical Zones</td><td>${b.high_critical_count}/${b.total_zones}</td><td>${a.high_critical_count}/${a.total_zones}</td><td>${s.high_critical_count}/${s.total_zones}</td></tr>
        <tr><td>Population Exposed</td><td>${b.population_at_risk.toLocaleString('en-IN')}</td><td>${a.population_at_risk.toLocaleString('en-IN')}</td><td>${s.population_at_risk.toLocaleString('en-IN')}</td></tr>
        <tr><td>Average Risk</td><td>${b.avg_risk}%</td><td>${a.avg_risk}%</td><td>${s.avg_risk}%</td></tr>
        <tr><td>Max Flood Depth</td><td>${b.max_depth_m} m</td><td>${a.max_depth_m} m</td><td>${s.max_depth_m} m</td></tr>
        <tr><td>Affected Roads</td><td>${b.affected_roads}</td><td>${a.affected_roads}</td><td>${s.affected_roads}</td></tr>
      `;
    });

    const modeSwitch = document.getElementById('scenarioModeSwitch');
    modeSwitch.checked = Boolean(API.getActiveScenario());
    modeSwitch.addEventListener('change', () => {
      if (modeSwitch.checked && state.currentSim) {
        API.setActiveScenario(state.currentSim, 'Active Digital Twin Scenario');
      } else {
        API.clearActiveScenario();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    window.initShell();
    initMap();
    initControls();
    initTimeline();
    initScenariosUI();

    document.querySelectorAll('#mapLayerToggle button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#mapLayerToggle button').forEach((b) => b.classList.remove('on'));
        btn.classList.add('on');
        state.activeMapLayer = btn.dataset.layer;
        renderGISMap(state.currentSim);
        if (state.viewMode !== '2d') renderCesium3D(state.currentSim);
      });
    });

    document.querySelectorAll('#viewModeToggle button').forEach((btn) => {
      btn.addEventListener('click', async () => {
        document.querySelectorAll('#viewModeToggle button').forEach((b) => b.classList.remove('on'));
        btn.classList.add('on');
        state.viewMode = btn.dataset.view;
        const vp = document.getElementById('twinViewport');
        const mapBox = document.getElementById('mapContainer');
        const cesBox = document.getElementById('cesiumContainer');

        if (state.viewMode === '2d') {
          vp.style.gridTemplateColumns = '1fr';
          mapBox.style.display = 'block';
          cesBox.style.display = 'none';
          if (map) setTimeout(() => map.invalidateSize(), 150);
        } else if (state.viewMode === '3d') {
          vp.style.gridTemplateColumns = '1fr';
          mapBox.style.display = 'none';
          cesBox.style.display = 'block';
          try {
            await initCesium();
            if (cesiumViewer) {
              cesiumViewer.resize();
              cesiumViewer.scene.requestRender();
            }
            renderCesium3D(state.currentSim);
          } catch (err) {
            state.viewMode = '2d';
            mapBox.style.display = 'block';
            cesBox.style.display = 'none';
            document.querySelector('#viewModeToggle [data-view="2d"]').classList.add('on');
            btn.classList.remove('on');
            if (map) setTimeout(() => map.invalidateSize(), 150);
          }
        } else {
          vp.style.gridTemplateColumns = window.innerWidth > 900 ? '1fr 1fr' : '1fr';
          mapBox.style.display = 'block';
          cesBox.style.display = 'block';
          try {
            await initCesium();
            if (cesiumViewer) {
              cesiumViewer.resize();
              cesiumViewer.scene.requestRender();
            }
            renderCesium3D(state.currentSim);
          } catch (err) {
            state.viewMode = '2d';
            vp.style.gridTemplateColumns = '1fr';
            mapBox.style.display = 'block';
            cesBox.style.display = 'none';
            document.querySelector('#viewModeToggle [data-view="2d"]').classList.add('on');
            btn.classList.remove('on');
          }
          if (map) setTimeout(() => map.invalidateSize(), 150);
        }
      });
    });

    document.getElementById('cesiumResetCamera').addEventListener('click', () => {
      if (!cesiumViewer) return;
      const loc = API.getLocation();
      cesiumViewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(loc.lon, loc.lat, 3500),
        orientation: { heading: 0, pitch: Cesium.Math.toRadians(-35), roll: 0 },
        duration: 3
      });
    });
    document.getElementById('cesiumFullscreen').addEventListener('click', async () => {
      const target = document.getElementById('twinViewport').closest('.card');
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await target.requestFullscreen();
        if (cesiumViewer) setTimeout(() => cesiumViewer.resize(), 150);
        if (map) setTimeout(() => map.invalidateSize(), 150);
      } catch (err) {
        setCesiumStatus(`Fullscreen unavailable: ${err.message}`);
      }
    });

    document.getElementById('exportSimBtn').addEventListener('click', () => {
      if (!state.currentSim) return;
      const exported = {
        exported_at: new Date().toISOString(),
        source: 'CommunityShield Digital Twin simulation estimate',
        disclaimer: 'Planning estimate only; verify with official local disaster-management guidance.',
        simulation: state.currentSim
      };
      const baseName = `CommunityShield_Simulation_${state.currentSim.simulation_id || 'export'}`;
      const download = (filename, content, type) => {
        const url = URL.createObjectURL(new Blob([content], { type }));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      const rows = [
        ['record_type', 'zone', 'value', 'unit', 'risk', 'depth_m', 'exposed_population', 'affected_roads', 'vulnerable_facilities'],
        ...Object.entries(state.currentSim.params || {}).map(([key, value]) => ['scenario_input', '', key, value, '', '', '', '', '']),
        ...(state.currentSim.zones || []).map((zone) => [
          'zone',
          zone.name,
          '',
          '',
          `${zone.level} ${zone.score}%`,
          zone.estimated_depth_m,
          zone.population_exposed,
          zone.affected_roads_count,
          zone.vulnerable_facilities_count
        ])
      ];
      const csv = rows.map((row) => row.map((value) =>
        `"${String(value ?? '').replace(/"/g, '""')}"`
      ).join(',')).join('\r\n');
      download(`${baseName}.json`, JSON.stringify(exported, null, 2), 'application/json');
      download(`${baseName}.csv`, csv, 'text/csv;charset=utf-8');
    });

    const reloadForLocation = async () => {
      stopPlayback();
      clearAnimationLayers();
      const loc = API.getLocation();
      const pill = document.getElementById('twinLocPill');
      if (pill) pill.textContent = loc.name;
      if (map) map.setView([loc.lat, loc.lon], 11);
      if (cesiumViewer && typeof Cesium !== 'undefined') {
        cesiumViewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(loc.lon, loc.lat, 3500),
          orientation: { heading: 0, pitch: Cesium.Math.toRadians(-35), roll: 0 },
          duration: 3
        });
      }
      state.timelineSteps = null;
      const [baseline, sheltersRes] = await Promise.all([
        API.getBaselineSimulation(),
        API.getShelters()
      ]);
      state.baseline = baseline;
      state.shelters = sheltersRes.shelters || [];
      window.setDataStatus('demo');
      const fetchedAt = [baseline.fetched_at, sheltersRes.fetched_at].filter(Boolean).sort((a, b) => new Date(b) - new Date(a))[0];
      window.updateLastUpdated(fetchedAt);
      await runSimulation(TIMELINE_HOURS[state.activeHourIdx]);
      if (cesiumViewer && state.viewMode !== '2d') renderCesium3D(state.currentSim);
    };

    window.addEventListener('locationChanged', reloadForLocation);
    window.addEventListener('resize', () => {
      if (state.viewMode === 'compare') {
        document.getElementById('twinViewport').style.gridTemplateColumns =
          window.innerWidth > 900 ? '1fr 1fr' : '1fr';
      }
      if (map) map.invalidateSize();
      if (cesiumViewer && state.viewMode !== '2d') {
        cesiumViewer.resize();
        cesiumViewer.scene.requestRender();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopPlayback();
        clearAnimationLayers();
      } else if (state.currentSim) {
        renderGISMap(state.currentSim);
        if (cesiumViewer && state.viewMode !== '2d') {
          cesiumViewer.resize();
          renderCesium3D(state.currentSim);
        }
      }
    });

    await refreshScenarios();
    const reportsRes = await API.getReports();
    state.reports = reportsRes.reports || [];
    await reloadForLocation();
  });
})();
