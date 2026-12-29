// Centralized multi-source geolocation service.
//
// Design per product requirement: DO NOT silently fall back to a single
// "best" source. Instead, attempt EVERY method in parallel and return the
// full list of results so the UI can display all of them. Methods that are
// not reachable from a browser are still returned, flagged as `unsupported`,
// so the admin sees the complete picture for every click.
//
// Browser-reachable methods: gps (Geolocation API), ip (IP geolocation),
// cached (last-known in localStorage), manual (user-entered).
// Native-only methods (wifi, cellular, ble, wifi_rtt, uwb, os_native) are
// listed as unsupported because no web API exposes them.

const LAST_KNOWN_KEY = 'last_known_location';

// ---- Canonical method catalogue -------------------------------------------
// Only methods a browser can actually use are listed/captured.
// Native-only methods (Wi-Fi/Cellular/BLE/Wi-Fi RTT/UWB/OS) are intentionally
// excluded because no web API exposes them on any device, mobile included.
export const METHOD_CATALOG = [
  { method: 'gps', label: 'GPS / GNSS', webSupported: true },
  { method: 'ip', label: 'IP-based', webSupported: true },
  { method: 'google_geo', label: 'Google Geolocation', webSupported: true, needsKey: true },
  { method: 'cached', label: 'Last known (cache)', webSupported: true },
];

const DEVICE_ID_KEY = 'device_id';

// ---- Stable per-device identifier (browser substitute for a MAC address) ---
// A MAC address is NOT exposed to web pages. The closest stable signal is a
// random UUID persisted on the device: it stays the same for this browser
// across every click, even when the location changes. Cleared only if the
// user wipes site data / uses a different browser or private mode.
export function getDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = (crypto.randomUUID && crypto.randomUUID()) ||
        ('dev_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

// ---- Device fingerprint (stable-ish, works even in private mode) -----------
// Hash of hardware/browser traits that stay constant while location changes.
// Not unique like a MAC, but groups the same device together as a fallback.
export function getFingerprint() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* noop */ }
  const traits = [
    navigator.userAgent, navigator.platform, (navigator.languages || []).join(','),
    tz, window.screen?.width, window.screen?.height, window.screen?.colorDepth,
    navigator.hardwareConcurrency, navigator.deviceMemory, navigator.maxTouchPoints,
    window.devicePixelRatio,
  ].join('|');
  // djb2 string hash -> hex
  let h = 5381;
  for (let i = 0; i < traits.length; i++) h = ((h << 5) + h + traits.charCodeAt(i)) >>> 0;
  return 'fp_' + h.toString(16);
}

// ---- Device / capability detection ----------------------------------------
export function detectDevice() {
  const ua = navigator.userAgent || '';

  let device_type = 'Desktop';
  if (/tablet|ipad/i.test(ua)) device_type = 'Tablet';
  else if (/mobile|iphone|android/i.test(ua)) device_type = 'Mobile';

  let browser = 'Unknown';
  if (/edg/i.test(ua)) browser = 'Edge';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';

  let os = 'Unknown OS';
  if (/windows/i.test(ua)) os = 'Windows';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/macintosh|mac os x/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  return {
    device_type,
    browser,
    operating_system: os,
    user_agent: ua,
    capabilities: {
      geolocation: 'geolocation' in navigator,
      permissions: 'permissions' in navigator,
      network_info: 'connection' in navigator,
      touch: (navigator.maxTouchPoints || 0) > 0,
    },
  };
}

// ---- Network Information API -----------------------------------------------
export function getNetworkInfo() {
  const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!c) return null;
  return {
    effective_type: c.effectiveType || null,
    downlink: typeof c.downlink === 'number' ? c.downlink : null,
    rtt: typeof c.rtt === 'number' ? c.rtt : null,
    save_data: !!c.saveData,
    type: c.type || null,
  };
}

// ---- GPU / graphics chip via WebGL ----------------------------------------
export function getWebGLInfo() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return null;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    };
  } catch {
    return null;
  }
}

// ---- Battery status (where supported) --------------------------------------
export async function getBatteryInfo() {
  try {
    if (!navigator.getBattery) return null;
    const b = await navigator.getBattery();
    return {
      level: typeof b.level === 'number' ? Math.round(b.level * 100) : null,
      charging: !!b.charging,
    };
  } catch {
    return null;
  }
}

