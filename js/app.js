/**
 * ClimateRisk AI — Shared UI Shell, Search (Ctrl+K), Drawer & Helpers
 */

window.setDataStatus = function (status) {
  const isOnline = status === 'online' || (status !== 'offline' && navigator.onLine);
  document.querySelectorAll('.status-badge').forEach((badge) => {
    badge.classList.remove('badge--live', 'badge--sample', 'badge--sim', 'badge--critical');
    badge.classList.add(isOnline ? 'badge--live' : 'badge--critical');
    badge.innerHTML = `<span class="dot"></span> ${isOnline ? 'Online' : 'Offline'}`;
  });
};

window.setLiveStatus = function (isLive) {
  window.setDataStatus(isLive && navigator.onLine ? 'online' : 'offline');
};

window.updateLastUpdated = function (fetchedAt) {
  const el = document.getElementById('lastUpdated');
  if (!el) return;
  const date = fetchedAt ? new Date(fetchedAt) : null;
  const label = date && Number.isFinite(date.getTime())
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '—';
  el.textContent = `Last updated: ${label}`;
};

window.setDataStatusFromResponse = function (_kind, response) {
  const result = response || {};
  window.setDataStatus(navigator.onLine && !result.offline ? 'online' : 'offline');
  window.updateLastUpdated(result.fetched_at);
};

window.weatherIcon = function (code) {
  if (code === 0) return '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.2A4.5 4.5 0 0 0 18 7.5a6 6 0 0 0-11.7 1.8A4 4 0 0 0 7 17h11"/><path d="m8 21 2-2m4 2 2-2"/></svg>';
  if (code <= 3) return '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.2A4.5 4.5 0 0 0 18 7.5a6 6 0 0 0-11.7 1.8A4 4 0 0 0 7 17h11"/><path d="m8 21 2-2m4 2 2-2"/></svg>';
  if (code <= 48) return '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.2A4.5 4.5 0 0 0 18 7.5a6 6 0 0 0-11.7 1.8A4 4 0 0 0 7 17h11"/><path d="m8 21 2-2m4 2 2-2"/></svg>';
  if (code <= 67) return '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.2A4.5 4.5 0 0 0 18 7.5a6 6 0 0 0-11.7 1.8A4 4 0 0 0 7 17h11"/><path d="m8 21 2-2m4 2 2-2"/></svg>';
  if (code <= 77) return '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.2A4.5 4.5 0 0 0 18 7.5a6 6 0 0 0-11.7 1.8A4 4 0 0 0 7 17h11"/><path d="m8 21 2-2m4 2 2-2"/></svg>';
  if (code <= 82) return '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.2A4.5 4.5 0 0 0 18 7.5a6 6 0 0 0-11.7 1.8A4 4 0 0 0 7 17h11"/><path d="m8 21 2-2m4 2 2-2"/></svg>';
  return '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.2A4.5 4.5 0 0 0 18 7.5a6 6 0 0 0-11.7 1.8A4 4 0 0 0 7 17h11"/><path d="m8 21 2-2m4 2 2-2"/></svg>';
};

const themeColor = (token) => getComputedStyle(document.documentElement).getPropertyValue(token).trim();
if (window.Chart) window.Chart.defaults.font.family = 'Inter, sans-serif';

window.riskColor = function (levelOrScore) {
  if (typeof levelOrScore === 'number') {
    if (levelOrScore >= 75) return themeColor('--critical');
    if (levelOrScore >= 50) return themeColor('--high');
    if (levelOrScore >= 25) return themeColor('--moderate');
    return themeColor('--low');
  }
  const lvl = String(levelOrScore || '').toLowerCase();
  if (lvl === 'critical') return themeColor('--critical');
  if (lvl === 'high') return themeColor('--high');
  if (lvl === 'moderate' || lvl === 'warning') return themeColor('--moderate');
  return themeColor('--low');
};

window.relativeTimeLabel = function (createdAt, minsAgo) {
  if (typeof minsAgo === 'number') {
    if (minsAgo < 1) return 'just now';
    if (minsAgo < 60) return `${minsAgo} min ago`;
  }
  if (!createdAt) return 'just now';
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return 'recently';
  let mins = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
};

