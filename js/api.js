/**
 * CommunityShield AI — Unified API Client
 * Supports same-origin Flask serving as well as local port 8000 fallback.
 */

window.API = {
  BASE: (window.location.port === '8000' || window.location.protocol === 'file:') ? 'http://127.0.0.1:5000' : '',
  isOnline: true,

  DEFAULT_LOCATION: {
    name: 'Chennai',
    admin: 'Tamil Nadu, India',
    lat: 13.0827,
    lon: 80.2707,
    mode: 'default'
  },

  getLocation() {
    try {
      const raw = localStorage.getItem('cs_location');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number') return parsed;
      }
    } catch (e) {}
    return { ...this.DEFAULT_LOCATION };
  },

  locationQuery(params = {}) {
    const loc = this.getLocation();
    return new URLSearchParams({
      lat: String(loc.lat),
      lon: String(loc.lon),
      name: loc.name,
      ...Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== null))
    }).toString();
  },

  setLocation(loc) {
    const next = {
      name: loc.name || 'Chennai',
      admin: loc.admin || 'India',
      lat: Number(loc.lat),
      lon: Number(loc.lon),
      mode: loc.mode || 'search'
    };
    try {
      localStorage.setItem('cs_location', JSON.stringify(next));
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('locationChanged', { detail: next }));
    return next;
  },

  getCachedResult(endpoint) {
    try {
      const raw = localStorage.getItem(`cs_api_cache:${endpoint}`);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  },

  cacheResult(endpoint, data) {
    try {
      localStorage.setItem(`cs_api_cache:${endpoint}`, JSON.stringify(data));
    } catch (e) {}
  },

  async geocode(q) {
    try {
      return await this._fetch(`/api/geocode?q=${encodeURIComponent(q || '')}`);
    } catch (err) {
      return { results: [{ ...this.DEFAULT_LOCATION }], offline: true, source: 'Sample data (offline)' };
    }
  },

  async reverseGeocode(lat, lon) {
    try {
      return await this._fetch(`/api/reverse-geocode?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
    } catch (err) {
      return { name: `GPS (${Number(lat).toFixed(3)}, ${Number(lon).toFixed(3)})`, admin: 'India', lat, lon, offline: true };
    }
  },

  async getElevation(lat, lon) {
    const loc = this.getLocation();
    const la = lat ?? loc.lat;
    const lo = lon ?? loc.lon;
    try {
      const endpoint = `/api/elevation?lat=${encodeURIComponent(la)}&lon=${encodeURIComponent(lo)}`;
      const result = await this._fetch(endpoint);
      this.cacheResult(endpoint, result);
      return result;
    } catch (err) {
      const endpoint = `/api/elevation?lat=${encodeURIComponent(la)}&lon=${encodeURIComponent(lo)}`;
      const cached = this.getCachedResult(endpoint);
      return cached
        ? { ...cached, cached: true, offline: true }
        : { elevation_m: null, slope_pct: null, offline: true, source: 'Not available', fetched_at: null };
    }
  },

  async getInfrastructure(lat, lon) {
    const loc = this.getLocation();
    const la = lat ?? loc.lat;
    const lo = lon ?? loc.lon;
    try {
      return await this._fetch(`/api/infrastructure?lat=${encodeURIComponent(la)}&lon=${encodeURIComponent(lo)}`);
    } catch (err) {
      return { shelters: [], waterways: [], roads: [], buildings: [], facilities: [], offline: true };
    }
  },

  async _fetch(endpoint, options = {}) {
    const url = `${this.BASE}${endpoint}`;
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    this.isOnline = true;
    const path = endpoint.split('?')[0];
    const statusKinds = {
      '/api/flood': 'flood',
      '/api/shelters': 'shelter',
      '/api/analytics': 'historical',
      '/api/alerts': 'alerts',
      '/api/reports': 'reports',
      '/api/resilience': 'estimate',
      '/api/resources': 'estimate',
      '/api/simulate': 'estimate',
      '/api/simulate/timeline': 'estimate'
    };
    if (window.setDataStatusFromResponse && statusKinds[path]) {
      window.setDataStatusFromResponse(statusKinds[path], data);
    }
    return data;
  },

  async getWeather(lat, lon) {
    const loc = this.getLocation();
    const la = lat ?? loc.lat;
    const lo = lon ?? loc.lon;
    try {
      const endpoint = `/api/weather?lat=${encodeURIComponent(la)}&lon=${encodeURIComponent(lo)}`;
      const result = await this._fetch(endpoint);
      this.cacheResult(endpoint, result);
      return result;
    } catch (err) {
      const endpoint = `/api/weather?lat=${encodeURIComponent(la)}&lon=${encodeURIComponent(lo)}`;
      const cached = this.getCachedResult(endpoint);
      return cached
        ? { ...cached, cached: true, offline: true }
        : { current: null, rain: { h24: null, d7: null }, rain_trend: [], forecast: [], offline: true, source: 'Not available', fetched_at: null };
    }
  },

  async getFlood(lat, lon) {
    const loc = this.getLocation();
    const la = lat ?? loc.lat;
    const lo = lon ?? loc.lon;
    try {
      return await this._fetch(`/api/flood?lat=${encodeURIComponent(la)}&lon=${encodeURIComponent(lo)}`);
    } catch (err) {
      return {
        river_discharge_m3s: null,
        baseline_discharge_m3s: null,
        discharge_anomaly_ratio: null,
        series: [],
        offline: true,
        source: 'Sample data (offline)',
        fetched_at: null
      };
    }
  },

  async getStatus() {
    const loc = this.getLocation();
    return await this._fetch(`/api/status?lat=${encodeURIComponent(loc.lat)}&lon=${encodeURIComponent(loc.lon)}`);
  },

  async getAirQuality(lat, lon) {
    const loc = this.getLocation();
    const la = lat ?? loc.lat;
    const lo = lon ?? loc.lon;
    try {
      const endpoint = `/api/airquality?lat=${encodeURIComponent(la)}&lon=${encodeURIComponent(lo)}`;
      const result = await this._fetch(endpoint);
      this.cacheResult(endpoint, result);
      return result;
    } catch (err) {
      const endpoint = `/api/airquality?lat=${encodeURIComponent(la)}&lon=${encodeURIComponent(lo)}`;
      const cached = this.getCachedResult(endpoint);
      return cached
        ? { ...cached, cached: true, offline: true }
        : { us_aqi: null, pm25: null, label: 'Not available', offline: true, source: 'Not available', fetched_at: null };
    }
  },

  async getRisk(lat, lon) {
    const loc = this.getLocation();
    const la = lat ?? loc.lat;
    const lo = lon ?? loc.lon;
    const active = this.getActiveScenario();
    const soil = active && active.simData && active.simData.params
      ? active.simData.params.soil_saturation
      : undefined;
    try {
      const query = new URLSearchParams({ lat: String(la), lon: String(lo) });
      if (soil !== undefined) query.set('soil_saturation', String(soil));
      return await this._fetch(`/api/risk?${query}`);
    } catch (err) {
      return {
        score: null,
        level: 'Not available',
        confidence: null,
        model_source: 'Not available',
        limitation: 'No live or cached risk model result is available.',
        contributing_factors: [],
        features: {},
        offline: true
      };
    }
  },

  async getZones(lat, lon, name) {
    const loc = this.getLocation();
    const la = lat ?? loc.lat;
    const lo = lon ?? loc.lon;
    const nm = name ?? loc.name;
    try {
      return await this._fetch(`/api/zones?lat=${encodeURIComponent(la)}&lon=${encodeURIComponent(lo)}&name=${encodeURIComponent(nm)}`);
    } catch (err) {
      if (window.haversineKm(la, lo, 13.0827, 80.2707) > 25) return [];
      const response = await fetch(`${this.BASE}/data/city_zones.json`);
      if (!response.ok) throw new Error(`Zone fallback request failed (${response.status})`);
      const data = await response.json();
      return data.chennai || [];
    }
  },

  async simulate(rain_mult, drain_pct, surge) {
    try {
      return await this._fetch('/api/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rain_mult, drain_pct, surge })
      });
    } catch (err) {
      const baseZones = await this.getZones();
      const zones = baseZones.map(z => {
        const effDrain = Math.min(1, z.drainage + (drain_pct / 100) * (1 - z.drainage));
        const raw = z.exposure * (0.55 * (rain_mult / 3) + 0.45 * (surge / 3)) * 100 * (1 + 0.5 * (1 - effDrain));
        const score = Math.round(Math.min(100, Math.max(0, raw)));
        const level = score >= 75 ? 'Critical' : score >= 50 ? 'High' : score >= 25 ? 'Moderate' : 'Low';
        return { ...z, score, level };
      });
      const highCrit = zones.filter(z => z.score >= 50);
      return {
        kpis: {
          high_critical_count: highCrit.length,
          total_zones: zones.length,
          population_at_risk: highCrit.reduce((s, z) => s + z.population, 0),
          avg_risk: Math.round(zones.reduce((s, z) => s + z.score, 0) / zones.length)
        },
        zones
      };
    }
  },

  async getAlerts(level = 'all') {
    const loc = this.getLocation();
    try {
      const query = new URLSearchParams({ lat: String(loc.lat), lon: String(loc.lon), name: loc.name || '' });
      if (level && level !== 'all') query.set('level', level);
      return await this._fetch(`/api/alerts?${query}`, { cache: 'no-store' });
    } catch (err) {
      if (window.haversineKm(loc.lat, loc.lon, 13.0827, 80.2707) > 25) {
        return { alerts: [], counts: { total: 0, critical: 0, warning: 0, info: 0 }, fetched_at: null, offline: true, source: 'Sample data (offline)' };
      }
      const all = [
        { id: 1, level: 'Critical', title: 'Extreme Rainfall Warning', body: 'Heavy downpour over 30 mm/h detected in Adyar basin.', zone: 'Adyar', mins_ago: 4 },
        { id: 2, level: 'Warning', title: 'Waterlogging', body: 'Waterlogging along Velachery Main Road.', zone: 'Velachery', mins_ago: 16 },
        { id: 3, level: 'Info', title: 'Relief Camps Open', body: 'Relief camps activated in T. Nagar.', zone: 'T. Nagar', mins_ago: 34 }
      ];
      const filtered = level && level !== 'all' ? all.filter(a => a.level.toLowerCase() === level.toLowerCase()) : all;
      return { alerts: filtered, counts: { total: 3, critical: 1, warning: 1, info: 1 } };
    }
  },

  async getReports() {
    const loc = this.getLocation();
    try {
      return await this._fetch(`/api/reports?lat=${encodeURIComponent(loc.lat)}&lon=${encodeURIComponent(loc.lon)}&_t=${Date.now()}`, { cache: 'no-store' });
    } catch (err) {
      const reports = window.haversineKm(loc.lat, loc.lon, 13.0827, 80.2707) <= 25 ? [
          { id: 1, location: 'Velachery Main Rd', hazard: 'Waterlogging', description: 'Knee-deep water stagnation near bypass junction.', lat: 12.9815, lng: 80.2180, mins_ago: 12 }
        ] : [];
      return { count: reports.length, reports, fetched_at: null, offline: true, source: 'Sample data (offline)' };
    }
  },

  async postReport(payload) {
    return await this._fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  },

  async getShelters(lat, lon) {
    const loc = this.getLocation();
    const la = lat ?? loc.lat;
    const lo = lon ?? loc.lon;
    const cacheKey = `cs_shelter_list_${Number(la).toFixed(2)}_${Number(lo).toFixed(2)}`;
    try {
      const result = await this._fetch(`/api/shelters?lat=${encodeURIComponent(la)}&lon=${encodeURIComponent(lo)}`);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(result.shelters || []));
        if (window.haversineKm(la, lo, 13.0827, 80.2707) <= 25) {
          localStorage.setItem('cs_shelter_list', JSON.stringify(result.shelters || []));
        }
      } catch (e) {}
      if (window.setDataStatusFromResponse) window.setDataStatusFromResponse('shelter', result);
      return result;
    } catch (err) {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(cacheKey) || 'null'); } catch (e) {}
      if (saved === null) {
        try {
          if (window.haversineKm(la, lo, 13.0827, 80.2707) <= 25) {
            saved = JSON.parse(localStorage.getItem('cs_shelter_list') || 'null');
          }
        } catch (e) {}
      }
      const result = {
        offline: true,
        source: 'Sample data (offline)',
        fetched_at: null,
        shelters: saved || (window.haversineKm(la, lo, 13.0827, 80.2707) <= 25 ? [
          { id: 'sh_1', name: 'Government Higher Secondary School Anna Nagar', lat: 13.0880, lng: 80.2150, type: 'school', capacity_pct: 52, dist_km: 6.1, amenities: ['Beds', 'Medical', 'Accessible'] },
          { id: 'sh_2', name: 'Community Welfare Centre T. Nagar', lat: 13.0430, lng: 80.2320, type: 'community_centre', capacity_pct: 68, dist_km: 6.1, amenities: ['Beds', 'Food', 'Water'] },
          { id: 'sh_3', name: 'Corporation Primary School Adyar', lat: 13.0090, lng: 80.2540, type: 'school', capacity_pct: 44, dist_km: 8.4, amenities: ['Medical', 'Water', 'Accessible'] },
          { id: 'sh_4', name: 'Velachery Relief Hall (sample)', lat: 12.9830, lng: 80.2190, type: 'shelter', capacity_pct: 86, dist_km: 11.1, amenities: ['Beds', 'Food', 'Medical'], sample: true },
          { id: 'sh_5', name: 'Mylapore Santhome Shelter (sample)', lat: 13.0350, lng: 80.2670, type: 'shelter', capacity_pct: 39, dist_km: 5.4, amenities: ['Beds', 'Water', 'Accessible'], sample: true },
          { id: 'sh_6', name: 'Perambur Railway School Camp (sample)', lat: 13.1150, lng: 80.2350, type: 'school', capacity_pct: 71, dist_km: 4.1, amenities: ['Medical', 'Water'], sample: true },
          { id: 'sh_7', name: 'Kotturpuram Health Post (sample)', lat: 13.0180, lng: 80.2420, type: 'hospital', capacity_pct: 79, dist_km: 7.6, amenities: ['Medical', 'Power Backup', 'Accessible'], sample: true },
          { id: 'sh_8', name: 'Nungambakkam Corporation Hub (sample)', lat: 13.0610, lng: 80.2410, type: 'community_centre', capacity_pct: 48, dist_km: 3.9, amenities: ['Food', 'Water', 'Beds'], sample: true }
        ] : [])
      };
      if (window.setDataStatusFromResponse) window.setDataStatusFromResponse('shelter', result);
      return result;
    }
  },

  async getResilience() {
    const loc = this.getLocation();
    try {
      return await this._fetch(`/api/resilience?lat=${encodeURIComponent(loc.lat)}&lon=${encodeURIComponent(loc.lon)}&name=${encodeURIComponent(loc.name)}`);
    } catch (err) {
      return {
        kpis: { city_preparedness: null, drainage_capacity: null, early_warning_reach: null, shelter_readiness: null },
        zones: [],
        fetched_at: null,
        offline: true,
        source: 'Sample data (offline)'
      };
    }
  },

  async getResources(params = {}) {
    try {
      return await this._fetch(`/api/resources?${this.locationQuery(params)}`);
    } catch (err) {
      return { zones: [], fetched_at: null, offline: true, source: 'Sample data (offline)' };
    }
  },

  async getAnalytics(year = 'all') {
    try {
      return await this._fetch(`/api/analytics?${this.locationQuery({ year })}`);
    } catch (err) {
      return {
        year: year === 'all' ? 'All Years (2015–2026)' : Number(year),
        months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        rainfall_mm: [16, 9, 4, 14, 32, 50, 88, 112, 165, 240, 420, 110],
        peak_month: 'Nov',
        peak_mm: 420,
        benchmarks: { record_24h_mm: 494, avg_annual_mm: 1400, disaster_peak_m: 3.2 },
        timeline: []
      };
    }
  },

  async simulateAdvanced(params = {}, timeHour = 24) {
    const loc = this.getLocation();
    try {
      return await this._fetch('/api/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...params, time_hour: timeHour, lat: loc.lat, lon: loc.lon, location_name: loc.name })
      });
    } catch (err) {
      return await this.simulate(params.rain_mult || 1.0, params.drain_pct || 0, params.surge || 0);
    }
  },

  async getBaselineSimulation() {
    const loc = this.getLocation();
    try {
      return await this._fetch(`/api/simulate/baseline?lat=${encodeURIComponent(loc.lat)}&lon=${encodeURIComponent(loc.lon)}&name=${encodeURIComponent(loc.name)}`);
    } catch (err) {
      return await this.simulate(1.0, 0, 0);
    }
  },

  async getSimulateZones() {
    const loc = this.getLocation();
    try {
      return await this._fetch(`/api/simulate/zones?lat=${encodeURIComponent(loc.lat)}&lon=${encodeURIComponent(loc.lon)}&name=${encodeURIComponent(loc.name)}`);
    } catch (err) {
      const zones = await this.getZones();
      return { zones, geojson: { type: 'FeatureCollection', features: [] }, layers: {} };
    }
  },

  async simulateTimeline(params = {}) {
    const loc = this.getLocation();
    try {
      return await this._fetch('/api/simulate/timeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...params, lat: loc.lat, lon: loc.lon, location_name: loc.name })
      });
    } catch (err) {
      const hours = [0, 3, 6, 12, 18, 24];
      const steps = [];
      for (const h of hours) {
        const factor = h / 24;
        const s = await this.simulate((params.rain_mult || 1) * (0.3 + 0.7 * factor), params.drain_pct || 0, (params.surge || 0) * factor);
        steps.push({ time_hour: h, ...s });
      }
      return { data_type: 'SIMULATED DATA', steps };
    }
  },

  async getScenarios() {
    try {
      return await this._fetch('/api/scenarios');
    } catch (err) {
      return { scenarios: [] };
    }
  },

  async saveScenario(name, description, params) {
    const loc = this.getLocation();
    return await this._fetch('/api/scenarios', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description, params, lat: loc.lat, lon: loc.lon, location_name: loc.name })
    });
  },

  async deleteScenario(scenarioId) {
    return await this._fetch(`/api/scenarios/${encodeURIComponent(scenarioId)}`, {
      method: 'DELETE'
    });
  },

  async compareScenarios(scenarioAId, scenarioBId, paramsA = null, paramsB = null) {
    const loc = this.getLocation();
    return await this._fetch('/api/scenarios/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scenario_a_id: scenarioAId,
        scenario_b_id: scenarioBId,
        params_a: paramsA,
        params_b: paramsB,
        lat: loc.lat,
        lon: loc.lon,
        location_name: loc.name
      })
    });
  },

  getActiveScenario() {
    try {
      const raw = localStorage.getItem('cs_active_scenario');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  },

  setActiveScenario(simData, label = 'Custom Scenario') {
    try {
      localStorage.setItem('cs_active_scenario', JSON.stringify({ label, simData, savedAt: new Date().toISOString() }));
    } catch (e) {}
  },

  clearActiveScenario() {
    try {
      localStorage.removeItem('cs_active_scenario');
    } catch (e) {}
  }
};