// ---- Rich client metadata (browser APIs) ----------------------------------
export function getClientMeta() {
  const device = detectDevice();
  let tz = null;
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* noop */ }

  return {
    ...device,
    device_id: getDeviceId(),
    fingerprint: getFingerprint(),
    referrer: document.referrer || null,
    page_url: window.location.href,
    languages: navigator.languages || [navigator.language].filter(Boolean),
    language: navigator.language || null,
    timezone: tz,
    platform: navigator.platform || null,
    hardware_concurrency: navigator.hardwareConcurrency || null,
    device_memory: navigator.deviceMemory || null,
    max_touch_points: navigator.maxTouchPoints || 0,
    screen: {
      width: window.screen?.width ?? null,
      height: window.screen?.height ?? null,
      avail_width: window.screen?.availWidth ?? null,
      avail_height: window.screen?.availHeight ?? null,
      color_depth: window.screen?.colorDepth ?? null,
      pixel_ratio: window.devicePixelRatio ?? null,
    },
    viewport: { width: window.innerWidth, height: window.innerHeight },
    network: getNetworkInfo(),
    gpu: getWebGLInfo(),
  };
}

// ---- Permission status (non-blocking) -------------------------------------
export async function getGeolocationPermission() {
  try {
    if (!('permissions' in navigator)) return 'unknown';
    const status = await navigator.permissions.query({ name: 'geolocation' });
    return status.state; // 'granted' | 'prompt' | 'denied'
  } catch {
    return 'unknown';
  }
}