window.debounce = function (fn, delay = 250) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
};

window.escapeHtml = function (value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

window.formatDistance = function (distanceKm) {
  return Number.isFinite(Number(distanceKm)) ? `${Number(distanceKm).toFixed(1)} km` : 'Distance unavailable';
};

window.haversineKm = function (lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Number((2 * R * Math.asin(Math.sqrt(a))).toFixed(1));
};

window.updateCityLabels = async function (loc = window.API && window.API.getLocation()) {
  if (!loc) return;
  const city = String(loc.name || 'Selected location');
  document.querySelectorAll('[data-city-name]').forEach((el) => {
    el.textContent = city;
  });
  const isChennai = window.haversineKm(loc.lat, loc.lon, 13.0827, 80.2707) <= 25;
  document.querySelectorAll('[data-chennai-only]').forEach((el) => {
    el.style.display = isChennai ? '' : 'none';
  });
  document.querySelectorAll('[data-non-chennai-only]').forEach((el) => {
    el.style.display = isChennai ? 'none' : '';
  });
  const historyNote = document.getElementById('historicalCityNote');
  if (historyNote) historyNote.style.display = isChennai ? 'none' : '';

  if (!window.API || !window.API.getZones) return;
  const zones = await window.API.getZones(loc.lat, loc.lon, city);
  const current = window.API.getLocation();
  if (current.lat !== loc.lat || current.lon !== loc.lon) return;
  const available = Array.isArray(zones) && zones.length > 0;
  document.querySelectorAll('[data-zone-count]').forEach((el) => {
    el.textContent = available ? zones.length : '—';
  });
  document.querySelectorAll('[data-zone-empty]').forEach((el) => {
    el.style.display = available ? 'none' : '';
  });
};

window.initMobileMenu = function () {
  const hamburger = document.querySelector('.hamburger');
  const sidebar = document.querySelector('.sidebar');
  if (!hamburger || !sidebar) return;

  let backdrop = document.querySelector('.drawer-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.className = 'drawer-backdrop';
    document.body.appendChild(backdrop);
  }

  const closeDrawer = () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('open');
  };

  hamburger.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = sidebar.classList.toggle('open');
    backdrop.classList.toggle('open', isOpen);
  });

  backdrop.addEventListener('click', closeDrawer);
  sidebar.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      if (window.innerWidth <= 1100) closeDrawer();
    });
  });
};

