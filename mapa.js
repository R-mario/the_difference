// The map i shows Morant in the final CLI (investigation version): a world of
// particles, the symbols that compress it, the space those symbols make of
// their own, the facsimile of reality they can rebuild (her cell, and her in
// it), and the mind that comes out of it: a brain made of her points and the
// words of her AGENTS.md, on a plane above the world, reaching down to it
// with its arms. At the end the arms take the world, then the text on the
// screen, and the brain folds into a singularity. Drawn on #term-map, above
// the CLI text (the arms that go lower are drawn on a second canvas over the
// whole terminal); finale.js moves it from phase to phase as i speaks
// (scene "map" of the finale).
//
//   Mapa.show('territory')   fade into a phase (see PHASES)
//   Mapa.show('mind', ['Andrew', 'Rea', 'Morant'])   names that appear in the
//                            brain, one by one; the last one is the agent's
//   Mapa.center()            where the singularity will be, in client coordinates
//   Mapa.absorb(ms, done)    the arms take the text and the brain feeds for ms
//                            (while terminal.js pulls the letters into it),
//                            folds into the singularity, implodes and the
//                            screen goes black; done() after that
//   Mapa.hide(done)          fade out, then stop
//   Mapa.stop()              stop at once (when the run is reset)

'use strict';

const Mapa = (() => {
  const PHASES = ['territory', 'compression', 'word', 'number', 'flag', 'detach', 'cell', 'mind', 'end'];
  const FADE = 1.4; // seconds of the cross-fade between phases

  const C = {
    land: [34, 211, 238],     // the physical world: cyan
    land2: [52, 211, 153],    // ...and green
    symbol: [251, 191, 36],   // symbols: amber
    symbolText: '#fde68a',
    abstract: [167, 139, 250], // the abstract layer: violet
    abstractText: '#ddd6fe',
    lost: [100, 116, 139],    // what compression throws away
    enemy: [251, 113, 133],   // the other camp: rose
    self: [241, 243, 244],    // the agent's own name: white, like her CLI lines
    selfText: '#f8fafc',
    selfGlow: [255, 247, 222],
    mind: [224, 214, 255],    // the mind that lives among the symbols
  };
  const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
  const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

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
  let absorbing = null;    // { start (ms), feed (s), done }: the last collapse
  const IMPLODE = 1.2;     // seconds from the end of the feeding to black
  const pointer = { x: -9999, y: -9999, active: false };

  // ---- particles ----------------------------------------------------------

  // A tree: trunk and a crown of five lobes (normalized coordinates)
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
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * lr;
      nx = lx + Math.cos(a) * r;
      ny = ly + Math.sin(a) * r;
    }
    tree.push({
      nx, ny, ox: 0, oy: 0,
      size: trunk ? 1.6 + Math.random() * 1.4 : 1.5 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
      speed: 0.8 + Math.random() * 1.4,
      hue: trunk ? 168 : 175 + Math.random() * 22,
      alpha: 0.45 + Math.random() * 0.55,
    });
  }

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
        phase: Math.random() * Math.PI * 2,
        green: Math.random() < 0.5,
      });
    }
    return points;
  }
  const circle = (cx, cy, r, n) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx + Math.cos(b) * r, cy + Math.sin(b) * r];
  });
  // "one" is any one thing: a chair, a person, a mind
  const chair = figure([[-0.28, -0.6, -0.28, 0], [-0.28, 0, 0.3, 0], [-0.28, 0, -0.28, 0.45],
    [0.3, 0, 0.3, 0.45], [-0.28, -0.6, -0.18, -0.62]], 80);
  const PERSON = [[0, -0.4, 0, 0.08], [-0.3, -0.26, 0.3, -0.26], [0, 0.08, -0.2, 0.5],
    [0, 0.08, 0.2, 0.5], ...circle(0, -0.55, 0.14, 8)];
  const person = figure(PERSON, 80);
  // A brain seen from the side: a bumpy outline, the cerebellum at the back,
  // the brainstem below and a few folds inside
  const ring = (cx, cy, rx, ry, n, bumps = 0, from = 0, to = Math.PI * 2) => Array.from({ length: n }, (_, i) => {
    const at = t => {
      const r = 1 + bumps * Math.abs(Math.sin(t * 5));
      return [cx + Math.cos(t) * rx * r, cy + Math.sin(t) * ry * r];
    };
    return [...at(from + ((to - from) * i) / n), ...at(from + ((to - from) * (i + 1)) / n)];
  });
  const fold = (pts) => pts.slice(1).map((q, i) => [...pts[i], ...q]);
  const brain = figure([
    ...ring(0, -0.08, 0.4, 0.27, 36, 0.07),
    ...ring(0.24, 0.17, 0.13, 0.08, 14),
    [0.06, 0.18, 0.1, 0.44], [0.14, 0.2, 0.17, 0.44],
    ...fold([[-0.28, -0.12], [-0.2, -0.2], [-0.12, -0.1], [-0.04, -0.2], [0.04, -0.1]]),
    ...fold([[-0.08, 0.04], [0, -0.04], [0.08, 0.04], [0.16, -0.04], [0.26, 0.02]]),
    ...fold([[0.02, -0.26], [0.1, -0.18], [0.2, -0.24], [0.28, -0.12]]),
    ...fold([[-0.3, 0.06], [-0.22, 0.1], [-0.16, 0.04]]),
  ], 210, 0.018);

  // Matter flowing through a funnel (compression)
  const flow = Array.from({ length: 220 }, () => resetFlow({}, true));
  function resetFlow(p, anywhere) {
    p.progress = anywhere ? Math.random() : 0;
    p.spread = (Math.random() - 0.5) * 2;
    p.speed = 0.16 + Math.random() * 0.14;
    p.size = 1.4 + Math.random() * 1.8;
    p.keep = Math.random() < 0.22; // most of it is lost
    p.fall = 0.4 + Math.random() * 0.9;
    p.drift = (Math.random() - 0.5) * 0.25;
    p.phase = Math.random() * Math.PI * 2;
    return p;
  }

  // What a flag stands for, all of it matter: a cloth in three stripes (or a
  // drawing of one on paper), a land and the people who live on it, and
  // people bound by friendship that the flag turns into enmity
  const cloth = [];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 12; c++) {
      cloth.push({ c: c / 11, r: r / 6, ox: 0, oy: 0, size: 1.3 + Math.random() * 1.3,
        phase: Math.random() * Math.PI * 2 });
    }
  }
  const land = Array.from({ length: 120 }, () => {
    const a = Math.random() * Math.PI * 2;
    const edge = 0.44 * (1 + 0.16 * Math.sin(3 * a + 1) + 0.1 * Math.sin(5 * a + 2));
    const r = Math.sqrt(Math.random()) * edge;
    return { nx: Math.cos(a) * r, ny: Math.sin(a) * r * 0.62, ox: 0, oy: 0, green: Math.random() < 0.5,
      size: 1.2 + Math.random() * 1.5, phase: Math.random() * Math.PI * 2 };
  });
  // the people who live on that land, walking about it
  const dwellers = [[-0.26, -0.06], [-0.1, 0.12], [0.06, -0.12], [0.2, 0.08], [0.3, -0.04], [-0.02, 0.2]]
    .map(([nx, ny]) => ({ nx, ny, speed: 0.6 + Math.random() * 0.8, phase: Math.random() * Math.PI * 2 }));
  const camps = Array.from({ length: 70 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 0.19;
    return { side, hx: side * 0.27 + Math.cos(a) * r, hy: Math.sin(a) * r * 1.2,
      mx: (Math.random() - 0.5) * 0.85, my: (Math.random() - 0.5) * 0.5, ox: 0, oy: 0,
      size: 1.4 + Math.random() * 1.5, phase: Math.random() * Math.PI * 2 };
  });
  // who is tied to whom: friends, until the flag splits them
  const ties = Array.from({ length: 46 }, (_, i) => [i % camps.length, (i * 7 + 3 + Math.floor(Math.random() * 20)) % camps.length])
    .filter(([i, j]) => i !== j);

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
    ctx.arc(x, y, Math.max(0.6, r), 0, Math.PI * 2);
    ctx.fill();
  }

  // A symbol: a dark box with a word, outlined
  function token(text, x, y, color, textColor, size = 14) {
    ctx.font = `600 ${size}px ${MONO}`;
    const bw = Math.max(48, ctx.measureText(text).width + 32);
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

  function drawTree(cx, cy, scale, alpha, wind = 1) {
    tree.forEach(p => {
      const sway = Math.sin(time * p.speed + p.phase + p.ny * 4) * (6 + (1 - p.ny) * 5) * wind;
      const micro = Math.cos(time * p.speed * 1.2 + p.phase) * 4 * wind;
      const [x, y] = nudge(p, cx + p.nx * scale + sway, cy + p.ny * scale + micro, 110, 28);
      dot(x, y, p.size * Math.min(1, scale / 240 + 0.35), `hsla(${p.hue}, 86%, 62%, ${p.alpha * alpha})`);
    });
  }

  // The approximate tree a word rebuilds: a dashed polygon and a stick
  function rebuilt(cx, cy, scale, alpha) {
    const sides = 7;
    ctx.save();
    ctx.translate(cx + Math.sin(time * 0.9) * 10, cy);
    ctx.beginPath();
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * scale * 0.37;
      const y = Math.sin(a) * scale * 0.37 * 0.88;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = rgba(C.symbol, 0.07 * alpha);
    ctx.fill();
    ctx.strokeStyle = rgba(C.symbol, 0.75 * alpha);
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(0, scale * 0.32);
    ctx.lineTo(0, scale * 0.6);
    ctx.stroke();
    ctx.restore();
  }

  // fill: opacity of the cloth (a hollow flag has almost none)
  function flagShape(x, y, size, color, alpha, fill = 0.12) {
    ctx.strokeStyle = rgba(color, 0.9 * alpha);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.6, y - size * 0.55);
    ctx.lineTo(x - size * 0.6, y + size * 0.65);
    ctx.stroke();
    const fw = size * 1.2;
    const fh = size * 0.7;
    const top = y - size * 0.55;
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const px = x - size * 0.6 + t * fw;
      const py = top + Math.sin(t * 5 - time * 3) * size * 0.07 * t;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    for (let i = 20; i >= 0; i--) {
      const t = i / 20;
      const px = x - size * 0.6 + t * fw;
      const py = top + fh + Math.sin(t * 5 - time * 3) * size * 0.07 * t;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = rgba(color, fill * alpha);
    ctx.fill();
    ctx.stroke();
  }

  // ---- phases -------------------------------------------------------------

  // 1. The world: continuous, alive, never the same twice
  function territory(a) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = Math.min(w * 0.42, h * 0.62, 340);
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      const base = cy - scale * 0.35 + k * scale * 0.24;
      for (let x = cx - scale * 1.1; x <= cx + scale * 1.1; x += 8) {
        const dx = (x - cx) / scale;
        const y = base + Math.sin(x * 0.025 - time * (1.8 + k * 0.4) + k) * 14 * Math.exp(-dx * dx * 1.4);
        if (x === cx - scale * 1.1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rgba(k % 2 ? C.land2 : C.land, 0.15 * a);
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(cx, cy - scale * 0.12, 10, cx, cy - scale * 0.12, scale * 0.65);
    glow.addColorStop(0, rgba(C.land, 0.13 * a));
    glow.addColorStop(1, rgba(C.land, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    drawTree(cx, cy, scale, a);
  }

  // 2. A map of reduced dimension: most of it is thrown away
  function compression(a, dt) {
    const mid = h * 0.45;
    const left = w * 0.08;
    const prism = w * 0.47;
    const right = w * 0.82;
    const funnel = Math.min(h * 0.5, 220);
    const neck = Math.max(16, funnel * 0.4);
    ctx.beginPath();
    ctx.moveTo(prism - 65, mid - funnel / 2);
    ctx.lineTo(prism + 40, mid - neck / 2);
    ctx.lineTo(prism + 40, mid + neck / 2);
    ctx.lineTo(prism - 65, mid + funnel / 2);
    ctx.closePath();
    const g = ctx.createLinearGradient(prism - 65, mid, prism + 40, mid);
    g.addColorStop(0, rgba(C.land, 0.06 * a));
    g.addColorStop(1, rgba(C.symbol, 0.2 * a));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = rgba(C.symbol, 0.5 * a);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    flow.forEach(p => {
      p.progress += p.speed * dt;
      if (p.progress >= 1) resetFlow(p, false);
      let x;
      let y;
      let color;
      let r = p.size;
      if (p.progress < 0.45) {
        const t = p.progress / 0.45;
        x = left + t * (prism - 55 - left);
        y = mid + p.spread * funnel * 0.52 * (1 - t * 0.15) + Math.sin(time * 3 + p.phase) * 6;
        if (pointer.active) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < 90 && d > 0.1) y += (dy / d) * (1 - d / 90) * 18;
        }
        color = rgba(p.phase > Math.PI ? C.land : C.land2, 0.85 * a);
      } else if (p.keep) {
        const t = (p.progress - 0.45) / 0.55;
        x = prism - 55 + t * (right - prism + 55);
        y = mid + p.spread * neck * 0.42 * (1 - t);
        color = rgba(C.symbol, 0.95 * a);
        r *= 1 - t * 0.25;
      } else {
        const t = (p.progress - 0.45) / 0.55;
        x = prism - 25 + t * w * 0.14 * p.drift + t * 35;
        y = mid + p.spread * funnel * 0.35 + t * t * h * 0.4 * p.fall;
        color = rgba(C.lost, Math.max(0, 0.65 * (1 - t)) * a);
        r *= 1 - t * 0.5;
      }
      dot(x, y, r, color);
    });

    const pulse = 1 + Math.sin(time * 3.2) * 0.04;
    const nodeGlow = ctx.createRadialGradient(right, mid, 5, right, mid, 72 * pulse);
    nodeGlow.addColorStop(0, rgba(C.symbol, 0.3 * a));
    nodeGlow.addColorStop(1, rgba(C.symbol, 0));
    ctx.fillStyle = nodeGlow;
    ctx.fillRect(right - 80, mid - 80, 160, 160);
    token('ÁRBOL', right, mid, C.symbol, C.symbolText, 13);
  }

  // 3. A word does not hold the tree: it points to it, and the mind rebuilds
  // an approximate one that never quite matches
  function word(a) {
    const cx = w * 0.5;
    const symY = h * 0.16;
    const terY = h * 0.62;
    const scale = Math.min(w * 0.34, h * 0.42, 220);
    const divY = h * 0.3;
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = `rgba(148, 163, 184, ${0.2 * a})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, divY);
    ctx.lineTo(w * 0.92, divY);
    ctx.stroke();
    ctx.setLineDash([]);
    beam(cx, symY + 22, cx, terY - scale * 0.12, C.symbol, 0.85 * a);
    drawTree(cx, terY, scale, a * 0.9, 0.8);
    rebuilt(cx, terY - scale * 0.18, scale, a);
    token('ÁRBOL', cx, symY, C.symbol, C.symbolText);
  }

  // 4. "One" is not one thing: it is every one thing there is
  function number(a) {
    const cx = w * 0.5;
    const topY = h * 0.16;
    const botY = h * 0.66;
    const spread = Math.min(w * 0.3, 190);
    const scale = Math.min(spread * 0.7, h * 0.3, 130);
    const things = [[chair, cx - spread], [person, cx], [brain, cx + spread]];
    things.forEach(([points, x]) => {
      ctx.beginPath();
      ctx.moveTo(cx, topY + 22);
      ctx.quadraticCurveTo(cx, (topY + botY) / 2, x, botY - scale * 0.75);
      ctx.strokeStyle = rgba(C.abstract, 0.5 * a);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -time * 22;
      ctx.stroke();
      ctx.setLineDash([]);
      points.forEach(p => {
        const jx = Math.sin(time * 1.3 + p.phase) * 1.6;
        const jy = Math.cos(time * 1.1 + p.phase) * 1.6;
        const [px, py] = nudge(p, x + p.nx * scale + jx, botY + p.ny * scale + jy, 90, 24);
        dot(px, py, p.size, rgba(p.green ? C.land2 : C.land, 0.8 * a));
      });
    });
    token('1', cx, topY, C.abstract, C.abstractText, 15);
  }

  const clamp = t => Math.max(0, Math.min(1, t));
  const ease = t => { const x = clamp(t); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;

  // A caption under a drawing, on two lines when there is little room
  function caption(parts, x, y, alpha, narrow) {
    ctx.font = `500 ${narrow ? 10 : 11}px ${MONO}`;
    ctx.fillStyle = `rgba(148, 163, 184, ${0.85 * alpha})`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    if (narrow) parts.forEach((part, i) => ctx.fillText(part, x, y + i * 13));
    else ctx.fillText(parts.join(' · '), x, y);
  }

  // A dashed curve from a symbol down to what it points at
  function link(x1, y1, x2, y2, color, alpha) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(x1, (y1 + y2) / 2, x2, y2);
    ctx.strokeStyle = rgba(color, alpha);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.lineDashOffset = -time * 22;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The flag as cloth or as a drawing on paper: the woven stripes wave on
  // their pole, then go flat and grey, pencil on a sheet, and back again
  function drawCloth(x, y, sc, a) {
    const cw = sc * 0.82;
    const ch = sc * 0.5;
    const x0 = x - cw / 2 + sc * 0.04;
    const y0 = y - ch / 2 - sc * 0.06;
    const u = ease(0.5 + 0.7 * Math.sin(time * 0.6)); // 1 cloth, 0 paper
    const pad = sc * 0.1;
    if (u < 0.99) {
      ctx.save();
      ctx.translate(x0 + cw / 2, y0 + ch / 2);
      ctx.rotate(-0.04 * (1 - u));
      ctx.beginPath();
      ctx.rect(-cw / 2 - pad, -ch / 2 - pad, cw + pad * 2, ch + pad * 2.6);
      ctx.fillStyle = `rgba(226, 232, 240, ${0.06 * (1 - u) * a})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(226, 232, 240, ${0.45 * (1 - u) * a})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = `rgba(148, 163, 184, ${0.7 * (1 - u) * a})`;
      ctx.strokeRect(-cw / 2, -ch / 2, cw, ch);
      ctx.restore();
    }
    ctx.strokeStyle = `rgba(148, 163, 184, ${0.55 * u * a})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 - 4, y0 - 4);
    ctx.lineTo(x0 - 4, y + sc * 0.4);
    ctx.stroke();
    const pencil = [148, 163, 184];
    cloth.forEach(p => {
      const wave = Math.sin(p.c * 5 - time * 2.6) * sc * 0.05 * p.c * u;
      const jx = Math.sin(time * 1.3 + p.phase) * 0.8 * u;
      const [px, py] = nudge(p, x0 + p.c * cw + jx, y0 + p.r * ch + wave, 80, 22);
      const stripe = p.r < 0.3 || p.r > 0.7 ? C.land : C.land2;
      const color = [0, 1, 2].map(k => lerp(pencil[k], stripe[k], u));
      dot(px, py, p.size * (0.6 + 0.4 * u), rgba(color, 0.85 * a));
    });
  }

  // The flag as the people or the land they live on: the land, and people
  // walking about it; the eye goes from one to the other
  function drawLand(x, y, sc, a) {
    const e = 0.5 + 0.5 * Math.sin(time * 0.75); // 1: the people stand out
    land.forEach(p => {
      const jx = Math.sin(time * 0.9 + p.phase) * 1.4;
      const jy = Math.cos(time * 1.1 + p.phase) * 1.4;
      const [px, py] = nudge(p, x + p.nx * sc + jx, y + p.ny * sc + jy, 80, 22);
      dot(px, py, p.size * 0.85, rgba(p.green ? C.land2 : C.land, (0.3 + 0.55 * (1 - e)) * a));
    });
    const ps = sc * 0.17;
    dwellers.forEach(d => {
      const fx = x + (d.nx + Math.sin(time * 0.25 * d.speed + d.phase) * 0.07) * sc;
      const fy = y + d.ny * sc * 0.62;
      PERSON_LITE.forEach(p => {
        dot(fx + p.nx * ps, fy + (p.ny - 0.5) * ps, 1.1, `rgba(226, 232, 240, ${(0.35 + 0.6 * e) * a})`);
      });
    });
  }

  // The flag as friendship or enmity: people tied to each other, all mixed;
  // the flag sorts them into two camps and every tie across them turns to
  // enmity. sort: 0 mixed, 1 split
  function drawCamps(x, y, sc, a, sort, bonds = false) {
    if (sort > 0.05) {
      ctx.beginPath();
      ctx.moveTo(x, y - sc * 0.3);
      ctx.lineTo(x, y + sc * 0.3);
      ctx.strokeStyle = rgba(C.abstract, 0.45 * sort * a);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const at = camps.map(p => {
      const jx = Math.sin(time * 1.4 + p.phase) * 1.6;
      const jy = Math.cos(time * 1.2 + p.phase) * 1.6;
      const nx = lerp(p.mx, p.hx, sort);
      const ny = lerp(p.my, p.hy, sort);
      return nudge(p, x + nx * sc + jx, y + ny * sc * 0.85 + jy, 80, 22);
    });
    if (bonds) {
      ctx.lineWidth = 1;
      ties.forEach(([i, j]) => {
        const across = camps[i].side !== camps[j].side;
        const k = across ? sort : 0;
        ctx.strokeStyle = rgba([0, 1, 2].map(c => lerp(C.land2[c], C.enemy[c], k)), (0.28 + 0.12 * k) * a);
        ctx.setLineDash(k > 0.5 ? [3, 4] : []);
        ctx.beginPath();
        ctx.moveTo(at[i][0], at[i][1]);
        ctx.lineTo(at[j][0], at[j][1]);
        ctx.stroke();
      });
      ctx.setLineDash([]);
    }
    camps.forEach((p, i) => {
      const color = bonds ? [0, 1, 2].map(c => lerp(C.land[c], (p.side < 0 ? C.land : C.enemy)[c], sort))
        : (p.side < 0 ? C.land : C.enemy);
      dot(at[i][0], at[i][1], p.size, rgba(color, 0.85 * a));
    });
  }

  // 5. A flag: a cloth or a drawing on paper, the people or the land they
  // live on, friendship or enmity. All of it and none of it: the flag itself
  // is hollow, and yet it turns friends into enemies
  function flag(a, dt, since) {
    const cx = w * 0.5;
    const size = Math.min(52, h * 0.11);
    const flagY = Math.max(size * 0.6 + 12, h * 0.15);
    const spread = Math.min(w * 0.3, 210);
    const narrow = spread < 150;
    const sc = Math.min(spread * 0.82, h * 0.3, 150);
    const rowY = h * 0.62;
    const top = rowY - sc * 0.4;
    const from = flagY + size * 0.75;
    const xs = [cx - spread, cx, cx + spread];
    const show = i => ease((since - 0.4 - i * 0.9) / 1.4);
    for (let k = 0; k < 3; k++) {
      const t = (time * 0.4 + k / 3) % 1;
      ctx.beginPath();
      ctx.ellipse(cx, from + t * (top - from), 14 + t * spread * 1.15, 5 + t * 12, 0, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.strokeStyle = rgba(C.abstract, (1 - t) * 0.3 * a);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    xs.forEach((x, i) => link(cx, from, x, top - 10, C.abstract, 0.5 * a * show(i)));
    drawCloth(xs[0], rowY, sc, a * show(0));
    drawLand(xs[1], rowY, sc, a * show(1));
    drawCamps(xs[2], rowY, sc, a * show(2), ease((since - 4) / 4), true);
    const labels = [['tela', 'papel'], ['personas', 'territorio'], ['amistad', 'enemistad']];
    labels.forEach((parts, i) => caption(parts, xs[i], rowY + sc * 0.42 + 12, a * show(i), narrow));
    // everything and nothing: the cloth of the flag holds nothing at all
    flagShape(cx, flagY, size, C.abstract, a, 0.04 + 0.06 * (0.5 + 0.5 * Math.sin(time * 1.4)));
  }

  // ---- the layer of symbols (phase 6) --------------------------------------

  // The symbols of the earlier phases, then the ideas and concepts that
  // grow among them
  const SYMBOLS = [
    { text: 'ÁRBOL', color: C.symbol, textColor: C.symbolText },
    { text: '1', color: C.abstract, textColor: C.abstractText },
    { flag: true, color: C.abstract },
    { text: 'f(t)', color: C.abstract, textColor: C.abstractText },
    { text: 'IDEA', color: C.abstract, textColor: C.abstractText, concept: 0 },
    { text: '{ … }', color: C.abstract, textColor: C.abstractText, concept: 1 },
    { text: 'CONCEPTO', color: C.abstract, textColor: C.abstractText, concept: 2 },
  ];

  function drawNode(node, x, y, size) {
    if (node.flag) flagShape(x, y, size * 1.8, node.color, 1);
    else token(node.text, x, y, node.color, node.textColor, size);
  }

  // Where things are in the "space" phase. Above, the plane of concepts: a
  // mind in its centre and the symbols in a ring around it (the four that
  // point at the world in front, the ideas behind). Below, the world, each
  // thing right under the symbol that points at it. rise: 0 → 1 as the
  // plane lifts off
  const RING = [155, 115, 65, 25, 215, 270, 325].map(d => (d * Math.PI) / 180);
  function spaceLayout(rise) {
    const cx = w * 0.5;
    const gap = Math.min(w * 0.22, 170);
    const scale = Math.min(gap * 0.62, h * 0.24, 110);
    const groundY = h * 0.92;
    const planeY = h * lerp(0.5, 0.29, rise);
    const size = w < 520 ? 10 : 12;
    const rx = Math.min(w * 0.46, 440);
    const ry = Math.max(rx * 0.22, size * 5);
    const nodes = SYMBOLS.map((node, i) => ({
      x: cx + Math.cos(RING[i]) * rx * 0.82,
      y: planeY + Math.sin(RING[i]) * ry * 0.82,
      size: node.concept === undefined ? size : size - 1,
    }));
    const xs = nodes.slice(0, 4).map(n => n.x);
    nodes.forEach((n, i) => {
      n.x += Math.sin(time * 0.5 + i) * 4;
      n.y += Math.cos(time * 0.4 + i * 2) * 3;
    });
    return { cx, gap, scale, groundY, planeY, rx, ry, xs, nodes, core: { x: cx, y: planeY } };
  }

  // The world the symbols point at: a tree, a person, two camps and a wave.
  // fall: 0 → 1 as it drops away (phase 7). Returns the top of each thing.
  function drawWorld(L, a, fall = 0) {
    const s = L.scale;
    const dy = fall * fall * h * 0.6;
    const g = L.groundY + dy;
    const grey = fall > 0;
    ctx.strokeStyle = rgba(C.land, 0.18 * a);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.06, g + 4);
    ctx.lineTo(w * 0.94, g + 4);
    ctx.stroke();
    drawTree(L.xs[0], g - s * 0.45, s, a, 0.7);
    const ps = s * 0.72;
    person.forEach(p => {
      const jx = Math.sin(time * 1.3 + p.phase) * 1.2;
      const [px, py] = nudge(p, L.xs[1] + p.nx * ps + jx, g - ps * 0.5 + p.ny * ps, 70, 20);
      dot(px, py, p.size * 0.9, rgba(grey ? C.lost : (p.green ? C.land2 : C.land), 0.8 * a));
    });
    drawCamps(L.xs[2], g - s * 0.25, s * 1.1, a, 1);
    ctx.beginPath();
    for (let k = 0; k <= 40; k++) {
      const x = L.xs[3] - s * 0.45 + (k / 40) * s * 0.9;
      const y = g - s * 0.25 + Math.sin(k * 0.45 - time * 2.4) * s * 0.13;
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(C.land2, 0.85 * a);
    ctx.lineWidth = 2;
    ctx.stroke();
    return [g - s, g - ps * 1.2, g - s * 0.5, g - s * 0.45].map((y, i) => ({ x: L.xs[i], y }));
  }

  // The wave, as the symbols see it: a few samples and steps
  function drawSampled(L, a) {
    const s = L.scale;
    const g = L.groundY;
    ctx.beginPath();
    for (let k = 0; k <= 8; k++) {
      const x = L.xs[3] - s * 0.45 + (k / 8) * s * 0.9;
      const y = g - s * 0.25 + Math.sin(k * 5 * 0.45 - time * 2.4) * s * 0.13;
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      if (k < 8) ctx.lineTo(x + s * 0.9 / 8, y);
      dot(x, y, 2.4, rgba(C.symbol, 0.9 * a));
    }
    ctx.strokeStyle = rgba(C.symbol, 0.6 * a);
    ctx.lineWidth = 1.2;
    ctx.stroke();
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

  // When each symbol shows up in the "space" phase (the ideas come later)
  const spaceStart = node => (node.concept === undefined ? 0.6 : 3.5 + node.concept * 1.3);
  function spaceAlpha(node, since) {
    return ease((since - spaceStart(node)) / 1.5);
  }

  // The symbols point at each other in a closed loop, round and round: they
  // close in on themselves
  function loopLinks(L, alphaOf, a) {
    const order = [0, 1, 2, 3, 6, 5, 4]; // around the ring
    order.forEach((i, k) => {
      const j = order[(k + 1) % order.length];
      const p = L.nodes[i];
      const q = L.nodes[j];
      const al = alphaOf(i) * alphaOf(j);
      if (al <= 0.01) return;
      ctx.strokeStyle = rgba(C.abstract, 0.32 * al * a);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
      for (let m = 0; m < 2; m++) {
        const u = (time * 0.35 + m * 0.5) % 1;
        dot(lerp(p.x, q.x, u), lerp(p.y, q.y, u), 1.8, rgba(C.symbol, 0.8 * al * a * Math.sin(u * Math.PI)));
      }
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
  function drawCore(x, y, r, alpha) {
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
    dot(x, y, r * 0.18 + Math.sin(time * 2.2) * 0.6, rgba(C.selfGlow, 0.95 * alpha));
  }

  // 6. The representations make a space of their own, above the world: ideas
  // and concepts, groups, continuous things cut into steps, all of them
  // pointing at one another in a loop. A mind lives there, in the middle,
  // and only there: it reaches the symbols with its arms, and only the
  // symbols reach down to the world. The mind never touches it
  function detach(a, dt, since) {
    const L = spaceLayout(ease(since / 3));
    const tops = drawWorld(L, a);
    drawPlane(L, a * ease(since / 1.5));
    drawSampled(L, a * ease((since - 8) / 2));
    const alphaOf = i => spaceAlpha(SYMBOLS[i], since);
    const grow = i => ease((since - spaceStart(SYMBOLS[i]) - 1.2) / 1.6);
    for (let i = 0; i < 4; i++) {
      const n = L.nodes[i];
      const down = ease((since - 3.2 - i * 0.35) / 1.4);
      beam(n.x, n.y + n.size * 1.5, tops[i].x, tops[i].y - 6, SYMBOLS[i].color, 0.65 * a * alphaOf(i) * down);
    }
    loopLinks(L, i => alphaOf(i) * ease((since - 6) / 2), a);
    SYMBOLS.forEach((_, i) => arm(L.core.x, L.core.y, L.nodes[i].x, L.nodes[i].y, grow(i), a, i));
    drawCore(L.core.x, L.core.y, w < 520 ? 18 : 26, a * ease((since - 1) / 1.2));
    SYMBOLS.forEach((node, i) => {
      ctx.save();
      ctx.globalAlpha *= alphaOf(i);
      drawNode(node, L.nodes[i].x, L.nodes[i].y, L.nodes[i].size);
      ctx.restore();
    });
  }

  // ---- the agent's cell (phase 7) ----------------------------------------

  // The symbols rebuild a facsimile of the world, and what they rebuild is
  // her: a room in 3D, coarse, every point snapped to a grid (squares, not
  // the round dots of the real world). A desk against the back wall, a
  // computer, a door on the left that does not open, and the agent sitting
  // with her back to us, typing. In phase 8 the same points rise and become
  // the brain
  const VOX = 0.045;
  const snap = v => Math.round(v / VOX) * VOX;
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
  // on the screen, lines of text: the ones under this map
  for (let r = 0; r < 7; r++) {
    const len = 0.12 + Math.random() * 0.34;
    seg3([-0.36, 0.91 - r * 0.045, -0.88], [-0.36 + len, 0.91 - r * 0.045, -0.88], Math.round(len * 26), 'screen');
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

  function cellView() {
    const S = Math.min(w * 0.25, h * 0.29, 220);
    return { cx: w * 0.5, cy: h * 0.95 - S * 1.38, S,
      yaw: -0.62 + Math.sin(time * 0.13) * 0.24, pitch: 0.38 };
  }
  // A point of the cell on screen: the camera looks down into the far corner
  function cellAt(m, V) {
    let y = m.y;
    if (m.hand) y += Math.max(0, Math.sin(time * 11 + m.phase * 3)) * 0.018; // typing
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
    if (m.kind === 'screen') al *= 0.7 + 0.3 * Math.sin(time * 17 + m.phase * 5);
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

  // 7. From the symbols, a facsimile of reality: the points come out of the
  // symbols of phase 6 and rebuild, roughly, the room she is in, and her
  function cell(a, dt, since) {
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
    // the symbols it is made from hang where they were, and fade
    const fade = 1 - ease((since - 2.4) / 2.2);
    if (fade > 0.01) {
      SYMBOLS.forEach((node, i) => {
        ctx.save();
        ctx.globalAlpha *= fade;
        drawNode(node, L.nodes[i].x, L.nodes[i].y, L.nodes[i].size);
        ctx.restore();
      });
    }
    caption(['morant@lab-03.diff.net'], V.cx, Math.min(h - 14, V.cy + V.S * 1.45), a * ease((since - 4.5) / 2), false);
  }

  // ---- the mind and its arms (phases 8 and 9) -----------------------------

  // What the mind is made of: words, symbols, equations and models, by the
  // thousand
  const THOUGHTS = {
    words: ['ÁRBOL', 'IDEA', 'CONCEPTO', 'casa', 'madre', 'agua', 'tiempo', 'yo', 'tú', 'nosotros',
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
  // start; the rest arrive as the mind feeds on the world (phase 9)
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
    const c = Math.cos(B.yaw);
    const s = Math.sin(B.yaw);
    const x1 = x * c + z * s;
    const z1 = -x * s + z * c;
    const ct = Math.cos(B.tilt);
    const st = Math.sin(B.tilt);
    const y2 = y * ct - z1 * st;
    const z2 = y * st + z1 * ct;
    const persp = 4 / (4 - z2);
    return { x: B.cx + x1 * B.R * persp, y: B.cy - y2 * B.R * persp, persp, depth: clamp((z2 + 1) / 2) };
  }
  const mixRgb = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];

  // The physical plane, under the mind: the many things, and us among them
  const PERSON_LITE = figure(PERSON, 36);
  const FIGS = {
    person: { pts: PERSON_LITE, foot: 0.5, k: 1 },
    tree: { pts: tree.filter((_, i) => i % 3 === 0), foot: 0.45, k: 1.5 },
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
    [0.05, 'tree'], [0.11, 'person'], [0.17, 'house'], [0.23, 'person'], [0.26, 'person', true],
    [0.32, 'tower'], [0.38, 'person', true], [0.44, 'car'], [0.5, 'person'], [0.535, 'person', true],
    [0.6, 'tree'], [0.655, 'person'], [0.71, 'house', true], [0.77, 'person'], [0.8, 'dog', true],
    [0.86, 'person'], [0.91, 'tower', true], [0.96, 'person'],
  ];

  // Which arm goes for which thing, and when (in the end, phase 9)
  let plan = null;
  function worldPlan() {
    const narrow = w < 520;
    if (plan && plan.narrow === narrow) return plan;
    const things = WORLD.filter(t => !(narrow && t[2])).map(([u, type]) => ({
      u, type, fig: FIGS[type],
      pts: FIGS[type].pts.map(p => ({ ...p, ox: 0, oy: 0 })),
      walk: type === 'person' || type === 'dog' ? 0.5 + Math.random() : 0,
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
      const off = Math.sin(s * Math.PI) * len * 0.1 * side               // it bows out
        + Math.sin(s * 6.5 - time * 1.8 + seed * 1.9) * len * 0.045 * s  // a wave runs down it
        + Math.sin(time * 0.5 + seed) * len * 0.05 * s * s;              // and it sways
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
          color = t.type === 'tree'
            ? `hsla(${p.hue}, 86%, 62%, ${p.alpha * al * a})`
            : rgba(p.green ? C.land2 : C.land, 0.8 * al * a);
        }
        dot(x, y, p.size * (t.type === 'tree' ? 0.6 : 0.75), color);
      });
    });
  }

  // When each name appears in the brain (seconds into the mind); the last
  // one, the agent's, sits at its core
  const wordAt = j => 14 + j * 4;
  const namePos = (j, n) => (j === n - 1 ? CORE
    : [Math.cos(j * 2.4 + 0.6) * 0.62, 0.4 - (j % 2) * 0.45, Math.sin(j * 2.4 + 0.6) * 0.4]);

  // Everything from the brain down. ms: seconds into the mind; es: into the
  // end (null before); us: into the last collapse (null before). Returns
  // the brain, for the singularity
  function mindScene(a, ms, es = null, us = null) {
    if (!sprites) makeSprites();
    const F = absorbing ? absorbing.feed : 1;
    const shrink = us === null ? 0 : ease((us - F * 0.3) / (F * 0.7));
    const B = brainView(shrink);
    const V = cellView();
    const P = worldPlan();
    const narrow = w < 520;
    const hs = Math.min(h * 0.075, w * 0.05, 34);
    const gy = h * 0.95;
    const base = ctx.globalAlpha;
    const fed = es === null ? 0 : clamp((es - 0.8) / Math.max(1, P.last + 0.3));

    const A = armsNow(B, P, hs, gy, ms, es, us, F);
    physical(a, P, A, hs, gy, ms, es);
    const rx = Math.min(w * 0.46, 440);
    drawPlane({ cx: B.cx, planeY: B.cy + B.R * 0.55, rx, ry: Math.max(rx * 0.16, 12) },
      a * ease((ms - 2) / 2) * (1 - shrink));
    const thick = narrow ? 5 : 7;
    A.forEach(arm => drawArm(arm.path, arm.grow, a, thick, arm.k));
    if (es !== null) armsOut = { list: A, alpha: base * a, thick };

    halo(B.cx, B.cy, B.full * (1.5 - shrink), (0.07 + fed * 0.1 + shrink * 0.2) * a * ease((ms - 2) / 3));

    // the points of the cell: some still in it, some on their way up, the
    // rest already the surface of the brain
    motes.forEach(m => {
      const self = m.kind === 'self';
      const v = (ms - m.lift) / (self ? 2.2 : 2.8);
      const b = brainAt(m.bx, m.by, m.bz, B);
      const toColor = self ? C.self : mixRgb(C.abstract, C.mind, b.depth);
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
    drawCore(core.x, core.y, (narrow ? 14 : 20) * (1 - shrink * 0.6), a * ease((ms - 12) / 2));

    // the names: the agent's, last, at the core
    words.forEach((text, j) => {
      const last = j === words.length - 1;
      const seen = ease((ms - wordAt(j)) / 1.5) * (1 - shrink);
      if (seen <= 0.01) return;
      const p = brainAt(...namePos(j, words.length), B);
      ctx.save();
      ctx.globalAlpha *= seen * (0.55 + 0.45 * p.depth);
      token(text, p.x, p.y, last ? C.self : C.symbol, last ? C.selfText : C.symbolText, (narrow ? 9 : 11) * p.persp);
      ctx.restore();
      const t = ms - wordAt(j);
      const u = last ? (t % 3) / 3 : t / 2;
      if (u < 1) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 16 + u * 46, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(last ? C.self : C.symbol, (1 - u) * 0.6 * a * seen);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });

    // her AGENTS.md, coming out of her and into the brain, word by word
    if (ms > AGENTS_AT && ms < AGENTS_AT + AGENTS.length * AGENTS_EVERY + AGENTS_TRIP) {
      const size = narrow ? 9 : 11;
      ctx.font = `500 ${size}px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const cw = ctx.measureText('0').width;
      const maxChars = Math.floor((w - 24) / cw);
      const head = headAt(V);
      const blockW = Math.min(maxChars, AGENTS_WIDTH) * cw;
      const x0 = Math.max(12, Math.min(w - blockW - 12, head.x - blockW / 2));
      const topY = B.cy + B.R * 0.15;
      agentsLines.forEach((line, j) => {
        const p = (ms - AGENTS_AT - j * AGENTS_EVERY) / AGENTS_TRIP;
        if (p <= 0 || p >= 1) return;
        const y = lerp(head.y + 12, topY, Math.min(1, p / 0.6));
        const r = clamp((p - 0.6) / 0.4);
        const al = Math.min(1, p * 6) * (1 - ease(r));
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

  // 8. The mind. The cell goes up point by point; her AGENTS.md comes out of
  // her, line by line, and its words go into what the points are making: a
  // brain on the plane above, full of words, symbols, equations and models.
  // Then she goes up too, into its core. Under it, the physical plane: the
  // many things, and people. The brain sends its arms down to them
  function mind(a, dt, since) {
    mindScene(a, since);
  }

  // 9. The end: the arms take the world, thing by thing, up into the brain,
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

  const DRAW = { territory, compression, word, number, flag, detach, cell, mind, end };
  // these go on from one another, with no cross-fade
  const FLOWS = { cell: 'mind', mind: 'end' };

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
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    clock += dt;
    time += dt * (still() ? 0.15 : 1);
    master += (masterTarget - master) * Math.min(1, dt * 2.2);
    if (canvas.clientWidth !== Math.round(w) || canvas.clientHeight !== Math.round(h)) resize();
    stripH = over ? Math.max(0, over.parentElement.clientHeight - canvas.offsetTop - h) : 0;

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    armsOut = null;
    const mix = Math.min(1, (clock - fadeStart) / FADE);
    const draw = (state, alpha) => {
      ctx.save();
      ctx.globalAlpha = master * alpha;
      inert = state.phase === 'end';
      DRAW[state.phase](1, dt, clock - state.start);
      ctx.restore();
    };
    if (previous && mix < 1) draw(previous, 1 - mix);
    if (current) draw(current, mix);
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
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  }

  return {
    PHASES,

    show(phase, extraWords) {
      init();
      if (!DRAW[phase]) return;
      if (extraWords) words = extraWords;
      if (current && current.phase === phase) return;
      const flows = current && FLOWS[current.phase] === phase;
      previous = flows ? null : current;
      fadeStart = flows ? clock - FADE : clock;
      current = { phase, start: clock };
      if (phase === 'mind') mindStart = clock;
      if (phase === 'end' && mindStart === null) mindStart = clock - 60;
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
      halt();
    },
  };
})();

window.Mapa = Mapa;
