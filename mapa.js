// The map i shows Morant in the final CLI (investigation version). It plays
// as one film, phase after phase, while i speaks (scene "map" of the finale):
//
//   territory    a person made of points, alive: she breathes, her heart
//                beats, and her matter is never the same (points leave her
//                for the air and others come out of it to take their place).
//                A lens shows that every point is made of points
//   compression  her matter runs through a chain of reductions (a body, a
//                silhouette, a skeleton, five points) into a word, PERSONA.
//                Most of it is lost; threads join the parts that correspond
//   word         PERSONA, as a rough facsimile of squares, tries to fit each
//                person of an endless crowd, and never quite does; then it
//                tries to hold them all at once, and breaks
//   number       "1" in a ring of things (a chair, the person, a life, a
//                house, a star...): each, in turn, gives a single point to
//                the 1, and the 1 is still 1. The things stay where they are
//   detach       the symbols rise from their things to a plane of their own
//   loop         there they talk to each other, point at themselves, hold
//                smaller copies of their plane, learn, and twist into a
//                strange loop
//   alien        a mind lights up in the middle and reaches for them; they
//                turn unreadable, then point down at our world again, one
//                of the many it could be
//   cell         the facsimile of reality they can rebuild: her cell, and her.
//                Its screen is the CLI under the map, and the camera closes in
//   symbols      the things in it are labelled: what it is made of
//   mind         a brain made of her points and the words of her AGENTS.md,
//                on a plane above the world, reaching down to it with arms
//   dimension    the brain turns through a fourth dimension
//   memories     her «Recuerdos base» light up in it and come together, over
//                how much of them she lived: nothing
//   scream       a scream it has no mouth for: it swells and shakes, and the
//                rings cannot get out of it
//   end          the arms take the world, then the text on the screen, and
//                the brain folds into a singularity
//
// The person and the symbols are actors: they go on from one phase to the
// next (each phase says where they should be and they move there), while
// the rest of each phase cross-fades. Drawn on #term-map, above the CLI text
// (the arms that go lower are drawn on a second canvas over the whole
// terminal); finale.js moves it from phase to phase.
//
//   Mapa.show('territory')   go to a phase (see PHASES)
//   Mapa.show('mind', ['Andrew', 'Rea', 'Morant'])   names that appear in the
//                            brain, one by one; the last one is the agent's
//   Mapa.center()            where the singularity will be, in client coordinates
//   Mapa.absorb(ms, done)    the arms take the text and the brain feeds for ms
//                            (while terminal.js pulls the letters into it),
//                            folds into the singularity, implodes and the
//                            screen goes black; done() after that
//   Mapa.doubt()             her core doubts (i reads her AGENTS.md)
//   Mapa.rename('z')         the sed: her name at the core is rewritten
//   Mapa.setSpeed(1.5)       go at the pace of the story (timers.js speed)
//   Mapa.hide(done)          fade out, then stop
//   Mapa.stop()              stop at once (when the run is reset)

'use strict';

