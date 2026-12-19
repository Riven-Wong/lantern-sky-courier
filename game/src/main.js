// Lantern Sky Courier — a dusk courier flight over an archipelago.
// Chase view, pseudo-3D terrain projection on a 2D canvas, twelve
// glowing rings to thread, then a runway landing before dark.
// Keyboard and mouse, fully offline, no assets: every pixel is drawn
// here and every sound is synthesised in audio.js.

// Loaded after world.js and audio.js as classic scripts, so the game
// also opens straight from disk with no server and no build step.

const W = 1280, H = 720, CX = W / 2, CY = H / 2 - 30;
const FOCAL = 640;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 20261219);
const rand = rng(SEED);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const deg = (r) => ((r * 180 / Math.PI) % 360 + 360) % 360;

// ---------------------------------------------------------------- state
const G = {
  screen: 'title', // title | play | done | crashed
  paused: false,
  help: false,
  frozen: false, // screenshot staging
  time: 0,
  timeLeft: 150,
  score: 0,
  combo: 0,
  hull: 3,
  ringsDone: 0,
  landed: false,
  landBonus: 0,
  message: '',
  messageT: 0,
  popup: null, // {text, t}
  invuln: 0,
  stallBeepT: 0,
  shake: 0,
  particles: [],
  // plane
  x: 0, y: 92, z: -160,
  heading: 0, pitch: 0, bank: 0,
  speed: 92, // knots, shown on the HUD
  throttle: 0.62,
  vspeed: 0,
};

function resetFlight() {
  Object.assign(G, {
    screen: 'play', paused: false, help: false, time: 0, timeLeft: 150,
    score: 0, combo: 0, hull: 3, ringsDone: 0, landed: false,
    landBonus: 0, message: '', messageT: 0, popup: null, invuln: 0,
    shake: 0, particles: [],
    x: 0, y: 92, z: -160, heading: 0, pitch: 0, bank: 0,
    speed: 92, throttle: 0.62, vspeed: 0,
  });
  say('Flight started. Thread the glowing rings, then land on the runway.');
}

function say(text) { if (statusEl) statusEl.textContent = text; }
function flash(text, secs = 3) { G.message = text; G.messageT = secs; }

// ---------------------------------------------------------------- input
const keys = new Set();
let mouseSteer = null; // {bank, pitch} while the mouse is steering
let mouseSeen = false;

addEventListener('keydown', (e) => {
  ensureAudio();
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  if (k === 'm') { flash(toggleMute() ? 'Sound off' : 'Sound on', 1.5); return; }
  if (k === '?') { G.help = !G.help; return; }
  if (G.screen === 'title' && (k === 'enter' || k === ' ')) { clickSound(); resetFlight(); return; }
  if ((G.screen === 'done' || G.screen === 'crashed') && (k === 'r' || k === 'enter')) { resetFlight(); return; }
  if (G.screen === 'play') {
    if (k === 'p' || k === 'escape') G.paused = !G.paused;
    if (k === 'r') resetFlight();
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) / r.width * W;
  const my = (e.clientY - r.top) / r.height * H;
  mouseSeen = true;
  mouseSteer = {
    bank: clamp((mx - CX) / 420, -1, 1) * 0.85,
    pitch: clamp((CY + 60 - my) / 380, -1, 1) * 0.42,
  };
});
canvas.addEventListener('mouseleave', () => { mouseSteer = null; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  ensureAudio();
  G.throttle = clamp(G.throttle - Math.sign(e.deltaY) * 0.06, 0, 1);
}, { passive: false });
canvas.addEventListener('pointerdown', () => {
  ensureAudio();
  if (G.screen === 'title') { clickSound(); resetFlight(); }
  else if (G.screen === 'done' || G.screen === 'crashed') resetFlight();
});

// ---------------------------------------------------------------- physics
function step(dt) {
  if (G.screen !== 'play' || G.paused || G.frozen) return;
  G.time += dt;
  G.timeLeft -= dt;
  G.messageT = Math.max(0, G.messageT - dt);
  G.invuln = Math.max(0, G.invuln - dt);
  G.shake = Math.max(0, G.shake - dt * 2.2);
  if (G.popup) { G.popup.t += dt; if (G.popup.t > 1.6) G.popup = null; }

  // Controls: arrows / WASD, mouse steer as an alternative.
  let bankTarget = 0, pitchTarget = 0, keySteer = false;
  if (keys.has('arrowleft') || keys.has('a')) { bankTarget = -0.85; keySteer = true; }
  if (keys.has('arrowright') || keys.has('d')) { bankTarget = 0.85; keySteer = true; }
  if (keys.has('arrowup') || keys.has('w')) { pitchTarget = 0.38; keySteer = true; }
  if (keys.has('arrowdown') || keys.has('s')) { pitchTarget = -0.42; keySteer = true; }
  if (!keySteer && mouseSteer && mouseSeen) {
    bankTarget = mouseSteer.bank;
    pitchTarget = mouseSteer.pitch;
  }
  if (keys.has('shift')) G.throttle = clamp(G.throttle + dt * 0.55, 0, 1);
  if (keys.has('control') || keys.has('c')) G.throttle = clamp(G.throttle - dt * 0.55, 0, 1);
  if (keys.has(' ')) G.throttle = clamp(G.throttle + dt * 0.9, 0, 1); // boost

  G.bank = lerp(G.bank, bankTarget, 1 - Math.exp(-dt * 3.2));
  G.pitch = lerp(G.pitch, pitchTarget, 1 - Math.exp(-dt * 2.6));
  G.heading = wrapAngle(G.heading + Math.sin(G.bank) * dt * 0.62 * clamp(G.speed / 95, 0.55, 1.25));

  // Speed: throttle sets a target, climbing bleeds it, diving gains it.
  const targetSpeed = 46 + G.throttle * 104 - Math.sin(G.pitch) * 46;
  G.speed = lerp(G.speed, targetSpeed, 1 - Math.exp(-dt * 0.55));
  G.speed = clamp(G.speed, 34, 168);

  const stalled = G.speed < 58 && G.pitch > 0.12;
  const units = G.speed * 0.62; // world units per second
  G.vspeed = Math.sin(G.pitch) * units * 0.82 - (stalled ? 17 : 0)
    + (G.speed < 52 ? -(52 - G.speed) * 0.35 : 0);
  G.x += Math.sin(G.heading) * units * dt;
  G.z += Math.cos(G.heading) * units * dt;
  G.y += G.vspeed * dt;
  G.y = Math.min(G.y, 340);
  if (stalled) {
    G.stallBeepT -= dt;
    if (G.stallBeepT <= 0) { stallWarning(); G.stallBeepT = 1.1; }
  }
  setEngine(G.throttle, true);

  // Exhaust / lantern trail particles.
  if (rand() < 0.85) {
    G.particles.push({
      x: G.x - Math.sin(G.heading) * 6, y: G.y - 1, z: G.z - Math.cos(G.heading) * 6,
      vx: (rand() - 0.5) * 3, vy: -1 - rand() * 2, vz: (rand() - 0.5) * 3,
      life: 0, max: 0.9 + rand() * 0.7, kind: 'trail',
    });
  }
  updateParticles(dt);

  checkRing();
  checkGround(stalled);
  if (G.timeLeft <= 0 && G.screen === 'play') finishFlight(false);
}

