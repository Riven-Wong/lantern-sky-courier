// The dusk archipelago of Lantern Sky Courier: a height-field of
// islands over a calm sea, a courier route of twelve glowing rings,
// and the home runway on the last island. Everything is a pure
// function of position, so the world is identical on every load.

// Islands: centre, radius, peak height. The route winds north over
// them; the final island (last entry) is flattened for the runway.
const ISLANDS = [
  { x: 0,    z: 120,  r: 330, h: 46 },
  { x: -420, z: 620,  r: 300, h: 78 },
  { x: 380,  z: 980,  r: 340, h: 64 },
  { x: -260, z: 1500, r: 380, h: 102 },
  { x: 520,  z: 1900, r: 300, h: 72 },
  { x: -560, z: 2350, r: 340, h: 92 },
  { x: 180,  z: 2800, r: 400, h: 118 },
  { x: -380, z: 3300, r: 320, h: 80 },
  { x: 460,  z: 3700, r: 360, h: 96 },
  { x: 0,    z: 4450, r: 460, h: 58 }, // home island, runway on top
];

// The home runway: a flat strip running north on the last island.
const RUNWAY = {
  x: 0, z0: 4200, z1: 4640, halfWidth: 26, height: 34,
};

// Twelve courier rings, in route order. y is altitude, r the radius
// of the hoop the plane must thread.
const RINGS = [
  { x: 0,    y: 95,  z: 420,  r: 34 },
  { x: -300, y: 120, z: 780,  r: 32 },
  { x: 240,  y: 105, z: 1150, r: 32 },
  { x: -180, y: 150, z: 1620, r: 30 },
  { x: 420,  y: 125, z: 1980, r: 30 },
  { x: -460, y: 145, z: 2420, r: 28 },
  { x: 120,  y: 170, z: 2880, r: 28 },
  { x: -300, y: 130, z: 3340, r: 27 },
  { x: 380,  y: 150, z: 3650, r: 26 },
  { x: 160,  y: 120, z: 3900, r: 26 },
  { x: 30,   y: 92,  z: 4050, r: 25 },
  { x: 0,    y: 72,  z: 4160, r: 25 }, // final gate, on the runway line
];

function smoothstep(a, b, t) {
  const s = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return s * s * (3 - 2 * s);
}

// Terrain height at a world point. Sea level is 0; the runway plateau
// is blended flat so a landing roll is possible.
function terrainHeight(x, z) {
  let h = -14; // sea floor, well under the surface
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
    if (d < 1.6) {
      const fall = Math.exp(-d * d * 2.1);
      // Gentle ridges so slopes read as land, not cones.
      const ridge = 1 + 0.16 * Math.sin(x * 0.011 + z * 0.007)
                      + 0.11 * Math.sin(z * 0.017 - x * 0.005);
      h = Math.max(h, isl.h * fall * ridge - 6);
    }
  }
  // Runway plateau.
  const rx = Math.abs(x - RUNWAY.x);
  const rz = z < RUNWAY.z0 ? RUNWAY.z0 - z : z > RUNWAY.z1 ? z - RUNWAY.z1 : 0;
  const rd = Math.max(rx - RUNWAY.halfWidth, rz);
  if (rd < 130) {
    const blend = smoothstep(130, 10, rd);
    h = h * (1 - blend) + RUNWAY.height * blend;
  }
  return h;
}

// Deterministic pseudo-random from an integer seed (mulberry32).
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pine trees and lantern posts scattered on the islands, fixed for
// every player. Only points that land on dry ground are kept.
const TREES = (() => {
  const rand = rng(20261219);
  const out = [];
  for (const isl of ISLANDS) {
    for (let i = 0; i < 90; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * isl.r * 0.92;
      const x = isl.x + Math.cos(ang) * rad;
      const z = isl.z + Math.sin(ang) * rad;
      const h = terrainHeight(x, z);
      if (h > 4 && h < isl.h * 0.92) {
        out.push({ x, z, h, s: 0.75 + rand() * 0.9, lantern: rand() < 0.14 });
      }
    }
  }
  return out;
})();

// Drifting cloud banks at courier altitude.
const CLOUDS = (() => {
  const rand = rng(777001);
  const out = [];
  for (let i = 0; i < 46; i++) {
    out.push({
      x: (rand() - 0.5) * 2600,
      y: 150 + rand() * 130,
      z: rand() * 4800 - 200,
      s: 60 + rand() * 130,
      drift: 1.5 + rand() * 2.5,
    });
  }
  return out;
})();

// Village lights: tiny warm windows clustered on two islands.
const VILLAGES = [
  { x: -330, z: 660 }, { x: 300, z: 1020 }, { x: 140, z: 2840 },
];
const HOUSES = (() => {
  const rand = rng(424242);
  const out = [];
  for (const v of VILLAGES) {
    for (let i = 0; i < 26; i++) {
      const x = v.x + (rand() - 0.5) * 260;
      const z = v.z + (rand() - 0.5) * 260;
      const h = terrainHeight(x, z);
      if (h > 3) out.push({ x, z, h, s: 0.8 + rand() * 0.7, warm: rand() });
    }
  }
  return out;
})();