window.initSearch = function () {
  let modal = document.getElementById('searchModal');
  const pages = [
    { title: 'Overview Dashboard', url: 'index.html', meta: 'Weather, AQI, Map, AI Flood Gauge' },
    { title: 'Digital Twin / Scenario Lab', url: 'twin.html', meta: 'Rainfall, drainage & river surge simulator' },
    { title: 'Alerts & Early Warning', url: 'alerts.html', meta: 'Critical, Warning & Info feed' },
    { title: 'Shelters & Safe Routes', url: 'shelters.html', meta: 'Emergency relief camps & GPS routes' },
    { title: 'Community Incident Reports', url: 'reports.html', meta: 'Submit & view citizen hazard reports' },
    { title: 'Resilience Assessment', url: 'resilience.html', meta: 'Preparedness, drainage & zone scores' },
    { title: 'Resource Optimization', url: 'resources.html', meta: 'Boats, pumps, rations & CSV manifest' },
    { title: 'Historical Analytics', url: 'analytics.html', meta: '2015–2024 monsoon rainfall records' }
  ];

  let cachedShelters = [];

  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'searchModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true" aria-label="Global Search">
        <div class="modal-header">
          <h3 style="margin:0;"><svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg> Search Pages & Shelters</h3>
          <button class="modal-close" type="button" aria-label="Close Search">&times;</button>
        </div>
        <div class="form-group">
          <input type="text" id="platformSearchInput" class="form-control" placeholder="Type a page name, zone, or shelter...">
        </div>
        <div id="searchResults" style="max-height:280px; overflow-y:auto; display:flex; flex-direction:column; gap:6px;"></div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  const input = modal.querySelector('#platformSearchInput');
  const resultsDiv = modal.querySelector('#searchResults');
  const closeBtn = modal.querySelector('.modal-close');

  const renderResults = (q = '') => {
    const query = q.toLowerCase().trim();
    const pageHits = pages
      .filter((p) => !query || p.title.toLowerCase().includes(query) || p.meta.toLowerCase().includes(query))
      .map((p) => ({ kind: 'Page', title: p.title, sub: p.meta, url: p.url }));

    const shelterHits = cachedShelters
      .filter((s) => !query || s.name.toLowerCase().includes(query) || String(s.type).toLowerCase().includes(query))
      .slice(0, 6)
      .map((s) => ({
        kind: 'Shelter',
        title: s.name,
        sub: `${s.dist_km} km · Capacity ${s.capacity_pct}%`,
        url: `shelters.html?q=${encodeURIComponent(s.name)}`
      }));

    const combined = [...pageHits, ...shelterHits];
    if (!combined.length) {
      resultsDiv.innerHTML = `<div style="padding:12px; color:var(--muted);">No matching pages or shelters for "${window.escapeHtml(q)}".</div>`;
      return;
    }

    resultsDiv.innerHTML = combined
      .map(
        (item) => `
        <a href="${item.url}" class="search-result" style="display:flex; justify-content:space-between; align-items:center; padding:9px 12px; border-radius:10px;">
          <div>
            <strong style="font-size:13.5px;">${window.escapeHtml(item.title)}</strong>
            <div style="font-size:11.5px; color:var(--muted);">${window.escapeHtml(item.sub)}</div>
          </div>
          <span class="pill" style="font-size:10.5px;">${item.kind}</span>
        </a>
      `
      )
      .join('');
  };

  const openModal = async () => {
    modal.classList.add('open');
    renderResults(input.value);
    setTimeout(() => input.focus(), 60);
    if (!cachedShelters.length && window.API) {
      const res = await window.API.getShelters();
      cachedShelters = res.shelters || [];
      renderResults(input.value);
    }
  };

  const closeModal = () => modal.classList.remove('open');

  closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  input.addEventListener('input', (e) => renderResults(e.target.value));

  document.querySelectorAll('.search-btn').forEach((btn) => {
    btn.addEventListener('click', openModal);
  });

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal.classList.contains('open')) closeModal();
      else openModal();
    } else if (e.key === 'Escape' && modal.classList.contains('open')) {
      closeModal();
    }
  });
};

window.syncAlertBadges = async function () {
  if (!window.API) return;
  try {
    const data = await window.API.getAlerts('all');
    const total = Number((data.counts && data.counts.total) ?? (data.alerts || []).length);
    document.querySelectorAll('#alertBadge, #bellCount').forEach((el) => {
      el.textContent = total;
    });
  } catch (err) {
    // Keep existing count on failure
  }
};

window.initScenarioBanner = function () {
  if (window.location.pathname.endsWith('twin.html')) return;
  const active = window.API && window.API.getActiveScenario ? window.API.getActiveScenario() : null;
  if (!active || !active.simData) return;

  const main = document.querySelector('main.main');
  const topbar = document.querySelector('.topbar');
  if (!main || !topbar) return;

  const k = active.simData.kpis || {};
  const banner = document.createElement('div');
  banner.className = 'scenario-banner visible';
  banner.innerHTML = `
    <div>
      <span class="badge badge--sim">SIMULATED DATA</span>
      <strong style="margin-left:8px;">Scenario Mode Active:</strong>
      <span>${k.high_critical_count ?? 0}/${k.total_zones ?? (active.simData.zones || []).length} High-Risk Zones · Avg Risk ${k.avg_risk ?? 0}% · Pop Exposed ${Number(k.population_at_risk ?? 0).toLocaleString('en-IN')}</span>
      <span style="color:var(--muted); margin-left:6px;">(Live weather &amp; AI predictions remain unchanged)</span>
    </div>
    <div style="display:flex; gap:8px;">
      <a href="twin.html" class="btn outline btn-auto" style="padding:5px 10px; font-size:12px;">Edit in Digital Twin</a>
      <button type="button" id="disableScenarioBtn" class="btn btn-auto" style="padding:5px 10px; font-size:12px;">Exit Scenario Mode</button>
    </div>
  `;
  topbar.insertAdjacentElement('afterend', banner);
  banner.querySelector('#disableScenarioBtn').addEventListener('click', () => {
    window.API.clearActiveScenario();
    window.location.reload();
  });
};