function updateParticles(dt) {
  for (const p of G.particles) {
    p.life += dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.kind === 'burst') { p.vy -= 9 * dt; }
  }
  G.particles = G.particles.filter((p) => p.life < p.max);
}

function burst(x, y, z, n = 42) {
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, s = 9 + rand() * 26;
    G.particles.push({
      x, y, z,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.8 + 5, vz: (rand() - 0.5) * 14,
      life: 0, max: 0.8 + rand() * 0.9, kind: 'burst',
    });
  }
}

function nextRing() { return G.ringsDone < RINGS.length ? RINGS[G.ringsDone] : null; }

function checkRing() {
  const ring = nextRing();
  if (!ring) return;
  const dx = G.x - ring.x, dy = G.y - ring.y, dz = G.z - ring.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist < ring.r * 0.92) {
    const centreBonus = Math.round(500 * (1 - dist / (ring.r * 0.92)));
    G.combo += 1;
    const gained = 1000 + centreBonus + (G.combo - 1) * 150;
    G.score += gained;
    G.ringsDone += 1;
    G.popup = { text: `+${gained}`, t: 0 };
    burst(ring.x, ring.y, ring.z);
    ringChime(G.combo);
    if (G.ringsDone >= RINGS.length) {
      flash('All twelve rings! Line up on the lit runway and land gently.', 5);
      say('All rings threaded. Land on the runway.');
    } else {
      say(`Ring ${G.ringsDone} of ${RINGS.length}. Score ${G.score}.`);
    }
  }
}

function onRunway() {
  return Math.abs(G.x - RUNWAY.x) <= RUNWAY.halfWidth + 6
    && G.z >= RUNWAY.z0 - 10 && G.z <= RUNWAY.z1;
}

function checkGround(stalled) {
  const ground = Math.max(terrainHeight(G.x, G.z), 0);
  if (G.y > ground + 3.2) return;
  // Landing: rings done, on the strip, aligned, slow and gentle.
  if (G.ringsDone >= RINGS.length && onRunway()
      && Math.abs(wrapAngle(G.heading)) < 0.38
      && G.speed <= 108 && G.vspeed > -26) {
    G.y = RUNWAY.height + 3;
    const smoothness = clamp(1 - Math.abs(G.vspeed) / 26, 0, 1);
    G.landBonus = Math.round(600 + smoothness * 900
      + Math.max(0, G.timeLeft) * 12 + G.hull * 250);
    G.score += G.landBonus;
    G.landed = true;
    landingFanfare();
    finishFlight(true);
    return;
  }
  if (G.invuln > 0) { G.y = ground + 3.2; return; }
  // A scrape: lose a hull point, bounce back into the air.
  G.hull -= 1;
  G.combo = 0;
  G.invuln = 2.2;
  G.shake = 1;
  G.y = ground + 16;
  G.pitch = Math.max(G.pitch, 0.18);
  G.speed = Math.max(G.speed * 0.72, 62);
  scrapeThud();
  burst(G.x, ground + 4, G.z, 26);
  if (G.hull <= 0) {
    G.screen = 'crashed';
    setEngine(0, false);
    say('The courier plane is down. Press R to fly again.');
  } else {
    flash(ground <= 0.5 ? 'You skimmed the sea! Hull ' + G.hull + ' left.'
      : 'You scraped the hillside! Hull ' + G.hull + ' left.', 3);
    say(`Scrape. Hull ${G.hull} left.`);
  }
}

function finishFlight(landed) {
  G.screen = 'done';
  G.landed = landed;
  setEngine(0, false);
  say(landed ? `Landed. Final score ${G.score}.` : `Time. Final score ${G.score}.`);
}

function grade() {
  if (!G.landed) return G.ringsDone >= 9 ? 'C' : G.ringsDone >= 6 ? 'D' : '—';
  if (G.score >= 19000) return 'S';
  if (G.score >= 16500) return 'A';
  if (G.score >= 14000) return 'B';
  return 'C';
}

// ---------------------------------------------------------------- camera
function camera() {
  const fx = Math.sin(G.heading), fz = Math.cos(G.heading);
  return {
    x: G.x - fx * 30, y: G.y + 10.5, z: G.z - fz * 30,
    fx, fz, rx: Math.cos(G.heading), rz: -Math.sin(G.heading),
    pitch: G.pitch * 0.55,
  };
}
let CAM = camera();

function project(x, y, z) {
  const dx = x - CAM.x, dz = z - CAM.z, dy = y - CAM.y;
  const cz = dx * CAM.fx + dz * CAM.fz;
  const cxr = dx * CAM.rx + dz * CAM.rz;
  const cp = Math.cos(CAM.pitch), sp = Math.sin(CAM.pitch);
  const y2 = dy * cp - cz * sp;
  const z2 = dy * sp + cz * cp;
  if (z2 < 4) return null;
  return {
    x: CX + cxr / z2 * FOCAL,
    y: CY - y2 / z2 * FOCAL,
    z: z2,
    s: FOCAL / z2,
  };
}

// ---------------------------------------------------------------- drawing
function fogMix(rgb, depth) {
  const t = clamp((depth - 260) / 1500, 0, 0.82);
  const fog = [86, 70, 118];
  return `rgb(${rgb.map((c, i) => Math.round(lerp(c, fog[i], t))).join(',')})`;
}

