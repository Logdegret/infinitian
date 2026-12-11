// Google Photorealistic 3D Maps for Geo Dive. Two maps: "look" (where the octopus surfaced) and "globe" (for guessing).
// Both are made once and reused for every round, because Google counts each new map as a paid load.
const Geo3D = (() => {
  let L, look, globe, loading, failed = false, marks = [], mine = null, onPick = null, onFail = null, spin = null;
  const MAX_RANGE = 6000;
  const fail = why => { if (failed) return; failed = true; console.warn('Geo Dive 3D map off:', why); if (onFail) onFail(why) };
  const wait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timed out')), ms))]);

  function load() {
    if (failed || !window.GOOGLE_MAPS_KEY) return Promise.resolve(false);
    return loading || (loading = wait(setup(), 12000).then(() => !failed, e => { fail(e.message || e); return false }));
  }
  async function setup() {
    window.gm_authFailure = () => fail('Google refused the key');
    if (!window.google?.maps?.importLibrary) await new Promise((ok, no) => {
      window.__geoMaps = ok;
      const s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(window.GOOGLE_MAPS_KEY) + '&v=weekly&loading=async&callback=__geoMaps';
      s.onerror = () => no(new Error('could not load Google Maps'));
      document.head.appendChild(s);
    });
    L = await google.maps.importLibrary('maps3d');
    // satellite = no place names, so the view doesn't give the answer away
    look = new L.Map3DElement({ center: { lat: 0, lng: 0, altitude: 0 }, range: 1400, tilt: 65, heading: 0, mode: 'SATELLITE', gestureHandling: 'GREEDY', defaultUIHidden: true });
    globe = new L.Map3DElement({ center: { lat: 20, lng: 0, altitude: 0 }, range: 2.2e7, tilt: 0, heading: 0, mode: 'HYBRID', gestureHandling: 'GREEDY', defaultUIHidden: true });
    look.id = 'look3d'; globe.id = 'globe3d';
    for (const m of [look, globe]) m.addEventListener('gmp-error', () => fail('the 3D map could not start'));
    look.addEventListener('gmp-rangechange', () => { if (look.range > MAX_RANGE * 1.05) look.range = MAX_RANGE });
    look.addEventListener('pointerdown', () => { clearTimeout(spin); try { look.stopCameraAnimation() } catch {} });
    globe.addEventListener('gmp-click', e => {
      if (e.placeId && e.preventDefault) e.preventDefault();      // no Google info card on landmarks
      const p = e.position; if (p && onPick) onPick(p.lat, p.lng);
    });
    document.getElementById('maps3d').append(look, globe);
  }
  const at = (lat, lng) => ({ lat, lng, altitude: 0 });
  function icon(mood, size) {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const i = new Image(); i.src = octoSrc(mood, 0);
    return i.decode().then(() => { g.drawImage(i, 0, 0, size, size); const o = new Image(size, size); o.src = c.toDataURL(); return o.decode().then(() => o) });
  }
  function pin(lat, lng, mood, label, size = 56) {
    const m = new L.Marker3DElement({ position: at(lat, lng), altitudeMode: 'CLAMP_TO_GROUND', ...(label ? { label } : {}) });
    icon(mood, size).then(img => { const t = document.createElement('template'); t.content.append(img); m.append(t); if (!m.dead) globe.append(m) }, () => { if (!m.dead) globe.append(m) });
    return m;
  }
  const drop = m => { if (m) { m.dead = true; m.remove() } };
  return {
    load,
    get on() { return !!globe && !failed },
    set onFail(f) { onFail = f }, set onPick(f) { onPick = f },
    // a new place: park the camera over it and circle slowly until the player takes over
    visit(lat, lng, ground) {
      marks.forEach(drop); marks = []; drop(mine); mine = null; clearTimeout(spin);
      try { look.stopCameraAnimation(); globe.stopCameraAnimation() } catch {}
      const pad = .04, wide = pad / Math.max(.2, Math.cos(lat * Math.PI / 180));
      look.bounds = null;
      const camera = { center: { lat, lng, altitude: ground }, range: 1400, tilt: 65, heading: Math.random() * 360 | 0 };
      Object.assign(look, camera);
      look.bounds = { north: Math.min(89, lat + pad), south: Math.max(-89, lat - pad), east: lng + wide, west: lng - wide };
      spin = setTimeout(() => { try { look.flyCameraAround({ camera, durationMillis: 120000, repeatCount: 5 }) } catch {} }, 2500);
      Object.assign(globe, { center: at(20, 0), range: 2.2e7, tilt: 0, heading: 0 });
    },
    guess(lat, lng) { drop(mine); mine = pin(lat, lng, 'happy') },
    // show the answer, everyone's pins, and fly so they all fit
    reveal(place, pins) {
      drop(mine); mine = null;
      const [, , la, lo] = place, all = [[la, lo], ...pins.map(p => p.at)];
      marks.push(pin(la, lo, 'star', place[0], 72));
      for (const p of pins) {
        marks.push(pin(p.at[0], p.at[1], 'idle', p.name, 48));
        if (p.you) { const line = new L.Polyline3DElement({ path: [at(...p.at), at(la, lo)], strokeColor: '#ffc857', strokeWidth: 6, altitudeMode: 'CLAMP_TO_GROUND', geodesic: true }); globe.append(line); marks.push(line) }
      }
      const r = Math.PI / 180, v = all.reduce((s, [a, b]) => [s[0] + Math.cos(a * r) * Math.cos(b * r), s[1] + Math.cos(a * r) * Math.sin(b * r), s[2] + Math.sin(a * r)], [0, 0, 0]);
      const mid = [Math.atan2(v[2], Math.hypot(v[0], v[1])) / r, Math.atan2(v[1], v[0]) / r];
      const far = Math.max(...all.map(p => km(mid[0], mid[1], p[0], p[1]))) * 1000;
      try { globe.flyCameraTo({ endCamera: { center: at(...mid), range: Math.min(2.4e7, Math.max(3e4, far * 4)), tilt: 0, heading: 0 }, durationMillis: 1800 }) } catch {}
    },
  };
})();