window.initLocationSelector = function () {
  if (!window.API || !window.API.getLocation) return;
  const topbar = document.querySelector('.topbar');
  const searchBtn = topbar ? topbar.querySelector('.search-btn') : null;
  if (!topbar) return;

  const loc = window.API.getLocation();
  const locBtn = document.createElement('button');
  locBtn.type = 'button';
  locBtn.id = 'globalLocationBtn';
  locBtn.className = 'search-btn';
  locBtn.title = 'Switch Indian city, village, PIN code or GPS location';
  locBtn.innerHTML = `<span id="globalLocLabel"><svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg> ${window.escapeHtml(loc.name)}</span><span style="font-size:11px; color:var(--accent);">${loc.mode === 'gps' ? 'GPS' : 'Change'}</span>`;

  if (searchBtn) {
    topbar.insertBefore(locBtn, searchBtn);
  } else {
    topbar.appendChild(locBtn);
  }

  let locModal = document.getElementById('locationModal');
  if (!locModal) {
    locModal = document.createElement('div');
    locModal.id = 'locationModal';
    locModal.className = 'modal-overlay';
    locModal.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true" aria-label="Select Location">
        <div class="modal-header">
          <h3 style="margin:0;"><svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg> Select Location (Any City / Live GPS)</h3>
          <button class="modal-close" type="button" aria-label="Close">&times;</button>
        </div>
        <div style="display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
          <button type="button" id="useGpsBtn" class="btn btn-auto" style="margin-top:0; flex:1;"><svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h16v12H4z"/><path d="m8 8 8-4M7 12h.01M11 12h.01M15 12h.01M7 16h10"/></svg> Use My Current Location</button>
          <button type="button" id="resetChennaiBtn" class="btn outline btn-auto" style="margin-top:0;">Chennai (Default)</button>
        </div>
        <div id="gpsStatusMsg" style="font-size:12px; color:var(--muted); margin-bottom:10px; display:none;"></div>
        <div class="form-group">
          <input type="text" id="locSearchInput" class="form-control" placeholder="Search any city, town, village, address, or PIN code...">
        </div>
        <div id="locResultsList" style="max-height:240px; overflow-y:auto; display:flex; flex-direction:column; gap:6px;"></div>
      </div>
    `;
    document.body.appendChild(locModal);
  }

  const closeLocModal = () => locModal.classList.remove('open');
  locModal.querySelector('.modal-close').addEventListener('click', closeLocModal);
  locModal.addEventListener('click', (e) => {
    if (e.target === locModal) closeLocModal();
  });

  const input = locModal.querySelector('#locSearchInput');
  const resultsDiv = locModal.querySelector('#locResultsList');
  const gpsMsg = locModal.querySelector('#gpsStatusMsg');

  const renderLocResults = (items) => {
    if (!items || !items.length) {
      resultsDiv.innerHTML = '<div style="padding:10px; color:var(--muted);">No matching locations found. Try another city, town, or PIN code.</div>';
      return;
    }
    resultsDiv.innerHTML = items.map((item, idx) => `
      <button type="button" class="shelter-card" data-clickable data-idx="${idx}" style="text-align:left; width:100%; margin:0; padding:10px 12px;">
        <strong style="font-size:13.5px;">${window.escapeHtml(item.name)}</strong>
        <div style="font-size:11.5px; color:var(--muted);">${window.escapeHtml(item.admin || 'India')} · ${Number(item.lat).toFixed(3)}, ${Number(item.lon).toFixed(3)}</div>
      </button>
    `).join('');

    resultsDiv.querySelectorAll('button[data-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = items[parseInt(btn.dataset.idx, 10)];
        window.API.setLocation({ ...picked, mode: 'search' });
        closeLocModal();
      });
    });
  };

  locBtn.addEventListener('click', async () => {
    locModal.classList.add('open');
    setTimeout(() => input.focus(), 60);
    const initial = await window.API.geocode(input.value || '');
    renderLocResults(initial.results || []);
  });

  input.addEventListener('input', window.debounce(async (e) => {
    const res = await window.API.geocode(e.target.value);
    renderLocResults(res.results || []);
  }, 280));

  locModal.querySelector('#resetChennaiBtn').addEventListener('click', () => {
    window.API.setLocation(window.API.DEFAULT_LOCATION);
    closeLocModal();
  });

  locModal.querySelector('#useGpsBtn').addEventListener('click', () => {
    gpsMsg.style.display = 'block';
    if (!navigator.geolocation) {
      gpsMsg.style.color = 'var(--high)';
      gpsMsg.textContent = 'Geolocation is not supported by your browser.';
      return;
    }
    gpsMsg.style.color = 'var(--accent)';
    gpsMsg.textContent = 'Requesting GPS permission...';
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        gpsMsg.textContent = 'Reverse geocoding coordinates...';
        const rev = await window.API.reverseGeocode(pos.coords.latitude, pos.coords.longitude);
        window.API.setLocation({ ...rev, mode: 'gps' });
        gpsMsg.style.display = 'none';
        closeLocModal();
      },
      (err) => {
        gpsMsg.style.color = 'var(--high)';
        gpsMsg.textContent = err.code === 1
          ? 'GPS permission denied. Please search for your city or PIN code below.'
          : 'Unable to determine GPS position. Please search manually.';
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });

  window.addEventListener('locationChanged', (e) => {
    const next = e.detail;
    const label = document.getElementById('globalLocLabel');
    if (label) label.lastChild.textContent = ` ${next.name}`;
  });
};

window.initSidebarSections = function () {
  const nav = document.querySelector('.sidebar .nav');
  if (!nav) return;
  let currentSection = null;

  Array.from(nav.children).forEach((child) => {
    if (child.classList.contains('nav-group')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'nav-group';
      button.textContent = child.textContent.trim();
      button.setAttribute('aria-expanded', 'true');
      currentSection = document.createElement('div');
      currentSection.className = 'nav-section';
      child.replaceWith(button);
      button.insertAdjacentElement('afterend', currentSection);
      button.addEventListener('click', () => {
        const collapsed = currentSection.classList.toggle('collapsed');
        button.classList.toggle('collapsed', collapsed);
        button.setAttribute('aria-expanded', String(!collapsed));
      });
    } else if (child.tagName === 'A' && currentSection) {
      currentSection.appendChild(child);
    }
  });

  const active = nav.querySelector('a.active');
  if (active) {
    const section = active.closest('.nav-section');
    if (section) section.classList.remove('collapsed');
    section?.previousElementSibling?.setAttribute('aria-expanded', 'true');
  }
};

window.initShell = function () {
  window.setDataStatus(navigator.onLine ? 'online' : 'offline');
  window.addEventListener('online', () => window.setDataStatus('online'));
  window.addEventListener('offline', () => window.setDataStatus('offline'));
  window.updateLastUpdated(null);
  document.querySelectorAll('.bell').forEach((bell) => bell.setAttribute('aria-label', 'View alerts'));
  try {
    if (!localStorage.getItem('cs_emergency_numbers')) {
      localStorage.setItem('cs_emergency_numbers', JSON.stringify(['112']));
    }
  } catch (e) {}
  window.initMobileMenu();
  window.initSidebarSections();
  window.initLocationSelector();
  window.updateCityLabels();
  window.addEventListener('locationChanged', (e) => window.updateCityLabels(e.detail));
  window.initSearch();
  window.syncAlertBadges();
  window.initScenarioBanner();
  if (window.API && window.API.getStatus) {
    window.API.getStatus().then((result) => {
      window.setDataStatus(navigator.onLine ? 'online' : 'offline');
      if (result.last_updated) window.updateLastUpdated(result.last_updated);
    }).catch(() => window.setDataStatus('offline'));
  }
};
