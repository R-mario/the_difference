// The map i shows Morant in the final CLI (investigation version): a world of
// particles, the symbols that compress it and, at the end, symbols with no
// world underneath. Drawn on #term-map, above the CLI text; script.js moves
// it from phase to phase as i speaks (scene "map" of the finale).
//
//   Mapa.show('territory')   fade into a phase (see PHASES)
//   Mapa.show('mind', ['Andrew', 'Rea'])   words that float in the last phase
//   Mapa.hide(done)          fade out, then stop
//   Mapa.stop()              stop at once (when the run is reset)

'use strict';

const Mapa = (() => {
  const PHASES = ['territory', 'compression', 'word', 'number', 'flag', 'detach', 'mind'];
  const FADE = 1.4; // seconds of the cross-fade between phases

  const C = {
    land: [34, 211, 238],     // the physical world: cyan
    land2: [52, 211, 153],    // ...and green
    symbol: [251, 191, 36],   // symbols: amber
    symbolText: '#fde68a',
    abstract: [167, 139, 250], // the abstract layer: violet
    abstractText: '#ddd6fe',
    lost: [100, 116, 139],    // what compression throws away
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
  function figure(segments, count) {
    const total = segments.reduce((a, s) => a + Math.hypot(s[2] - s[0], s[3] - s[1]), 0);
    const points = [];
    for (let i = 0; i < count; i++) {
      let d = Math.random() * total;
      const s = segments.find(seg => (d -= Math.hypot(seg[2] - seg[0], seg[3] - seg[1])) <= 0)
        || segments[segments.length - 1];
      const t = Math.random();
      points.push({
        nx: s[0] + (s[2] - s[0]) * t + (Math.random() - 0.5) * 0.06,
        ny: s[1] + (s[3] - s[1]) * t + (Math.random() - 0.5) * 0.06,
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
  // "one" is any one thing: a chair, a person, a life
  const chair = figure([[-0.28, -0.6, -0.28, 0], [-0.28, 0, 0.3, 0], [-0.28, 0, -0.28, 0.45],
    [0.3, 0, 0.3, 0.45], [-0.28, -0.6, -0.18, -0.62]], 80);
  const person = figure([[0, -0.4, 0, 0.08], [-0.3, -0.26, 0.3, -0.26], [0, 0.08, -0.2, 0.5],
    [0, 0.08, 0.2, 0.5], ...circle(0, -0.55, 0.14, 8)], 80);
  const heart = figure(Array.from({ length: 24 }, (_, i) => {
    const at = t => [Math.pow(Math.sin(t), 3) * 0.4,
      -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.026];
    const t0 = (i / 24) * Math.PI * 2;
    const t1 = ((i + 1) / 24) * Math.PI * 2;
    return [...at(t0), ...at(t1)];
  }), 80);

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

  // Matter that the flag puts in order
  const crowd = Array.from({ length: 150 }, () => ({
    x: Math.random(), y: Math.random(),
    vx: 0.04 + Math.random() * 0.05,
    size: 1.5 + Math.random() * 1.6,
    phase: Math.random() * Math.PI * 2,
  }));

  // ---- drawing helpers ----------------------------------------------------

  // Push a particle away from the pointer; returns its offset position
  function nudge(p, x, y, radius, force) {
    if (pointer.active) {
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

  function flagShape(x, y, size, color, alpha) {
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
    ctx.fillStyle = rgba(color, 0.12 * alpha);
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
    const things = [[chair, cx - spread], [person, cx], [heart, cx + spread]];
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

  // 5. A flag: cloth, a drawing, a nation, a friend or an enemy. It is not
  // matter, and yet it puts matter in order
  function flag(a, dt) {
    const cx = w * 0.5;
    const topY = h * 0.2;
    const boxW = Math.min(w * 0.8, 520);
    const boxX = cx - boxW / 2;
    const boxY = h * 0.48;
    const boxH = Math.min(h * 0.36, 130);
    for (let k = 0; k < 3; k++) {
      const t = (time * 0.55 + k / 3) % 1;
      const y = topY + 30 + t * (boxY + boxH - topY - 10);
      ctx.beginPath();
      ctx.ellipse(cx, y, 20 + t * boxW * 0.45, 8 + t * 12, 0, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.strokeStyle = rgba(C.abstract, (1 - t) * 0.45 * a);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const lanes = [0.2, 0.5, 0.8];
    crowd.forEach((p, i) => {
      p.x += p.vx * dt;
      if (p.x > 1) p.x = 0;
      p.y += (lanes[i % 3] - p.y) * 1.8 * dt + Math.sin(time * 3 + p.phase) * 0.004;
      let px = boxX + p.x * boxW;
      let py = boxY + p.y * boxH;
      if (pointer.active) {
        const dx = px - pointer.x;
        const dy = py - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < 80 && d > 0.1) py += (dy / d) * (1 - d / 80) * 16;
      }
      dot(px, py, p.size, rgba(i % 2 ? C.land2 : C.land, 0.85 * a));
    });
    flagShape(cx, topY, Math.min(48, h * 0.1), C.abstract, a);
  }

  // The symbols of the earlier phases, floating in a layer of their own
  function constellation(a, lift, extra) {
    const cx = w * 0.5;
    const cy = h * (0.45 - lift * 0.08);
    const rx = Math.min(w * 0.34, 260);
    const ry = Math.max(20, Math.min(h * 0.26, 120, cy - 30));
    const nodes = [
      { text: 'ÁRBOL', color: C.symbol, textColor: C.symbolText },
      { text: '1', color: C.abstract, textColor: C.abstractText },
      { flag: true },
      { text: 'f(t)', color: C.abstract, textColor: C.abstractText },
      { text: 'LEY', color: C.abstract, textColor: C.abstractText },
      ...extra.map(text => ({ text, color: C.symbol, textColor: C.symbolText, fresh: true })),
    ];
    const n = nodes.length;
    nodes.forEach((node, i) => {
      const ang = (i / n) * Math.PI * 2 + time * 0.06;
      node.x = cx + Math.cos(ang) * rx + Math.sin(time * 0.5 + i) * 8;
      node.y = cy + Math.sin(ang) * ry + Math.cos(time * 0.4 + i * 2) * 6;
    });
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
        const link = Math.max(0, 1 - d / (rx * 1.6)) * (0.25 + lift * 0.35);
        if (link <= 0.01) continue;
        ctx.strokeStyle = rgba(C.abstract, link * a);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(nodes[i].x, nodes[i].y);
        ctx.lineTo(nodes[j].x, nodes[j].y);
        ctx.stroke();
      }
    }
    return nodes;
  }

  // fresh: opacity of the words that only appear in the last phase
  function drawNodes(nodes, fresh = 1) {
    nodes.forEach(node => {
      ctx.save();
      if (node.fresh) ctx.globalAlpha *= fresh;
      if (node.flag) flagShape(node.x, node.y, 22, C.abstract, 1);
      else token(node.text, node.x, node.y, node.color, node.textColor, 12);
      ctx.restore();
    });
  }

  // 6. The symbols build a space of their own, above what they describe; the
  // threads to the world below grow thin
  function detach(a, dt, since) {
    const k = Math.min(1, since / 10); // 0 → 1 over ten seconds
    const groundY = h * 0.88;
    const scale = Math.min(w * 0.2, h * 0.25, 120);
    drawTree(w * 0.5, groundY, scale, a * (0.55 - k * 0.3), 0.6);
    const nodes = constellation(a, k, []);
    nodes.forEach(node => {
      const len = (groundY - scale * 0.5 - node.y) * (1 - k * 0.8);
      if (len > 4) beam(node.x, node.y + 18, node.x + (w * 0.5 - node.x) * 0.3 * (1 - k), node.y + 18 + len,
        node.color || C.abstract, 0.5 * a * (1 - k * 0.6));
    });
    drawNodes(nodes);
  }

  // 7. A mind with no world under it: the symbols are all there is. The word
  // still rebuilds its tree, pointing at nothing, and the pointer moves
  // nothing at all
  function mind(a, dt, since) {
    const k = Math.min(1, since / 6);
    const nodes = constellation(a, 1, words);
    const tree0 = nodes[0];
    const scale = Math.min(w * 0.2, h * 0.28, 130);
    const target = Math.min(h * 0.84, tree0.y + scale * 1.4);
    beam(tree0.x, tree0.y + 18, tree0.x, target, C.symbol, 0.5 * a);
    rebuilt(tree0.x, target + scale * 0.2, scale, a * (0.5 + 0.3 * Math.sin(time * 0.8)));
    drawNodes(nodes, k);
    // where the world was: nothing
    const g = ctx.createLinearGradient(0, h * 0.78, 0, h);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, `rgba(0, 0, 0, ${0.6 * k})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
  }

  const DRAW = { territory, compression, word, number, flag, detach, mind };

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
      DRAW[state.phase](1, dt, time - state.start);
      ctx.restore();
    };
    if (previous && mix < 1) draw(previous, 1 - mix);
    if (current) draw(current, mix);
    if (mix >= 1) previous = null;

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
      masterTarget = 0;
      words = [];
      halt();
    },
  };
})();