// ---- GPS via Browser Geolocation API --------------------------------------
export function getGpsLocation({ timeout = 15000, enableHighAccuracy = true, maximumAge = 0 } = {}) {
  return new Promise((resolve) => {
    const base = { method: 'gps', label: 'GPS / GNSS', source: 'device' };
    if (!('geolocation' in navigator)) {
      resolve({ ...base, status: 'unsupported', error: 'Geolocation API not available' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = pos.coords;
        resolve({
          ...base,
          status: 'captured',
          latitude: c.latitude,
          longitude: c.longitude,
          accuracy: c.accuracy ?? null,
          altitude: c.altitude ?? null,
          altitude_accuracy: c.altitudeAccuracy ?? null,
          speed: c.speed ?? null,
          heading: c.heading ?? null,
          precision: 'precise',
          timestamp: new Date(pos.timestamp).toISOString(),
        });
      },
      (err) => {
        const status = err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable';
        resolve({ ...base, status, error: err.message, code: err.code });
      },
      { timeout, enableHighAccuracy, maximumAge }
    );
  });
}

// ---- IP-based geolocation (provider + fallback within the method) ----------
export async function getIpLocation() {
  const base = { method: 'ip', label: 'IP-based', source: 'network', precision: 'approximate' };
  try {
    const res = await fetch('https://ipapi.co/json/');
    if (res.ok) {
      const d = await res.json();
      return {
        ...base, status: 'captured',
        latitude: parseFloat(d.latitude), longitude: parseFloat(d.longitude),
        accuracy: null, ip: d.ip, city: d.city, region: d.region,
        country: d.country_name, country_code: d.country_code,
        postal: d.postal, timezone: d.timezone, org: d.org,
        timestamp: new Date().toISOString(),
      };
    }
  } catch { /* try fallback provider */ }
  try {
    const res2 = await fetch('https://freeipapi.com/api/json');
    if (res2.ok) {
      const d = await res2.json();
      return {
        ...base, status: 'captured',
        latitude: parseFloat(d.latitude), longitude: parseFloat(d.longitude),
        accuracy: null, ip: d.ipAddress, city: d.cityName, region: d.regionName,
        country: d.countryName, country_code: d.countryCode,
        postal: d.zipCode, timezone: d.timeZone, org: null,
        timestamp: new Date().toISOString(),
      };
    }
  } catch { /* noop */ }
  return { ...base, status: 'unavailable', error: 'All IP providers failed' };
}

// ---- Google Geolocation API (optional, needs VITE_GOOGLE_API_KEY) ----------
// NOTE: a browser cannot scan Wi-Fi BSSIDs, so this effectively runs in
// considerIp mode (≈ IP accuracy). Full Wi-Fi/cell precision needs a native app.
export async function getGoogleGeolocation() {
  const base = { method: 'google_geo', label: 'Google Geolocation (IP/Wi-Fi)', source: 'network', precision: 'approximate' };
  const apiKey = import.meta.env.VITE_GOOGLE_API_KEY;
  if (!apiKey) return { ...base, status: 'not_configured', error: 'VITE_GOOGLE_API_KEY not set' };
  try {
    const res = await fetch(`https://www.googleapis.com/geolocation/v1/geolocate?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ considerIp: true }),
    });
    const d = await res.json();
    if (!res.ok || !d.location) {
      return { ...base, status: 'unavailable', error: d.error?.message || `HTTP ${res.status}` };
    }
    return {
      ...base, status: 'captured',
      latitude: d.location.lat, longitude: d.location.lng,
      accuracy: d.accuracy ?? null, timestamp: new Date().toISOString(),
    };
  } catch (e) {
    return { ...base, status: 'unavailable', error: e.message };
  }
}

// ---- Last known location (localStorage cache) -----------------------------
export function getCachedLocation() {
  const base = { method: 'cached', label: 'Last known (cache)', source: 'cache', precision: 'cached' };
  try {
    const raw = localStorage.getItem(LAST_KNOWN_KEY);
    if (!raw) return { ...base, status: 'unavailable', error: 'No cached location' };
    const d = JSON.parse(raw);
    return { ...base, status: 'captured', ...d };
  } catch {
    return { ...base, status: 'unavailable', error: 'Cache read failed' };
  }
}

export function saveCachedLocation(loc) {
  try {
    if (loc && typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
      localStorage.setItem(LAST_KNOWN_KEY, JSON.stringify({
        latitude: loc.latitude, longitude: loc.longitude,
        accuracy: loc.accuracy ?? null, saved_at: new Date().toISOString(),
      }));
    }
  } catch { /* noop */ }
}

// ---- Optional reverse geocoding (gated by env flag to avoid cost) ----------
// Provider via VITE_REVERSE_GEOCODE_PROVIDER: 'bigdatacloud' (free, default),
// 'google' (needs VITE_GOOGLE_API_KEY), or 'nominatim' (free, OSM).
export async function reverseGeocode(lat, lng) {
  if (import.meta.env.VITE_ENABLE_REVERSE_GEOCODE !== 'true') return null;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  const provider = import.meta.env.VITE_REVERSE_GEOCODE_PROVIDER || 'bigdatacloud';
  try {
    if (provider === 'google') {
      const key = import.meta.env.VITE_GOOGLE_API_KEY;
      if (!key) return null;
      const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${key}`);
      const d = await res.json();
      const r = d.results?.[0];
      if (!r) return null;
      const get = (t) => r.address_components.find((c) => c.types.includes(t))?.long_name || null;
      return {
        provider, address: r.formatted_address || null,
        city: get('locality') || get('postal_town'), state: get('administrative_area_level_1'),
        country: get('country'), postal: get('postal_code'),
      };
    }
    if (provider === 'nominatim') {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
        { headers: { 'Accept': 'application/json' } });
      if (!res.ok) return null;
      const d = await res.json();
      const a = d.address || {};
      return {
        provider, address: d.display_name || null,
        city: a.city || a.town || a.village || null, state: a.state || null,
        country: a.country || null, postal: a.postcode || null,
      };
    }
    // Default: BigDataCloud — free, no key, CORS-friendly.
    const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`);
    if (!res.ok) return null;
    const d = await res.json();
    return {
      provider, address: [d.locality, d.city, d.principalSubdivision, d.countryName].filter(Boolean).join(', ') || null,
      city: d.city || d.locality || null, state: d.principalSubdivision || null,
      country: d.countryName || null, postal: d.postcode || null,
    };
  } catch {
    return null;
  }
}

// ---- Distance between two coordinates (Haversine, metres) ------------------
export function haversineMeters(aLat, aLng, bLat, bLng) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ---- Compare all sources -> one best location + ± difference ---------------
// Picks the most accurate source as the "perfect" point, also computes an
// accuracy-weighted consensus, how far apart the sources are (spread), and
// each source's deviation (± difference) from the best point.
const DEFAULT_ACCURACY_M = { gps: 25, manual: 10, cached: 120, google_geo: 1200, ip: 5000 };

export function computeBestLocation(sources) {
  const pts = (sources || [])
    .filter((s) => s.status === 'captured' && typeof s.latitude === 'number' && typeof s.longitude === 'number')
    .map((s) => ({
      method: s.method, label: s.label, lat: s.latitude, lng: s.longitude,
      accuracy: (typeof s.accuracy === 'number' && s.accuracy > 0) ? s.accuracy : (DEFAULT_ACCURACY_M[s.method] ?? 3000),
    }));
  if (!pts.length) return null;

  // Accuracy-weighted consensus (inverse-variance weighting).
  let wLat = 0, wLng = 0, wSum = 0;
  pts.forEach((p) => { const w = 1 / (p.accuracy * p.accuracy); wLat += p.lat * w; wLng += p.lng * w; wSum += w; });
  const weighted = { lat: wLat / wSum, lng: wLng / wSum };

  // "Perfect" point = the single most accurate captured source.
  const primary = pts.reduce((best, p) => (p.accuracy < best.accuracy ? p : best));

  // Each source's ± difference from the best point.
  const deviations = pts.map((p) => ({
    method: p.method, label: p.label,
    distance_m: Math.round(haversineMeters(primary.lat, primary.lng, p.lat, p.lng)),
    accuracy_m: Math.round(p.accuracy),
  }));

  // Overall spread = largest distance between any two sources.
  let spread = 0;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = haversineMeters(pts[i].lat, pts[i].lng, pts[j].lat, pts[j].lng);
      if (d > spread) spread = d;
    }
  }

  return {
    latitude: primary.lat,
    longitude: primary.lng,
    source: primary.method,
    accuracy_m: Math.round(primary.accuracy),
    weighted_latitude: weighted.lat,
    weighted_longitude: weighted.lng,
    agreement_spread_m: Math.round(spread),
    sources_used: pts.length,
    deviations,
  };
}

// ---- Validation / basic spoof heuristics ----------------------------------
export function validateCoordinates(lat, lng) {
  return typeof lat === 'number' && typeof lng === 'number' &&
    !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

// ---- Orchestrator: capture ALL methods, no silent fallback ----------------
// Returns every method's result (captured / denied / unavailable / unsupported),
// plus client metadata. The UI lists all of them.
export async function captureAllLocations({ gpsTimeout = 15000, manual = null } = {}) {
  const permission = await getGeolocationPermission();

  // Run every reachable method in parallel (no silent fallback).
  const [gps, ip, google_geo] = await Promise.all([
    getGpsLocation({ timeout: gpsTimeout }),
    getIpLocation(),
    getGoogleGeolocation(),
  ]);

  // Cache a precise fix for future "last known" use.
  if (gps.status === 'captured') saveCachedLocation(gps);
  const cached = getCachedLocation();

  // Optional reverse geocoding on the most precise coordinate available.
  let address = null;
  const precise = gps.status === 'captured' ? gps
    : (google_geo.status === 'captured' ? google_geo
      : (ip.status === 'captured' ? ip : null));
  if (precise) address = await reverseGeocode(precise.latitude, precise.longitude);

  // Ordered list of only the browser-capable methods.
  const resultsByMethod = { gps, ip, google_geo, cached };
  const sources = METHOD_CATALOG.map((entry) => resultsByMethod[entry.method]);

  // Optional manual override, only when explicitly provided.
  if (manual && validateCoordinates(manual.latitude, manual.longitude)) {
    sources.push({
      method: 'manual', label: 'Manual selection', source: 'user',
      precision: 'manual', status: 'captured',
      latitude: manual.latitude, longitude: manual.longitude,
      accuracy: manual.accuracy ?? null, timestamp: new Date().toISOString(),
    });
  }

  const client = getClientMeta();
  client.battery = await getBatteryInfo();

  return {
    permission,
    captured_at: new Date().toISOString(),
    client,
    address,
    best: computeBestLocation(sources),
    sources,
  };
}