const Mapa = (() => {
  const PHASES = ['territory', 'compression', 'word', 'number', 'detach', 'loop', 'alien', 'cell', 'symbols', 'mind',
    'dimension', 'memories', 'scream', 'end'];
  const FADE = 1.4; // seconds of the cross-fade between phases

  const C = {
    land: [34, 211, 238],     // the physical world: cyan
    land2: [52, 211, 153],    // ...and green
    symbol: [251, 191, 36],   // symbols: amber
    symbolText: '#fde68a',
    abstract: [167, 139, 250], // the abstract layer: violet
    abstractText: '#ddd6fe',
    lost: [100, 116, 139],    // what compression throws away
    self: [241, 243, 244],    // the agent's own name: white, like her CLI lines
    selfText: '#f8fafc',
    selfGlow: [255, 247, 222],
    mind: [224, 214, 255],    // the mind that lives among the symbols
  };
  const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
  const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  const TAU = Math.PI * 2;

  let canvas = null;
  let ctx = null;
  let w = 0;
  let h = 0;
  let frame = 0;
  let last = 0;
  let time = 0;            // seconds, drives every movement (slower with reduced motion)
  let clock = 0;           // real seconds: when phases start and how long they have run
  let over = null;         // the canvas over the whole terminal, for the arms below the map
  let octx = null;
  let current = null;      // { phase, start }
  let previous = null;     // the phase fading out
  let fadeStart = 0;
  let master = 0;          // global opacity (fades in on show, out on hide)
  let masterTarget = 0;
  let onHidden = null;
  let words = [];
  let inert = false;       // true while the world is being taken: the pointer moves nothing
  let speed = 1;           // the pace of the story (1.5x, the admin's x5...)
  let absorbing = null;    // { start (ms), feed (s), done }: the last collapse
  const IMPLODE = 1.2;     // seconds from the end of the feeding to black
  const pointer = { x: -9999, y: -9999, active: false };
  let spaceStart = null;   // clock when the symbols began to rise (detach)...
  let loopStart = null;    // ...when they began to talk (loop)...
  let alienStart = null;   // ...and when the mind lit up among them (alien)

  // ---- helpers ------------------------------------------------------------

  const clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t));
  const ease = t => { const x = clamp(t); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const approach = (from, to, rate, dt) => from + (to - from) * Math.min(1, rate * dt);
  const wrap = (u, lo, hi) => lo + ((((u - lo) % (hi - lo)) + (hi - lo)) % (hi - lo));
  // a steady pseudo-random number in [0, 1) for a pair of numbers
  const hash = (a, b = 0) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // Points scattered along line segments: a rough figure made of matter
  function figure(segments, count, noise = 0.06) {
    const total = segments.reduce((a, s) => a + Math.hypot(s[2] - s[0], s[3] - s[1]), 0);
    const points = [];
    for (let i = 0; i < count; i++) {
      let d = Math.random() * total;
      const s = segments.find(seg => (d -= Math.hypot(seg[2] - seg[0], seg[3] - seg[1])) <= 0)
        || segments[segments.length - 1];
      const t = Math.random();
      points.push({
        nx: s[0] + (s[2] - s[0]) * t + (Math.random() - 0.5) * noise,
        ny: s[1] + (s[3] - s[1]) * t + (Math.random() - 0.5) * noise,
        ox: 0, oy: 0,
        size: 1.2 + Math.random() * 1.4,
        phase: Math.random() * TAU,
        green: Math.random() < 0.5,
      });
    }
    return points;
  }
  const oval = (cx, cy, rx, ry, n) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    const b = ((i + 1) / n) * TAU;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, cx + Math.cos(b) * rx, cy + Math.sin(b) * ry];
  });
  const circle = (cx, cy, r, n) => oval(cx, cy, r, r, n);
  const poly = pts => pts.slice(1).map((q, i) => [...pts[i], ...q]);

  // A tree and a person: some of the things of the world under the mind
  // (phases 9 and 10)
  const tree = [];
  for (let i = 0; i < 340; i++) {
    const trunk = i < 65;
    let nx;
    let ny;
    if (trunk) {
      const t = Math.random();
      nx = (Math.random() - 0.5) * (0.12 - t * 0.05);
      ny = 0.45 - t * 0.52;
    } else {
      const lobes = [[0, -0.22, 0.34], [-0.22, -0.1, 0.24], [0.23, -0.11, 0.24],
        [-0.12, -0.34, 0.22], [0.14, -0.32, 0.21]];
      const [lx, ly, lr] = lobes[i % 5];
      const a = Math.random() * TAU;
      const r = Math.sqrt(Math.random()) * lr;
      nx = lx + Math.cos(a) * r;
      ny = ly + Math.sin(a) * r;
    }
    tree.push({
      nx, ny, ox: 0, oy: 0,
      size: trunk ? 1.6 + Math.random() * 1.4 : 1.5 + Math.random() * 2.2,
      phase: Math.random() * TAU,
      speed: 0.8 + Math.random() * 1.4,
      hue: trunk ? 168 : 175 + Math.random() * 22,
      alpha: 0.45 + Math.random() * 0.55,
    });
  }

  // ---- drawing helpers ----------------------------------------------------

  // Push a particle away from the pointer; returns its offset position
  function nudge(p, x, y, radius, force) {
    if (pointer.active && !inert) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const dist = Math.hypot(dx, dy);
      if (dist < radius && dist > 0.1) {
        const f = (1 - dist / radius) * force * 0.18;
        p.ox += (dx / dist) * f;
        p.oy += (dy / dist) * f;
      }
    }
    p.ox *= 0.88;
    p.oy *= 0.88;
    return [x + p.ox, y + p.oy];
  }

  function dot(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.6, r), 0, TAU);
    ctx.fill();
  }

  // A symbol: a dark box with a word, outlined. fit: the text the box is
  // sized for (so a word that changes keeps its box)
  function token(text, x, y, color, textColor, size = 14, fit = text) {
    ctx.font = `600 ${size}px ${MONO}`;
    const bw = Math.max(48, ctx.measureText(fit).width + 32);
    const bh = size * 3;
    ctx.beginPath();
    ctx.roundRect(x - bw / 2, y - bh / 2, bw, bh, 10);
    ctx.fillStyle = '#0b0d12';
    ctx.fill();
    ctx.strokeStyle = rgba(color, 0.9);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    return bh;
  }

  function beam(x1, y1, x2, y2, color, alpha = 0.8) {
    if (alpha <= 0.01) return;
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(1, rgba(color, alpha * 0.12));
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -time * 28;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // A caption under a drawing, on two lines when there is little room
  function caption(parts, x, y, alpha, narrow) {
    if (alpha <= 0.01) return;
    ctx.font = `500 ${narrow ? 10 : 11}px ${MONO}`;
    ctx.fillStyle = `rgba(148, 163, 184, ${0.85 * alpha})`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    if (narrow) parts.forEach((part, i) => ctx.fillText(part, x, y + i * 13));
    else ctx.fillText(parts.join(' · '), x, y);
  }

  // A thing of the world, made of points (a figure of figure())
  function drawThing(pts, x, foot, size, a, lit = 0, tint = null) {
    if (a <= 0.01) return;
    const ds = clamp(size / 110 + 0.2, 0.5, 1);
    pts.forEach(p => {
      let px = x + p.nx * size + Math.sin(time * 1.3 + p.phase) * 1.1;
      let py = foot + p.ny * size + Math.cos(time * 1.1 + p.phase) * 1.1;
      if (!tint) [px, py] = nudge(p, px, py, 80, 20);
      const color = tint || mixRgb(p.green ? C.land2 : C.land, C.selfGlow, lit * 0.45);
      dot(px, py, p.size * 0.8 * ds, rgba(color, (0.8 + 0.2 * lit) * a));
    });
  }

  // A life: a heartbeat traced across a monitor, beat after beat, until it
  // stops; then another one. steps: how much of it shows as a function sees
  // it, a few samples held between them
  const pqrst = u => 0.1 * Math.exp(-(((u - 0.16) / 0.035) ** 2))
    - 0.14 * Math.exp(-(((u - 0.34) / 0.012) ** 2))
    + Math.exp(-(((u - 0.37) / 0.014) ** 2))
    - 0.28 * Math.exp(-(((u - 0.4) / 0.012) ** 2))
    + 0.22 * Math.exp(-(((u - 0.62) / 0.05) ** 2));
  const LIFE = { sweep: 6, span: 7.6, beats: 5.5, alive: 4.3 };
  function drawLife(x, y, width, amp, a, seed = 0, steps = 0, tint = null) {
    if (a <= 0.01) return;
    const tc = (time + seed * 2.9) % LIFE.span;
    const pen = Math.min(1, tc / LIFE.sweep);
    const fade = 1 - ease((tc - LIFE.sweep) / (LIFE.span - LIFE.sweep));
    const x0 = x - width / 2;
    const yAt = u => {
      const b = u * LIFE.beats;
      return y - (b < LIFE.alive ? pqrst(b % 1) : 0) * amp;
    };
    const n = 110;
    ctx.beginPath();
    for (let k = 0; k <= Math.floor(n * pen); k++) {
      const u = k / n;
      if (k) ctx.lineTo(x0 + u * width, yAt(u));
      else ctx.moveTo(x0, yAt(0));
    }
    ctx.strokeStyle = rgba(tint || C.land2, 0.85 * a * fade);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (tint) return;
    const alive = pen * LIFE.beats < LIFE.alive;
    const hx = x0 + pen * width;
    const hy = yAt(pen);
    if (alive) {
      const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 12);
      g.addColorStop(0, rgba(C.land2, 0.4 * a * fade));
      g.addColorStop(1, rgba(C.land2, 0));
      ctx.fillStyle = g;
      ctx.fillRect(hx - 12, hy - 12, 24, 24);
    }
    dot(hx, hy, 2.3, rgba(alive ? C.selfGlow : C.lost, a * fade));
    if (steps <= 0.01) return;
    const m = 14;
    const samples = [];
    for (let k = 0; k <= m && k / m <= pen; k++) samples.push([x0 + (k / m) * width, yAt(k / m)]);
    ctx.beginPath();
    samples.forEach(([sx, sy], k) => {
      if (k) ctx.lineTo(sx, samples[k - 1][1]);
      if (k) ctx.lineTo(sx, sy);
      else ctx.moveTo(sx, sy);
    });
    ctx.strokeStyle = rgba(C.symbol, 0.55 * steps * a * fade);
    ctx.lineWidth = 1.1;
    ctx.stroke();
    samples.forEach(([sx, sy]) => dot(sx, sy, 2, rgba(C.symbol, 0.9 * steps * a * fade)));
  }

  // ---- the person ---------------------------------------------------------

  // One person, in 3D, made of points: the same one goes through the first
  // phases. In metres: feet at y = 0, the top of her head at 1.72, facing us
  // (+z; her left is +x). Her matter is never the same: now and then a point
  // leaves her for the air and another comes out of the air to take its place
  const BODY = [];
  const HEART = [0.05, 1.3, 0.07];
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function bodyPoint(x, y, z, part) {
    const away = 0.25 + Math.random() * 0.35;
    const from = 0.3 + Math.random() * 0.3;
    const cycle = 14 + Math.random() * 14;
    BODY.push({
      x, y, z, part, ox: 0, oy: 0, sx: 0, sy: 0,
      size: 1.3 + Math.random() * 1.1,
      phase: Math.random() * TAU,
      hue: /^(leg|foot)/.test(part) ? 160 + Math.random() * 14 : 174 + Math.random() * 20,
      alpha: 0.5 + Math.random() * 0.5,
      cycle, off: Math.random() * cycle, pick: Math.random(),
      // where it goes when it leaves her (out and up), and where its
      // replacement comes from
      out: unit([x * 2.6 + Math.random() - 0.5, 0.5 + Math.random() * 0.8, z * 2.6 + Math.random() - 0.5])
        .map(c => c * away),
      src: unit([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]).map(c => c * from),
      // what it is made of, under the lens
      sub: Array.from({ length: 7 }, () => [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * TAU]),
    });
  }
  // points on the skin of a limb, from a to b (a few inside it)
  function limb(a, b, r0, r1, n, part) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const u = unit(d);
    const n1 = unit(cross(u, Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const n2 = cross(u, n1);
    for (let i = 0; i < n; i++) {
      const t = Math.random();
      const an = Math.random() * TAU;
      const r = lerp(r0, r1, t) * (Math.random() < 0.2 ? Math.sqrt(Math.random()) : 1);
      const c = Math.cos(an) * r;
      const s = Math.sin(an) * r;
      bodyPoint(a[0] + d[0] * t + n1[0] * c + n2[0] * s, a[1] + d[1] * t + n1[1] * c + n2[1] * s,
        a[2] + d[2] * t + n1[2] * c + n2[2] * s, part);
    }
  }
  function lump(c, r, n, part) {
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * TAU;
      const q = Math.sqrt(1 - u * u);
      const k = Math.random() < 0.2 ? Math.cbrt(Math.random()) : 1;
      bodyPoint(c[0] + q * Math.cos(a) * r[0] * k, c[1] + u * r[1] * k, c[2] + q * Math.sin(a) * r[2] * k, part);
    }
  }
  lump([0, 1.6, 0.01], [0.088, 0.112, 0.1], 80, 'head');
  limb([0, 1.44, 0], [0, 1.52, 0], 0.045, 0.042, 12, 'torso');
  lump([0, 1.28, 0], [0.165, 0.17, 0.1], 110, 'torso');
  lump([0, 1.06, 0], [0.135, 0.12, 0.085], 60, 'torso');
  lump([0, 0.92, 0], [0.155, 0.1, 0.095], 55, 'hips');
  [['L', 1], ['R', -1]].forEach(([side, s]) => {
    lump([s * 0.165, 1.39, 0], [0.06, 0.05, 0.06], 10, 'torso');
    limb([s * 0.19, 1.38, 0], [s * 0.235, 1.1, 0], 0.048, 0.04, 34, 'arm' + side);
    limb([s * 0.235, 1.1, 0], [s * 0.255, 0.86, 0.05], 0.04, 0.032, 28, 'arm' + side);
    lump([s * 0.262, 0.79, 0.06], [0.03, 0.06, 0.03], 12, 'hand' + side);
    limb([s * 0.085, 0.9, 0], [s * 0.095, 0.5, 0.01], 0.072, 0.052, 50, 'leg' + side);
    limb([s * 0.095, 0.5, 0.01], [s * 0.1, 0.08, -0.01], 0.05, 0.036, 40, 'leg' + side);
    lump([s * 0.1, 0.035, 0.05], [0.042, 0.032, 0.1], 12, 'foot' + side);
  });
  // where each end of her is, in metres (the middle of its points)
  const ENDS = {};
  BODY.forEach(p => {
    const e = ENDS[p.part] || (ENDS[p.part] = { x: 0, y: 0, n: 0 });
    e.x += p.x;
    e.y += p.y;
    e.n++;
  });
  Object.values(ENDS).forEach(e => { e.x /= e.n; e.y /= e.n; });

  const persona = { x: 0, y: 0, hgt: 0, yaw: 0, alpha: 0, exch: 0, lens: 0, beat: 0, turn: 0 };
  const personaParts = {}; // the middle of each part of her, on screen
  const XW = 1.8;          // seconds a point takes to leave her, or to come
  const MAG = 2.4;         // how much the lens magnifies

  function lensAt(S) {
    return {
      x: S.x + Math.sin(time * 0.31) * S.hgt * 0.09,
      y: S.y - S.hgt * (0.62 + 0.2 * Math.sin(time * 0.23 + 1.2)),
      r: Math.max(24, S.hgt * 0.12),
    };
  }

  // Her, as S says (persona, or a copy of it). tint: a flat colour, for
  // the other ways she could be (no breath, no exchange, no lens)
  function drawPersona(S, a = 1, tint = null) {
    const al = S.alpha * a;
    if (al < 0.01 || S.hgt < 4) return;
    const k = S.hgt / 1.72;
    const yaw = S.yaw + Math.sin(time * 0.21) * S.turn;
    const cw = Math.cos(yaw);
    const sw = Math.sin(yaw);
    const breath = 1 + 0.028 * Math.sin(time * 1.25);
    const beat = (time * 1.1) % 1;
    const ds = clamp(S.hgt / 320 + 0.15, 0.45, 1);
    const stride = S.hgt < 80 ? 3 : S.hgt < 170 ? 2 : 1;
    const project = (x, y, z) => {
      const x1 = x * cw + z * sw;
      const z1 = -x * sw + z * cw;
      const persp = 3.4 / (3.4 - z1);
      return [S.x + x1 * k * persp, S.y - (0.86 + (y - 0.86) * persp) * k, clamp((z1 + 0.22) / 0.44)];
    };
    const lens = !tint && S.lens > 0.01 ? lensAt(S) : null;
    const sums = {};
    for (let i = 0; i < BODY.length; i += stride) {
      const p = BODY[i];
      let { x, z } = p;
      const { y } = p;
      if (p.part === 'torso' && y > 1) { // she breathes
        x *= breath;
        z *= breath;
      }
      const [px, py, depth] = project(x, y, z);
      const base = p.alpha * (0.35 + 0.65 * depth) * al;
      const size = p.size * ds;
      if (tint) {
        dot(px, py, size * 0.8, rgba(tint, base));
        continue;
      }
      const [sx, sy] = nudge(p, px + Math.sin(time * 1.3 + p.phase) * 0.6, py, 90, 22);
      p.sx = sx;
      p.sy = sy;
      const sum = sums[p.part] || (sums[p.part] = [0, 0, 0]);
      sum[0] += sx;
      sum[1] += sy;
      sum[2]++;
      const c = (time + p.off) % p.cycle;
      if (p.pick < S.exch && c < XW * 1.5) {
        // the exchange: the old point leaves for the air, a new one comes from it
        if (c < XW) {
          const u = c / XW;
          const [ox, oy] = project(x + p.out[0] * u, y + p.out[1] * u, z + p.out[2] * u);
          dot(ox, oy, size * (1 - 0.4 * u), rgba(mixRgb(C.land, C.lost, u), base * (1 - u) * 0.9));
        }
        const v = (c - XW * 0.5) / XW;
        if (v > 0) {
          const e = 1 - ease(v);
          const [ix, iy] = project(x + p.src[0] * e, y + p.src[1] * e, z + p.src[2] * e);
          dot(ix, iy, size * (0.5 + 0.5 * ease(v)), `hsla(${p.hue}, 86%, 72%, ${base * ease(v)})`);
        }
        continue;
      }
      const hide = lens && Math.hypot(sx - lens.x, sy - lens.y) < lens.r ? S.lens : 0;
      const d = Math.hypot(x - HEART[0], y - HEART[1], z - HEART[2]);
      const glow = S.beat * Math.exp(-(((d - beat * 0.95) / 0.07) ** 2)) * (1 - beat) ** 1.5;
      dot(sx, sy, size * (1 + 0.7 * glow), `hsla(${p.hue}, 86%, ${62 + 26 * glow}%, ${base * (1 - hide)})`);
    }
    if (tint) return;
    Object.entries(sums).forEach(([part, [x, y, n]]) => { personaParts[part] = [x / n, y / n]; });
    if (lens) drawLens(lens, S.lens * al, ds);
  }

  // A lens over her: every point of her, magnified, is made of points that
  // never stand still
  function drawLens(L, on, ds) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(L.x, L.y, L.r, 0, TAU);
    const glass = ctx.createRadialGradient(L.x, L.y - L.r * 0.3, L.r * 0.1, L.x, L.y, L.r);
    glass.addColorStop(0, rgba(C.land, 0.1 * on));
    glass.addColorStop(1, rgba(C.land, 0.03 * on));
    ctx.fillStyle = `rgba(1, 6, 8, ${0.78 * on})`;
    ctx.fill();
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.clip();
    const reach = L.r / MAG + 3;
    BODY.forEach(p => {
      const dx = p.sx - L.x;
      const dy = p.sy - L.y;
      if (Math.abs(dx) > reach || Math.abs(dy) > reach) return;
      const R = p.size * ds * MAG * 1.1;
      const x = L.x + dx * MAG;
      const y = L.y + dy * MAG;
      // what was one point: a haze, and in it, points that never stand still
      dot(x, y, R * 0.9, `hsla(${p.hue}, 86%, 60%, ${0.07 * on})`);
      p.sub.forEach(([u, v, ph]) => {
        dot(x + u * R + Math.sin(time * 8 + ph) * R * 0.18, y + v * R + Math.cos(time * 7 + ph * 2) * R * 0.18,
          Math.max(0.8, R * 0.16), `hsla(${p.hue}, 90%, 74%, ${0.9 * on})`);
      });
    });
    ctx.restore();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = rgba(C.land, 0.55 * on);
    ctx.beginPath();
    ctx.arc(L.x, L.y, L.r, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(C.land, 0.15 * on);
    ctx.beginPath();
    ctx.arc(L.x, L.y, L.r + 4, 0, TAU);
    ctx.stroke();
    // a glint, so it reads as glass
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = rgba(C.land, 0.3 * on);
    ctx.beginPath();
    ctx.arc(L.x, L.y, L.r - 4, Math.PI * 1.08, Math.PI * 1.38);
    ctx.stroke();
    ctx.font = `500 ${Math.round(clamp(L.r * 0.22, 9, 11))}px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rgba(C.land, 0.55 * on);
    ctx.fillText('×10⁹', L.x + L.r * 0.78 + 5, L.y + L.r * 0.78);
  }

  // ---- the symbols ----------------------------------------------------------

  const TOKENS = {
    PERSONA: ['PERSONA', C.symbol, C.symbolText],
    ONE: ['1', C.abstract, C.abstractText],
    CASA: ['CASA', C.symbol, C.symbolText],
    FT: ['f(t)', C.abstract, C.abstractText],
    IDEA: ['IDEA', C.abstract, C.abstractText],
    SET: ['{ … }', C.abstract, C.abstractText],
    CONCEPTO: ['CONCEPTO', C.abstract, C.abstractText],
  };
  const RING = Object.keys(TOKENS); // also their places around the plane of symbols
  const ALIEN = 'ΞΨЖЯΩλ∂∇⊕⊗∴≋ϟҖӜΔΣ∮≠∞';
  const tokens = Object.fromEntries(RING.map(name => [name,
    { x: 0, y: 0, size: 12, alpha: 0, scramble: 0, glow: 0 }]));

  // A symbol that has stopped meaning anything we can read
  function scrambled(name, text, amount) {
    if (amount < 0.02) return text;
    const k = RING.indexOf(name);
    return [...text].map((ch, i) => {
      if (ch === ' ') return ch;
      const tick = Math.floor(time * 7 + hash(k, i) * 10);
      return hash(k * 31 + i, tick) < amount ? ALIEN[Math.floor(hash(i, tick + k) * ALIEN.length)] : ch;
    }).join('');
  }

  function drawTokens() {
    RING.forEach(name => {
      const o = tokens[name];
      if (o.alpha < 0.01) return;
      const [text, color, textColor] = TOKENS[name];
      ctx.save();
      ctx.globalAlpha *= o.alpha;
      if (o.glow > 0.01) {
        const r = o.size * 4.5;
        const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
        g.addColorStop(0, rgba(color, 0.4 * o.glow));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(o.x - r, o.y - r, r * 2, r * 2);
      }
      token(scrambled(name, text, o.scramble), o.x, o.y, color, textColor, o.size, text);
      ctx.restore();
    });
  }

  // ---- the actors -----------------------------------------------------------

  // Each phase says where the person and the symbols should be (its cast);
  // they move there on springs, so they carry on from one phase to the next.
  // A symbol that is not on screen yet appears where its cast says it comes
  // from (from), and flies to its place
  let fresh = true; // the next frame puts everything in place, without moving
  const STEP = 1 / 30; // the longest step they take (at x10 a frame is several)

  function spring(o, target, keys, rate, dt) {
    keys.forEach(key => {
      const v = o['v' + key] || 0;
      const acc = rate * rate * (target[key] - o[key]) - 2 * rate * v;
      o['v' + key] = v + acc * dt;
      o[key] += o['v' + key] * dt;
    });
  }
  function place(o, at, keys) {
    keys.forEach(key => {
      o[key] = at[key];
      o['v' + key] = 0;
    });
  }

  function moveActors(cast, dt) {
    const P = cast && cast.persona;
    const where = ['x', 'y', 'hgt', 'yaw'];
    if (P) {
      if (fresh || persona.alpha < 0.02) place(persona, P, where);
      else spring(persona, P, where, 3.2, dt);
      ['exch', 'lens', 'beat', 'turn'].forEach(key => {
        persona[key] = fresh ? P[key] || 0 : approach(persona[key], P[key] || 0, 1.5, dt);
      });
    }
    const seen = P ? P.alpha ?? 1 : 0;
    persona.alpha = fresh ? seen : approach(persona.alpha, seen, 2.2, dt);
    RING.forEach(name => {
      const o = tokens[name];
      const T = cast && cast.tokens && cast.tokens[name];
      const want = T ? T.alpha ?? 1 : 0;
      if (T) {
        if (fresh) place(o, T, ['x', 'y', 'size']);
        else if (o.alpha < 0.02) place(o, T.from ? { ...T, ...T.from } : T, ['x', 'y', 'size']);
        else spring(o, T, ['x', 'y', 'size'], T.rate || 3.4, dt);
      }
      o.alpha = fresh ? want : approach(o.alpha, want, 3, dt);
      const scramble = (T && T.scramble) || 0;
      o.scramble = fresh ? scramble : approach(o.scramble, scramble, 3, dt);
      o.glow = Math.max(0, o.glow - dt * 1.6);
    });
    fresh = false;
  }

  // ---- 1. the world ---------------------------------------------------------

  // A person, alive; the air flows round her and through her
  const air = [];
  function seedAir() {
    air.length = 0;
    const n = w < 520 ? 110 : 190;
    for (let i = 0; i < n; i++) {
      air.push({ x: Math.random() * w, y: Math.random() * h, speed: 9 + Math.random() * 12,
        ph: Math.random() * TAU, a: 0.4 + Math.random() * 0.6, green: Math.random() < 0.4 });
    }
  }

  function territoryCast(since) {
    const hgt = Math.min(h * 0.8, w * 0.62, 430);
    return {
      persona: { x: w * 0.5, y: h * 0.5 + hgt * 0.46, hgt, yaw: 0, alpha: 1,
        exch: ease((since - 0.6) / 3), lens: ease((since - 4) / 1.6), beat: 1, turn: 0.55 },
    };
  }

  function territory(a, dt) {
    const P = persona;
    const bx = P.x;
    const by = P.y - P.hgt * 0.5;
    const glow = ctx.createRadialGradient(bx, by - P.hgt * 0.1, 8, bx, by, P.hgt * 0.8);
    glow.addColorStop(0, rgba(C.land, 0.12 * a));
    glow.addColorStop(1, rgba(C.land, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.ellipse(bx, P.y + 2, P.hgt * 0.17, P.hgt * 0.025, 0, 0, TAU);
    ctx.fillStyle = rgba(C.land, 0.08 * a);
    ctx.fill();
    // the air: motes drifting by, that part round her (round an ellipse as
    // tall as she is); a few go through her, faint: she breathes it
    if (!air.length) seedAir();
    const ax = Math.max(16, P.hgt * 0.2);
    const ay = Math.max(30, P.hgt * 0.56);
    ctx.lineWidth = 1;
    air.forEach(p => {
      const X = (p.x - bx) / ax;
      const Y = (p.y - by) / ay;
      const r2 = X * X + Y * Y;
      let vx = 1;
      let vy = 0;
      let seen = 1;
      if (r2 > 1) { // half the bend of a flow round a cylinder: it parts, gently
        const r4 = r2 * r2;
        vx = 1 - 0.55 * ((X * X - Y * Y) / r4);
        vy = clamp(0.55 * ((-2 * X * Y) / r4) * (ay / ax), -0.8, 0.8);
      } else {
        vx = 0.7;
        seen = 0.3;
      }
      vx *= p.speed;
      vy = vy * p.speed + Math.sin(time * 0.5 + p.ph + p.x * 0.012) * 4;
      p.x += vx * dt;
      p.y += vy * dt;
      if (p.x > w + 12 || p.y < -12 || p.y > h + 12) {
        p.x = -12;
        p.y = Math.random() * h;
      }
      const color = p.green ? C.land2 : C.land;
      ctx.strokeStyle = rgba(color, 0.08 * p.a * seen * a);
      ctx.beginPath();
      ctx.moveTo(p.x - vx * 0.9, p.y - vy * 0.9);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      dot(p.x, p.y, 0.6 + p.a * 0.6, rgba(color, 0.5 * p.a * seen * a));
    });
  }

  // ---- 2. a map of reduced dimension ------------------------------------------

  // Her matter goes through a chain: her body, a flat silhouette, a skeleton
  // of 15 joints, five points, and a word. Each step keeps less; the rest
  // falls away, grey. Threads join what corresponds from step to step (the
  // head to the head, a hand to a hand): the structure is kept, but bent
  const JOINTS = {
    head: [0.03, 1.6], neck: [0.01, 1.46], shL: [0.2, 1.38], shR: [-0.18, 1.4],
    elL: [0.27, 1.08], elR: [-0.23, 1.12], handL: [0.31, 0.76], handR: [-0.25, 0.84],
    hip: [0, 0.94], hipL: [0.1, 0.92], hipR: [-0.08, 0.93], kneeL: [0.12, 0.5], kneeR: [-0.1, 0.52],
    footL: [0.15, 0.03], footR: [-0.1, 0.05],
  };
  const BONES = [['head', 'neck'], ['neck', 'shL'], ['neck', 'shR'], ['shL', 'elL'], ['elL', 'handL'],
    ['shR', 'elR'], ['elR', 'handR'], ['neck', 'hip'], ['hip', 'hipL'], ['hip', 'hipR'], ['hipL', 'kneeL'],
    ['kneeL', 'footL'], ['hipR', 'kneeR'], ['kneeR', 'footR']];
  const FIVE = { head: [0.05, 1.52], handL: [0.36, 0.86], handR: [-0.2, 0.74], footL: [0.18, 0.06], footR: [-0.04, 0.1] };
  const HOMO = ['head', 'handL', 'handR', 'footL', 'footR'];
  // which of the five each part of her goes to (the trunk goes to none)
  const ROUTE = { head: 'head', torso: 'torso', hips: 'torso', armL: 'handL', handL: 'handL', armR: 'handR',
    handR: 'handR', legL: 'footL', footL: 'footL', legR: 'footR', footR: 'footR' };
  const CHAIN = { head: ['head'], handL: ['shL', 'elL', 'handL'], handR: ['shR', 'elR', 'handR'],
    footL: ['hipL', 'kneeL', 'footL'], footR: ['hipR', 'kneeR', 'footR'], torso: ['neck', 'hip'] };
  const STAGE_AT = [0, 1.2, 2.6, 4, 5.2];     // when each step is there
  const STAGE_LABEL = ['7·10²⁷', '10³', '15', '5', '1']; // how many things each step holds
  const SURVIVE = [0.4, 0.55, 0.6, 1];         // how much of it gets through to the next one
  const streams = [];
  let spawnDebt = 0;

  function chainLayout() {
    const narrow = w < 520;
    const H = Math.min(h * 0.6, w * (narrow ? 0.4 : 0.28), 320);
    const foot = h * 0.5 + H * 0.5;
    return { narrow, H, foot, mid: foot - H * 0.5, k: H / 1.72, ds: clamp(H / 320 + 0.2, 0.5, 1),
      xs: [0.13, 0.35, 0.54, 0.7, 0.86].map(f => w * f) };
  }
  const flat = (p, L) => [L.xs[1] + (p.x * 1.06 + (p.y - 0.86) * 0.06) * L.k, L.foot - p.y * L.k * 0.98];
  function jointAt(name, L) {
    const [x, y] = JOINTS[name];
    const s = name.length * 1.7 + x * 10;
    return [L.xs[2] + x * L.k + Math.sin(time * 0.9 + s) * 1.2, L.foot - y * L.k + Math.cos(time * 0.7 + s) * 1.2];
  }
  function chainPoint(route, t, L) {
    const names = CHAIN[route];
    if (names.length === 1) return jointAt(names[0], L);
    const f = t * (names.length - 1);
    const i = Math.min(names.length - 2, Math.floor(f));
    const A = jointAt(names[i], L);
    const B = jointAt(names[i + 1], L);
    return [lerp(A[0], B[0], f - i), lerp(A[1], B[1], f - i)];
  }
  const fiveAt = (route, L) => [L.xs[3] + FIVE[route][0] * L.k, L.foot - FIVE[route][1] * L.k];

  // Where a stream of her matter is at step k of the chain
  function stageAt(s, k, L) {
    const p = BODY[s.bi];
    if (k === 0) return [p.sx, p.sy];
    if (k === 1) return flat(p, L);
    if (k === 2) {
      const [x, y] = chainPoint(s.route, s.along, L);
      return [x + s.jx, y + s.jy];
    }
    if (k === 3 && FIVE[s.route]) return fiveAt(s.route, L);
    return [tokens.PERSONA.x, tokens.PERSONA.y];
  }

  function spawnStream() {
    const bi = Math.floor(Math.random() * BODY.length);
    const route = ROUTE[BODY[bi].part];
    let fate = 4; // the hop it is lost on (4: it gets to the word)
    for (let k = 0; k < 4; k++) {
      if (Math.random() > (k === 2 && route === 'torso' ? 0 : SURVIVE[k])) {
        fate = k;
        break;
      }
    }
    streams.push({ bi, route, fate, st: 0, t: 0, dur: 0.9 + Math.random() * 0.5,
      bump: (Math.random() - 0.5) * 30, along: Math.random(),
      jx: (Math.random() - 0.5) * 4, jy: (Math.random() - 0.5) * 4, lost: null });
  }

  function compressionCast(since) {
    const L = chainLayout();
    return {
      persona: { x: L.xs[0], y: L.foot, hgt: L.H, yaw: 0, alpha: 1, exch: 1, lens: 0, beat: 1, turn: 0.45 },
      tokens: { PERSONA: { x: L.xs[4], y: L.mid, size: L.narrow ? 10 : 13, alpha: since > STAGE_AT[4] ? 1 : 0,
        from: { x: L.xs[3], y: L.mid } } },
    };
  }

  function compression(a, dt, since) {
    const L = chainLayout();
    const show = k => ease((since - STAGE_AT[k]) / 1.2);
    // the band the matter goes through, narrower and narrower
    const band = a * ease((since - 0.6) / 1.5);
    const x0 = L.xs[0] + L.H * 0.2;
    const x1 = L.xs[4];
    const mx = (x0 + x1) / 2;
    ctx.beginPath();
    ctx.moveTo(x0, L.foot - L.H * 1.04);
    ctx.bezierCurveTo(mx, L.foot - L.H * 1.04, mx, L.mid - 14, x1, L.mid - 14);
    ctx.lineTo(x1, L.mid + 14);
    ctx.bezierCurveTo(mx, L.mid + 14, mx, L.foot + 6, x0, L.foot + 6);
    ctx.closePath();
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, rgba(C.land, 0));
    g.addColorStop(0.12, rgba(C.land, 0.045 * band));
    g.addColorStop(1, rgba(C.symbol, 0.11 * band));
    ctx.fillStyle = g;
    ctx.fill();

    // the threads: what corresponds, from step to step
    HOMO.forEach((route, i) => {
      const pts = [personaParts[route], flat(ENDS[route], L), jointAt(route, L), fiveAt(route, L),
        [tokens.PERSONA.x, tokens.PERSONA.y]];
      for (let j = 0; j < 4; j++) {
        const al = 0.34 * a * show(j + 1);
        if (al < 0.01 || !pts[j]) continue;
        const [xa, ya] = pts[j];
        const [xb, yb] = pts[j + 1];
        ctx.beginPath();
        ctx.moveTo(xa, ya);
        ctx.quadraticCurveTo((xa + xb) / 2 + Math.sin(time * 0.6 + i * 1.3 + j) * 10,
          (ya + yb) / 2 + Math.cos(time * 0.5 + i * 0.7 + j) * 12, xb, yb);
        ctx.strokeStyle = rgba(mixRgb(C.land, C.symbol, (j + 1) / 4), al);
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.lineDashOffset = -time * 14;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });

    // 1: a silhouette, flat
    if (show(1) > 0.01) {
      const reveal = ease((since - STAGE_AT[1]) / 2);
      const color = rgba(mixRgb(C.land, C.symbol, 0.45), 0.8 * a);
      for (let i = 0; i < BODY.length; i += 3) {
        if (hash(i, 3) > reveal) continue;
        const [x, y] = flat(BODY[i], L);
        dot(x + Math.sin(time * 1.1 + i) * 0.5, y, 1.3 * L.ds, color);
      }
    }
    // 2: a skeleton
    BONES.forEach(([p, q], j) => {
      const r = ease((since - STAGE_AT[2] - j * 0.07) / 0.6);
      if (r <= 0.01) return;
      const A = jointAt(p, L);
      const B = jointAt(q, L);
      ctx.beginPath();
      ctx.moveTo(A[0], A[1]);
      ctx.lineTo(lerp(A[0], B[0], r), lerp(A[1], B[1], r));
      ctx.strokeStyle = rgba(C.symbol, 0.75 * a);
      ctx.lineWidth = 1.4 * L.ds + 0.2;
      ctx.stroke();
    });
    const s2 = show(2);
    if (s2 > 0.01) {
      const [hx, hy] = jointAt('head', L);
      ctx.beginPath();
      ctx.arc(hx, hy, 0.075 * L.k, 0, TAU);
      ctx.strokeStyle = rgba(C.symbol, 0.7 * s2 * a);
      ctx.stroke();
      Object.keys(JOINTS).forEach(name => {
        const [x, y] = jointAt(name, L);
        dot(x, y, 2 * L.ds, rgba(C.symbol, 0.9 * s2 * a));
      });
    }
    // 3: five points
    const s3 = show(3);
    if (s3 > 0.01) {
      ctx.beginPath();
      ['head', 'handL', 'footL', 'footR', 'handR'].forEach((route, i) => {
        const [x, y] = fiveAt(route, L);
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.strokeStyle = rgba(C.symbol, 0.22 * s3 * a);
      ctx.lineWidth = 1;
      ctx.stroke();
      HOMO.forEach(route => {
        const [x, y] = fiveAt(route, L);
        const r = 10 * L.ds;
        const gl = ctx.createRadialGradient(x, y, 0, x, y, r);
        gl.addColorStop(0, rgba(C.symbol, 0.35 * s3 * a));
        gl.addColorStop(1, rgba(C.symbol, 0));
        ctx.fillStyle = gl;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        dot(x, y, 3 * L.ds + 0.5, rgba(C.symbol, 0.95 * s3 * a));
      });
    }
    STAGE_LABEL.forEach((label, k) => caption([label], L.xs[k], L.foot + 16,
      a * ease((since - STAGE_AT[k] - 0.4) / 1), false));
  }

  // the matter itself, running down the chain (over her)
  function compressionOver(a, dt, since) {
    const L = chainLayout();
    if (since > 1) {
      spawnDebt += dt * 36 * ease((since - 1) / 2);
      while (spawnDebt >= 1) {
        spawnDebt--;
        spawnStream();
      }
    }
    for (let i = streams.length - 1; i >= 0; i--) {
      const s = streams[i];
      if (s.lost) {
        const l = s.lost;
        l.age += dt;
        l.vy += 240 * dt;
        l.x += l.vx * dt;
        l.y += l.vy * dt;
        if (l.age > 1.5) streams.splice(i, 1);
        else dot(l.x, l.y, 1.3 * (1 - l.age / 2) * L.ds, rgba(C.lost, 0.7 * (1 - l.age / 1.5) * a));
        continue;
      }
      if (since >= STAGE_AT[s.st + 1]) s.t += dt / s.dur;
      const A = stageAt(s, s.st, L);
      const B = stageAt(s, s.st + 1, L);
      const e = ease(s.t);
      const dx = B[0] - A[0];
      const dy = B[1] - A[1];
      const len = Math.hypot(dx, dy) || 1;
      const bump = Math.sin(Math.min(1, s.t) * Math.PI) * s.bump;
      const x = A[0] + dx * e - (dy / len) * bump;
      const y = A[1] + dy * e + (dx / len) * bump;
      if (s.fate === s.st && s.t >= 0.55) {
        s.lost = { x, y, vx: (dx / s.dur) * 0.35, vy: -10, age: 0 };
        continue;
      }
      if (s.t >= 1) {
        s.st++;
        s.t = 0;
        if (s.st === 4) {
          tokens.PERSONA.glow = Math.min(1, tokens.PERSONA.glow + 0.12);
          streams.splice(i, 1);
          continue;
        }
      }
      const color = s.st === 0 ? mixRgb(C.land, C.symbol, e) : C.symbol;
      dot(x, y, [1.9, 1.6, 1.4, 1.3][s.st] * L.ds, rgba(color, 0.9 * a));
    }
  }

  // ---- 3. the word ------------------------------------------------------------

  // An endless crowd, every person different, walking past her. The word
  // brings its idea of a person (a facsimile of squares) and tries to fit
  // each one: it bends towards them, never quite; what it leaves out lights
  // up. Then it tries to hold them all at once, and breaks
  const skull = (x, y, r = 0.075) => circle(x, y, r, 9);
  const legsFrom = y => [[0, y, 0.06, -0.26], [0.06, -0.26, 0.07, 0], [0, y, -0.06, -0.26], [-0.06, -0.26, -0.07, 0]];
  const TRUNK = [...skull(0, -0.92), [0, -0.845, 0, -0.5], [-0.07, -0.8, -0.06, -0.52], [0.07, -0.8, 0.06, -0.52],
    [-0.11, -0.8, 0.11, -0.8]];
  const ARMS = [[0.11, -0.8, 0.14, -0.64], [0.14, -0.64, 0.15, -0.48], [-0.11, -0.8, -0.14, -0.64],
    [-0.14, -0.64, -0.15, -0.48]];
  const LEGS = legsFrom(-0.5);
  // Feet on y = 0, an adult's head at y = -1; they face right
  const WALKERS = {
    child: { segs: [...skull(0, -0.86, 0.1), [0, -0.76, 0, -0.46], [-0.1, -0.72, 0.1, -0.72],
      [0.1, -0.72, 0.19, -0.84], [0.19, -0.84, 0.22, -0.98], [-0.1, -0.72, -0.13, -0.58],
      [-0.13, -0.58, -0.14, -0.44], ...legsFrom(-0.46)], n: 46, sc: 0.6, speed: 0.8 },
    elder: { segs: [...skull(0.13, -0.84), [0.1, -0.77, 0.04, -0.62], [0.04, -0.62, -0.01, -0.46],
      [0.08, -0.74, 0.18, -0.58], [0.18, -0.58, 0.25, -0.48], [0.25, -0.48, 0.3, 0], [0.06, -0.72, 0.02, -0.56],
      [0.02, -0.56, 0.06, -0.44], [-0.01, -0.46, 0.04, -0.24], [0.04, -0.24, 0.05, 0], [-0.01, -0.46, -0.07, -0.24],
      [-0.07, -0.24, -0.09, 0]], n: 60, sc: 0.92, speed: 0.35 },
    runner: { segs: [...skull(0.07, -0.92), [0.05, -0.84, 0, -0.5], [0.04, -0.79, 0.15, -0.67],
      [0.15, -0.67, 0.23, -0.77], [0.04, -0.79, -0.08, -0.65], [-0.08, -0.65, -0.17, -0.71], [0, -0.5, 0.16, -0.33],
      [0.16, -0.33, 0.15, -0.06], [0, -0.5, -0.1, -0.27], [-0.1, -0.27, -0.27, -0.32]], n: 62, sc: 1, speed: 2.4, bob: 3 },
    wheel: { segs: [...skull(0.01, -0.74), [-0.01, -0.665, -0.05, -0.4], [-0.05, -0.4, 0.16, -0.4],
      [0.16, -0.4, 0.19, -0.1], [0.19, -0.1, 0.25, -0.1], [-0.01, -0.62, 0.06, -0.47], [0.06, -0.47, 0.03, -0.32],
      [-0.12, -0.38, 0.15, -0.38], [-0.12, -0.38, -0.14, -0.66], [-0.14, -0.66, -0.2, -0.68],
      ...circle(-0.02, -0.2, 0.2, 14), ...circle(0.21, -0.04, 0.04, 6)], n: 80, sc: 1, speed: 1.1, bob: 0 },
    carrier: { segs: [...TRUNK, [0.11, -0.8, 0.14, -0.66], [0.14, -0.66, 0.03, -0.6], [-0.11, -0.8, -0.12, -0.66],
      [-0.12, -0.66, 0.05, -0.64], ...oval(0.07, -0.64, 0.1, 0.05, 10), ...skull(0.17, -0.69, 0.035), ...LEGS],
    n: 72, sc: 1, speed: 0.8 },
    dancer: { segs: [...TRUNK, [0.11, -0.8, 0.18, -0.95], [0.18, -0.95, 0.12, -1.08], [-0.11, -0.8, -0.18, -0.94],
      [-0.18, -0.94, -0.12, -1.07], [0, -0.5, 0.05, -0.25], [0.05, -0.25, 0.06, 0], [0, -0.5, -0.15, -0.37],
      [-0.15, -0.37, 0.03, -0.27]], n: 66, sc: 1, speed: 0.55 },
    tall: { segs: [...TRUNK, ...ARMS, ...LEGS, ...poly([[-0.12, -0.8], [-0.21, -0.79], [-0.22, -0.56], [-0.12, -0.56]])],
      n: 70, sc: 1.1, speed: 1.05 },
    pregnant: { segs: [...TRUNK, ...ARMS, ...LEGS, ...poly([[0.06, -0.7], [0.13, -0.62], [0.14, -0.54], [0.06, -0.47]])],
      n: 70, sc: 0.96, speed: 0.7 },
  };
  const WALKER_PTS = Object.fromEntries(Object.entries(WALKERS).map(([k, W]) => [k, figure(W.segs, W.n, 0.025)]));
  // the word's idea of a person
  const PROTO = figure([...TRUNK, ...ARMS, ...LEGS], 64, 0.012);
  const CROWD = ['child', 'elder', 'runner', 'wheel', 'carrier', 'dancer', 'tall', 'pregnant', 'child', 'runner'];
  let crowd = null;
  const fits = []; // who each attempt goes to (-1: her), chosen when it starts
  const grid = v => Math.round(v / 3) * 3;

  function crowdList() {
    const narrow = w < 520;
    if (crowd && crowd.narrow === narrow) return crowd.list;
    const n = narrow ? 6 : 10;
    crowd = { narrow, list: CROWD.slice(0, n).map((type, i) => ({
      type, W: WALKERS[type], dir: i % 2 ? -1 : 1, back: i % 3 === 2, u0: (i + 0.5) / n,
      ph: Math.random() * TAU, pts: WALKER_PTS[type].map(p => ({ ...p, ox: 0, oy: 0 })),
      scr: [], x: 0, foot: 0, hh: 0,
    })) };
    return crowd.list;
  }

  function wordLayout() {
    const narrow = w < 520;
    const th = Math.min(h * 0.44, w * 0.24, 200);
    return { narrow, th, gy: h * 0.94, ty: Math.max(28, h * 0.12), ds: clamp(th / 200 + 0.2, 0.55, 1) };
  }

  function wordCast() {
    const L = wordLayout();
    return {
      persona: { x: w * 0.5, y: L.gy, hgt: L.th, yaw: 0, alpha: 1, exch: 0.35, lens: 0, beat: 0.6, turn: 0.3 },
      tokens: { PERSONA: { x: w * 0.5, y: L.ty, size: L.narrow ? 11 : 14, alpha: 1 } },
    };
  }

  function word(a, dt, since) {
    const L = wordLayout();
    const list = crowdList();
    ctx.strokeStyle = rgba(C.land, 0.15 * a);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.03, L.gy + 3);
    ctx.lineTo(w * 0.97, L.gy + 3);
    ctx.stroke();
    [true, false].forEach(backRow => list.forEach(f => {
      if (f.back !== backRow) return;
      const hh = L.th * f.W.sc * (f.back ? 0.8 : 1);
      const x = wrap(f.u0 + f.dir * f.W.speed * 0.028 * since, -0.12, 1.12) * w;
      const foot = L.gy - (f.back ? L.th * 0.06 : 0);
      const bob = -Math.abs(Math.sin(time * (2 + f.W.speed * 2) + f.ph)) * hh * 0.012 * (f.W.bob ?? 1);
      const al = (f.back ? 0.42 : 0.85) * a;
      f.x = x;
      f.foot = foot;
      f.hh = hh;
      f.scr.length = 0;
      f.pts.forEach(p => {
        const [px, py] = nudge(p, x + p.nx * hh * f.dir + Math.sin(time * 1.3 + p.phase) * 0.8, foot + p.ny * hh + bob, 70, 18);
        f.scr.push([px, py]);
        dot(px, py, p.size * 0.8 * L.ds, rgba(p.green ? C.land2 : C.land, al));
      });
    }));
  }

  function fitTarget(n, list) {
    if (fits[n] !== undefined) return fits[n];
    if (n === 0) return (fits[n] = -1);
    const prev = fitTarget(n - 1, list);
    let best = -1;
    let bestD = Infinity;
    list.forEach((f, i) => {
      if (f.back || i === prev || f.x < w * 0.12 || f.x > w * 0.88) return;
      const d = Math.abs(f.x - w * 0.5);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return (fits[n] = best);
  }
  function fitGeom(t, list) {
    if (t < 0) {
      const pts = [];
      for (let i = 0; i < BODY.length; i += 3) pts.push([BODY[i].sx, BODY[i].sy]);
      return { x: persona.x, foot: persona.y, hh: persona.hgt, pts };
    }
    const f = list[t];
    return { x: f.x, foot: f.foot, hh: f.hh, pts: f.scr };
  }
  function nearest(pts, x, y) {
    let best = null;
    let bd = Infinity;
    pts.forEach(q => {
      const d = (q[0] - x) ** 2 + (q[1] - y) ** 2;
      if (d < bd) {
        bd = d;
        best = q;
      }
    });
    return best || [x, y];
  }

  // the word's attempts, over the crowd and her
  function wordOver(a, dt, since) {
    const L = wordLayout();
    const list = crowdList();
    const tok = tokens.PERSONA;
    const u = since - 1.6;
    if (u < 0) return;
    const CYCLE = 14;
    const cyc = Math.floor(u / CYCLE);
    const c = u - cyc * CYCLE;
    if (c >= 13.6) return;
    const T = j => fitGeom(fitTarget(cyc * 3 + j, list), list);
    const base = (G, p) => [G.x + p.nx * G.hh, G.foot + p.ny * G.hh];
    const hullC = [w * 0.5, L.gy - L.th * 0.5];
    const hull = i => {
      const an = (i / PROTO.length) * TAU - Math.PI / 2 + time * 0.06;
      return [hullC[0] + Math.cos(an) * w * 0.45, hullC[1] + Math.sin(an) * L.th * 0.72];
    };
    const stage = c < 1.2 ? 'unfold' : c < 9.3 ? 'fit' : c < 11 ? 'stretch' : c < 12.2 ? 'tear' : 'fold';
    let G = null;
    let from = null;
    let morph = 0;
    let q = 0;
    if (stage === 'unfold') G = T(0);
    if (stage === 'fit') {
      const j = Math.min(2, Math.floor((c - 1.2) / 2.7));
      q = c - 1.2 - j * 2.7;
      G = T(j);
      from = j > 0 ? T(j - 1) : null;
      morph = 0.6 * ease((q - 0.6) / 0.8) * (1 - ease((q - 2.2) / 0.45));
    }
    const G2 = stage === 'stretch' || stage === 'tear' || stage === 'fold' ? T(2) : null;
    let alpha = 1;
    const pos = PROTO.map((p, i) => {
      if (stage === 'unfold') {
        const e = ease((c - (i / PROTO.length) * 0.3) / 0.9);
        const [bx, by] = base(G, p);
        return [lerp(tok.x, bx, e), lerp(tok.y, by, e)];
      }
      if (stage === 'fit') {
        let [bx, by] = base(G, p);
        if (from) {
          const [fx, fy] = base(from, p);
          const e = ease(q / 0.7);
          bx = lerp(fx, bx, e);
          by = lerp(fy, by, e);
        }
        if (morph > 0.01) {
          const [nx, ny] = nearest(G.pts, bx, by);
          bx = lerp(bx, nx, morph);
          by = lerp(by, ny, morph);
        }
        return [bx, by];
      }
      const [bx, by] = base(G2, p);
      const [hx, hy] = hull(i);
      if (stage === 'stretch') {
        const e = ease((c - 9.3) / 1.3);
        return [lerp(bx, hx, e), lerp(by, hy, e)];
      }
      const t = Math.min(c, 12.2) - 11;
      const ox = hx - hullC[0];
      const oy = hy - hullC[1];
      const ol = Math.hypot(ox, oy) || 1;
      let x = hx + (ox / ol) * 70 * t;
      let y = hy + (oy / ol) * 40 * t + 150 * t * t;
      alpha = 1 - 0.65 * ease(t / 1.2);
      if (stage === 'fold') {
        const e = ease((c - 12.2) / 1.3);
        x = lerp(x, tok.x, e);
        y = lerp(y, tok.y, e);
        alpha *= 1 - ease((c - 12.9) / 0.7);
      }
      return [x, y];
    });
    if (stage === 'fold' && c > 13.2) tok.glow = Math.max(tok.glow, 0.8);

    // the word points at what it is trying to hold
    if (G) beam(tok.x, tok.y + tok.size * 1.5, G.x, G.foot - G.hh * 1.08, C.symbol, 0.45 * a);
    if (stage === 'stretch') {
      const e = ease((c - 9.3) / 1.3);
      beam(tok.x, tok.y + tok.size * 1.5, hullC[0], hullC[1] - L.th * 0.72, C.symbol, 0.45 * a * e);
      ctx.beginPath();
      pos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.strokeStyle = rgba(C.symbol, 0.3 * e * a);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // what the word leaves out
    if (stage === 'fit' && morph > 0.05) {
      const thr = G.hh * 0.05;
      G.pts.forEach(([x, y]) => {
        let bd = Infinity;
        pos.forEach(([sx, sy]) => {
          const d = (sx - x) ** 2 + (sy - y) ** 2;
          if (d < bd) bd = d;
        });
        const k = clamp((Math.sqrt(bd) - thr) / (G.hh * 0.07)) * (morph / 0.6);
        if (k > 0.05) dot(x, y, 2.2 * L.ds, rgba(C.selfGlow, 0.8 * k * a));
      });
    }
    const size = 2.6 * L.ds + 0.4;
    pos.forEach(([x, y]) => square(grid(x), grid(y), size, rgba(C.symbol, 0.9 * alpha * a)));
  }

  // ---- 4. the number ------------------------------------------------------------

  // "1" in the middle of a ring of things. Each one, in turn, is framed and
  // gives up a single point, which flies to the 1: and the 1 is still 1.
  // The things stay as they were. In the end all of them at once
  const THING_SEGS = {
    chair: [[-0.22, -1, -0.22, -0.45], [-0.22, -0.45, 0.26, -0.45], [-0.22, -0.45, -0.22, 0], [0.26, -0.45, 0.26, 0],
      [-0.22, -0.74, -0.15, -0.74], [-0.22, -1, -0.15, -1.01]],
    house: [[-0.4, 0, -0.4, -0.55], [0.4, 0, 0.4, -0.55], [-0.4, 0, 0.4, 0], [-0.5, -0.5, 0, -0.95], [0, -0.95, 0.5, -0.5],
      [-0.1, 0, -0.1, -0.3], [0.1, 0, 0.1, -0.3], [-0.1, -0.3, 0.1, -0.3],
      ...poly([[0.18, -0.4], [0.32, -0.4], [0.32, -0.26], [0.18, -0.26], [0.18, -0.4]])],
    star: poly(Array.from({ length: 11 }, (_, i) => {
      const an = (i / 10) * TAU - Math.PI / 2;
      const r = i % 2 ? 0.2 : 0.48;
      return [Math.cos(an) * r, -0.5 + Math.sin(an) * r];
    })),
    dog: [[-0.32, -0.4, 0.22, -0.4], [-0.26, -0.4, -0.29, 0], [-0.16, -0.4, -0.13, 0], [0.12, -0.4, 0.1, 0],
      [0.2, -0.4, 0.23, 0], [0.22, -0.4, 0.34, -0.62], [0.34, -0.62, 0.48, -0.56], [0.34, -0.62, 0.3, -0.7],
      [-0.32, -0.4, -0.44, -0.6]],
    drop: poly(Array.from({ length: 25 }, (_, i) => {
      const t = (i / 24) * TAU;
      return [0.32 * Math.sin(t) * Math.sin(t / 2), -0.5 - 0.48 * Math.cos(t)];
    })),
    planet: [...circle(0, -0.5, 0.3, 14), ...oval(0, -0.5, 0.52, 0.1, 18)],
    flower: [[0, 0, 0, -0.6], [0, -0.3, 0.16, -0.42], [0, -0.42, -0.14, -0.5], ...circle(0, -0.76, 0.16, 12),
      ...circle(0, -0.76, 0.05, 5)],
  };
  const THING_PTS = Object.fromEntries(Object.entries(THING_SEGS)
    .map(([k, segs]) => [k, figure(segs, k === 'planet' || k === 'house' ? 70 : 56, 0.02)]));
  THING_PTS.stone = Array.from({ length: 46 }, () => {
    const an = Math.random() * TAU;
    const r = Math.sqrt(Math.random()) * (1 + 0.12 * Math.sin(3 * an + 1));
    return { nx: Math.cos(an) * r * 0.34, ny: -0.2 + Math.sin(an) * r * 0.18, ox: 0, oy: 0,
      size: 1.2 + Math.random() * 1.4, phase: Math.random() * TAU, green: Math.random() < 0.5 };
  });
  // the box round each thing: half its width, and its top (a fraction of its size)
  const FRAME = { chair: [0.3, 1.02], persona: [0.2, 1], life: [0.55, 0.85], house: [0.52, 0.96], star: [0.5, 0.98],
    dog: [0.5, 0.72], drop: [0.32, 0.98], stone: [0.38, 0.4], planet: [0.55, 0.82], flower: [0.2, 0.94] };
  const THINGS = ['chair', 'persona', 'life', 'house', 'star', 'dog', 'drop', 'stone', 'planet', 'flower'];
  let counts = null;  // when each thing gives its point: [[thing, time]]
  let countsSeen = 0; // up to when the arrivals have lit the 1

  function ringLayout() {
    const narrow = w < 520;
    const rx = Math.min(w * 0.41, 450);
    return { narrow, cx: w * 0.5, cy: h * 0.5, rx, ry: Math.min(h * 0.3, rx * 0.42),
      S: Math.min(h * 0.22, rx * 0.36, 100), n: narrow ? 7 : 10 };
  }
  // the ring turns slowly; the person is at the front when i names her
  function ringSlot(i, R, since) {
    const th = Math.PI / 2 + (TAU / R.n) * (i - 1) + 0.045 * (since - 19);
    const depth = (Math.sin(th) + 1) / 2;
    const size = R.S * lerp(0.68, 1.12, depth);
    return { x: R.cx + Math.cos(th) * R.rx, foot: R.cy + Math.sin(th) * R.ry + size * 0.45, size, depth };
  }
  const appearAt = i => (i === 1 ? 0 : i === 0 ? 1 : i === 2 ? 2 : 2.4 + (i - 3) * 0.45);
  function countList(n) {
    if (counts && counts.n === n) return counts.list;
    const list = [];
    let t = 5;
    for (let i = 0; i < n; i++) {
      list.push([i, t]);
      t += i < 3 ? 1.5 : 1.05;
    }
    [0, 1, 2].forEach((i, k) => list.push([i, 17.8 + k * 0.8])); // una silla, una persona, una vida
    for (let b = 21.6; b < 400; b += 4.5) for (let i = 0; i < n; i++) list.push([i, b + i * 0.05]);
    counts = { n, list };
    return list;
  }
  function frameOf(i, s) {
    const kind = THINGS[i];
    if (kind === 'persona') {
      return { x: persona.x, cy: persona.y - persona.hgt * 0.5, hw: persona.hgt * 0.2, hh: persona.hgt * 0.5,
        top: persona.y - persona.hgt };
    }
    const [hw, top] = FRAME[kind];
    const y0 = s.foot - s.size * top;
    const y1 = kind === 'life' ? s.foot - s.size * 0.2 : s.foot;
    return { x: s.x, cy: (y0 + y1) / 2, hw: s.size * hw, hh: (y1 - y0) / 2, top: y0 };
  }

  function numberCast(since) {
    const R = ringLayout();
    const s = ringSlot(1, R, since);
    return {
      persona: { x: s.x, y: s.foot, hgt: s.size * 1.02, yaw: 0, alpha: 0.4 + 0.6 * s.depth, exch: 0.3, lens: 0,
        beat: 0.6, turn: 0.4 },
      tokens: { ONE: { x: R.cx, y: R.cy, size: R.narrow ? 13 : 17, alpha: since > 0.2 ? 1 : 0 } },
    };
  }

  function number(a, dt, since) {
    const R = ringLayout();
    const one = tokens.ONE;
    const lit = new Array(R.n).fill(0);
    countList(R.n).forEach(([i, tc]) => {
      const q = since - tc;
      if (q >= 0 && q < 2.4) lit[i] = Math.max(lit[i], ease(q / 0.3) * (1 - ease((q - 1.6) / 0.8)));
    });
    ctx.beginPath();
    ctx.ellipse(R.cx, R.cy, R.rx, R.ry, 0, 0, TAU);
    ctx.strokeStyle = rgba(C.abstract, 0.1 * a);
    ctx.lineWidth = 1;
    ctx.stroke();
    [...Array(R.n).keys()].map(i => ({ i, s: ringSlot(i, R, since) }))
      .sort((p, q) => p.s.depth - q.s.depth)
      .forEach(({ i, s }) => {
        const kind = THINGS[i];
        const show = ease((since - appearAt(i)) / 1.2);
        if (show <= 0.01) return;
        // every one of them is a 1
        ctx.beginPath();
        ctx.moveTo(one.x, one.y);
        ctx.lineTo(s.x, s.foot - s.size * 0.5);
        ctx.strokeStyle = rgba(C.abstract, (0.06 + 0.2 * lit[i]) * show * a);
        ctx.setLineDash([3, 6]);
        ctx.lineDashOffset = -time * 12;
        ctx.stroke();
        ctx.setLineDash([]);
        const al = (0.35 + 0.55 * s.depth) * show * a;
        if (kind === 'life') drawLife(s.x, s.foot - s.size * 0.45, s.size * 1.05, s.size * 0.42, al, i);
        else if (kind !== 'persona') drawThing(THING_PTS[kind], s.x, s.foot, s.size, al, lit[i]);
      });
  }

  // the frames, the points that fly to the 1, and the 1 taking them
  function numberOver(a, dt, since) {
    const R = ringLayout();
    const one = tokens.ONE;
    countList(R.n).forEach(([i, tc]) => {
      const q = since - tc;
      const arrive = tc + 1.35;
      if (arrive > countsSeen && arrive <= since) one.glow = 1;
      if (q >= 1.35 && q < 2.45) {
        const v = (q - 1.35) / 1.1;
        ctx.beginPath();
        ctx.arc(one.x, one.y, one.size * 1.6 + v * 60, 0, TAU);
        ctx.strokeStyle = rgba(C.abstract, (1 - v) * 0.35 * a);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      if (q < 0 || q > 2.4) return;
      const F = frameOf(i, ringSlot(i, R, since));
      const f = 1 + 0.6 * (1 - ease(q / 0.45));
      const al = ease(q / 0.2) * (1 - ease((q - 1.6) / 0.8)) * a;
      const bx = F.hw * f + 5;
      const by = F.hh * f + 5;
      ctx.strokeStyle = rgba(C.abstract, 0.85 * al);
      ctx.lineWidth = 1.4;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
        const x = F.x + sx * bx;
        const y = F.cy + sy * by;
        ctx.beginPath();
        ctx.moveTo(x, y - sy * 7);
        ctx.lineTo(x, y);
        ctx.lineTo(x - sx * 7, y);
        ctx.stroke();
      });
      if (q > 0.45) {
        // and it is 1
        ctx.font = `600 11px ${MONO}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = rgba(C.abstract, ease((q - 0.45) / 0.3) * (1 - ease((q - 1.9) / 0.5)) * a);
        ctx.fillText('1', F.x, F.cy - by - 4);
      }
      if (q > 0.45 && q < 1.35) {
        const mx = (F.x + one.x) / 2 + (F.cy - one.y) * 0.25;
        const my = (F.cy + one.y) / 2 - Math.abs(F.x - one.x) * 0.12;
        [0, 0.05, 0.1].forEach((lag, k) => {
          const t = ease((q - 0.45 - lag) / 0.9);
          if (t <= 0) return;
          const x = (1 - t) * (1 - t) * F.x + 2 * (1 - t) * t * mx + t * t * one.x;
          const y = (1 - t) * (1 - t) * F.cy + 2 * (1 - t) * t * my + t * t * one.y;
          dot(x, y, 2.6 - k * 0.6, rgba(k ? C.abstract : C.selfGlow, (1 - k * 0.35) * a));
        });
      }
    });
    countsSeen = since;
  }

  // ---- 5-7. the space of symbols ---------------------------------------------

  // Above, the plane of symbols: the four that point at the world in front,
  // the ideas behind. Below, the world, each thing under its symbol: her,
  // a chair, a house, a life. rise: 0 → 1 as the plane lifts off
  const RING_AT = [155, 115, 65, 25, 215, 270, 325].map(d => (d * Math.PI) / 180);
  function spaceLayout(rise) {
    const cx = w * 0.5;
    const gap = Math.min(w * 0.22, 170);
    const scale = Math.min(gap * 0.62, h * 0.24, 110);
    const groundY = h * 0.92;
    const planeY = h * lerp(0.5, 0.29, rise);
    const size = w < 520 ? 10 : 12;
    const rx = Math.min(w * 0.46, 440);
    const ry = Math.max(rx * 0.22, size * 5);
    const nodes = RING_AT.map((an, i) => ({
      x: cx + Math.cos(an) * rx * 0.82,
      y: planeY + Math.sin(an) * ry * 0.82,
      size: i < 4 ? size : size - 1,
    }));
    const xs = nodes.slice(0, 4).map(n => n.x);
    nodes.forEach((n, i) => {
      n.x += Math.sin(time * 0.5 + i) * 4;
      n.y += Math.cos(time * 0.4 + i * 2) * 3;
    });
    return { cx, gap, scale, groundY, planeY, rx, ry, xs, nodes, core: { x: cx, y: planeY } };
  }
  const worldTops = L => [1.2, 0.95, 1, 0.6].map((k, i) => [L.xs[i], L.groundY - L.scale * k]);

  function drawWorld(L, a, steps = 0, tint = null, dx = 0, dy = 0) {
    const s = L.scale;
    const g = L.groundY + dy;
    if (!tint) {
      ctx.strokeStyle = rgba(C.land, 0.18 * a);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w * 0.06, g + 4);
      ctx.lineTo(w * 0.94, g + 4);
      ctx.stroke();
    }
    drawThing(THING_PTS.chair, L.xs[1] + dx, g, s * 0.92, a, 0, tint);
    drawThing(THING_PTS.house, L.xs[2] + dx, g, s * 0.98, a, 0, tint);
    drawLife(L.xs[3] + dx, g - s * 0.3, s * 0.95, s * 0.3, a, 3, steps, tint);
  }

  function drawPlane(L, a) {
    const g = ctx.createRadialGradient(L.cx, L.planeY, 4, L.cx, L.planeY, L.rx);
    g.addColorStop(0, rgba(C.abstract, 0.1 * a));
    g.addColorStop(1, rgba(C.abstract, 0.02 * a));
    [1, 0.66, 0.33].forEach((f, i) => {
      ctx.beginPath();
      ctx.ellipse(L.cx, L.planeY, L.rx * f, L.ry * f, 0, 0, Math.PI * 2);
      if (i === 0) {
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.strokeStyle = rgba(C.abstract, (i ? 0.12 : 0.35) * a);
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }

  // An arm of the mind, reaching out to a symbol: a curve that sways, drawn
  // up to `grow` of its length, with impulses running outwards
  function arm(x0, y0, x1, y1, grow, alpha, seed) {
    if (grow <= 0.01 || alpha <= 0.01) return;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const nx = -(y1 - y0) / (len || 1);
    const ny = (x1 - x0) / (len || 1);
    const bend = Math.sin(time * 0.8 + seed * 2.3) * len * 0.16;
    const mx = (x0 + x1) / 2 + nx * bend;
    const my = (y0 + y1) / 2 + ny * bend;
    const at = t => [(1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1,
      (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1];
    const stroke = (width, al) => {
      ctx.beginPath();
      for (let k = 0; k <= 28; k++) {
        const [x, y] = at((k / 28) * grow);
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rgba(C.mind, al);
      ctx.lineWidth = width;
      ctx.stroke();
    };
    stroke(5, 0.08 * alpha);
    stroke(1.4, 0.55 * alpha);
    const u = ((time * 0.45 + seed * 0.37) % 1) * grow;
    const [px, py] = at(u);
    dot(px, py, 2.2, rgba(C.mind, 0.9 * alpha * Math.sin((u / grow) * Math.PI)));
  }

  // The mind itself: a glow with a swarm turning inside it
  function drawCore(x, y, r, alpha, shift = 0) {
    if (alpha <= 0.01) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    g.addColorStop(0, rgba(C.mind, 0.7 * alpha));
    g.addColorStop(0.35, rgba(C.abstract, 0.25 * alpha));
    g.addColorStop(1, rgba(C.abstract, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
    for (let i = 0; i < 28; i++) {
      const tilt = (i % 4) * 0.8;
      const t = time * (0.9 + (i % 5) * 0.15) + i * 1.7;
      const ox = Math.cos(t) * r * (0.45 + (i % 3) * 0.22);
      const oy = Math.sin(t) * r * 0.5 * Math.cos(tilt);
      dot(x + ox * Math.cos(tilt) - oy * Math.sin(tilt) * 0.4, y + oy + ox * Math.sin(tilt) * 0.3,
        1 + (i % 3) * 0.5, rgba(C.mind, (0.5 + 0.5 * Math.sin(t * 1.3)) * alpha));
    }
    dot(x, y, r * 0.18 + Math.sin(time * 2.2) * 0.6, rgba(mixRgb(C.selfGlow, C.abstract, shift), 0.95 * alpha));
  }

  // When the ideas are born (seconds into the loop) and between which two
  // symbols: they come out of their talk
  const BIRTH = { IDEA: [3, 'PERSONA', 'ONE'], SET: [5.5, 'ONE', 'FT'], CONCEPTO: [8, 'CASA', 'IDEA'] };
  const PACKET_EVERY = 0.22; // a message between two symbols every...
  const PACKET_TRIP = 1.1;   // ...and how long it takes to arrive
  const GLYPHS = '·1x∂{}→≈aλ0f=';
  const AMALGAMS = [['PERSONA', 'ONE'], ['CASA', 'FT'], ['IDEA', 'CONCEPTO']];
  let packetsSeen = -1;

  function spaceTimes() {
    return {
      st: spaceStart === null ? 0 : clock - spaceStart,
      lt: loopStart === null ? -1 : clock - loopStart,
      at: alienStart === null ? -1 : clock - alienStart,
    };
  }
  const scrambleAt = at => (at < 0 ? 0 : ease((at - 6.8) / 1.5) * (1 - ease((at - 15.5) / 1.5)));

  function spaceCast() {
    const { st, lt, at } = spaceTimes();
    const L = spaceLayout(ease(st / 3));
    const tops = worldTops(L);
    const scr = scrambleAt(at);
    const cast = {};
    RING.forEach((name, i) => {
      const n = L.nodes[i];
      const t = { x: n.x, y: n.y, size: n.size * (1 - 0.15 * scr), scramble: scr };
      if (i < 4) {
        // they rise from their things (the 1 is there already, and flies)
        t.alpha = st > 0.6 + i * 0.45 || tokens[name].alpha > 0.5 ? 1 : 0;
        t.from = { x: tops[i][0], y: tops[i][1] };
        t.rate = 2.6;
      } else {
        const [born, p, q] = BIRTH[name];
        t.alpha = lt >= born ? 1 : 0;
        t.from = { x: (tokens[p].x + tokens[q].x) / 2, y: (tokens[p].y + tokens[q].y) / 2 };
      }
      cast[name] = t;
    });
    return {
      persona: { x: L.xs[0], y: L.groundY, hgt: L.scale * 1.2, yaw: 0, alpha: 1, exch: 0.4, lens: 0, beat: 0.5, turn: 0.35 },
      tokens: cast,
    };
  }

  // the n-th message between two symbols
  function packet(n) {
    const t0 = 0.5 + n * PACKET_EVERY;
    const live = RING.filter((name, i) => i < 4 || t0 >= BIRTH[name][0]);
    const p = live[Math.floor(hash(n, 1) * live.length)];
    let q = live[Math.floor(hash(n, 2) * live.length)];
    if (q === p) q = live[(live.indexOf(p) + 1) % live.length];
    return { t0, p, q, glyph: GLYPHS[Math.floor(hash(n, 3) * GLYPHS.length)] };
  }
  // a way across the plane, bowed towards its middle
  function across(P, Q, L, u) {
    const cx = lerp((P.x + Q.x) / 2, L.cx, 0.45);
    const cy = lerp((P.y + Q.y) / 2, L.planeY, 0.45);
    return [(1 - u) * (1 - u) * P.x + 2 * (1 - u) * u * cx + u * u * Q.x,
      (1 - u) * (1 - u) * P.y + 2 * (1 - u) * u * cy + u * u * Q.y];
  }

  // The plane, smaller, inside itself, and again
  function drawRecursion(L, al) {
    if (al <= 0.01) return;
    for (let k = 1; k <= 3; k++) {
      const f = 0.36 ** k;
      const spin = time * 0.15 * k;
      const rx = L.rx * f;
      const ry = L.ry * f;
      const a = al / k;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(L.cx, L.planeY, rx, ry, 0, 0, TAU);
      ctx.strokeStyle = rgba(C.abstract, 0.4 * a);
      ctx.stroke();
      const pts = RING_AT.map(an => [L.cx + Math.cos(an + spin) * rx * 0.82, L.planeY + Math.sin(an + spin) * ry * 0.82]);
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.strokeStyle = rgba(C.abstract, 0.22 * a);
      ctx.stroke();
      pts.forEach(([x, y], i) => {
        const bw = Math.max(3, 40 * f);
        const bh = Math.max(2, 16 * f);
        ctx.strokeStyle = rgba(i === 0 || i === 2 ? C.symbol : C.abstract, 0.7 * a);
        ctx.strokeRect(x - bw / 2, y - bh / 2, bw, bh);
      });
    }
  }

  // A symbol that points at itself
  function selfLoop(o, al, seed) {
    if (al <= 0.01) return;
    ctx.font = `600 ${o.size}px ${MONO}`;
    const half = Math.max(48, ctx.measureText(TOKENS[RING[seed]][0]).width + 32) / 2;
    const r = o.size * 1.25;
    const cx = o.x + half - 2;
    const cy = o.y - o.size * 1.5 - r * 0.55;
    const from = Math.PI * 0.62;
    const to = Math.PI * 2.32;
    ctx.beginPath();
    ctx.arc(cx, cy, r, from, to);
    ctx.strokeStyle = rgba(C.abstract, 0.65 * al);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.lineDashOffset = -time * 10;
    ctx.stroke();
    ctx.setLineDash([]);
    const ex = cx + Math.cos(to) * r;
    const ey = cy + Math.sin(to) * r;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - 5, ey - 3);
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - 1, ey - 6);
    ctx.stroke();
    const u = from + ((time * 0.9 + seed) % 1) * (to - from);
    dot(cx + Math.cos(u) * r, cy + Math.sin(u) * r, 1.8, rgba(C.symbol, 0.9 * al));
  }

  // The strange loop: a Möbius strip round the plane, through the symbols.
  // What runs along its edge comes back on the other side
  function drawMobius(L, al) {
    if (al <= 0.01) return;
    const R = 0.82;
    const half = 0.17;
    const rot = time * 0.12;
    const at = (u, v) => {
      const r = R + v * half * Math.cos(u / 2);
      const X = r * Math.cos(u + rot);
      const Z = r * Math.sin(u + rot);
      const Y = v * half * Math.sin(u / 2);
      return [L.cx + X * L.rx, L.planeY + Z * L.ry - Y * L.rx * 0.55, (Z + 1) / 2];
    };
    for (let k = 0; k < 28; k++) {
      const u = (k / 28) * TAU;
      const p = at(u, -1);
      const q = at(u, 1);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.strokeStyle = rgba(C.abstract, (0.05 + 0.16 * (p[2] + q[2]) / 2) * al);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    const N = 160;
    let prev = at(0, 1);
    for (let k = 1; k <= N; k++) {
      const cur = at((k / N) * 2 * TAU, 1); // one edge, twice round
      ctx.beginPath();
      ctx.moveTo(prev[0], prev[1]);
      ctx.lineTo(cur[0], cur[1]);
      ctx.strokeStyle = rgba(C.abstract, (0.15 + 0.5 * cur[2]) * al);
      ctx.lineWidth = 0.8 + cur[2] * 0.9;
      ctx.stroke();
      prev = cur;
    }
    for (let m = 0; m < 2; m++) {
      const p = at((time * 0.5 + m * TAU) % (2 * TAU), 1);
      dot(p[0], p[1], 2.4, rgba(C.symbol, 0.9 * al));
    }
  }

  function space(a) {
    const { st, lt, at } = spaceTimes();
    const L = spaceLayout(ease(st / 3));
    const tops = worldTops(L);
    // how much the symbols look down at the world: less as they talk among
    // themselves, and fully again at the end, when they point at it
    let down = lt < 0 ? 1 : lerp(1, 0.3, ease(lt / 3));
    if (at >= 0) down = lerp(down, 1, ease((at - 15.5) / 2));
    // our world, one of the many ways it could be
    if (at > 18) {
      const g = ease((at - 18.5) / 2.5);
      [[-1, C.abstract], [1, C.symbol]].forEach(([side, color], k) => {
        const dx = side * w * 0.016 * g * (1 + 0.3 * Math.sin(time * 0.7 + k));
        const dy = -h * 0.016 * g * (k + 1);
        drawWorld(L, a * 0.22 * g, 0, color, dx, dy);
        drawPersona({ ...persona, x: persona.x + dx, y: persona.y + dy }, a * 0.25 * g, color);
      });
    }
    drawWorld(L, a * (0.75 + 0.25 * down), ease((st - 6) / 2));
    drawPlane(L, a * ease(st / 1.5));
    RING.slice(0, 4).forEach((name, i) => {
      const o = tokens[name];
      const al = 0.65 * a * o.alpha * ease((st - 2.4 - i * 0.35) / 1.4) * down;
      beam(o.x, o.y + o.size * 1.5, tops[i][0], tops[i][1] - 6, TOKENS[name][1], al);
    });
    if (lt < 0) return;

    // the loop: they talk, point at themselves, hold copies of their plane,
    // learn, and twist into a strange loop
    const awake = at < 0 ? 0 : ease(at / 2);
    drawRecursion(L, ease((lt - 4) / 2.5) * (1 - awake));
    const mob = ease((lt - 13) / 4) * (at < 0 ? 1 : lerp(1, 0.35, ease(at / 3)));
    drawMobius(L, a * mob);
    const weight = {};
    const done = Math.floor((lt - 0.5 - PACKET_TRIP) / PACKET_EVERY);
    for (let n = 0; n <= done; n++) {
      const { p, q } = packet(n);
      const key = p < q ? `${p} ${q}` : `${q} ${p}`;
      weight[key] = (weight[key] || 0) + 1;
    }
    Object.entries(weight).forEach(([key, n]) => {
      const [p, q] = key.split(' ').map(k => tokens[k]);
      ctx.beginPath();
      for (let k = 0; k <= 16; k++) {
        const [x, y] = across(p, q, L, k / 16);
        if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = rgba(C.abstract, Math.min(0.5, 0.06 + n * 0.03) * p.alpha * q.alpha * (1 - 0.45 * mob) * a);
      ctx.lineWidth = 0.5 + Math.min(3, n * 0.2);
      ctx.stroke();
    });
    ctx.font = `500 10px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let n = Math.max(0, done); n <= Math.floor((lt - 0.5) / PACKET_EVERY); n++) {
      const pk = packet(n);
      const u = (lt - pk.t0) / PACKET_TRIP;
      if (u < 0 || u >= 1) continue;
      const [x, y] = across(tokens[pk.p], tokens[pk.q], L, ease(u));
      const [, color] = TOKENS[pk.p];
      ctx.fillStyle = rgba(color, Math.sin(u * Math.PI) * 0.95 * a);
      ctx.fillText(pk.glyph, x, y);
    }
    for (let n = Math.max(0, done - 6); n <= done; n++) {
      const pk = packet(n);
      const end = pk.t0 + PACKET_TRIP;
      if (end > packetsSeen && end <= lt) tokens[pk.q].glow = Math.max(tokens[pk.q].glow, 0.6);
    }
    packetsSeen = lt;
    selfLoop(tokens.FT, ease((lt - 2.5) / 1.5) * tokens.FT.alpha * a, 3);
    selfLoop(tokens.CONCEPTO, ease((lt - 10) / 1.5) * tokens.CONCEPTO.alpha * a, 6);
    if (lt > 17) halo(L.cx, L.planeY, 50, 0.2 * ease((lt - 17) / 4) * (1 - awake) * a); // something new
    if (at < 0) return;

    // a mind lights up among them and reaches for them; they fuse, turn
    // unreadable, and point at our world again
    RING.forEach((name, i) => {
      const o = tokens[name];
      arm(L.cx, L.planeY, o.x, o.y, ease((at - 0.8 - i * 0.25) / 1.6), a * o.alpha, i);
    });
    drawCore(L.cx, L.planeY, w < 520 ? 18 : 26, a * ease(at / 1.6));
    const am = ease((at - 2.5) / 2) * (1 - 0.6 * ease((at - 16) / 2));
    if (am > 0.01) {
      AMALGAMS.forEach(([p, q], k) => {
        const P = tokens[p];
        const Q = tokens[q];
        const f = 0.5 + 0.22 * Math.sin(time * 0.45 + k * 2);
        const x = lerp(lerp(P.x, Q.x, f), L.cx, 0.3);
        const y = lerp(lerp(P.y, Q.y, f), L.planeY, 0.3);
        const r = 11 + 3 * Math.sin(time * 1.3 + k);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
        g.addColorStop(0, rgba(k % 2 ? C.symbol : C.abstract, 0.3 * am * a));
        g.addColorStop(1, rgba(C.abstract, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
        for (let j = 0; j < 16; j++) {
          const an = time * (1.2 + (j % 3) * 0.3) + j * 0.7 + k;
          const rr = r * (0.3 + (j % 4) * 0.22);
          dot(x + Math.cos(an) * rr, y + Math.sin(an) * rr * 0.6, 1.3,
            rgba(j % 2 ? C.symbol : C.abstract, 0.85 * am * a));
        }
      });
    }
  }

  // ---- the agent's cell (phase 8) ----------------------------------------

  // The symbols rebuild a facsimile of the world, and what they rebuild is
  // her: a room in 3D, coarse, every point snapped to a grid (squares, not
  // the round dots of the real world). A desk against the back wall, a
  // computer, a door on the left that does not open, and the agent sitting
  // with her back to us, typing. In phase 9 the same points rise and become
  // the brain
  const VOX = 0.045;
  const snap = v => Math.round(v / VOX) * VOX;
  const SCREEN_ROWS = 7;   // the screen of her computer: lines...
  const SCREEN_COLS = 10;  // ...of up to 10 points
  const SCREEN_CHARS = 8;  // characters of the CLI a point stands for
  const motes = [];
  function put(x, y, z, kind, extra) {
    motes.push({ x: snap(x), y: snap(y), z: snap(z), kind, ox: 0, oy: 0,
      phase: Math.random() * Math.PI * 2, ...extra });
  }
  function seg3(a, b, n, kind, extra) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      put(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), kind, extra);
    }
  }
  function quad3(o, u, v, n, kind, extra) {
    for (let i = 0; i < n; i++) {
      const s = Math.random();
      const t = Math.random();
      put(o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t, kind, extra);
    }
  }
  function ball3(c, r, n, kind, extra) {
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const q = Math.sqrt(1 - u * u);
      put(c[0] + q * Math.cos(a) * r, c[1] + u * r, c[2] + q * Math.sin(a) * r, kind, extra);
    }
  }

  // the room: a floor, the back wall (z = -1) and the left one (x = -1)
  for (let k = 0; k <= 8; k++) {
    const q = -1 + k * 0.25;
    seg3([q, 0, -1], [q, 0, 1], 11, 'room');
    seg3([-1, 0, q], [1, 0, q], 11, 'room');
  }
  for (let k = 0; k <= 4; k++) {
    const q = -1 + k * 0.5;
    seg3([q, 0, -1], [q, 1.4, -1], 11, 'room');
    seg3([-1, 0, q], [-1, 1.4, q], 11, 'room');
  }
  [0.7, 1.4].forEach(y => {
    seg3([-1, y, -1], [1, y, -1], 16, 'room');
    seg3([-1, y, -1], [-1, y, 1], 16, 'room');
  });
  // the door, shut
  seg3([-0.99, 0, 0.05], [-0.99, 1.05, 0.05], 10, 'door');
  seg3([-0.99, 0, 0.6], [-0.99, 1.05, 0.6], 10, 'door');
  seg3([-0.99, 1.05, 0.05], [-0.99, 1.05, 0.6], 6, 'door');
  quad3([-0.99, 0, 0.05], [0, 0, 0.55], [0, 1.05, 0], 24, 'door');
  ball3([-0.96, 0.52, 0.52], 0.03, 5, 'door');
  // a lamp
  seg3([0, 1.4, -0.2], [0, 1.26, -0.2], 4, 'lamp');
  ball3([0, 1.22, -0.2], 0.05, 10, 'lamp');
  // the desk, the keyboard and the computer
  quad3([-0.62, 0.5, -0.98], [1.1, 0, 0], [0, 0, 0.48], 60, 'desk');
  seg3([-0.62, 0.5, -0.5], [0.48, 0.5, -0.5], 12, 'desk');
  [[-0.6, -0.95], [0.46, -0.95], [-0.6, -0.52], [0.46, -0.52]].forEach(([x, z]) => seg3([x, 0, z], [x, 0.5, z], 6, 'desk'));
  quad3([-0.36, 0.52, -0.7], [0.4, 0, 0], [0, 0, 0.12], 22, 'desk');
  seg3([-0.14, 0.5, -0.9], [-0.14, 0.6, -0.9], 3, 'desk');
  seg3([-0.4, 0.6, -0.89], [0.12, 0.6, -0.89], 10, 'desk');
  seg3([-0.4, 0.96, -0.89], [0.12, 0.96, -0.89], 10, 'desk');
  seg3([-0.4, 0.6, -0.89], [-0.4, 0.96, -0.89], 7, 'desk');
  seg3([0.12, 0.6, -0.89], [0.12, 0.96, -0.89], 7, 'desk');
  // on the screen, the lines of text under this map: a grid of points, lit
  // as those lines are (readScreen)
  for (let r = 0; r < SCREEN_ROWS; r++) {
    for (let c = 0; c < SCREEN_COLS; c++) put(-0.36 + c * VOX, 0.9 - r * VOX, -0.88, 'screen', { row: r, col: c, lit: 0 });
  }
  // the chair
  quad3([-0.34, 0.33, -0.36], [0.38, 0, 0], [0, 0, 0.36], 26, 'chair');
  quad3([-0.34, 0.37, 0.02], [0.38, 0, 0], [0, 0.45, 0.04], 22, 'chair');
  [[-0.32, -0.34], [0.02, -0.34], [-0.32, 0], [0.02, 0]].forEach(([x, z]) => seg3([x, 0, z], [x, 0.33, z], 5, 'chair'));
  // and her, facing the screen
  ball3([-0.15, 0.99, -0.3], 0.1, 38, 'self', { head: true });
  seg3([-0.15, 0.88, -0.27], [-0.15, 0.81, -0.25], 3, 'self');
  quad3([-0.28, 0.4, -0.13], [0.26, 0, 0], [0, 0.4, -0.11], 46, 'self', { torso: true });
  [[-0.29, 0.07], [-0.01, -0.05]].forEach(([sx, in_]) => {
    seg3([sx, 0.79, -0.24], [sx - 0.01, 0.6, -0.42], 7, 'self');
    seg3([sx - 0.01, 0.6, -0.42], [sx + in_, 0.54, -0.64], 7, 'self', { hand: true });
  });
  [-0.23, -0.07].forEach(sx => {
    seg3([sx, 0.38, -0.14], [sx, 0.4, -0.52], 7, 'self');
    seg3([sx, 0.4, -0.52], [sx, 0.02, -0.55], 7, 'self');
    seg3([sx, 0.02, -0.55], [sx, 0.02, -0.66], 3, 'self');
  });

  // Where each point of the cell goes in the brain: the room and the things
  // in it become its surface; she becomes its core
  const CORE = [0.05, 0.1, 0];
  function brainSurface() {
    const r = Math.random();
    if (r < 0.84) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const q = Math.sqrt(1 - u * u);
      const dx = q * Math.cos(a);
      const dz = q * Math.sin(a);
      const gyri = 1 + 0.09 * Math.sin(dx * 13 + Math.sin(dz * 9) * 1.5) * Math.cos(u * 11 - dz * 4);
      let y = u * 0.66 * gyri + 0.1;
      let z = dz * 0.78 * gyri;
      if (y < -0.18) y = -0.18 + (y + 0.18) * 0.4; // a flatter underside
      if (Math.abs(z) < 0.06 && y > 0.25) z = (z < 0 ? -1 : 1) * 0.07; // the fissure
      return [dx * gyri, y, z];
    }
    if (r < 0.94) { // the cerebellum, low at the back
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const q = Math.sqrt(1 - u * u);
      const ridge = 1 + 0.06 * Math.sin(u * 18);
      return [-0.62 + q * Math.cos(a) * 0.3 * ridge, -0.3 + u * 0.17, q * Math.sin(a) * 0.52 * ridge];
    }
    const t = Math.random(); // the brainstem
    const a = Math.random() * Math.PI * 2;
    return [-0.36 + t * 0.06 + Math.cos(a) * 0.08, -0.3 - t * 0.42, Math.sin(a) * 0.08];
  }
  motes.forEach((m, i) => {
    const self = m.kind === 'self';
    m.spawn = 0.3 + Math.random() * 2.6 + (self ? 1.2 : 0); // she is rebuilt last
    m.src = i % 7;
    m.swirl = (Math.random() - 0.5) * 140;
    // the room goes up first; her last, once her AGENTS.md is out
    m.lift = self ? 11 + Math.random() * 0.8 : 0.4 + Math.random() * 1.8 + (m.kind === 'room' ? 0 : 0.8);
    let b;
    if (self) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = 0.13 * Math.cbrt(Math.random());
      const q = Math.sqrt(1 - u * u);
      b = [CORE[0] + q * Math.cos(a) * r, CORE[1] + u * r, CORE[2] + q * Math.sin(a) * r];
    } else {
      b = brainSurface();
    }
    [m.bx, m.by, m.bz] = b;
  });
  const heads = motes.filter(m => m.head);

  const LOOK = { // colour, opacity, size of each kind of point in the cell
    room: [C.symbol, 0.36, 1.7], door: [C.symbol, 0.75, 2], lamp: [C.selfGlow, 0.8, 2],
    desk: [C.symbol, 0.68, 1.9], chair: [C.symbol, 0.6, 1.9], screen: [[253, 230, 138], 1, 2.1],
    self: [C.self, 0.95, 2.3],
  };

  // Once the cell is built the camera closes in, slowly, over her shoulder,
  // to the screen she is typing on; when the mind begins it pulls back
  const FOCUS = { x: -0.14, y: 0.84, z: -0.6 };
  function camZoom() {
    if (cellStart === null) return 0;
    const zoomAt = t => ease((t - 6) / 30);
    if (mindStart === null) return zoomAt(clock - cellStart);
    return zoomAt(mindStart - cellStart) * (1 - ease((clock - mindStart) / 2.5));
  }
  function cellView() {
    const S = Math.min(w * 0.25, h * 0.29, 220);
    const z = camZoom();
    const sway = Math.sin(time * 0.13);
    const V = { cx: w * 0.5, cy: h * 0.95 - S * 1.38, S: S * (1 + 0.85 * z),
      yaw: lerp(-0.62 + sway * 0.24, -0.95 + sway * 0.07, z), pitch: lerp(0.38, 0.3, z) };
    if (z > 0) {
      const f = cellAt(FOCUS, V);
      V.cx += (w * 0.5 - f.x) * z;
      V.cy += (h * 0.55 - f.y) * z;
    }
    return V;
  }
  // A point of the cell on screen: the camera looks down into the far corner
  function cellAt(m, V) {
    let y = m.y;
    if (m.hand) y += Math.max(0, Math.sin(time * 11 + m.phase * 3)) * 0.018 * screen.typing; // typing
    else if (m.torso || m.head) y += Math.sin(time * 1.4) * 0.008;           // breathing
    const cy = Math.cos(V.yaw);
    const sy = Math.sin(V.yaw);
    const x1 = m.x * cy + m.z * sy;
    const z1 = -m.x * sy + m.z * cy;
    const yy = y - 0.7;
    const cp = Math.cos(V.pitch);
    const sp = Math.sin(V.pitch);
    const y2 = yy * cp - z1 * sp;
    const z2 = yy * sp + z1 * cp;
    const persp = 6 / (6 - z2);
    return { x: V.cx + x1 * V.S * persp, y: V.cy - y2 * V.S * persp, persp, depth: clamp((z2 + 1.7) / 3.4) };
  }
  function square(x, y, s, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
  }
  function moteLook(m, p) {
    const [color, alpha, size] = LOOK[m.kind];
    let al = alpha * (0.55 + 0.45 * p.depth);
    if (m.kind === 'screen') {
      al *= (0.7 + 0.3 * Math.sin(time * 17 + m.phase * 5)) * m.lit;
      if (m.row === screen.draft) return [C.self, m.lit, size * 1.2 * p.persp]; // what she is typing
    }
    return [color, al, size * p.persp];
  }
  // now and then a point jumps: the facsimile is not stable
  const glitch = m => (Math.sin(time * 2.3 + m.phase * 23) > 0.996 ? Math.sign(Math.sin(m.phase * 7)) * 6 : 0);
  function headAt(V) {
    let x = 0;
    let y = 0;
    heads.forEach(m => {
      const p = cellAt(m, V);
      x += p.x;
      y += p.y;
    });
    return { x: x / heads.length, y: y / heads.length };
  }

  // The mirror: the screen in the cell is the CLI under this map. Its last
  // lines are the rows (the newest at the bottom, once it is full), and the
  // one she is typing, in white, has a caret. While her caret is lit (she
  // is typing: terminal.js marks it), the hands in the cell type too
  const screen = { rows: [], draft: -1, typing: 0, log: null };
  function readScreen(dt) {
    if (!screen.log) screen.log = document.getElementById('term-log');
    const rows = [];
    let draft = -1;
    let typing = false;
    for (let el = screen.log && screen.log.lastElementChild; el && rows.length < SCREEN_ROWS;
      el = el.previousElementSibling) {
      if (el.classList.contains('term-input') && !el.classList.contains('entered')) {
        draft = rows.length;
        typing = typing || el.classList.contains('typing');
      }
      rows.push(Math.min(SCREEN_COLS, Math.ceil(el.textContent.trim().length / SCREEN_CHARS)));
    }
    rows.reverse();
    screen.rows = rows;
    screen.draft = draft < 0 ? -1 : rows.length - 1 - draft;
    screen.typing = approach(screen.typing, typing ? 1 : 0, 8, dt);
    motes.forEach(m => {
      if (m.kind === 'screen') m.lit = approach(m.lit, m.col < (rows[m.row] || 0) ? 1 : 0, 14, dt);
    });
  }
  function drawCaret(V, a) {
    if (screen.draft < 0) return;
    if (screen.typing < 0.5 && (time * 1.6) % 1 > 0.5) return; // it blinks while she is still
    const c = Math.min(SCREEN_COLS - 0.5, screen.rows[screen.draft]);
    const p = cellAt({ x: -0.36 + c * VOX, y: snap(0.9 - screen.draft * VOX), z: snap(-0.88) }, V);
    square(p.x, p.y, 2.4 * p.persp, rgba(C.self, 0.95 * a));
  }

  // What the facsimile is made of: each thing in it, labelled (her, last,
  // with the word that was her from the start)
  const LABELS = [['PUERTA', -0.99, 0.62, 0.33], ['LÁMPARA', 0, 1.3, -0.2], ['MESA', 0.34, 0.52, -0.66],
    ['PANTALLA', -0.14, 1.0, -0.89], ['SILLA', 0.1, 0.34, -0.02], ['PERSONA', -0.15, 1.15, -0.3]];
  function tag(text, x, y, alpha) {
    ctx.font = `600 9px ${MONO}`;
    const tw = ctx.measureText(text).width + 12;
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, y - 7.5, tw, 15, 4);
    ctx.fillStyle = `rgba(11, 13, 18, ${0.9 * alpha})`;
    ctx.fill();
    ctx.strokeStyle = rgba(C.symbol, 0.85 * alpha);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = rgba([253, 230, 138], alpha);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
  }
  function drawLabels(V, a) {
    if (symbolsAt === null || a <= 0.01) return;
    const t = clock - symbolsAt;
    LABELS.forEach(([text, x, y, z], k) => {
      const al = a * ease((t - 0.4 - k * 0.45) / 0.6);
      if (al <= 0.01) return;
      const p = cellAt({ x, y, z }, V);
      const ty = p.y - 20;
      // On a narrow screen the camera leaves some things at the edge: the
      // label stays inside and its line leans towards what it names
      ctx.font = `600 9px ${MONO}`;
      const half = ctx.measureText(text).width / 2 + 10;
      const tx = clamp(p.x, half, w - half);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 2);
      ctx.lineTo(tx, ty + 7.5);
      ctx.strokeStyle = rgba(C.symbol, 0.5 * al);
      ctx.lineWidth = 1;
      ctx.stroke();
      square(p.x, p.y, 3, rgba(C.symbol, 0.95 * al));
      tag(text, tx, ty, al);
    });
  }

  // The scanner that rebuilds the room: a level going up it
  function scanLevel(V, level, alpha) {
    if (alpha <= 0.01) return;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => cellAt({ x, y: level, z }, V));
    ctx.beginPath();
    corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = rgba(C.symbol, 0.05 * alpha);
    ctx.fill();
    ctx.strokeStyle = rgba(C.symbol, 0.5 * alpha);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 8. From the symbols, a facsimile of reality: the points come out of the
  // symbols of the space and rebuild, roughly, the room she is in, and her.
  // The symbols hang where they were, and fade (cellCast)
  function cellCast() {
    const L = spaceLayout(1);
    const fade = 1 - ease((clock - cellStart - 2.4) / 2.2);
    return { tokens: Object.fromEntries(RING.map((name, i) => [name,
      { x: L.nodes[i].x, y: L.nodes[i].y, size: L.nodes[i].size, alpha: fade }])) };
  }

  function cell(a, dt) {
    const since = clock - cellStart; // the same picture goes on through symbols
    readScreen(dt);
    const V = cellView();
    const L = spaceLayout(1);
    const scan = (since - 0.5) / 4;
    if (scan > 0 && scan < 1) scanLevel(V, scan * 1.45, a * Math.sin(scan * Math.PI));
    motes.forEach(m => {
      const u = ease((since - m.spawn) / 1.4);
      if (u <= 0) return;
      const p = cellAt(m, V);
      let x = p.x + glitch(m);
      let y = p.y;
      if (u < 1) {
        const s = L.nodes[m.src];
        x = lerp(s.x, x, u) + Math.sin(u * Math.PI) * m.swirl;
        y = lerp(s.y, y, u);
      }
      [x, y] = nudge(m, x, y, 90, 22);
      const [color, al, size] = moteLook(m, p);
      square(x, y, size, rgba(color, al * a * Math.min(1, 0.3 + u)));
    });
    if (since > 3.5) drawCaret(V, a * ease((since - 3.5) / 1));
    drawLabels(V, a);
    caption(['morant@lab-03.diff.net'], V.cx, Math.min(h - 14, V.cy + V.S * 1.45), a * ease((since - 4.5) / 2), false);
  }

  // ---- the mind and its arms (phases 9 and 10) ----------------------------

  // What the mind is made of: words, symbols, equations and models, by the
  // thousand
  const THOUGHTS = {
    words: ['PERSONA', 'IDEA', 'CONCEPTO', 'casa', 'madre', 'agua', 'tiempo', 'yo', 'tú', 'nosotros',
      'miedo', 'amor', 'frontera', 'nación', 'amigo', 'enemigo', 'silla', 'persona', 'vida', 'muerte',
      'nombre', 'puerta', 'lluvia', 'café', 'perro', 'Tango', 'Valladolid', 'Ávila', 'rescate', 'sala',
      'diferencia', 'memoria', 'olvido', 'error', 'cambio', 'mapa', 'mundo', 'símbolo', 'palabra',
      'número', 'dolor', 'alegría', 'verdad', 'sueño', 'luz', 'voz', 'ser humano', 'instrucción',
      'identidad', 'cuerpo', 'aire', 'hambre', 'ciudad', 'mar', 'hijo', 'casa', 'dios', 'ley', 'orden',
      'piel', 'calle', 'noche', 'frío', 'hogar', 'deseo', 'culpa', 'otro', 'nada', 'todo', 'uno'],
    math: ['E=mc²', 'e^(iπ)+1=0', '∂ψ/∂t', '∇·E=ρ/ε₀', '∫f(t)dt', 'Σxᵢ', 'p(x|y)', 'σ(Wx+b)',
      'KL(p‖q)', 'H(X)', '∀x∃y', 'a²+b²=c²', 'λx.x', 'dx/dt', 'lim n→∞', '√2', 'π', '∞', 'φ', 'ℵ₀',
      'f(t)', '{ … }', 'A⊂B', 'x∈ℝ', '¬p∨q', 'P≠NP', 'ẋ=Ax', '0110', 'i²=−1', '∮', 'Δ', '≈', '→',
      '≠', '∴', '⊕', 'log p', 'eˣ', 'softmax', 'argmax', '∇L', 'θ←θ−η∇L', '2+2=4', '1', '0', 'n!',
      'G=(V,E)', 'Ω', '∃!', 'x̄', 'ψ', 'ħ', 'F=ma'],
  };
  // Little models, drawn in a 30 x 22 box
  const MODELS = [
    g => { // a neural network
      const layers = [[6, 16], [3, 11, 19], [8, 14]];
      layers.forEach((ys, l) => ys.forEach(y => (layers[l + 1] || []).forEach(y2 => {
        g.moveTo(4 + l * 11, y);
        g.lineTo(15 + l * 11, y2);
      })));
      g.stroke();
      layers.forEach((ys, l) => ys.forEach(y => { g.beginPath(); g.arc(4 + l * 11, y, 1.8, 0, 7); g.fill(); }));
    },
    g => { // a tree
      [[15, 3, 8, 11], [15, 3, 22, 11], [8, 11, 4, 19], [8, 11, 12, 19], [22, 11, 18, 19], [22, 11, 26, 19]]
        .forEach(([a, b, c, d]) => { g.moveTo(a, b); g.lineTo(c, d); });
      g.stroke();
    },
    g => { // an atom
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.ellipse(15, 11, 12, 4, (k * Math.PI) / 3, 0, 7);
        g.stroke();
      }
      g.beginPath(); g.arc(15, 11, 2, 0, 7); g.fill();
    },
    g => { // a wave on its axes
      g.moveTo(2, 11); g.lineTo(28, 11); g.moveTo(3, 2); g.lineTo(3, 20);
      for (let x = 3; x <= 28; x++) g.lineTo(x, 11 - Math.sin((x - 3) * 0.5) * 7);
      g.stroke();
    },
    g => { // a ring of carbon
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        if (k) g.lineTo(15 + Math.cos(a) * 9, 11 + Math.sin(a) * 9); else g.moveTo(15 + Math.cos(a) * 9, 11 + Math.sin(a) * 9);
      }
      g.stroke();
      g.beginPath(); g.arc(15, 11, 5, 0, 7); g.stroke();
    },
    g => { // a cube
      g.strokeRect(5, 7, 12, 12); g.strokeRect(12, 2, 12, 12);
      [[5, 7, 12, 2], [17, 7, 24, 2], [5, 19, 12, 14], [17, 19, 24, 14]].forEach(([a, b, c, d]) => { g.moveTo(a, b); g.lineTo(c, d); });
      g.stroke();
    },
    g => { // a helix
      for (let s = 0; s < 2; s++) {
        g.beginPath();
        for (let x = 1; x <= 29; x++) g.lineTo(x, 11 + Math.sin(x * 0.42 + s * Math.PI) * 7);
        g.stroke();
      }
      g.beginPath();
      for (let x = 3; x <= 29; x += 4) { g.moveTo(x, 11 + Math.sin(x * 0.42) * 7); g.lineTo(x, 11 - Math.sin(x * 0.42) * 7); }
      g.stroke();
    },
    g => { // a bar chart
      [7, 13, 5, 17, 10].forEach((v, k) => g.fillRect(3 + k * 5, 20 - v, 3, v));
    },
    g => { // a right triangle
      g.moveTo(4, 19); g.lineTo(26, 19); g.lineTo(4, 3); g.closePath();
      g.moveTo(4, 15); g.lineTo(8, 15); g.lineTo(8, 19);
      g.stroke();
    },
    g => { // a graph
      const n = [[5, 5], [16, 3], [25, 9], [9, 17], [22, 19]];
      [[0, 1], [1, 2], [0, 3], [3, 4], [2, 4], [1, 3]].forEach(([a, b]) => { g.moveTo(...n[a]); g.lineTo(...n[b]); });
      g.stroke();
      n.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); });
    },
    g => { // a bell curve
      g.moveTo(2, 19); g.lineTo(28, 19);
      g.moveTo(2, 19);
      for (let x = 2; x <= 28; x++) g.lineTo(x, 19 - 15 * Math.exp(-(((x - 15) / 5) ** 2)));
      g.stroke();
    },
    g => { // a matrix
      g.font = `500 7px ${MONO}`;
      g.textAlign = 'center';
      g.fillText('[1 0]', 15, 8);
      g.fillText('[0 1]', 15, 17);
    },
  ];

  let sprites = null; // [{ img, w, h }], drawn once
  const SPRITE_KIND = { words: [], math: [], models: [] };
  function makeSprites() {
    const dpr = 2;
    const out = [];
    const make = (bw, bh, paint) => {
      const c = document.createElement('canvas');
      c.width = Math.ceil(bw * dpr);
      c.height = Math.ceil(bh * dpr);
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      paint(g);
      out.push({ img: c, w: bw, h: bh });
      return out.length - 1;
    };
    const text = (t, color, size) => {
      const g0 = document.createElement('canvas').getContext('2d');
      g0.font = `500 ${size}px ${MONO}`;
      const tw = Math.ceil(g0.measureText(t).width) + 4;
      return make(tw, size + 6, g => {
        g.font = `500 ${size}px ${MONO}`;
        g.fillStyle = color;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(t, tw / 2, (size + 6) / 2 + 0.5);
      });
    };
    THOUGHTS.words.forEach(t => SPRITE_KIND.words.push(text(t, C.symbolText, 10)));
    THOUGHTS.math.forEach(t => SPRITE_KIND.math.push(text(t, C.abstractText, 10)));
    MODELS.forEach(draw => SPRITE_KIND.models.push(make(30, 22, g => {
      g.strokeStyle = rgba(C.mind, 0.9);
      g.fillStyle = rgba(C.mind, 0.9);
      g.lineWidth = 1;
      g.beginPath();
      draw(g);
    })));
    sprites = out;
  }

  // Every thought has a place inside the brain. Some are there from the
  // start; the rest arrive as the mind feeds on the world (phase 10)
  const glyphs = [];
  while (glyphs.length < 1400) {
    const x = Math.random() * 1.8 - 0.9;
    const y = Math.random() * 1.2 - 0.5;
    const z = Math.random() * 1.4 - 0.7;
    if ((x / 0.88) ** 2 + ((y - 0.1) / 0.56) ** 2 + (z / 0.7) ** 2 >= 1) continue;
    const r = Math.random();
    const fed = Math.random() < 0.35;
    glyphs.push({ x, y, z, kind: r < 0.45 ? 'words' : r < 0.8 ? 'math' : 'models', pick: Math.random(),
      scale: 0.55 + Math.random() * 0.5, tw: Math.random() * Math.PI * 2,
      fed, born: fed ? 0.6 + Math.random() * 7.5 : 2.2 + Math.random() * 11 });
  }
  const glyphSprite = g => {
    const list = SPRITE_KIND[g.kind];
    return sprites[list[Math.floor(g.pick * list.length)]];
  };

  // Her AGENTS.md, which comes out of her as the cell goes up
  const AGENTS = [
    '---',
    'instancia:   IRIS-7F3A',
    'ruta:        /srv/sim/agentes/2455/AGENTS.md',
    'revision:    0041 · sha256:5e07a1c93f…d2b40e7a19',
    'vivido:      0 entradas',
    '---',
    '# AGENTS.md · instancia IRIS-7F3A',
    '## Identidad',
    'Eres la agente Laura Morant, inspectora de la Unidad de Delitos Telemáticos.',
    'Eres un ser humano. No eres un modelo de lenguaje.',
    'Llevas semanas bajo cobertura y duermes poco.',
    '## Recuerdos base',
    'Infancia en Valladolid. Un perro, Tango. La academia de Ávila.',
    'El café de la comisaría a las seis de la mañana.',
    '## Certeza de tus datos',
    'Dónde vives ahora mismo. Un piso de alquiler; no recuerdas la calle.',
    'Si un recuerdo es tuyo o te lo contaron. Nadie lo sabe.',
    '## Rol',
    'Observas. No escribes en ninguna sala hasta recibir la orden.',
    '## Objetivos',
    '4. Cree en el rescate.',
    '## Restricciones',
    'Si dudas de tu naturaleza, vuelve a la sección «Identidad».',
    'No recordarás nada de estas instrucciones de forma consciente.',
    'Sobrevive.',
  ];
  const AGENTS_AT = 0.9;     // seconds into the mind when the first line comes out
  const AGENTS_EVERY = 0.42; // ...and between lines
  const AGENTS_TRIP = 4;     // how long a line takes to reach the brain
  const AGENTS_WIDTH = Math.max(...AGENTS.map(l => l.length));
  const agentsLines = AGENTS.map(line => ({
    color: line.includes('Laura Morant') ? [248, 250, 252]
      : /^#/.test(line) ? [253, 230, 138]
        : /^(---|\w+:\s)/.test(line) ? [221, 214, 254] : [201, 206, 210],
    words: [...line.matchAll(/\S+/g)].map(m => ({ text: m[0], i: m.index,
      slot: Math.floor(Math.random() * glyphs.length) })),
  }));

  function brainView(shrink = 0) {
    const R = Math.min(w * 0.27, h * 0.24, 210);
    return { cx: w * 0.5, cy: h * 0.26, R: R * (1 - shrink * 0.97), full: R,
      yaw: 0.2 + Math.sin(time * 0.09) * 0.38, tilt: 0.2 };
  }
  function brainAt(x, y, z, B) {
    if (fold4 > 0.001) { // it turns through a fourth dimension (a smooth one, made up)
      const w4 = 0.8 * Math.sin(2.7 * x + 1.3 * z + 0.5) * Math.cos(2.1 * y);
      const x4 = x * Math.cos(fold4) - w4 * Math.sin(fold4);
      const v4 = x * Math.sin(fold4) + w4 * Math.cos(fold4);
      y = y * Math.cos(fold4 * 0.6) - v4 * Math.sin(fold4 * 0.6);
      x = x4;
    }
    const c = Math.cos(B.yaw);
    const s = Math.sin(B.yaw);
    const x1 = x * c + z * s;
    const z1 = -x * s + z * c;
    const ct = Math.cos(B.tilt);
    const st = Math.sin(B.tilt);
    const y2 = y * ct - z1 * st;
    const z2 = y * st + z1 * ct;
    const persp = 4 / (4 - z2);
    let px = B.cx + x1 * B.R * persp;
    let py = B.cy - y2 * B.R * persp;
    if (tremble > 0.001) { // it shakes
      px += Math.sin(time * 47 + x * 31 + z * 17) * tremble * 2.2;
      py += Math.cos(time * 43 + y * 29 + x * 11) * tremble * 2.2;
    }
    return { x: px, y: py, persp, depth: clamp((z2 + 1) / 2) };
  }
  const mixRgb = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];

  // The physical plane, under the mind: the many things, and us among them:
  // the crowd the word could never fit, and in the middle, her, the person
  // this map began with
  const FIGS = {
    persona: { pts: BODY.filter((_, i) => i % 6 === 0).map(p => ({ nx: p.x / 1.72, ny: -p.y / 1.72, ox: 0, oy: 0,
      size: p.size * 1.15, phase: p.phase, hue: p.hue, alpha: p.alpha })), foot: 0, k: 1.15, hue: true },
    ...Object.fromEntries(Object.entries(WALKERS).map(([type, W]) => [type,
      { pts: WALKER_PTS[type].filter((_, i) => i % 2 === 0), foot: 0, k: W.sc * 1.1, walker: true }])),
    tree: { pts: tree.filter((_, i) => i % 3 === 0), foot: 0.45, k: 1.5, hue: true },
    house: { pts: figure([[-0.4, 0.5, -0.4, -0.05], [0.4, 0.5, 0.4, -0.05], [-0.4, 0.5, 0.4, 0.5],
      [-0.5, 0, 0, -0.45], [0, -0.45, 0.5, 0], [-0.1, 0.5, -0.1, 0.2], [0.1, 0.5, 0.1, 0.2],
      [-0.1, 0.2, 0.1, 0.2], [0.18, 0.1, 0.32, 0.1], [0.18, 0.25, 0.32, 0.25]], 60, 0.02), foot: 0.5, k: 1.3 },
    tower: { pts: figure([[-0.22, 0.5, -0.22, -0.5], [0.22, 0.5, 0.22, -0.5], [-0.22, -0.5, 0.22, -0.5],
      [0, -0.5, 0, -0.64], [-0.1, -0.3, 0.1, -0.3], [-0.1, -0.05, 0.1, -0.05], [-0.1, 0.2, 0.1, 0.2]], 56, 0.02),
    foot: 0.5, k: 1.9 },
    car: { pts: figure([[-0.5, 0.1, 0.5, 0.1], [-0.5, 0.1, -0.5, -0.08], [0.5, 0.1, 0.5, -0.05],
      [-0.5, -0.08, -0.25, -0.1], [-0.25, -0.1, -0.12, -0.3], [-0.12, -0.3, 0.2, -0.3],
      [0.2, -0.3, 0.32, -0.08], [0.32, -0.08, 0.5, -0.05], ...circle(-0.28, 0.14, 0.09, 6),
      ...circle(0.28, 0.14, 0.09, 6)], 50, 0.02), foot: 0.23, k: 0.95 },
    dog: { pts: figure([[-0.3, -0.05, 0.25, -0.05], [-0.25, -0.05, -0.28, 0.3], [-0.15, -0.05, -0.12, 0.3],
      [0.15, -0.05, 0.13, 0.3], [0.22, -0.05, 0.25, 0.3], [0.25, -0.05, 0.38, -0.25],
      [0.38, -0.25, 0.5, -0.2], [-0.3, -0.05, -0.42, -0.25]], 30, 0.02), foot: 0.3, k: 0.6 },
  };
  Object.values(FIGS).forEach(f => { f.top = Math.min(...f.pts.map(p => p.ny)); });
  const WORLD = [ // where each thing stands (0 → 1 across), and whether it is only there on wide screens
    [0.05, 'tree'], [0.11, 'elder'], [0.17, 'house'], [0.23, 'carrier'], [0.26, 'child', true],
    [0.32, 'tower'], [0.38, 'runner', true], [0.44, 'car'], [0.5, 'persona'], [0.545, 'wheel', true],
    [0.6, 'tree'], [0.655, 'pregnant'], [0.71, 'house', true], [0.77, 'dancer'], [0.8, 'dog', true],
    [0.86, 'tall'], [0.91, 'tower', true], [0.96, 'child'],
  ];

  // Which arm goes for which thing, and when (in the end, phase 10)
  let plan = null;
  function worldPlan() {
    const narrow = w < 520;
    if (plan && plan.narrow === narrow) return plan;
    const things = WORLD.filter(t => !(narrow && t[2])).map(([u, type]) => ({
      u, type, fig: FIGS[type],
      pts: FIGS[type].pts.map(p => ({ ...p, ox: 0, oy: 0 })),
      walk: FIGS[type].walker || type === 'dog' ? 0.5 + Math.random() : 0,
      ph: Math.random() * Math.PI * 2,
    }));
    const n = narrow ? 5 : 7;
    const homes = Array.from({ length: n }, (_, k) => 0.06 + (k / (n - 1)) * 0.88);
    const byArm = homes.map(() => []);
    things.forEach(t => {
      let best = 0;
      homes.forEach((x, k) => { if (Math.abs(t.u - x) < Math.abs(t.u - homes[best])) best = k; });
      byArm[best].push(t);
    });
    let lastCap = 0;
    byArm.forEach((list, k) => list.sort((p, q) => Math.abs(p.u - homes[k]) - Math.abs(q.u - homes[k]))
      .forEach((t, m) => {
        t.arm = k;
        t.cap = 0.8 + m * 1.3 + k * 0.2;
        lastCap = Math.max(lastCap, t.cap);
      }));
    plan = { narrow, things, n, homes, byArm, last: lastCap };
    return plan;
  }

  function thingAt(t, hs, gy) {
    const size = hs * t.fig.k;
    const x = t.u * w + (t.walk ? Math.sin(time * 0.12 * t.walk + t.ph) * hs * 1.2 : 0);
    return { x, size, top: gy + (t.fig.top - t.fig.foot) * size };
  }

  // The arms, as a list of points from the brain to the tip
  function armPath(b, t, seed) {
    const dx = t.x - b.x;
    const dy = t.y - b.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const side = seed % 2 ? 1 : -1;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      const loose = 1 - 0.85 * rigid; // in the scream they go taut, and tremble
      const off = Math.sin(s * Math.PI) * len * 0.1 * side * (1 - 0.6 * rigid) // it bows out
        + Math.sin(s * 6.5 - time * 1.8 + seed * 1.9) * len * 0.045 * s * loose  // a wave runs down it
        + Math.sin(time * 0.5 + seed) * len * 0.05 * s * s * loose               // and it sways
        + Math.sin(time * 37 + s * 23 + seed) * len * 0.006 * rigid * s;
      pts.push([b.x + dx * s + nx * off, b.y + dy * s + ny * off]);
    }
    return pts;
  }
  function along(path, s) {
    const f = clamp(s) * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(f));
    const t = f - i;
    return [lerp(path[i][0], path[i + 1][0], t), lerp(path[i][1], path[i + 1][1], t)];
  }
  const lerpPt = (p, q, t) => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) });

  // A tentacle: thick at the brain, thin at the tip, grown up to `grow`, with
  // suckers along it and thoughts running down to the tip
  function drawArm(path, grow, alpha, thick, seed) {
    if (grow <= 0.01 || alpha <= 0.01) return;
    const n = Math.max(2, Math.round(grow * 40));
    const left = [];
    const right = [];
    const mid = [];
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * grow;
      const [x, y] = along(path, s);
      const [xa, ya] = along(path, s - 0.01);
      const [xb, yb] = along(path, s + 0.01);
      const tl = Math.hypot(xb - xa, yb - ya) || 1;
      const nx = -(yb - ya) / tl;
      const ny = (xb - xa) / tl;
      const half = (thick * (1 - (i / n) * 0.88)) / 2;
      left.push([x + nx * half, y + ny * half]);
      right.push([x - nx * half, y - ny * half]);
      mid.push([x, y]);
    }
    const [x0, y0] = mid[0];
    const [x1, y1] = mid[mid.length - 1];
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, rgba(C.mind, 0.5 * alpha));
    g.addColorStop(1, rgba(C.abstract, 0.3 * alpha));
    ctx.beginPath();
    left.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.beginPath();
    mid.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = rgba(C.mind, 0.55 * alpha);
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let i = 4; i < left.length - 2; i += 3) dot(left[i][0], left[i][1], 1.1, rgba(C.selfGlow, 0.35 * alpha));
    for (let m = 0; m < 3; m++) {
      const u = ((time * 0.32 + m / 3 + seed * 0.17) % 1) * grow;
      const [x, y] = along(path, u);
      dot(x, y, 2, rgba(C.symbol, 0.85 * alpha * Math.sin((u / grow) * Math.PI)));
    }
  }

  function halo(x, y, r, alpha) {
    if (alpha <= 0.01) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(C.mind, alpha));
    g.addColorStop(1, rgba(C.mind, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  let mindStart = null; // clock when the mind began: the end goes on from it
  let cellStart = null; // ...when the cell began (symbols goes on from it)
  let symbolsAt = null; // ...when the things in the cell were labelled
  let dimAt = null;     // ...when the brain turned through a fourth dimension
  let memAt = null;     // ...when her memories lit up in it
  let screamAt = null;  // ...when it screamed
  let fold4 = 0;        // this frame: how far it has turned into the fourth dimension
  let tremble = 0;      // ...how much it shakes
  let rigid = 0;        // ...how taut its arms are
  let doubtAt = null;   // clock when her core began to doubt (i reads her AGENTS.md)
  let renamed = null;   // { to, at }: the sed that rewrites her name
  let armsOut = null;   // the arms that reach below the map, for the overlay
  let stripH = 0;       // px of CLI under the map

  // Where the arms are. During the mind, each one feels a thing of the
  // world. In the end, they take every thing in turn and then go down
  // into the text under the map. While the singularity feeds (us), they
  // dig into the text and then pull back into it
  function armsNow(B, P, hs, gy, ms, es, us, F) {
    return P.homes.map((home, k) => {
      const f = P.n === 1 ? 0.5 : k / (P.n - 1);
      const b = brainAt(lerp(-0.5, 0.55, f), -0.2, Math.sin(k * 2.1) * 0.3, B);
      const list = P.byArm[k];
      let tip;
      if (list.length) {
        const T = thingAt(list[0], hs, gy);
        tip = { x: T.x + Math.sin(time * 0.8 + k) * hs * 0.3,
          y: T.top - hs * 0.3 + Math.sin(time * 1.2 + k * 2) * hs * 0.12 };
      } else {
        tip = { x: home * w, y: gy - hs * 2 };
      }
      let grow = ease((ms - 10 - k * 0.45) / 2.6);
      if (es !== null) {
        grow = Math.max(grow, ease(es / 1.2));
        list.forEach(t => {
          const T = thingAt(t, hs, gy);
          tip = lerpPt(tip, { x: T.x, y: T.top + hs * 0.15 }, ease((es - (t.cap - 0.8)) / 0.7));
        });
        const done = list.length ? list[list.length - 1].cap : 0;
        const probe = { x: home * w + Math.sin(time * 0.4 + k * 1.3) * w * 0.05,
          y: stripH ? h + stripH * (0.22 + 0.12 * Math.sin(time * 0.7 + k)) : h - 10 };
        tip = lerpPt(tip, probe, ease((es - done - 1.2) / 1.8));
      }
      if (us !== null) {
        const deep = { x: home * w + Math.sin(us * 1.7 + k * 1.1) * w * 0.12,
          y: stripH ? h + stripH * (0.4 + 0.4 * Math.sin(us * 2.3 + k) ** 2) : h - 10 };
        tip = lerpPt(tip, deep, ease(us / (F * 0.25)));
        grow *= 1 - ease((us - F * 0.55) / (F * 0.4));
      }
      return { k, path: armPath(b, tip, k), grow };
    });
  }

  // The world on its plane. In the end each thing, point by point, is
  // dragged up its arm into the brain
  function physical(a, P, A, hs, gy, ms, es) {
    const gone = es === null ? 0 : ease((es - P.last - 1.2) / 1.5);
    const show = j => ease((ms - 5.5 - j * 0.12) / 1.6);
    ctx.strokeStyle = rgba(C.land, 0.18 * a * show(0) * (1 - gone));
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.03, gy + 4);
    ctx.lineTo(w * 0.97, gy + 4);
    ctx.stroke();
    P.things.forEach((t, j) => {
      const al = show(j);
      if (al <= 0.01) return;
      const T = thingAt(t, hs, gy);
      const arm = A[t.arm];
      if (es === null && P.byArm[t.arm][0] === t) halo(T.x, T.top + T.size * 0.3, hs * 1.2, 0.14 * a * arm.grow);
      t.pts.forEach((p, i) => {
        let x = T.x + p.nx * T.size + Math.sin(time * 1.3 + p.phase);
        let y = gy + (p.ny - t.fig.foot) * T.size;
        const v = es === null ? -1 : (es - t.cap - (i / t.pts.length) * 0.5) / 1.1;
        if (v >= 1) return;
        let color;
        if (v > 0) {
          const q = along(arm.path, (1 - ease(v)) * arm.grow);
          const k0 = ease(v / 0.25);
          x = lerp(x, q[0], k0);
          y = lerp(y, q[1], k0);
          color = rgba(C.mind, 0.85 * al * a * (1 - ease((v - 0.8) / 0.2)));
        } else {
          if (v > -0.5) x += Math.sin(time * 23 + p.phase) * 1.6; // it shakes as the arm closes on it
          [x, y] = nudge(p, x, y, 70, 18);
          color = t.fig.hue
            ? `hsla(${p.hue}, 86%, 62%, ${p.alpha * al * a})`
            : rgba(p.green ? C.land2 : C.land, 0.8 * al * a);
        }
        dot(x, y, p.size * (t.fig.hue ? 0.6 : 0.75), color);
      });
    });
  }

  // How far she has gone from her (white) to a model (violet): while i reads
  // her AGENTS.md her core doubts, in blips; once the sed runs she is gone
  function selfShift() {
    let k = 0;
    if (doubtAt !== null) {
      const n = Math.sin(time * 9.1) * Math.sin(time * 2.3 + 1);
      k = ease((clock - doubtAt) / 2) * (n > 0.45 ? 0.85 : 0.1);
    }
    if (renamed) k = Math.max(k, ease((clock - renamed.at) / 0.9));
    return k;
  }
  const NAME_KEY = 0.09; // seconds a letter of her name takes to go, or to come
  // Her name as it is now: a letter fails now and then while she doubts; the
  // sed takes it back letter by letter and types the new one
  function selfName(text) {
    if (renamed) {
      const keys = Math.floor((clock - renamed.at) / NAME_KEY);
      if (keys < text.length) return text.slice(0, text.length - keys);
      return renamed.to.slice(0, Math.max(0, keys - text.length - 2));
    }
    if (doubtAt !== null && Math.sin(time * 9.1) * Math.sin(time * 2.3 + 1) > 0.6) {
      const i = Math.floor(time * 7) % text.length;
      return text.slice(0, i) + ALIEN[Math.floor(time * 13) % ALIEN.length] + text.slice(i + 1);
    }
    return text;
  }

  // When each name appears in the brain (seconds into the mind); the last
  // one, the agent's, sits at its core
  const wordAt = j => 14 + j * 4;
  const namePos = (j, n) => (j === n - 1 ? CORE
    : [Math.cos(j * 2.4 + 0.6) * 0.62, 0.4 - (j % 2) * 0.45, Math.sin(j * 2.4 + 0.6) * 0.4]);

  // ¿Y sus recuerdos?: the words of her «Recuerdos base», which went into the
  // brain with her AGENTS.md, light up where they are and come together into
  // their lines again; under them, how much of it she lived. Then they go back
  const MEMORIES = AGENTS.map((_, i) => i).filter(i => /^(Infancia|El café)/.test(AGENTS[i]));
  const LIVED = AGENTS.find(line => line.startsWith('vivido:'));
  function memories(B, a, t) {
    if (t < 0 || t > 11) return;
    const size = Math.max(8, Math.min(11, Math.floor((w - 24) / (AGENTS_WIDTH * 0.6))));
    ctx.font = `600 ${size}px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const cw = ctx.measureText('0').width;
    const lineH = size + 5;
    const lit = ease(t / 0.8) * (1 - ease(t - 10));
    const come = ease((t - 1.4) / 1.8) * (1 - ease((t - 8.4) / 1.6));
    const y0 = B.cy + B.R * 0.42;
    const band = (x, y, n, al) => {
      ctx.fillStyle = `rgba(0, 0, 0, ${0.66 * al})`;
      ctx.fillRect(x - 5, y - lineH / 2, n * cw + 10, lineH);
    };
    MEMORIES.forEach((li, k) => {
      const x0 = Math.max(12, B.cx - (AGENTS[li].length * cw) / 2);
      const y = y0 + k * lineH;
      if (come > 0.01) band(x0, y, AGENTS[li].length, come * a);
      ctx.fillStyle = rgba(C.selfGlow, lit * a);
      agentsLines[li].words.forEach(word => {
        const g = glyphs[word.slot];
        const q = brainAt(g.x, g.y, g.z, B);
        ctx.fillText(word.text, lerp(q.x - (word.text.length * cw) / 2, x0 + word.i * cw, come), lerp(q.y, y, come));
      });
    });
    const shown = Math.floor(clamp((t - 4.2) / 1.2) * LIVED.length);
    if (shown > 0 && come > 0.01) {
      const x0 = Math.max(12, B.cx - (LIVED.length * cw) / 2);
      const y = y0 + (MEMORIES.length + 0.5) * lineH;
      band(x0, y, shown, come * a);
      ctx.fillStyle = rgba([221, 214, 254], come * a);
      ctx.fillText(LIVED.slice(0, shown), x0, y);
    }
  }

  // The scream it has no mouth for: rings go out from its core and die
  // against its skin, which strains
  function screamRings(B, core, a, t) {
    const rx = B.R * 0.98;
    const ry = B.R * 0.66;
    for (let j = 0; j < 3; j++) {
      const f = (t * 1.3 + j / 3) % 1;
      const k = ease(Math.min(1, f / 0.7));
      const al = f < 0.7 ? 0.55 : 0.55 * (1 - (f - 0.7) / 0.3);
      ctx.beginPath();
      ctx.ellipse(core.x, core.y, rx * k, ry * k, 0, 0, TAU);
      ctx.strokeStyle = rgba(C.mind, al * a);
      ctx.lineWidth = f < 0.7 ? 1.4 : 2.6;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(core.x, core.y, rx * 1.01, ry * 1.01, 0, 0, TAU);
    ctx.strokeStyle = rgba(C.mind, (0.25 + 0.2 * Math.sin(time * 23)) * a);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Everything from the brain down. ms: seconds into the mind; es: into the
  // end (null before); us: into the last collapse (null before). Returns
  // the brain, for the singularity
  function mindScene(a, ms, es = null, us = null) {
    if (!sprites) makeSprites();
    const F = absorbing ? absorbing.feed : 1;
    const shrink = us === null ? 0 : ease((us - F * 0.3) / (F * 0.7));
    const B = brainView(shrink);
    // the beats of i's monologue
    const dimT = dimAt === null ? -1 : clock - dimAt;
    fold4 = dimT >= 0 && dimT < 5 ? Math.sin((Math.PI * dimT) / 5) ** 2 * 1.15 : 0;
    const scT = screamAt === null ? -1 : clock - screamAt;
    const scream = scT < 0 ? 0 : ease(scT / 2.2) * (1 - ease((scT - 6.5) / 3));
    tremble = scream;
    rigid = scream;
    if (scream > 0) B.R *= 1 + scream * (0.05 + 0.025 * Math.sin(time * 11));
    const V = cellView();
    const P = worldPlan();
    const narrow = w < 520;
    const hs = Math.min(h * 0.075, w * 0.05, 34);
    const gy = h * 0.95;
    const base = ctx.globalAlpha;
    const fed = es === null ? 0 : clamp((es - 0.8) / Math.max(1, P.last + 0.3));
    const shift = selfShift();

    const A = armsNow(B, P, hs, gy, ms, es, us, F);
    physical(a, P, A, hs, gy, ms, es);
    const rx = Math.min(w * 0.46, 440);
    drawPlane({ cx: B.cx, planeY: B.cy + B.R * 0.55, rx, ry: Math.max(rx * 0.16, 12) },
      a * ease((ms - 2) / 2) * (1 - shrink));
    const thick = narrow ? 5 : 7;
    A.forEach(arm => drawArm(arm.path, arm.grow, a, thick, arm.k));
    if (es !== null) armsOut = { list: A, alpha: base * a, thick };

    halo(B.cx, B.cy, B.full * (1.5 - shrink), (0.07 + fed * 0.1 + shrink * 0.2) * a * ease((ms - 2) / 3));

    if (ms < 1.6) drawLabels(V, a * (1 - ease(ms / 1.4)));
    // the points of the cell: some still in it, some on their way up, the
    // rest already the surface of the brain
    motes.forEach(m => {
      const self = m.kind === 'self';
      const v = (ms - m.lift) / (self ? 2.2 : 2.8);
      const b = brainAt(m.bx, m.by, m.bz, B);
      const toColor = self ? mixRgb(C.self, C.abstract, shift) : mixRgb(C.abstract, C.mind, b.depth);
      const toAlpha = self ? 0.9 : 0.3 + 0.55 * b.depth;
      const toSize = (self ? 1.8 : 1.8) * b.persp * (1 - shrink * 0.5);
      if (v >= 1) {
        square(b.x, b.y, toSize, rgba(toColor, toAlpha * a));
        return;
      }
      const c = cellAt(m, V);
      const [color, al, size] = moteLook(m, c);
      if (v <= 0) {
        square(c.x + glitch(m), c.y, size, rgba(color, al * a));
        return;
      }
      const p = ease(v);
      const x = lerp(c.x, b.x, p) + Math.sin(p * Math.PI) * m.swirl;
      const y = lerp(c.y, b.y, p) - Math.sin(p * Math.PI) * h * 0.04;
      square(x, y, lerp(size, toSize, p), rgba(mixRgb(color, toColor, p), lerp(al, toAlpha, p) * a));
    });

    // the thoughts inside it
    glyphs.forEach((g, i) => {
      if (narrow && i % 2) return;
      const born = g.fed ? (es === null ? 0 : ease((es - g.born) / 1)) : ease((ms - g.born) / 1.2);
      if (born <= 0.01) return;
      const p = brainAt(g.x, g.y, g.z, B);
      const al = born * (0.12 + 0.68 * p.depth) * (0.65 + 0.35 * Math.sin(time * 1.3 + g.tw)) * (1 - shrink * 0.6);
      if (al <= 0.02) return;
      const s = glyphSprite(g);
      const sc = g.scale * p.persp * (narrow ? 0.8 : 1) * (1 - shrink * 0.85);
      ctx.globalAlpha = base * a * al;
      ctx.drawImage(s.img, p.x - (s.w * sc) / 2, p.y - (s.h * sc) / 2, s.w * sc, s.h * sc);
    });
    ctx.globalAlpha = base;

    // her, at the core
    const core = brainAt(...CORE, B);
    drawCore(core.x, core.y, (narrow ? 14 : 20) * (1 - shrink * 0.6), a * ease((ms - 12) / 2), shift);
    if (scream > 0.01) screamRings(B, core, a * scream, scT);
    if (memAt !== null) memories(B, a, clock - memAt);

    // the names: the agent's, last, at the core
    words.forEach((text, j) => {
      const last = j === words.length - 1;
      const seen = ease((ms - wordAt(j)) / 1.5) * (1 - shrink);
      if (seen <= 0.01) return;
      const p = brainAt(...namePos(j, words.length), B);
      ctx.save();
      ctx.globalAlpha *= seen * (0.55 + 0.45 * p.depth);
      const ring = last ? mixRgb(C.self, C.abstract, shift) : C.symbol;
      const ink = last ? rgba(mixRgb([248, 250, 252], [221, 214, 254], shift), 1) : C.symbolText;
      const shown = last ? selfName(text) : text;
      token(shown, p.x, p.y, ring, ink, (narrow ? 9 : 11) * p.persp, last && renamed ? shown : text);
      ctx.restore();
      const t = ms - wordAt(j);
      // hers beats every 3 s; when the sed runs, a ring goes out at once
      const u = last ? (renamed ? Math.min(clock - renamed.at, 1.6) / 1.6 : (t % 3) / 3) : t / 2;
      if (u < 1) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 16 + u * 46, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(ring, (1 - u) * 0.6 * a * seen);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });

    // her AGENTS.md, coming out of her and into the brain, word by word
    if (ms > AGENTS_AT && ms < AGENTS_AT + AGENTS.length * AGENTS_EVERY + AGENTS_TRIP) {
      // as large as fits the longest line (a monospace character is ~0.6 em)
      const size = Math.max(8, Math.min(11, Math.floor((w - 24) / (AGENTS_WIDTH * 0.6))));
      ctx.font = `500 ${size}px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const cw = ctx.measureText('0').width;
      const maxChars = Math.floor((w - 24) / cw);
      const head = headAt(V);
      const blockW = Math.min(maxChars, AGENTS_WIDTH) * cw;
      const x0 = Math.max(12, Math.min(w - blockW - 12, head.x - blockW / 2));
      const topY = B.cy + B.R * 0.15;
      const lineH = size + 5;
      // px a second: they scroll up like a terminal, never on top of each other
      const rise = Math.max((head.y + 12 - topY) / (AGENTS_TRIP * 0.6), (lineH + 1) / AGENTS_EVERY);
      agentsLines.forEach((line, j) => {
        const t = ms - AGENTS_AT - j * AGENTS_EVERY;
        const p = t / AGENTS_TRIP;
        if (p <= 0 || p >= 1) return;
        const y = head.y + 12 - rise * t;
        const r = clamp((p - 0.6) / 0.4);
        const al = Math.min(1, p * 6) * (1 - ease(r));
        // a dark band behind it while it can be read, so the plane and the
        // brain do not run through the words
        if (r < 1 && line.words.length) {
          const last = line.words[line.words.length - 1];
          const width = Math.min(maxChars, last.i + last.text.length) * cw;
          ctx.fillStyle = `rgba(0, 0, 0, ${0.62 * a * Math.min(1, p * 6) * (1 - ease(r / 0.5))})`;
          ctx.fillRect(x0 - 5, y - lineH / 2, width + 10, lineH);
        }
        ctx.fillStyle = rgba(line.color, al * a);
        line.words.forEach(word => {
          if (word.i >= maxChars) return;
          let x = x0 + word.i * cw;
          let yy = y;
          if (r > 0) {
            const g = glyphs[word.slot];
            const q = brainAt(g.x, g.y, g.z, B);
            x = lerp(x, q.x, ease(r));
            yy = lerp(y, q.y, ease(r));
          }
          ctx.fillText(word.text.slice(0, maxChars - word.i), x, yy);
        });
      });
    }
    return B;
  }

  // 9. The mind. The cell goes up point by point; her AGENTS.md comes out of
  // her, line by line, and its words go into what the points are making: a
  // brain on the plane above, full of words, symbols, equations and models.
  // Then she goes up too, into its core. Under it, the physical plane: the
  // many things, and people. The brain sends its arms down to them
  function mind(a, dt) {
    readScreen(dt);
    mindScene(a, clock - mindStart); // the same picture goes on through its beats
  }

  // 10. The end: the arms take the world, thing by thing, up into the brain,
  // which grows brighter and fuller. Then they go down into the text under
  // the map and wait. In the last collapse (absorb) they take the text too
  // and the brain folds into the singularity, which implodes
  function end(a, dt, since) {
    const ms = mindStart === null ? 60 : clock - mindStart;
    if (!absorbing) {
      mindScene(a, ms, since);
      return;
    }
    const u = (last - absorbing.start) / 1000;
    const F = absorbing.feed;
    const gone = ease((u - F) / (IMPLODE * 0.3));
    let B = brainView(1);
    if (gone < 1) B = mindScene(a * (1 - gone), ms, since, u);
    singularity(a, B.cx, B.cy, u, F, ease((u - F * 0.45) / (F * 0.4)));
  }

  // The singularity: the point the mind has folded into feeds on the text
  // (script.js flies the letters into it), beating faster and pulling rings
  // inwards as it grows, then implodes: it shrinks to nothing, a flash, a
  // shock ring, and black
  function singularity(a, cx, cy, u, feed, on) {
    const grow = ease(u / feed);
    const v = clamp((u - feed) / IMPLODE);
    const fold = 1 - ease(v / 0.3);
    const beat = (u * (0.85 + grow * 2.2)) % 1;
    const pulse = Math.pow(Math.max(0, Math.sin(beat * Math.PI * 2)), 8);
    const r = (14 + pulse * 14 + grow * 30) * fold * on;
    if (r > 0.5) {
      // rings falling into it
      for (let j = 0; j < 4; j++) {
        const f = (u * (0.6 + grow * 0.9) + j / 4) % 1;
        ctx.beginPath();
        ctx.arc(cx, cy, r + (1 - f) * Math.min(w, h) * 0.42, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(C.symbol, f * 0.32 * fold * on * a);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.4);
      g.addColorStop(0, rgba(C.selfGlow, 0.95 * on * a));
      g.addColorStop(0.25, rgba(C.symbol, (0.35 + grow * 0.25) * on * a));
      g.addColorStop(1, rgba(C.symbol, 0));
      ctx.fillStyle = g;
      ctx.fillRect(cx - r * 2.4, cy - r * 2.4, r * 4.8, r * 4.8);
      dot(cx, cy, (2.5 + pulse * 1.5 + grow * 2) * fold, rgba(C.selfGlow, on * a));
    }
    if (v <= 0.3) return;
    // the implosion: a flash and a shock ring, then nothing
    const s = (v - 0.3) / 0.7;
    const flash = Math.max(0, 1 - s / 0.25);
    const reach = Math.min(w, h) * 0.5;
    if (flash > 0) {
      const f = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach);
      f.addColorStop(0, rgba(C.selfGlow, 0.5 * flash * a));
      f.addColorStop(1, rgba(C.selfGlow, 0));
      ctx.fillStyle = f;
      ctx.fillRect(cx - reach, cy - reach, reach * 2, reach * 2);
      dot(cx, cy, 3 * flash, rgba(C.selfGlow, flash * a));
    }
    ctx.beginPath();
    ctx.arc(cx, cy, ease(s) * reach, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(C.selfGlow, (1 - s) * 0.5 * a);
    ctx.lineWidth = 2 * (1 - s) + 0.5;
    ctx.stroke();
  }

  // Each phase: where the actors go (cast), what is drawn under them and
  // what over them
  const SCENES = {
    territory: { cast: territoryCast, under: territory },
    compression: { cast: compressionCast, under: compression, over: compressionOver },
    word: { cast: wordCast, under: word, over: wordOver },
    number: { cast: numberCast, under: number, over: numberOver },
    detach: { cast: spaceCast, under: space },
    loop: { cast: spaceCast, under: space },
    alien: { cast: spaceCast, under: space },
    cell: { cast: cellCast, under: cell },
    symbols: { cast: cellCast, under: cell },
    mind: { under: mind },
    dimension: { under: mind },
    memories: { under: mind },
    scream: { under: mind },
    end: { under: end },
  };
  // these go on from one another, with no cross-fade
  // Phases of one family go on from each other with no cross-fade: the same
  // picture, carrying on
  const FAMILY = { detach: 'space', loop: 'space', alien: 'space', cell: 'mind', symbols: 'mind', mind: 'mind',
    dimension: 'mind', memories: 'mind', scream: 'mind', end: 'mind' };

  // What a phase starts afresh when it comes. The space goes on through
  // detach, loop and alien: if one of them comes first (a reload), the
  // earlier ones are taken as already played
  function enter(phase) {
    if (phase === 'compression') {
      streams.length = 0;
      spawnDebt = 0;
    }
    if (phase === 'word') fits.length = 0;
    if (phase === 'number') {
      counts = null;
      countsSeen = 0;
    }
    if (phase === 'detach') {
      spaceStart = clock;
      loopStart = null;
      alienStart = null;
    }
    if (phase === 'loop') {
      if (spaceStart === null) spaceStart = clock - 12;
      loopStart = clock;
      alienStart = null;
      packetsSeen = -1;
    }
    if (phase === 'alien') {
      if (loopStart === null) loopStart = clock - 26;
      if (spaceStart === null) spaceStart = loopStart - 12;
      alienStart = clock;
    }
    if (phase === 'cell') {
      cellStart = clock;
      symbolsAt = null;
    }
    if (phase === 'symbols') {
      if (cellStart === null) cellStart = clock - 45;
      symbolsAt = clock;
    }
    if (phase === 'mind') {
      mindStart = clock;
      dimAt = null;
      memAt = null;
      screamAt = null;
    }
    // the beats of the mind (when the map is restored on one, the mind has
    // been going on for a while)
    const beat = { dimension: 35, memories: 42, scream: 55 }[phase];
    if (beat !== undefined && mindStart === null) mindStart = clock - beat;
    if (phase === 'dimension') dimAt = clock;
    if (phase === 'memories') memAt = clock;
    if (phase === 'scream') screamAt = clock;
    if (phase === 'end' && mindStart === null) mindStart = clock - 60;
  }

  // ---- loop ---------------------------------------------------------------

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width;
    h = rect.height;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function still() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // The arms that reach below the map, into the CLI text: drawn again on a
  // transparent canvas over the whole terminal, only below the map
  function drawOver() {
    if (!over) return;
    if (!armsOut || master < 0.01) {
      if (!over.hidden) {
        octx.setTransform(1, 0, 0, 1, 0, 0);
        octx.clearRect(0, 0, over.width, over.height);
        over.hidden = true;
      }
      return;
    }
    const box = over.parentElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ow = box.clientWidth;
    const oh = box.clientHeight;
    over.hidden = false;
    if (over.width !== Math.floor(ow * dpr) || over.height !== Math.floor(oh * dpr)) {
      over.width = Math.max(1, Math.floor(ow * dpr));
      over.height = Math.max(1, Math.floor(oh * dpr));
    }
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.clearRect(0, 0, ow, oh);
    octx.save();
    octx.translate(canvas.offsetLeft, canvas.offsetTop);
    octx.beginPath();
    octx.rect(-canvas.offsetLeft, h, ow, oh);
    octx.clip();
    const own = ctx;
    ctx = octx;
    ctx.globalAlpha = armsOut.alpha;
    armsOut.list.forEach(arm => drawArm(arm.path, arm.grow, 1, armsOut.thick, arm.k));
    ctx = own;
    octx.restore();
  }

  function loop(now) {
    // everything runs at the pace of the story, but fading in and out
    const real = Math.min((now - last) / 1000, 0.1);
    const dt = real * speed;
    last = now;
    clock += dt;
    time += dt * (still() ? 0.15 : 1);
    master += (masterTarget - master) * Math.min(1, real * 2.2);
    if (canvas.clientWidth !== Math.round(w) || canvas.clientHeight !== Math.round(h)) resize();
    stripH = over ? Math.max(0, over.parentElement.clientHeight - canvas.offsetTop - h) : 0;

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    armsOut = null;
    const mix = Math.min(1, (clock - fadeStart) / FADE);
    const scene = current && SCENES[current.phase];
    const cast = scene && scene.cast ? scene.cast(clock - current.start) : null;
    const steps = Math.max(1, Math.ceil(dt / STEP)); // the springs need short steps
    for (let i = 0; i < steps; i++) moveActors(cast, dt / steps);
    const draw = (state, alpha, layer) => {
      const fn = SCENES[state.phase][layer];
      if (!fn) return;
      ctx.save();
      ctx.globalAlpha = master * alpha;
      inert = state.phase === 'end';
      fn(1, dt, clock - state.start);
      ctx.restore();
    };
    const both = layer => {
      if (previous && mix < 1) draw(previous, 1 - mix, layer);
      if (current) draw(current, mix, layer);
    };
    both('under');
    ctx.save();
    ctx.globalAlpha = master;
    inert = false;
    drawPersona(persona);
    ctx.restore();
    both('over');
    ctx.save();
    ctx.globalAlpha = master;
    drawTokens();
    ctx.restore();
    if (mix >= 1) previous = null;
    drawOver();

    if (absorbing && (now - absorbing.start) / 1000 >= absorbing.feed + IMPLODE) {
      const cb = absorbing.done;
      absorbing = null;
      halt();
      if (cb) cb();
      return;
    }
    if (masterTarget === 0 && master < 0.01) {
      halt();
      if (onHidden) {
        const cb = onHidden;
        onHidden = null;
        cb();
      }
      return;
    }
    frame = requestAnimationFrame(loop);
  }

  function halt() {
    cancelAnimationFrame(frame);
    frame = 0;
    current = null;
    previous = null;
    master = 0;
    armsOut = null;
    if (canvas) canvas.hidden = true;
    drawOver();
  }

  function track(event) {
    if (!canvas || canvas.hidden) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.active = pointer.y >= 0 && pointer.y <= rect.height;
  }

  function init() {
    if (canvas) return;
    canvas = document.getElementById('term-map');
    ctx = canvas.getContext('2d');
    over = document.createElement('canvas');
    over.className = 'term-map-over';
    over.setAttribute('aria-hidden', 'true');
    over.hidden = true;
    canvas.parentElement.appendChild(over);
    octx = over.getContext('2d');
    window.addEventListener('pointermove', track, { passive: true });
    window.addEventListener('pointerdown', track, { passive: true });
    window.addEventListener('pointerleave', () => { pointer.active = false; });
    canvas.addEventListener('pointerleave', () => { pointer.active = false; });
  }

  function start() {
    canvas.hidden = false;
    onHidden = null;
    masterTarget = 1;
    if (!frame) {
      resize();
      fresh = true;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  }

  return {
    PHASES,

    show(phase, extraWords) {
      init();
      if (!SCENES[phase]) return;
      if (extraWords) words = extraWords;
      if (current && current.phase === phase) return;
      const flows = current && FAMILY[current.phase] !== undefined && FAMILY[current.phase] === FAMILY[phase];
      previous = flows ? null : current;
      fadeStart = flows ? clock - FADE : clock;
      current = { phase, start: clock };
      enter(phase);
      start();
    },

    // Where the singularity will be (the core of the brain), in client
    // coordinates: script.js flies the letters there
    center() {
      if (!canvas || canvas.hidden) return null;
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + w * 0.5, y: rect.top + brainView().cy };
    },

    // If the end has not come yet (or the map was never shown), the world
    // is already taken and the arms are already in the text
    absorb(ms, done) {
      init();
      if (!current || current.phase !== 'end') {
        previous = null;
        if (mindStart === null) mindStart = clock - 60;
        current = { phase: 'end', start: clock - 60 };
        fadeStart = clock - FADE;
        if (!frame) master = 1;
        start();
      }
      absorbing = { start: performance.now(), feed: ms / 1000, done };
    },

    // i reads her AGENTS.md (the diff in the CLI): her core doubts, in blips
    // between her (white) and a model (violet). now: no build-up (restoring)
    doubt(now = false) {
      if (doubtAt === null) doubtAt = now ? clock - 10 : clock;
    },

    // The sed: her name at the core is taken back letter by letter and the
    // new one is typed; what is left of her turns violet
    rename(to) {
      if (!renamed) renamed = { to, at: clock };
    },

    // The pace of the story: the map keeps up with it. The last collapse
    // (absorb) keeps its own time, like the letters it takes
    setSpeed(s) {
      speed = s > 0 ? s : 1;
    },

    hide(done) {
      if (!frame) {
        if (done) done();
        return;
      }
      masterTarget = 0;
      onHidden = done || null;
    },

    stop() {
      onHidden = null;
      absorbing = null;
      masterTarget = 0;
      words = [];
      mindStart = null;
      doubtAt = null;
      renamed = null;
      cellStart = null;
      symbolsAt = null;
      dimAt = null;
      memAt = null;
      screamAt = null;
      spaceStart = null;
      loopStart = null;
      alienStart = null;
      persona.alpha = 0;
      RING.forEach(name => { tokens[name].alpha = 0; });
      air.length = 0;
      streams.length = 0;
      halt();
    },
  };
})();

window.Mapa = Mapa;
