const DISTRICT = 17;
const FACTIONS = [
  ["castle", 175, 142, 0.60], ["rampart", 166, 165, 0.57],
  ["tower", 171, 191, 0.59], ["stronghold", 182, 140, 0.57],
  ["dungeon", 166, 165, 0.59], ["fortress", 150, 148, 0.56],
];

export function townFactions(spaces) {
  const ordered = [...spaces].sort((a, b) => a.id.localeCompare(b.id));
  return new Map(ordered.map((s, i) => [s.id, FACTIONS[i % FACTIONS.length]]));
}

const SITES = {
  idle:    { dx: -2, dy: 2, art: "well",    w: 0.85, h: 0.95 },
  working: { dx:  5, dy: 1, art: "village", w: 2.65, h: 1.60 },
  mine:    { dx: -5, dy: 1, art: "ore-pit", w: 2.5, h: 1.64 },
  blocked: { dx: -5, dy: 5, art: "camp",    w: 1.80, h: 1.00 },
  done:    { dx:  3, dy: 6, art: "chest",   w: 0.82, h: 0.78 },
};

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function noise(x, y, salt) {
  let n = Math.imul(x + 17, 374761393) + Math.imul(y + 31, 668265263) + salt;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function horizontal(roads, w, x, y, end) {
  for (let i = Math.min(x, end); i < Math.max(x, end); i++) {
    roads[y * w + i] |= 2;
    roads[y * w + i + 1] |= 8;
  }
}

function vertical(roads, w, x, y, end) {
  for (let i = Math.min(y, end); i < Math.max(y, end); i++) {
    roads[i * w + x] |= 4;
    roads[(i + 1) * w + x] |= 1;
  }
}

export const TRAVEL_STEP_MS = 1200;

function visitLandmark(roads, width, patrol, points) {
  const trail = [{ x: points[0][0], y: points[0][1] }];
  for (const [endX, endY] of points.slice(1)) {
    let { x, y } = trail[trail.length - 1];
    if (x === endX) vertical(roads, width, x, y, endY);
    else horizontal(roads, width, x, y, endX);
    while (x !== endX || y !== endY) {
      x += Math.sign(endX - x);
      y += Math.sign(endY - y);
      trail.push({ x, y });
    }
  }
  patrol.push(...trail, trail[trail.length - 1], ...trail.slice(0, -1).reverse());
}

function routeTime(clock, time) {
  if (!clock) return time - 1;
  if (clock.resumed === undefined) return clock.position;
  const nextTick = Math.floor(clock.resumed) + 1;
  const nextTile = Math.floor(clock.position) + 1;
  if (time >= nextTick) return nextTile + time - nextTick;
  const fraction = (time - clock.resumed) / (nextTick - clock.resumed);
  return clock.position + fraction * (nextTile - clock.position);
}

export function updatePatrolClocks(agents, previous, time) {
  const clocks = { ...previous };
  const active = new Set();
  let changed = false;
  for (const agent of agents) {
    const key = agent.address;
    active.add(key);
    const clock = previous[key];
    const stopped = clock !== undefined && clock.resumed === undefined;
    if (agent.status !== "working" && !stopped) {
      clocks[key] = { position: routeTime(clock, time) };
      changed = true;
    } else if (agent.status === "working" && stopped) {
      clocks[key] = { position: clock.position, resumed: time };
      changed = true;
    }
  }
  for (const key of Object.keys(previous)) {
    if (!active.has(key)) {
      delete clocks[key];
      changed = true;
    }
  }
  return changed ? clocks : previous;
}

export function patrolPosition(hero, time, clocks) {
  if (!hero.agent) return hero;
  const moving = hero.status === "working";
  const position = routeTime(clocks[hero.agent], time);
  const step = moving ? Math.floor(position) + 1 : position;
  const whole = Math.floor(step);
  const route = hero.patrol;
  const index = ((whole + hero.phase) % route.length + route.length) % route.length;
  const tile = route[index];
  const after = route[(index + 1) % route.length];
  const fraction = step - whole;
  let direction;
  if (moving) {
    const before = route[(index + route.length - 1) % route.length];
    if (tile.x !== before.x) direction = tile.x > before.x ? "ride" : "west";
    else if (tile.y !== before.y) direction = tile.y > before.y ? "south" : "north";
  }
  return { ...hero, direction,
    x: tile.x + fraction * (after.x - tile.x) + .5,
    y: tile.y + fraction * (after.y - tile.y) + .58,
    travelMs: moving ? Math.max(1, Math.round((1 - (time % 1)) * TRAVEL_STEP_MS)) : 0,
  };
}

export function buildWorld(spaces, agents) {
  const crews = new Map(spaces.map((s) => [s.id, []]));
  for (const a of agents) crews.get(a.space)?.push(a);
  const cols = Math.min(3, Math.max(1, spaces.length));
  const largest = Math.max(0, ...Array.from(crews.values(), (crew) => crew.length));
  const districtHeight = 17 + Math.ceil(largest / 5);
  const w = Math.max(28, 4 + cols * DISTRICT);
  const h = Math.max(22, 4 + Math.ceil(spaces.length / cols) * districtHeight);
  const roads = new Uint8Array(w * h);
  const cover = new Uint8Array(w * h);
  const occupied = new Uint8Array(w * h);
  const towns = [], heroes = [], objects = [];
  function mark(grid, x, y, rw, rh, value) {
    for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(h, Math.ceil(y + rh)); yy++) {
      grid.fill(value, yy * w + clamp(Math.floor(x), 0, w), yy * w + clamp(Math.ceil(x + rw), 0, w));
    }
  }
  function object(art, x, y, width, height, extra = {}) {
    const o = { art, x, y, width, height, ...extra };
    objects.push(o);
    if (!extra.agent) mark(occupied, x - width / 2, y - height, width, height + 0.3, 1);
    return o;
  }
  const factions = townFactions(spaces);
  let i = -1;
  for (const [spaceId, factionInfo] of factions) {
    i++;
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = Math.floor((w - cols * DISTRICT) / 2) + col * DISTRICT + 8;
    const y = row * districtHeight + 7 + (i * 2 % 3);
    const [faction, sw, sh, gate] = factionInfo;
    const width = sw / 32;
    const town = object("town-" + faction, x + .5 - (gate - .5) * width, y + .65, width, sh / 32,
      { space: spaceId, gateX: x + .5, gateY: y + .5 });
    towns.push(town);
    const crew = crews.get(spaceId).sort((a, b) => a.address.localeCompare(b.address));
    const trunkY = row * districtHeight + 11;
    vertical(roads, w, x, y, trunkY);
    if (col) {
      const west = x - DISTRICT;
      horizontal(roads, w, west, trunkY, west + 5);
      vertical(roads, w, west + 5, trunkY, trunkY - 2);
      horizontal(roads, w, west + 5, trunkY - 2, x - 4);
      vertical(roads, w, x - 4, trunkY - 2, trunkY);
      horizontal(roads, w, x - 4, trunkY, x);
    }
    if (!col && row) {
      const bypass = x - 7;
      horizontal(roads, w, x, trunkY, bypass);
      vertical(roads, w, bypass, trunkY - districtHeight, trunkY);
      horizontal(roads, w, bypass, trunkY - districtHeight, x);
    }
    const taken = new Set();
    const patrol = [];
    for (const [status, site] of Object.entries(SITES)) {
      const sx = x + site.dx, sy = y + site.dy;
      const junctionY = status === "working" ? y + 3 : Math.min(sy, trunkY);
      const junctionX = status === "idle" ? sx : x + Math.sign(site.dx) * 3;
      visitLandmark(roads, w, patrol, [
        [x, y], [x, junctionY], [junctionX, junctionY], [junctionX, sy], [sx, sy],
      ]);
      object(site.art, sx + .5, sy + .48, site.w, site.h);
      taken.add(sy * w + sx);
    }
    for (const a of crew) {
      const site = SITES[a.status] ?? SITES.idle;
      const sx = x + site.dx, sy = y + site.dy;
      let best, distance = Infinity;
      for (let yy = y + 1; yy < (row + 1) * districtHeight + 1; yy++) {
        for (let xx = x - 6; xx <= x + 6; xx++) {
          const key = yy * w + xx;
          if (taken.has(key) || occupied[key]) continue;
          const cost = (xx - sx) ** 2 + (yy - sy) ** 2 + (roads[key] ? 0 : .7);
          if (cost < distance) { best = { x: xx, y: yy, key }; distance = cost; }
        }
      }
      taken.add(best.key);
      const hero = object("knight", best.x + .5, best.y + .85, 1.70, 1.67,
        { agent: a.address, status: a.status });
      hero.patrol = patrol;
      let seed = 7;
      for (const c of a.address) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
      hero.phase = seed % patrol.length;
      heroes.push(hero);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (roads[y*w+x]) mark(occupied, x - .2, y - .2, 1.4, 1.4, 1);
    }
  }
  function clear(x, y, width, height) {
    for (let yy = Math.max(0, Math.floor(y - height)); yy < Math.min(h, Math.ceil(y)); yy++) {
      for (let xx = Math.max(0, Math.floor(x-width/2)); xx < Math.min(w, Math.ceil(x+width/2)); xx++) {
        if (occupied[yy*w+xx]) return false;
      }
    }
    return true;
  }
  const scenery = [
    { art: "windmill", dx: 6, dy: -2, width: 3.5, height: 2.4, animated: true },
    { art: "obelisk", dx: -6, dy: -3, width: 1.25, height: 1.94 },
    { art: "campfire", dx: -5, dy: 7, width: .94, height: .94, animated: true },
    { art: "swan-pond", dx: 4, dy: 9, width: 2.48, height: .94, animated: true },
    { art: "faerie-ring", dx: -2, dy: 9, width: 2.13, height: 1.53 },
  ];
  for (const town of towns) {
    for (const site of scenery) {
      const cx = town.gateX + site.dx, cy = town.gateY + site.dy;
      let best, bestScore = Infinity;
      for (let y = cy - 3; y <= cy + 3; y++) {
        for (let x = cx - 3; x <= cx + 3; x++) {
          if (x - site.width / 2 < 0 || x + site.width / 2 > w || y - site.height < 0 || y > h) continue;
          if (!clear(x, y, site.width, site.height)) continue;
          const score = (x - cx) ** 2 + (y - cy) ** 2 + 4 * noise(Math.floor(x), Math.floor(y), 721);
          if (score < bestScore) { best = { x, y }; bestScore = score; }
        }
      }
      if (!best) continue;
      object(site.art, best.x, best.y, site.width, site.height, { animated: site.animated });
      if (site.art === "swan-pond") {
        mark(cover, best.x - site.width / 2, best.y - site.height, site.width, site.height, 2);
      }
    }
  }
  for (const a of heroes) mark(occupied, a.x-a.width/2, a.y-a.height, a.width, a.height+.2, 1);
  const terrainObject = (art, x, y, width, height) =>
    objects.push({ art, x, y, width, height });
  const woodland = ["grove", "firs", "oaks", "spruce", "pine"];
  for (let y = 3; y < h; y += 5) {
    for (let x = 2; x < w; x += 6) {
      const r = noise(x, y, 517);
      const px = x + noise(x,y,237)*2, py = y + noise(x,y,112)*2;
      const width = 3.3 + r*1.5;
      const water = r < .075;
      const height = width * (water ? 55 / 128 : .69);
      if (r > .35 || !clear(px, py, width, height)) continue;
      object(water ? "watering-hole" : "ridge", px, py, width, height);
      mark(cover, px-width*.46, py-height*.88, width*.92, height*.83, water ? 2 : 3);
    }
  }
  for (let y = -1; y <= h; y++) {
    for (let x = -1; x <= w; x++) {
      const r = noise(x,y,177);
      const edge = Math.min(x, w-1-x, y, h-1-y);
      const canopy = Math.sin(x*.52 + Math.cos(y*.47)*1.6) + Math.sin(y*.62-x*.24);
      const dense = edge < 2 || canopy > -.10;
      const px = x + noise(x,y,937)*.95, py = y + noise(x,y,351)*.94;
      if (!dense && r > .16) continue;
      const index = Math.floor(noise(x,y,927) * woodland.length);
      const art = dense ? woodland[index] : (r < .07 ? "flowers" : "stone");
      const width = dense ? (index < 3 ? 2.5 : .95) + r*1.25 : .6 + r*4.2;
      const ratio = { grove: .72, firs: 1.02, oaks: 1.34, spruce: 1.62, pine: 1.18, flowers: .45, stone: .7 }[art];
      const height = width * ratio;
      if (!clear(px, py, width*.82, height*.87)) continue;
      terrainObject(art, px, py, width, height);
      if (dense) mark(cover, px-width*.42, py-height*.70, width*.84, height*.70, 1);
    }
  }
  objects.sort((a,b) => a.y-b.y);
  return { w, h, roads, cover, objects, towns, heroes };
}

export function worldCache() {
  let key, world;
  return (spaces, agents) => {
    const next = JSON.stringify([
      spaces.map(s => s.id), agents.map(a => [a.address, a.space, a.status]),
    ]);
    if (next !== key) { world = buildWorld(spaces, agents); key = next; }
    return world;
  };
}

export function camera(world, size, center, zoom) {
  const tile = Math.max(size.width/world.w, size.height/world.h, 36 * zoom);
  const w = size.width/tile, h = size.height/tile;
  return { tile, w, h,
    x: clamp(center.x - w/2, 0, Math.max(0,world.w-w)),
    y: clamp(center.y - h/2, 0, Math.max(0,world.h-h)),
  };
}
