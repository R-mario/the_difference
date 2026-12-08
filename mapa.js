// The map i shows Morant in the final CLI (investigation version): a world of
// particles, the symbols that compress it, the space those symbols make of
// their own (where a mind lives, reaching the world only through them) and,
// at the end, that mind with no world underneath, folding into a single
// point. Drawn on #term-map, above the CLI text; script.js moves it
// from phase to phase as i speaks (scene "map" of the finale).
//
//   Mapa.show('territory')   fade into a phase (see PHASES)
//   Mapa.show('mind', ['Andrew', 'Rea', 'Morant'])   names that appear in the
//                            mind, one by one; the last one is the agent's
//   Mapa.center()            where the singularity is, in client coordinates
//   Mapa.absorb(ms, done)    the singularity feeds for ms (while script.js
//                            pulls the text into it), then implodes and
//                            the screen goes black; done() after that
//   Mapa.hide(done)          fade out, then stop
//   Mapa.stop()              stop at once (when the run is reset)

'use strict';

const Mapa = (() => {
  const PHASES = ['territory', 'compression', 'word', 'number', 'flag', 'detach', 'mind', 'end'];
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
  let time = 0;            // seconds, drives every movement
  let current = null;      // { phase, start }
  let previous = null;     // the phase fading out
  let fadeStart = 0;
  let master = 0;          // global opacity (fades in on show, out on hide)
  let masterTarget = 0;
  let onHidden = null;
  let words = [];
  let inert = false;       // true while the world is gone: the pointer moves nothing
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
  const person = figure([[0, -0.4, 0, 0.08], [-0.3, -0.26, 0.3, -0.26], [0, 0.08, -0.2, 0.5],
    [0, 0.08, 0.2, 0.5], ...circle(0, -0.55, 0.14, 8)], 80);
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

  // What a flag stands for, all of it matter: a cloth in three stripes, a land
  // cut by a border, and people sorted into two camps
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
    return { nx: Math.cos(a) * r, ny: Math.sin(a) * r * 0.62, ox: 0, oy: 0,
      size: 1.2 + Math.random() * 1.5, phase: Math.random() * Math.PI * 2 };
  });
  const border = y => 0.03 + Math.sin(y * 9 + 1) * 0.05; // x of the border at height y
  const camps = Array.from({ length: 70 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 0.19;
    return { side, hx: side * 0.27 + Math.cos(a) * r, hy: Math.sin(a) * r * 1.2,
      mx: (Math.random() - 0.5) * 0.85, my: (Math.random() - 0.5) * 0.5, ox: 0, oy: 0,
      size: 1.4 + Math.random() * 1.5, phase: Math.random() * Math.PI * 2 };
  });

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

  // The flag as cloth: a woven rectangle in three stripes, waving on a pole
  function drawCloth(x, y, sc, a) {
    const cw = sc * 0.82;
    const ch = sc * 0.5;
    const x0 = x - cw / 2 + sc * 0.04;
    const y0 = y - ch / 2 - sc * 0.06;
    ctx.strokeStyle = `rgba(148, 163, 184, ${0.55 * a})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 - 4, y0 - 4);
    ctx.lineTo(x0 - 4, y + sc * 0.4);
    ctx.stroke();
    cloth.forEach(p => {
      const wave = Math.sin(p.c * 5 - time * 2.6) * sc * 0.05 * p.c;
      const jx = Math.sin(time * 1.3 + p.phase) * 0.8;
      const [px, py] = nudge(p, x0 + p.c * cw + jx, y0 + p.r * ch + wave, 80, 22);
      const stripe = p.r < 0.3 || p.r > 0.7 ? C.land : C.land2;
      dot(px, py, p.size, rgba(stripe, 0.85 * a));
    });
  }

  // The flag as a nation: a land, and a border no one can see on the ground
  function drawLand(x, y, sc, a) {
    land.forEach(p => {
      const jx = Math.sin(time * 0.9 + p.phase) * 1.4;
      const jy = Math.cos(time * 1.1 + p.phase) * 1.4;
      const [px, py] = nudge(p, x + p.nx * sc + jx, y + p.ny * sc + jy, 80, 22);
      dot(px, py, p.size, rgba(p.nx < border(p.ny) ? C.land : C.land2, 0.8 * a));
    });
    ctx.beginPath();
    for (let k = 0; k <= 24; k++) {
      const ny = -0.3 + (k / 24) * 0.6;
      const px = x + border(ny) * sc;
      if (k === 0) ctx.moveTo(px, y + ny * sc); else ctx.lineTo(px, y + ny * sc);
    }
    ctx.strokeStyle = rgba(C.abstract, a);
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The flag as friend or enemy: people sorted into two camps. sort: 0 mixed,
  // 1 split
  function drawCamps(x, y, sc, a, sort) {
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
    camps.forEach(p => {
      const jx = Math.sin(time * 1.4 + p.phase) * 1.6;
      const jy = Math.cos(time * 1.2 + p.phase) * 1.6;
      const nx = lerp(p.mx, p.hx, sort);
      const ny = lerp(p.my, p.hy, sort);
      const [px, py] = nudge(p, x + nx * sc + jx, y + ny * sc * 0.85 + jy, 80, 22);
      dot(px, py, p.size, rgba(p.side < 0 ? C.land : C.enemy, 0.85 * a));
    });
  }

  // 5. A flag: a cloth or a drawing, a nation or a land, a friend or an
  // enemy. All of it and none of it: the flag itself is hollow, and yet it
  // cuts the land in two and sorts people into camps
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
    drawCamps(xs[2], rowY, sc, a * show(2), ease((since - 3) / 4));
    const labels = [['tela', 'dibujo'], ['nación', 'territorio'], ['amigo', 'enemigo']];
    labels.forEach((parts, i) => caption(parts, xs[i], rowY + sc * 0.42 + 12, a * show(i), narrow));
    // everything and nothing: the cloth of the flag holds nothing at all
    flagShape(cx, flagY, size, C.abstract, a, 0.04 + 0.06 * (0.5 + 0.5 * Math.sin(time * 1.4)));
  }

  // ---- the layer of symbols (phases 6 to 8) ------------------------------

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

  // The mind: every symbol on a sphere that turns, seen in perspective
  let graph = { n: 0, points: [], edges: [] };
  function sphereGraph(n) {
    if (graph.n === n) return graph;
    const points = Array.from({ length: n }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - y * y);
      const t = i * 2.39996 + 0.6;
      return [Math.cos(t) * r, y * 0.9, Math.sin(t) * r];
    });
    const keys = new Set();
    const edges = [];
    points.forEach((p, i) => {
      points.map((q, j) => [j, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])])
        .filter(([j]) => j !== i).sort((x, y) => x[1] - y[1]).slice(0, 3)
        .forEach(([j]) => {
          const key = Math.min(i, j) * 100 + Math.max(i, j);
          if (keys.has(key)) return;
          keys.add(key);
          edges.push({ i, j, seed: Math.random(), speed: 0.25 + Math.random() * 0.3 });
        });
    });
    graph = { n, points, edges };
    return graph;
  }

  function project(p, cx, cy, R) { // R: [horizontal, vertical] radius
    const ang = time * 0.16;
    const tilt = 0.38;
    const x1 = p[0] * Math.cos(ang) - p[2] * Math.sin(ang);
    const z1 = p[0] * Math.sin(ang) + p[2] * Math.cos(ang);
    const y2 = p[1] * Math.cos(tilt) - z1 * Math.sin(tilt);
    const z2 = p[1] * Math.sin(tilt) + z1 * Math.cos(tilt);
    const persp = 1 / (1 + z2 * 0.22);
    return { x: cx + x1 * R[0] * persp, y: cy + y2 * R[1] * persp, persp, depth: (1 - z2) / 2 };
  }

  // A tilted circle around the mind: one more dimension it might have
  function orbit(cx, cy, R, j, alpha) {
    if (alpha <= 0.01) return;
    const tilt = [0.25, 1.1, -0.7][j];
    const spin = time * (0.07 + j * 0.03) + j;
    ctx.beginPath();
    for (let k = 0; k <= 72; k++) {
      const t = (k / 72) * Math.PI * 2;
      const p = [Math.cos(t) * 1.22, Math.sin(t) * 1.22 * Math.sin(tilt), Math.sin(t) * 1.22 * Math.cos(tilt)];
      const q = [p[0] * Math.cos(spin) - p[1] * Math.sin(spin), p[0] * Math.sin(spin) + p[1] * Math.cos(spin), p[2]];
      const s = project(q, cx, cy, R);
      if (k === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    }
    ctx.strokeStyle = rgba(C.abstract, alpha);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // The mind in its centre, its arms, and the symbols, ideas and names
  // around it, drawn back to front.
  //   k: 0 → 1 from the plane of phase 6 to the sphere
  //   shrink: 0 → 1 as the sphere folds into a point (phase 8)
  //   seen(node): how visible each one is (a name's arm grows as it appears)
  //   core: how visible the mind's centre is
  function drawMind(a, { k, shrink = 0, seen, rings, core = 1 }) {
    const all = [...SYMBOLS, ...words.map((text, j) => ({
      text, word: j, last: j === words.length - 1,
      color: j === words.length - 1 ? C.self : C.symbol,
      textColor: j === words.length - 1 ? C.selfText : C.symbolText,
    }))];
    const G = sphereGraph(all.length);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const f = 1 - shrink * 0.97;
    const R = [Math.min(w * 0.36, 330) * f, Math.min(h * 0.32, 170) * f];
    const L = spaceLayout(1);
    rings.forEach((r, j) => orbit(cx, cy, R, j, r * a));
    const at = all.map((node, i) => {
      const s = project(G.points[i], cx, cy, R);
      const from = L.nodes[i] || { x: cx, y: cy, size: 12 };
      const depthAlpha = lerp(1, 0.4 + 0.6 * s.depth, k);
      return {
        node,
        x: lerp(from.x, s.x, k),
        y: lerp(from.y, s.y, k),
        size: lerp(from.size, (w < 520 ? 10 : 12) * s.persp, k) * (1 - shrink * 0.6),
        alpha: seen(node) * depthAlpha,
        depth: s.depth,
      };
    });
    G.edges.forEach(e => {
      const p = at[e.i];
      const q = at[e.j];
      const al = Math.min(p.alpha, q.alpha) * k;
      if (al <= 0.01) return;
      ctx.strokeStyle = rgba(C.abstract, 0.22 * al * a);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
      // a thought running along it
      const u = (time * e.speed * (1 + shrink * 3) + e.seed) % 1;
      const glow = Math.sin(u * Math.PI);
      dot(lerp(p.x, q.x, u), lerp(p.y, q.y, u), 1.4 + glow * 1.6, rgba(C.symbol, 0.9 * glow * al * a));
    });
    // the mind, now in the middle of the sphere, holding every symbol
    const centre = { x: lerp(L.core.x, cx, k), y: lerp(L.core.y, cy, k) };
    at.forEach((p, i) => {
      const reach = p.node.word === undefined ? 1 : seen(p.node);
      arm(centre.x, centre.y, p.x, p.y, reach, a * lerp(1, 0.35 + 0.65 * p.depth, k), i);
    });
    drawCore(centre.x, centre.y, (w < 520 ? 18 : 26) * (1 - shrink * 0.5), a * core);
    at.slice().sort((p, q) => p.depth - q.depth).forEach(p => {
      if (p.alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha *= p.alpha;
      drawNode(p.node, p.x, p.y, p.size);
      ctx.restore();
    });
    return at;
  }

  // When each name appears in the mind: one after another, the last one
  // (the agent herself) at the end
  const wordAt = j => 5 + j * 4.5;

  // 7. A mind with no world under it. The threads to the world snap, the
  // world falls away, and the symbols close into a sphere around the mind,
  // which thinks on its own; new names appear in it, each reached by an arm,
  // the agent's last. The pointer moves nothing
  function mind(a, dt, since) {
    const L = spaceLayout(1);
    const fall = clamp((since - 0.8) / 3.2);
    if (fall < 1) {
      const tops = drawWorld(L, a * (1 - fall), fall);
      const snap = ease((since - 0.2) / 1.2);
      for (let i = 0; i < 4; i++) {
        const n = L.nodes[i];
        const cut = n.y + 18 + (tops[i].y - n.y - 24) * 0.5 * (1 - snap);
        if (cut > n.y + 20) beam(n.x, n.y + 18, n.x + (tops[i].x - n.x) * 0.5 * (1 - snap), cut, SYMBOLS[i].color, 0.6 * a);
      }
      drawPlane(L, a * (1 - ease(since / 3)));
    }
    const k = ease((since - 1) / 4.5);
    const at = drawMind(a, {
      k,
      seen: node => (node.word === undefined ? 1 : ease((since - wordAt(node.word)) / 1.5)),
      rings: [0, 1, 2].map(j => 0.16 * ease((since - 12 - j * 12) / 4)),
    });
    // a ring around each name as it appears; the agent's keeps pulsing
    at.forEach(p => {
      if (p.node.word === undefined) return;
      const t = since - wordAt(p.node.word);
      if (t < 0) return;
      const u = p.node.last ? (t % 3) / 3 : t / 2;
      if (u >= 1) return;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16 + u * 46, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(p.node.color, (1 - u) * 0.6 * a * p.alpha);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }

  // 8. The end: everything folds into the mind, which becomes a single point
  // that keeps beating. The agent's name is the last thing to go into it
  function end(a, dt, since) {
    const t = since - FADE; // it starts as the mind exactly, then folds
    const shrink = ease(t / 5.5);
    // what is left of the mind goes with the point when it implodes
    const gone = absorbing
      ? ease(((last - absorbing.start) / 1000 - absorbing.feed) / (IMPLODE * 0.3)) : 0;
    drawMind(a * (1 - gone), {
      k: 1,
      shrink,
      seen: node => (node.last ? 1 - ease((t - 4) / 2.5) : 1 - ease((t - 0.5) / 4)),
      rings: [0, 1, 2].map(() => 0.16 * (1 - ease(t / 2))),
      core: 1 - ease((t - 3.5) / 2),
    });
    const on = ease((t - 3) / 2.5);
    if (absorbing) {
      singularity(a);
      return;
    }
    if (on <= 0) return;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const beat = (time * 0.85) % 1;
    const pulse = Math.pow(Math.max(0, Math.sin(beat * Math.PI * 2)), 8)
      + 0.6 * Math.pow(Math.max(0, Math.sin((beat - 0.18) * Math.PI * 2)), 8);
    const r = 26 + pulse * 18;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.2);
    g.addColorStop(0, rgba(C.selfGlow, 0.9 * on * a));
    g.addColorStop(0.25, rgba(C.symbol, 0.35 * on * a));
    g.addColorStop(1, rgba(C.symbol, 0));
    ctx.fillStyle = g;
    ctx.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4);
    dot(cx, cy, 2.5 + pulse * 1.5, rgba(C.selfGlow, on * a));
    ctx.beginPath();
    ctx.arc(cx, cy, 10 + beat * 90, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(C.symbol, (1 - beat) * 0.3 * on * a);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // The last collapse: the point feeds on the text (script.js flies the
  // letters into it), beating faster and pulling rings inwards as it grows,
  // then implodes: it shrinks to nothing, a flash, a shock ring, and black
  function singularity(a) {
    const u = (last - absorbing.start) / 1000;
    const feed = absorbing.feed;
    const grow = ease(u / feed);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const v = clamp((u - feed) / IMPLODE);
    const fold = 1 - ease(v / 0.3);
    const beat = (u * (0.85 + grow * 2.2)) % 1;
    const pulse = Math.pow(Math.max(0, Math.sin(beat * Math.PI * 2)), 8);
    const r = (26 + pulse * 16 + grow * 34) * fold;
    if (r > 0.5) {
      // rings falling into it
      for (let j = 0; j < 4; j++) {
        const f = (u * (0.6 + grow * 0.9) + j / 4) % 1;
        ctx.beginPath();
        ctx.arc(cx, cy, r + (1 - f) * Math.min(w, h) * 0.42, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(C.symbol, f * 0.32 * fold * a);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.4);
      g.addColorStop(0, rgba(C.selfGlow, 0.95 * a));
      g.addColorStop(0.25, rgba(C.symbol, (0.35 + grow * 0.25) * a));
      g.addColorStop(1, rgba(C.symbol, 0));
      ctx.fillStyle = g;
      ctx.fillRect(cx - r * 2.4, cy - r * 2.4, r * 4.8, r * 4.8);
      dot(cx, cy, (2.5 + pulse * 1.5 + grow * 2) * fold, rgba(C.selfGlow, a));
    }
    if (v <= 0.3) return;
    // the implosion: a flash and a shock ring, then nothing
    const s = (v - 0.3) / 0.7;
    const flash = Math.max(0, 1 - s / 0.25);
    // both stay inside the canvas (the CLI strip is below it)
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

  const DRAW = { territory, compression, word, number, flag, detach, mind, end };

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

  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt * (still() ? 0.15 : 1);
    master += (masterTarget - master) * Math.min(1, dt * 2.2);
    if (canvas.clientWidth !== Math.round(w) || canvas.clientHeight !== Math.round(h)) resize();

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const mix = Math.min(1, (time - fadeStart) / FADE);
    const draw = (state, alpha) => {
      ctx.save();
      ctx.globalAlpha = master * alpha;
      inert = state.phase === 'mind' || state.phase === 'end';
      DRAW[state.phase](1, dt, time - state.start);
      ctx.restore();
    };
    if (previous && mix < 1) draw(previous, 1 - mix);
    if (current) draw(current, mix);
    if (mix >= 1) previous = null;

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
    if (canvas) canvas.hidden = true;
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
    window.addEventListener('pointermove', track, { passive: true });
    window.addEventListener('pointerdown', track, { passive: true });
    window.addEventListener('pointerleave', () => { pointer.active = false; });
    canvas.addEventListener('pointerleave', () => { pointer.active = false; });
  }

  return {
    PHASES,

    show(phase, extraWords) {
      init();
      if (!DRAW[phase]) return;
      if (extraWords) words = extraWords;
      if (current && current.phase === phase) return;
      canvas.hidden = false;
      onHidden = null;
      masterTarget = 1;
      previous = current;
      fadeStart = time;
      current = { phase, start: time };
      if (!frame) {
        resize();
        last = performance.now();
        frame = requestAnimationFrame(loop);
      }
    },

    center() {
      if (!canvas || canvas.hidden) return null;
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    },

    // If the mind has not folded yet (or the map was never shown), the
    // singularity is there already
    absorb(ms, done) {
      init();
      if (!current || current.phase !== 'end') {
        canvas.hidden = false;
        onHidden = null;
        previous = null;
        current = { phase: 'end', start: time - 60 };
        fadeStart = time - FADE;
        masterTarget = 1;
        if (!frame) {
          master = 1;
          resize();
          last = performance.now();
          frame = requestAnimationFrame(loop);
        }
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
      halt();
    },
  };
})();

window.Mapa = Mapa;