function drawSky() {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1b2450');
  grad.addColorStop(0.42, '#4a3a72');
  grad.addColorStop(0.62, '#b45a6e');
  grad.addColorStop(0.74, '#e8906a');
  grad.addColorStop(0.8, '#f7c489');
  grad.addColorStop(1, '#2c4a6e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Stars in the upper sky, fixed pattern.
  const sr = rng(99);
  ctx.fillStyle = 'rgba(255,244,214,0.85)';
  for (let i = 0; i < 130; i++) {
    const sx = sr() * W, sy = sr() * H * 0.34, r = sr() * 1.4 + 0.4;
    ctx.globalAlpha = 0.25 + sr() * 0.65;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The setting sun, west-northwest: project its bearing.
  const sunBearing = -0.72; // radians from north
  const rel = wrapAngle(sunBearing - G.heading);
  if (Math.abs(rel) < 1.5) {
    const sx = CX + Math.tan(rel) * FOCAL;
    const sy = CY + 96 - CAM.pitch * FOCAL * 0.8;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 260);
    glow.addColorStop(0, 'rgba(255,214,140,0.95)');
    glow.addColorStop(0.25, 'rgba(255,166,102,0.45)');
    glow.addColorStop(1, 'rgba(255,140,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 270, sy - 270, 540, 540);
    ctx.fillStyle = '#ffe3a3';
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(sx, sy, 27, 0, Math.PI * 2); ctx.fill();
  }

  // A crescent moon opposite the sun.
  const moonRel = wrapAngle(2.25 - G.heading);
  if (Math.abs(moonRel) < 1.4) {
    const mx = CX + Math.tan(moonRel) * FOCAL;
    const my = 92 - CAM.pitch * 200;
    ctx.fillStyle = '#f4ecd8';
    ctx.beginPath(); ctx.arc(mx, my, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#232a58';
    ctx.beginPath(); ctx.arc(mx + 8, my - 4, 14.5, 0, Math.PI * 2); ctx.fill();
  }
}

const DEPTHS = [-50, 0, 45, 90, 140, 200, 275, 365, 475, 610, 775, 975, 1225, 1530, 1900];
const COLS = [];
for (let lx = -1280; lx <= 1280; lx += 80) COLS.push(lx);

function terrainColour(h, slope) {
  let base;
  if (h < 0.5) base = [30, 74, 104];            // sea
  else if (h < 4) base = [196, 164, 112];       // sand
  else if (h < 26) base = [74, 122, 74];        // meadow
  else if (h < 58) base = [52, 96, 66];         // pine forest
  else if (h < 92) base = [96, 88, 96];         // rock
  else base = [214, 208, 220];                  // pale summit
  const shade = clamp(1 - slope * 0.012, 0.62, 1.12);
  return base.map((c) => clamp(Math.round(c * shade), 0, 255));
}

function drawTerrain() {
  // Vertex grid in the heading frame, projected once per frame.
  const rows = DEPTHS.map((lz) => COLS.map((lx) => {
    const wx = G.x + CAM.rx * lx + CAM.fx * lz;
    const wz = G.z + CAM.rz * lx + CAM.fz * lz;
    const h = terrainHeight(wx, wz);
    return { p: project(wx, Math.max(h, 0), wz), h, lz };
  }));
  // Far rows first so nearer ground paints over them.
  for (let r = rows.length - 2; r >= 0; r--) {
    for (let c = 0; c < COLS.length - 1; c++) {
      const a = rows[r][c], b = rows[r][c + 1];
      const d = rows[r + 1][c + 1], e = rows[r + 1][c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const hAvg = (a.h + b.h + d.h + e.h) / 4;
      const slope = (e.h + d.h - a.h - b.h) / 2;
      ctx.fillStyle = fogMix(terrainColour(hAvg, slope), (a.lz + e.lz) / 2);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(d.p.x, d.p.y); ctx.lineTo(e.p.x, e.p.y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1; ctx.stroke();
    }
  }
  // Sun glitter on the water: short bright dashes at set depths.
  ctx.strokeStyle = 'rgba(255,196,130,0.35)';
  ctx.lineWidth = 2;
  const gr = rng(5150);
  for (let i = 0; i < 70; i++) {
    const lz = 90 + gr() * 900;
    const lx = (gr() - 0.5) * 1500 - lz * 0.35;
    const wx = G.x + CAM.rx * lx + CAM.fx * lz;
    const wz = G.z + CAM.rz * lx + CAM.fz * lz;
    if (terrainHeight(wx, wz) > 0.5) continue;
    const p = project(wx, 0, wz);
    if (!p) continue;
    const len = clamp(900 / p.z, 3, 26);
    ctx.globalAlpha = clamp(1.1 - p.z / 900, 0.08, 0.6);
    ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y); ctx.lineTo(p.x + len / 2, p.y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawRunway() {
  const hw = RUNWAY.halfWidth;
  const corners = [
    [RUNWAY.x - hw, RUNWAY.z0], [RUNWAY.x + hw, RUNWAY.z0],
    [RUNWAY.x + hw, RUNWAY.z1], [RUNWAY.x - hw, RUNWAY.z1],
  ].map(([x, z]) => project(x, RUNWAY.height + 0.4, z));
  if (corners.some((p) => !p)) {
    // Partially behind us: draw only if the far end is visible.
    if (!corners[2] || !corners[3]) return;
  }
  if (corners.every(Boolean)) {
    ctx.fillStyle = '#33383f';
    ctx.beginPath();
    corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
    // Centreline dashes.
    ctx.strokeStyle = 'rgba(245,240,220,0.9)';
    for (let z = RUNWAY.z0 + 26; z < RUNWAY.z1 - 20; z += 52) {
      const a = project(RUNWAY.x, RUNWAY.height + 0.6, z);
      const b = project(RUNWAY.x, RUNWAY.height + 0.6, z + 26);
      if (!a || !b) continue;
      ctx.lineWidth = clamp(160 / a.z, 1, 7);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // Threshold bars.
    ctx.fillStyle = 'rgba(245,240,220,0.95)';
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const a = project(RUNWAY.x + i * 6.4 - 1.6, RUNWAY.height + 0.6, RUNWAY.z0 + 8);
      const b = project(RUNWAY.x + i * 6.4 + 1.6, RUNWAY.height + 0.6, RUNWAY.z0 + 34);
      if (!a || !b) continue;
      ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y),
        Math.max(2, Math.abs(b.x - a.x)), Math.max(2, Math.abs(b.y - a.y)));
    }
  }
  // Edge lanterns the whole strip — the strip glows at dusk.
  for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 55) {
    for (const side of [-1, 1]) {
      const p = project(RUNWAY.x + side * (hw + 5), RUNWAY.height + 2.2, z);
      if (!p || p.z > 1600) continue;
      const r = clamp(300 / p.z, 1.2, 6);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
      glow.addColorStop(0, 'rgba(255,214,140,0.95)');
      glow.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawTreesAndHouses() {
  const items = [];
  for (const t of TREES) {
    const dx = t.x - G.x, dz = t.z - G.z;
    const depth = dx * CAM.fx + dz * CAM.fz;
    if (depth > 6 && depth < 1150 && Math.abs(dx) < 1300 && Math.abs(dz) < 1300) {
      items.push({ kind: 'tree', ...t, depth });
    }
  }
  for (const hs of HOUSES) {
    const dx = hs.x - G.x, dz = hs.z - G.z;
    const depth = dx * CAM.fx + dz * CAM.fz;
    if (depth > 6 && depth < 1300) items.push({ kind: 'house', ...hs, depth });
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const it of items) {
    const p = project(it.x, it.h, it.z);
    if (!p) continue;
    if (it.kind === 'tree') {
      const s = clamp(p.s * 9 * it.s, 1.5, 90);
      ctx.fillStyle = fogMix([34, 70, 52], it.depth);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s * 1.9);
      ctx.lineTo(p.x - s * 0.42, p.y);
      ctx.lineTo(p.x + s * 0.42, p.y);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s * 2.5);
      ctx.lineTo(p.x - s * 0.3, p.y - s * 0.9);
      ctx.lineTo(p.x + s * 0.3, p.y - s * 0.9);
      ctx.closePath(); ctx.fill();
      if (it.lantern && it.depth < 700) {
        const r = clamp(220 / it.depth, 1, 4.5);
        ctx.fillStyle = 'rgba(255,205,120,0.95)';
        ctx.beginPath(); ctx.arc(p.x, p.y - s * 1.15, r, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      const s = clamp(p.s * 10 * it.s, 2, 70);
      ctx.fillStyle = fogMix([88, 66, 70], it.depth);
      ctx.fillRect(p.x - s * 0.55, p.y - s * 0.62, s * 1.1, s * 0.62);
      ctx.fillStyle = fogMix([58, 44, 62], it.depth);
      ctx.beginPath();
      ctx.moveTo(p.x - s * 0.68, p.y - s * 0.62);
      ctx.lineTo(p.x, p.y - s * 1.12);
      ctx.lineTo(p.x + s * 0.68, p.y - s * 0.62);
      ctx.closePath(); ctx.fill();
      // Lit windows.
      ctx.fillStyle = `rgba(255,${190 + Math.round(it.warm * 40)},110,0.95)`;
      const wr = Math.max(1, s * 0.09);
      ctx.fillRect(p.x - s * 0.32, p.y - s * 0.42, wr * 1.6, wr * 1.6);
      ctx.fillRect(p.x + s * 0.14, p.y - s * 0.42, wr * 1.6, wr * 1.6);
    }
  }
}

function drawRings() {
  const order = RINGS.map((ring, i) => {
    const dx = ring.x - G.x, dz = ring.z - G.z;
    return { ring, i, depth: dx * CAM.fx + dz * CAM.fz };
  }).filter((o) => o.depth > -30).sort((a, b) => b.depth - a.depth);
  for (const { ring, i, depth } of order) {
    const p = project(ring.x, ring.y, ring.z);
    if (!p) continue;
    const rPx = ring.r * p.s;
    if (rPx < 3 || (i < G.ringsDone && rPx > 240)) continue;
    const isNext = i === G.ringsDone;
    const done = i < G.ringsDone;
    const pulse = isNext ? 1 + Math.sin(G.time * 4.2) * 0.045 : 1;
    // Light pillar under the next ring so it reads from far off.
    if (isNext) {
      const base = project(ring.x, Math.max(terrainHeight(ring.x, ring.z), 0), ring.z);
      if (base) {
        const grad = ctx.createLinearGradient(0, p.y, 0, base.y);
        grad.addColorStop(0, 'rgba(255,205,110,0.34)');
        grad.addColorStop(1, 'rgba(255,205,110,0)');
        ctx.fillStyle = grad;
        const wHalf = Math.max(3, rPx * 0.16);
        ctx.fillRect(p.x - wHalf, p.y, wHalf * 2, base.y - p.y);
      }
    }
    ctx.save();
    ctx.globalAlpha = done ? 0.4 : clamp(1.25 - depth / 1900, 0.35, 1);
    ctx.strokeStyle = done ? '#7fd8a4' : isNext ? '#ffd166' : '#e8a558';
    ctx.lineWidth = clamp(rPx * 0.085, 2, 15);
    ctx.shadowColor = done ? 'rgba(110,230,160,0.8)' : 'rgba(255,190,90,0.9)';
    ctx.shadowBlur = isNext ? 26 : 12;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rPx * pulse, rPx * 0.94 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Lantern beads around the hoop.
    const beads = 14;
    for (let b = 0; b < beads; b++) {
      const a = b / beads * Math.PI * 2 + (isNext ? G.time * 0.7 : 0);
      const bx = p.x + Math.cos(a) * rPx * pulse;
      const by = p.y + Math.sin(a) * rPx * 0.94 * pulse;
      const br = clamp(rPx * 0.055, 1.2, 6);
      ctx.fillStyle = done ? '#b8f2cd' : '#ffe9b8';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    }
    if (isNext && rPx > 26) {
      ctx.fillStyle = 'rgba(255,240,205,0.95)';
      ctx.font = `bold ${clamp(rPx * 0.34, 13, 30)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), p.x, p.y - rPx - 12);
    }
    ctx.restore();
  }
}

function drawClouds() {
  const sorted = CLOUDS.map((c) => {
    const dx = c.x - G.x, dz = c.z - G.z;
    return { c, depth: dx * CAM.fx + dz * CAM.fz };
  }).filter((o) => o.depth > 30 && o.depth < 2400).sort((a, b) => b.depth - a.depth);
  for (const { c } of sorted) {
    const driftX = c.x + ((G.time * c.drift) % 400);
    const p = project(driftX, c.y, c.z);
    if (!p) continue;
    const s = c.s * p.s;
    if (s < 8) continue;
    ctx.fillStyle = 'rgba(250,214,196,0.25)';
    for (const [ox, oy, rr] of [[-0.55, 0.08, 0.5], [0, -0.1, 0.68], [0.55, 0.06, 0.52], [0.22, 0.16, 0.44]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.4, rr * s, rr * s * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,236,214,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - s * 0.09, s * 0.62, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles() {
  for (const p of G.particles) {
    const q = project(p.x, p.y, p.z);
    if (!q) continue;
    const t = p.life / p.max;
    if (p.kind === 'burst') {
      ctx.fillStyle = `rgba(255,${205 - Math.round(t * 60)},110,${0.95 - t * 0.85})`;
      ctx.beginPath();
      ctx.arc(q.x, q.y, clamp(q.s * 1.5, 1, 7) * (1 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255,226,180,${0.4 - t * 0.36})`;
      ctx.beginPath();
      ctx.arc(q.x, q.y, clamp(q.s * (1.2 + t * 2.4), 1, 16), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The courier plane from behind: broad wings, lantern wingtips, a
// mail satchel and a scarf that flutters with the airspeed.
function drawPlane() {
  const px = CX + Math.sin(G.bank) * 26;
  const py = CY + 196 + G.pitch * 120 + Math.sin(G.time * 2.1) * 2.5;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(G.bank * 0.92);
  const invulnBlink = G.invuln > 0 && Math.floor(G.time * 9) % 2 === 0;
  ctx.globalAlpha = invulnBlink ? 0.45 : 1;

  // Wing shadow-side first, then the lit top surface.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 18, -6);
    ctx.lineTo(side * 196, -34);
    ctx.quadraticCurveTo(side * 214, -36, side * 210, -20);
    ctx.lineTo(side * 196, 6);
    ctx.lineTo(side * 22, 22);
    ctx.closePath();
  };
  for (const side of [-1, 1]) {
    wing(side);
    const wg = ctx.createLinearGradient(side * 20, -30, side * 210, 10);
    wg.addColorStop(0, '#8c3b4a');
    wg.addColorStop(0.55, '#b4505c');
    wg.addColorStop(1, '#d97b62');
    ctx.fillStyle = wg; ctx.fill();
    ctx.strokeStyle = 'rgba(70,26,38,0.65)'; ctx.lineWidth = 2; ctx.stroke();
    // Cream wing stripe and roundel.
    ctx.save(); wing(side); ctx.clip();
    ctx.fillStyle = 'rgba(246,231,200,0.92)';
    ctx.fillRect(side > 0 ? 128 : -150, -42, 22, 76);
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(side * 92, -8, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a3049';
    ctx.beginPath(); ctx.arc(side * 92, -8, 10, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Aileron line.
    ctx.strokeStyle = 'rgba(70,26,38,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(side * 66, 14); ctx.lineTo(side * 198, -12); ctx.stroke();
  }

  // Tailplane and fin.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 8, 44);
    ctx.lineTo(side * 74, 30);
    ctx.lineTo(side * 78, 44);
    ctx.lineTo(side * 12, 58);
    ctx.closePath();
    ctx.fillStyle = '#a04755'; ctx.fill();
    ctx.strokeStyle = 'rgba(70,26,38,0.6)'; ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-4, 58);
  ctx.quadraticCurveTo(-6, 6, 2, -38);
  ctx.quadraticCurveTo(10, -44, 13, -30);
  ctx.quadraticCurveTo(12, 18, 10, 58);
  ctx.closePath();
  const finGrad = ctx.createLinearGradient(0, -44, 0, 58);
  finGrad.addColorStop(0, '#e08a5f');
  finGrad.addColorStop(1, '#9c4256');
  ctx.fillStyle = finGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(70,26,38,0.6)'; ctx.stroke();
  // Lantern emblem on the fin.
  ctx.fillStyle = '#ffe9b8';
  ctx.beginPath(); ctx.arc(4, -12, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7a3049'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(4, -12, 6.5, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -21); ctx.lineTo(4, -18); ctx.stroke();

  // Fuselage, seen from behind and slightly above.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, '#7c3347');
  body.addColorStop(0.38, '#c05a5e');
  body.addColorStop(0.62, '#d97b62');
  body.addColorStop(1, '#7c3347');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 8, 31, 62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,26,38,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Spine highlight.
  ctx.strokeStyle = 'rgba(255,214,170,0.55)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, -46); ctx.quadraticCurveTo(3, 0, 0, 52); ctx.stroke();

  // Canopy with the pilot's silhouette.
  const canopy = ctx.createLinearGradient(-16, -52, 16, -14);
  canopy.addColorStop(0, '#ffe0ae');
  canopy.addColorStop(0.5, '#7fb2c9');
  canopy.addColorStop(1, '#33506e');
  ctx.fillStyle = canopy;
  ctx.beginPath(); ctx.ellipse(0, -32, 17, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(40,30,50,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#2c2438';
  ctx.beginPath(); ctx.arc(0, -38, 7.5, 0, Math.PI * 2); ctx.fill(); // head
  ctx.fillStyle = '#e8b34b';
  ctx.beginPath(); ctx.arc(0, -41, 7.5, Math.PI, Math.PI * 2); ctx.fill(); // cap
  // Scarf fluttering behind the canopy.
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, -30);
  const flut = Math.sin(G.time * 11) * 7;
  ctx.quadraticCurveTo(26, -22 + flut, 44, -8 + flut * 1.6);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // Mail satchel strapped behind the seat.
  ctx.fillStyle = '#6e4a2f';
  ctx.beginPath();
  ctx.roundRect(-19, 16, 38, 27, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,24,14,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#8a5f3a';
  ctx.beginPath(); ctx.roundRect(-19, 16, 38, 11, 6); ctx.fill();
  ctx.fillStyle = '#f6e7c8';
  ctx.fillRect(-9, 31, 18, 8);
  ctx.fillStyle = '#7a3049';
  ctx.font = 'bold 7px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('MAIL', 0, 37.5);

  // Wingtip lanterns, lit.
  for (const side of [-1, 1]) {
    const lx = side * 206, ly = -24;
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 44);
    glow.addColorStop(0, side < 0 ? 'rgba(255,120,110,0.85)' : 'rgba(140,255,190,0.8)');
    glow.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lx, ly, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = side < 0 ? '#ff9a8a' : '#a8ffc8';
    ctx.beginPath(); ctx.arc(lx, ly, 5.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- HUD
function panel(x, y, w, h, alpha = 0.52) {
  ctx.fillStyle = `rgba(16,20,44,${alpha})`;
  ctx.strokeStyle = 'rgba(255,205,130,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
}

function gauge(cx, cy, r, frac, label, value, unit, colour) {
  ctx.save();
  ctx.fillStyle = 'rgba(14,18,40,0.78)';
  ctx.strokeStyle = 'rgba(255,205,130,0.75)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,210,0.5)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 13), cy + Math.sin(na) * (r - 13));
  ctx.stroke(); ctx.lineCap = 'butt';
  ctx.fillStyle = '#ffe9b8';
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,233,184,0.9)';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillStyle = '#fff6e0';
  ctx.fillText(value, cx, cy + r * 0.52 + 18);
  ctx.font = '10px Georgia, serif';
  ctx.fillStyle = 'rgba(255,233,184,0.75)';
  ctx.fillText(unit, cx, cy - r * 0.42);
  ctx.restore();
}

function drawHUD() {
  const altFt = Math.round(Math.max(0, G.y - Math.max(terrainHeight(G.x, G.z), 0)) * 14);
  const altMsl = Math.round(G.y * 14);
  const headingDeg = Math.round(deg(G.heading));

  // Compass tape across the top.
  panel(CX - 215, 14, 430, 46, 0.5);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(CX - 215, 14, 430, 46, 12); ctx.clip();
  ctx.textAlign = 'center';
  for (let b = Math.floor((headingDeg - 62) / 5) * 5; b <= headingDeg + 62; b += 5) {
    const bearing = ((b % 360) + 360) % 360;
    const x = CX + (b - headingDeg) * 3.4;
    const major = bearing % 30 === 0;
    ctx.strokeStyle = major ? 'rgba(255,233,184,0.95)' : 'rgba(255,233,184,0.4)';
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, 44); ctx.lineTo(x, major ? 30 : 37); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[bearing] || String(bearing / 10).padStart(2, '0');
      ctx.fillStyle = label.length === 1 ? '#ffd166' : 'rgba(255,240,210,0.9)';
      ctx.font = `bold ${label.length === 1 ? 17 : 13}px Georgia, serif`;
      ctx.fillText(label, x, 27);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(CX - 8, 62); ctx.lineTo(CX + 8, 62); ctx.lineTo(CX, 50);
  ctx.closePath(); ctx.fill();
  ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e0';
  ctx.fillText(`HDG ${String(headingDeg).padStart(3, '0')}°`, CX, 82);

  // Score block, top left.
  panel(16, 14, 238, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,233,184,0.85)';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('SCORE', 32, 38);
  ctx.fillStyle = '#fff6e0';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(G.score.toLocaleString('en-US'), 32, 70);
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  const ringLabel = G.ringsDone >= RINGS.length ? 'RINGS 12/12 — LAND!' : `RINGS ${G.ringsDone}/12`;
  ctx.fillText(ringLabel, 32, 94);
  if (G.combo > 1 && G.ringsDone < RINGS.length) {
    ctx.fillStyle = '#ffb37a';
    ctx.fillText(`COMBO ×${G.combo}`, 150, 94);
  }
  // Ring pips.
  for (let i = 0; i < RINGS.length; i++) {
    ctx.fillStyle = i < G.ringsDone ? '#7fd8a4' : i === G.ringsDone ? '#ffd166' : 'rgba(255,240,210,0.28)';
    ctx.beginPath(); ctx.arc(36 + i * 17, 108, 5, 0, Math.PI * 2); ctx.fill();
  }

  // Clock + hull, top right.
  panel(W - 254, 14, 238, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,233,184,0.85)';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('DAYLIGHT LEFT', W - 32, 38);
  const t = Math.max(0, Math.ceil(G.timeLeft));
  ctx.fillStyle = t <= 20 ? '#ff9a8a' : '#fff6e0';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, W - 32, 70);
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('HULL', W - 150, 94);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < G.hull ? '#ff8a7a' : 'rgba(255,240,210,0.22)';
    const hx = W - 118 + i * 30, hy = 88;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 7);
    ctx.bezierCurveTo(hx - 11, hy - 4, hx - 4, hy - 13, hx, hy - 5);
    ctx.bezierCurveTo(hx + 4, hy - 13, hx + 11, hy - 4, hx, hy + 7);
    ctx.fill();
  }

  // Altitude tape, left edge.
  panel(16, 196, 92, 300, 0.42);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,233,184,0.9)';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('ALT', 62, 220);
  ctx.fillStyle = '#fff6e0';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(altMsl.toLocaleString('en-US'), 62, 246);
  ctx.font = '11px Georgia, serif';
  ctx.fillStyle = 'rgba(255,233,184,0.8)';
  ctx.fillText('ft MSL', 62, 262);
  ctx.fillText(`${altFt.toLocaleString('en-US')} ft AGL`, 62, 280);
  // Tape ticks scrolling with altitude.
  ctx.save();
  ctx.beginPath(); ctx.roundRect(22, 292, 80, 190, 8); ctx.clip();
  for (let a = Math.floor((altMsl - 700) / 100) * 100; a < altMsl + 700; a += 100) {
    if (a < 0) continue;
    const y = 387 - (a - altMsl) * 0.13;
    ctx.strokeStyle = 'rgba(255,233,184,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(48, y); ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,210,0.85)';
    ctx.font = '11px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText(String(a), 52, y + 4);
  }
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(104, 387); ctx.lineTo(92, 379); ctx.lineTo(92, 395);
  ctx.closePath(); ctx.fill();

  // Speed tape, right edge.
  panel(W - 108, 196, 92, 300, 0.42);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,233,184,0.9)';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('SPEED', W - 62, 220);
  ctx.fillStyle = G.speed < 58 ? '#ff9a8a' : '#fff6e0';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText(String(Math.round(G.speed)), W - 62, 248);
  ctx.font = '11px Georgia, serif';
  ctx.fillStyle = 'rgba(255,233,184,0.8)';
  ctx.fillText('knots', W - 62, 264);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(W - 102, 292, 80, 190, 8); ctx.clip();
  for (let s = 20; s <= 180; s += 10) {
    const y = 387 - (s - G.speed) * 2.1;
    if (y < 292 || y > 482) continue;
    ctx.strokeStyle = s < 58 ? 'rgba(255,140,120,0.8)' : 'rgba(255,233,184,0.55)';
    ctx.lineWidth = s % 20 === 0 ? 1.8 : 1.1;
    ctx.beginPath(); ctx.moveTo(W - 94, y); ctx.lineTo(W - 76, y); ctx.stroke();
    if (s % 20 === 0) {
      ctx.fillStyle = 'rgba(255,240,210,0.85)';
      ctx.font = '11px Georgia, serif'; ctx.textAlign = 'left';
      ctx.fillText(String(s), W - 72, y + 4);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(W - 104, 387); ctx.lineTo(W - 92, 379); ctx.lineTo(W - 92, 395);
  ctx.closePath(); ctx.fill();

  // Lit round instruments, bottom left.
  gauge(86, H - 84, 62, altMsl / 4200, 'ALTIMETER', altMsl.toLocaleString('en-US'), 'FEET', '#ffd166');
  gauge(224, H - 84, 62, (G.speed - 30) / 140, 'AIRSPEED', String(Math.round(G.speed)), 'KNOTS', '#8ad8ff');

  // Throttle + vertical speed, bottom right.
  panel(W - 300, H - 150, 284, 134, 0.5);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,233,184,0.9)';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('THROTTLE', W - 278, H - 122);
  ctx.fillStyle = 'rgba(255,240,210,0.18)';
  ctx.beginPath(); ctx.roundRect(W - 278, H - 112, 190, 18, 9); ctx.fill();
  const thGrad = ctx.createLinearGradient(W - 278, 0, W - 88, 0);
  thGrad.addColorStop(0, '#e08a5f'); thGrad.addColorStop(1, '#ffd166');
  ctx.fillStyle = thGrad;
  ctx.beginPath(); ctx.roundRect(W - 278, H - 112, 190 * G.throttle, 18, 9); ctx.fill();
  ctx.fillStyle = '#fff6e0';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(`${Math.round(G.throttle * 100)}%`, W - 78, H - 97);
  const vsi = Math.round(G.vspeed * 95 / 10) * 10;
  ctx.fillStyle = 'rgba(255,233,184,0.9)';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('VERTICAL SPEED', W - 278, H - 66);
  ctx.fillStyle = vsi < -900 ? '#ff9a8a' : '#fff6e0';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(`${vsi >= 0 ? '+' : ''}${vsi.toLocaleString('en-US')} ft/min`, W - 278, H - 40);
  ctx.fillStyle = 'rgba(255,233,184,0.75)';
  ctx.font = '12px Georgia, serif';
  ctx.fillText(isMuted() ? 'M sound off' : 'Shift/Ctrl throttle · ? help', W - 278, H - 20);

  // Centre reticle + next-ring guide.
  ctx.strokeStyle = 'rgba(255,240,210,0.75)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(CX, CY + 30, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(CX - 34, CY + 30); ctx.lineTo(CX - 20, CY + 30);
  ctx.moveTo(CX + 20, CY + 30); ctx.lineTo(CX + 34, CY + 30);
  ctx.moveTo(CX, CY + 2); ctx.lineTo(CX, CY + 12);
  ctx.stroke();
  const target = nextRing() || { x: RUNWAY.x, y: RUNWAY.height + 14, z: RUNWAY.z0 + 120 };
  const tp = project(target.x, target.y, target.z);
  const distM = Math.round(Math.hypot(G.x - target.x, G.z - target.z) * 3.2);
  ctx.textAlign = 'center';
  if (tp && tp.x > 130 && tp.x < W - 130 && tp.y > 90 && tp.y < H - 170) {
    ctx.strokeStyle = 'rgba(255,209,102,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tp.x, tp.y - 26); ctx.lineTo(tp.x - 9, tp.y - 42); ctx.lineTo(tp.x + 9, tp.y - 42);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,210,0.95)';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(`${distM.toLocaleString('en-US')} m`, tp.x, tp.y - 50);
  } else {
    // Off-screen: an edge arrow pointing the way.
    const bearing = Math.atan2(target.x - G.x, target.z - G.z);
    const rel = wrapAngle(bearing - G.heading);
    const ax = CX + Math.sin(rel) * 300;
    const ay = CY + 30 - Math.cos(rel) * 190;
    ctx.save();
    ctx.translate(clamp(ax, 150, W - 150), clamp(ay, 110, H - 190));
    ctx.rotate(rel);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(0, -24); ctx.lineTo(-13, 12); ctx.lineTo(0, 4); ctx.lineTo(13, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,240,210,0.95)';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(`${distM.toLocaleString('en-US')} m`, clamp(ax, 150, W - 150), clamp(ay, 110, H - 190) + 34);
  }

  // Warnings and messages.
  const stalled = G.speed < 58 && G.pitch > 0.12 && G.screen === 'play';
  const lowGround = G.y - Math.max(terrainHeight(G.x, G.z), 0) < 17 && G.screen === 'play'
    && !(G.ringsDone >= RINGS.length && onRunway());
  ctx.textAlign = 'center';
  if (stalled || lowGround) {
    const blink = Math.floor(G.time * 3) % 2 === 0;
    ctx.fillStyle = blink ? 'rgba(190,40,40,0.88)' : 'rgba(140,26,26,0.88)';
    ctx.beginPath(); ctx.roundRect(CX - 130, 104, 260, 40, 10); ctx.fill();
    ctx.fillStyle = '#fff2e0';
    ctx.font = 'bold 21px Georgia, serif';
    ctx.fillText(stalled ? '⚠ STALL — NOSE DOWN' : '⚠ TERRAIN — CLIMB', CX, 131);
  } else if (G.messageT > 0 && G.message) {
    ctx.fillStyle = 'rgba(16,20,44,0.66)';
    const w = Math.min(760, 40 + G.message.length * 10.5);
    ctx.beginPath(); ctx.roundRect(CX - w / 2, 104, w, 42, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,205,130,0.45)'; ctx.stroke();
    ctx.fillStyle = '#fff2dc';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(G.message, CX, 132);
  }
  if (G.popup) {
    const t = G.popup.t;
    ctx.globalAlpha = clamp(1.5 - t, 0, 1);
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold ${34 + Math.round(Math.sin(Math.min(t * 3, 1) * Math.PI) * 8)}px Georgia, serif`;
    ctx.fillText(G.popup.text, CX, CY - 66 - t * 44);
    ctx.globalAlpha = 1;
  }
  if (G.paused) {
    ctx.fillStyle = 'rgba(10,12,32,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff6e0';
    ctx.font = 'bold 46px Georgia, serif';
    ctx.fillText('Paused', CX, CY);
    ctx.font = '19px Georgia, serif';
    ctx.fillText('P or Esc to keep flying', CX, CY + 40);
  }
}

// ---------------------------------------------------------------- overlays
function drawTitle() {
  ctx.fillStyle = 'rgba(12,14,38,0.42)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b8';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('✦  THE DUSK MAIL RUN  ✦', CX, 128);
  ctx.fillStyle = '#fff6e0';
  ctx.shadowColor = 'rgba(255,170,90,0.65)';
  ctx.shadowBlur = 30;
  ctx.font = 'bold 82px Georgia, serif';
  ctx.fillText('Lantern Sky Courier', CX, 212);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 23px Georgia, serif';
  ctx.fillStyle = '#ffd9a8';
  ctx.fillText('Thread twelve lantern rings over the archipelago,', CX, 262);
  ctx.fillText('then bring the mail home before dark.', CX, 294);

  panel(CX - 330, 330, 660, 196, 0.62);
  ctx.fillStyle = '#fff2dc';
  ctx.font = '19px Georgia, serif';
  const lines = [
    '← →  or  A / D   bank and turn        ↑ ↓  or  W / S   climb and dive',
    'Mouse steers too — wheel or Shift / Ctrl for throttle, Space to boost',
    'Centre each ring for bonus points; combos pay more. Mind the hills:',
    'three scrapes and the mail goes swimming. Land slow and straight.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CX, 374 + i * 36));

  const pulse = 0.75 + Math.sin(G.time * 3.4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 27px Georgia, serif';
  ctx.fillText('Press Enter or click to take off', CX, 592);
  ctx.globalAlpha = 1;
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = 'rgba(255,233,184,0.8)';
  ctx.fillText('P pause · R restart · M sound · ? help', CX, 632);
}

function drawEnd() {
  ctx.fillStyle = 'rgba(12,14,38,0.52)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  const crashed = G.screen === 'crashed';
  ctx.fillStyle = '#ffe9b8';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText(crashed ? '✦  THE MAIL GOES SWIMMING  ✦'
    : G.landed ? '✦  MAIL DELIVERED  ✦' : '✦  DARKNESS FALLS  ✦', CX, 140);
  ctx.fillStyle = '#fff6e0';
  ctx.shadowColor = 'rgba(255,170,90,0.6)';
  ctx.shadowBlur = 26;
  ctx.font = 'bold 68px Georgia, serif';
  ctx.fillText(crashed ? 'Down in the Drink' : G.landed ? 'Home Before Dark' : 'Out of Daylight', CX, 214);
  ctx.shadowBlur = 0;

  panel(CX - 300, 252, 600, 252, 0.66);
  ctx.font = '21px Georgia, serif';
  ctx.fillStyle = '#fff2dc';
  const rows = [
    [`Rings threaded`, `${G.ringsDone} / ${RINGS.length}`],
    [`Hull remaining`, `${Math.max(0, G.hull)} / 3`],
    [`Landing bonus`, G.landed ? `+${G.landBonus.toLocaleString('en-US')}` : '—'],
    [`Final score`, G.score.toLocaleString('en-US')],
  ];
  rows.forEach(([label, value], i) => {
    ctx.textAlign = 'left';
    ctx.fillText(label, CX - 240, 306 + i * 46);
    ctx.textAlign = 'right';
    ctx.fillStyle = i === 3 ? '#ffd166' : '#fff2dc';
    ctx.font = i === 3 ? 'bold 27px Georgia, serif' : '21px Georgia, serif';
    ctx.fillText(value, CX + 196, 306 + i * 46);
    ctx.font = '21px Georgia, serif';
    ctx.fillStyle = '#fff2dc';
  });
  // Grade seal.
  ctx.save();
  ctx.translate(CX + 252, 258);
  ctx.rotate(0.16);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, 35, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(grade(), 0, 16);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText('Press R or click to fly the route again', CX, 574);
}

function drawHelp() {
  ctx.fillStyle = 'rgba(10,12,32,0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(CX - 340, 120, 680, 440, 0.85);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e0';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('How to fly the mail', CX, 182);
  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = '#fff2dc';
  const lines = [
    'Bank with ← → or A / D; climb and dive with ↑ ↓ or W / S.',
    'The mouse steers as well; the wheel sets the throttle.',
    'Shift / Ctrl raise and lower power; hold Space to boost.',
    '',
    'Fly through the numbered gold ring, then the next.',
    'Dead-centre passes and unbroken combos score most.',
    'Below 58 knots with the nose up you will stall — dive.',
    'Hills and sea cost one hull each; you have three.',
    '',
    'After ring twelve, land on the lantern-lit runway:',
    'lined up, under 108 knots, sinking gently. Good luck!',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CX, 232 + i * 30));
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText('? to close', CX, 532);
}

// ---------------------------------------------------------------- render
function render() {
  CAM = camera();
  ctx.save();
  if (G.shake > 0) {
    ctx.translate((rand() - 0.5) * G.shake * 14, (rand() - 0.5) * G.shake * 10);
  }
  drawSky();
  drawClouds();
  drawTerrain();
  drawRunway();
  drawTreesAndHouses();
  drawRings();
  drawParticles();
  drawPlane();
  ctx.restore();
  if (G.screen === 'play' || G.screen === 'done' || G.screen === 'crashed') drawHUD();
  if (G.screen === 'title') drawTitle();
  if (G.screen === 'done' || G.screen === 'crashed') drawEnd();
  if (G.help) drawHelp();
}

let lastT = performance.now();
function frame(now) {
  const dt = clamp((now - lastT) / 1000, 0, 0.05);
  lastT = now;
  if (G.screen === 'title') {
    // Slow scenic drift behind the title.
    G.time += dt;
    G.heading = Math.sin(G.time * 0.07) * 0.35;
    G.bank = Math.sin(G.time * 0.07 + 0.4) * 0.16;
    G.y = 104 + Math.sin(G.time * 0.4) * 5;
    G.z = -60 + Math.sin(G.time * 0.05) * 40;
    updateParticles(dt);
    if (rand() < 0.5) {
      G.particles.push({
        x: G.x, y: G.y - 1, z: G.z - 6, vx: 0, vy: -1.5, vz: -4,
        life: 0, max: 1.1, kind: 'trail',
      });
    }
  } else {
    step(dt);
  }
  render();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- staging
function stageShot(name) {
  G.frozen = true;
  if (name === 'title') {
    G.screen = 'title';
    Object.assign(G, { x: 0, y: 104, z: -60, heading: 0.08, bank: 0.1, pitch: 0.02, time: 3.2 });
  } else if (name === 'play') {
    // Banking toward ring 3 over the second island, rings 1-2 done.
    Object.assign(G, {
      screen: 'play', x: -140, y: 118, z: 860, heading: 0.5, bank: 0.38,
      pitch: 0.06, speed: 104, throttle: 0.72, vspeed: 5.2,
      score: 3420, combo: 2, ringsDone: 2, hull: 3, timeLeft: 118, time: 32,
      message: 'Ring 3 ahead — centre it for the bonus', messageT: 3,
    });
    for (let i = 0; i < 16; i++) {
      G.particles.push({
        x: G.x - Math.sin(G.heading) * (8 + i * 4), y: G.y - 1 - i * 0.35,
        z: G.z - Math.cos(G.heading) * (8 + i * 4),
        vx: 0, vy: 0, vz: 0, life: i * 0.05, max: 1.4, kind: 'trail',
      });
    }
  } else if (name === 'ring') {
    // The instant of threading ring 7, burst and popup in frame.
    const ring = RINGS[6];
    Object.assign(G, {
      screen: 'play', x: ring.x - 4, y: ring.y + 2, z: ring.z - 54,
      heading: 0.04, bank: -0.12, pitch: 0.03, speed: 112, throttle: 0.78,
      vspeed: 3.0, score: 9860, combo: 6, ringsDone: 7, hull: 3,
      timeLeft: 74, time: 76, popup: { text: '+1750', t: 0.35 },
      message: '', messageT: 0,
    });
    burst(ring.x, ring.y, ring.z, 64);
    for (const p of G.particles) p.life = 0.22;
    updateParticles(0.16);
  } else if (name === 'runway') {
    // Final approach: all rings done, lantern strip ahead.
    Object.assign(G, {
      screen: 'play', x: 5, y: 60, z: 4052, heading: 0.02, bank: 0.05,
      pitch: -0.09, speed: 84, throttle: 0.34, vspeed: -6.8,
      score: 16840, combo: 12, ringsDone: 12, hull: 3, timeLeft: 41, time: 109,
      message: 'All twelve rings! Line up on the lit runway and land gently.', messageT: 4,
    });
  } else if (name === 'done') {
    Object.assign(G, {
      screen: 'done', x: 0, y: 58, z: 4360, heading: 0, bank: 0, pitch: 0,
      speed: 0, throttle: 0, vspeed: 0, score: 19360, combo: 12,
      ringsDone: 12, hull: 3, timeLeft: 38, time: 112, landed: true,
      landBonus: 2520, message: '', messageT: 0,
    });
  }
  render();
}

// ---------------------------------------------------------------- self-test
function selfTest() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? 'ok' : 'FAIL'} ${name}`);
  resetFlight();
  check('starts airborne heading north', G.y > 50 && Math.abs(G.heading) < 0.01);
  // Thread ring 1 by placing the plane in its centre.
  const r0 = RINGS[0];
  Object.assign(G, { x: r0.x, y: r0.y, z: r0.z });
  checkRing();
  check('ring 1 counts with centre bonus', G.ringsDone === 1 && G.score >= 1450);
  // Runway plateau is flat at its stated height.
  check('runway flat', Math.abs(terrainHeight(0, 4400) - RUNWAY.height) < 0.6);
  check('sea is sea', terrainHeight(1600, 2000) < 0.5);
  check('island rises', terrainHeight(180, 2800) > 60);
  // Landing after all rings.
  G.ringsDone = RINGS.length;
  Object.assign(G, {
    x: 0, y: RUNWAY.height + 2, z: RUNWAY.z0 + 90, heading: 0,
    speed: 82, vspeed: -6, timeLeft: 40, hull: 3, screen: 'play',
  });
  checkGround(false);
  check('gentle aligned landing wins', G.screen === 'done' && G.landed && G.landBonus > 1000);
  // A scrape costs hull but does not end the flight.
  resetFlight();
  Object.assign(G, { x: 180, y: terrainHeight(180, 2800) + 1, z: 2800, invuln: 0 });
  checkGround(false);
  check('scrape costs one hull', G.hull === 2 && G.screen === 'play');
  // Physics step moves the plane and burns daylight.
  resetFlight();
  const z0 = G.z;
  for (let i = 0; i < 60; i++) step(1 / 60);
  check('one second of flight advances', G.z > z0 + 30 && G.timeLeft < 150);
  check('grade S at high score', (G.landed = true, G.score = 19500, grade() === 'S'));
  const pass = results.every((r) => r.startsWith('ok'));
  const el = document.createElement('div');
  el.id = 'selftest-result';
  el.textContent = (pass ? 'PASS' : 'FAIL') + '\n' + results.join('\n');
  document.body.appendChild(el);
  // Leave a clean title scene behind the result.
  G.screen = 'title'; G.frozen = true;
  Object.assign(G, { x: 0, y: 104, z: -60, heading: 0, bank: 0, pitch: 0 });
  render();
}

window.LanternSky = { G, RINGS, RUNWAY, terrainHeight, resetFlight, step, grade };

if (params.get('selftest')) {
  selfTest();
} else if (SHOT) {
  stageShot(SHOT);
} else {
  say('Lantern Sky Courier. Press Enter to take off.');
  requestAnimationFrame(frame);
}
