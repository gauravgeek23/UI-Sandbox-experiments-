/**
 * A word that sits under the engine and burns while it fires.
 *
 * Idle it is quiet white type. As heat rises the letters glow from the base up,
 * flames lick off their top edges, embers drift away and the air shimmers.
 * After shutdown the letters stay charred and smoulder, then slowly cool back.
 *
 * Everything is drawn on one 2D canvas layered between the 3D view and the UI.
 */

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  ember: boolean;
}

const FONT_STACK = '-apple-system, "SF Pro Display", "Helvetica Neue", ui-sans-serif, system-ui, Arial, sans-serif';
const MAX_PARTICLES = 520;

function sprite(color: string, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, color);
  grd.addColorStop(0.35, color.replace(/[\d.]+\)$/, '0.55)'));
  grd.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return c;
}

export function createBurningWord(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  const flames = [
    sprite('rgba(255,246,214,1)'), // white-hot
    sprite('rgba(255,190,80,1)'),
    sprite('rgba(255,112,30,1)'),
    sprite('rgba(200,40,12,1)'),
  ];
  const smoke = sprite('rgba(40,32,30,1)');

  let word = 'RISE';
  let W = 1;
  let H = 1;
  let dpr = 1;
  let fontSize = 80;
  // pre-rendered layers (device pixels) and glyph sample points (css px, relative to layer centre)
  let layers: { idle: HTMLCanvasElement; hot: HTMLCanvasElement; glow: HTMLCanvasElement; char: HTMLCanvasElement } | null = null;
  let lw = 0;
  let lh = 0;
  let edgePts: Float32Array = new Float32Array(0);
  let fillPts: Float32Array = new Float32Array(0);
  const particles: Particle[] = [];
  let charAmount = 0;
  let spawnCarry = 0;

  function makeLayer(paint: (g: CanvasRenderingContext2D) => void) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(lw * dpr);
    c.height = Math.ceil(lh * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    g.font = `800 ${fontSize}px ${FONT_STACK}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${fontSize * 0.06}px`;
    paint(g);
    return c;
  }

  function rebuild() {
    fontSize = Math.round(Math.min(W * 0.24, 104));
    const probe = canvas.getContext('2d')!;
    probe.font = `800 ${fontSize}px ${FONT_STACK}`;
    const textW = probe.measureText(word).width + fontSize * 0.06 * word.length;
    const pad = fontSize * 0.5;
    lw = Math.ceil(textW + pad * 2);
    lh = Math.ceil(fontSize * 1.5);
    const cx = lw / 2;
    const cy = lh / 2;
    const top = cy - fontSize * 0.38;
    const bottom = cy + fontSize * 0.38;

    const idle = makeLayer((g) => {
      g.fillStyle = 'rgba(244,244,247,0.94)';
      g.fillText(word, cx, cy);
    });
    const hot = makeLayer((g) => {
      const grd = g.createLinearGradient(0, top, 0, bottom);
      grd.addColorStop(0, '#9e1d06');
      grd.addColorStop(0.35, '#ff5a12');
      grd.addColorStop(0.7, '#ffb347');
      grd.addColorStop(1, '#fff3cf');
      g.fillStyle = grd;
      g.fillText(word, cx, cy);
    });
    const glow = makeLayer((g) => {
      g.filter = `blur(${Math.round(fontSize * 0.16)}px)`;
      g.fillStyle = '#ff6a1a';
      g.fillText(word, cx, cy);
    });
    const char = makeLayer((g) => {
      const grd = g.createLinearGradient(0, top, 0, bottom);
      grd.addColorStop(0, '#120e0d');
      grd.addColorStop(0.75, '#2a1c17');
      grd.addColorStop(1, '#5a2612');
      g.fillStyle = grd;
      g.fillText(word, cx, cy);
      // cracked, ember-lit texture
      g.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 140; i++) {
        g.fillStyle = `rgba(255,${80 + Math.random() * 80},20,${Math.random() * 0.35})`;
        g.fillRect(Math.random() * lw, top + Math.random() * (bottom - top), Math.random() * 6 + 1, 1);
      }
    });
    layers = { idle, hot, glow, char };

    // sample the glyphs: points on top edges feed flames, interior points feed embers
    const a = idle.getContext('2d')!.getImageData(0, 0, idle.width, idle.height).data;
    const iw = idle.width;
    const step = Math.max(2, Math.round(3 * dpr));
    const lift = Math.round(5 * dpr);
    const edges: number[] = [];
    const fills: number[] = [];
    for (let y = lift; y < idle.height; y += step) {
      for (let x = 0; x < iw; x += step) {
        if (a[(y * iw + x) * 4 + 3] < 140) continue;
        const px = x / dpr - cx;
        const py = y / dpr - cy;
        fills.push(px, py);
        if (a[((y - lift) * iw + x) * 4 + 3] < 40) edges.push(px, py);
      }
    }
    edgePts = new Float32Array(edges);
    fillPts = new Float32Array(fills);
  }

  function spawn(heat: number, ember: boolean) {
    const fromEdge = !ember && edgePts.length && Math.random() < 0.8;
    const pts = fromEdge ? edgePts : fillPts;
    if (!pts.length || particles.length >= MAX_PARTICLES) return;
    const i = (Math.floor(Math.random() * (pts.length / 2)) * 2) | 0;
    particles.push({
      x: pts[i] + (Math.random() - 0.5) * 3,
      y: pts[i + 1],
      vx: (Math.random() - 0.5) * (ember ? 30 : 14),
      vy: -(ember ? 40 + Math.random() * 60 : 34 + Math.random() * 46) * (0.7 + 0.5 * heat),
      age: 0,
      life: ember ? 1.4 + Math.random() * 1.6 : 0.45 + Math.random() * 0.55,
      size: ember ? 1.2 + Math.random() * 1.6 : fontSize * (0.07 + Math.random() * 0.09),
      ember,
    });
  }

  return {
    setWord(next: string) {
      const clean = next.trim().slice(0, 12).toUpperCase() || 'RISE';
      if (clean === word && layers) return;
      word = clean;
      particles.length = 0;
      rebuild();
    },
    get word() {
      return word;
    },
    resize(width: number, height: number, pixelRatio: number) {
      W = width;
      H = height;
      dpr = pixelRatio;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      rebuild();
    },
    /** heat 0..1 (ignition × thrust), opacity 0..1, anchor = centre of the word in css px */
    draw(dt: number, t: number, ax: number, ay: number, heat: number, opacity: number) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!layers || opacity < 0.01) {
        particles.length = 0;
        return;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // charring builds while hot and cools slowly afterwards
      charAmount += heat > 0.05 ? (1 - charAmount) * (1 - Math.exp(-1.2 * heat * dt)) : -Math.min(charAmount, 0.12 * dt);
      const flicker = 0.86 + 0.14 * Math.sin(t * 23) * Math.sin(t * 7.3 + 1.3);
      const smoulder = Math.max(0, charAmount - heat) * (0.55 + 0.45 * Math.sin(t * 2.1));
      const x0 = ax - lw / 2;
      const y0 = ay - lh / 2;

      // heat shimmer: draw each layer in thin horizontal slices nudged sideways
      const shimmer = heat * 2.4;
      const slice = 3;
      const blit = (img: HTMLCanvasElement, alpha: number) => {
        if (alpha <= 0.005) return;
        ctx.globalAlpha = alpha * opacity;
        if (shimmer < 0.05) {
          ctx.drawImage(img, x0, y0, lw, lh);
          return;
        }
        for (let sy = 0; sy < lh; sy += slice) {
          const dx = Math.sin(sy * 0.21 + t * 14) * shimmer + Math.sin(sy * 0.07 - t * 9) * shimmer * 0.5;
          ctx.drawImage(img, 0, sy * dpr, img.width, slice * dpr, x0 + dx, y0 + sy, lw, slice);
        }
      };

      ctx.globalCompositeOperation = 'source-over';
      blit(layers.idle, 1 - Math.min(1, Math.max(heat * 1.4, charAmount)));
      blit(layers.char, Math.min(1, charAmount) * (1 - heat * 0.6));
      ctx.globalCompositeOperation = 'lighter';
      blit(layers.glow, heat * 0.9 * flicker + smoulder * 0.35);
      // particles
      const rate = heat * 300 * opacity; // flames per second
      spawnCarry += rate * dt;
      while (spawnCarry >= 1) {
        spawn(heat, false);
        spawnCarry -= 1;
      }
      const emberRate = (heat * 46 + smoulder * 6) * opacity;
      if (Math.random() < emberRate * dt) spawn(heat, true);

      ctx.globalCompositeOperation = 'lighter';
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }
        const k = p.age / p.life;
        p.vy -= (p.ember ? 10 : 60) * dt; // buoyancy
        p.vx += Math.sin(t * 6 + p.y * 0.08) * (p.ember ? 26 : 10) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const px = ax + p.x;
        const py = ay + p.y;
        if (p.ember) {
          ctx.globalAlpha = (1 - k) * opacity;
          ctx.fillStyle = k < 0.5 ? '#ffe2a0' : '#ff7a2a';
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        const img = flames[Math.min(3, Math.floor(k * 4.2))];
        const s = p.size * (1 - k * 0.55);
        ctx.globalAlpha = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * 0.85 * opacity;
        ctx.drawImage(img, px - s, py - s * 2.2, s * 2, s * 2.6); // sits on the letter tops
      }
      // letters go on top so the word stays readable through the fire
      ctx.globalCompositeOperation = 'source-over';
      blit(layers.hot, Math.min(1, heat * 1.3) * flicker + smoulder * 0.45);

      // a little smoke above the flames
      ctx.globalCompositeOperation = 'source-over';
      if (heat > 0.05) {
        ctx.globalAlpha = 0.16 * heat * opacity;
        for (let i = 0; i < 5; i++) {
          const sx = ax + Math.sin(t * 0.7 + i * 1.7) * lw * 0.3;
          const sy = ay - fontSize * (0.9 + ((t * 0.35 + i * 0.2) % 1) * 0.9);
          const ss = fontSize * (0.6 + i * 0.12);
          ctx.drawImage(smoke, sx - ss, sy - ss, ss * 2, ss * 2);
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}
