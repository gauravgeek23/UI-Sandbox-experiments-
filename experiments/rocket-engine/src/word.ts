/**
 * A word that sits under the engine. It stays plain white type; while the engine fires,
 * the exhaust disturbs the air in front of it: a constant heat haze plus pressure waves
 * that roll down through the letters, and a faint wash of the plume's blue-violet light.
 *
 * Drawn on one 2D canvas layered between the 3D view and the UI.
 */

const FONT_STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, system-ui, Arial, sans-serif';
const WEIGHT = 600;
const TRACK = 0.14; // open tracking for a short display word (em)

export function createExhaustWord(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;

  let word = 'RISE';
  let W = 1;
  let H = 1;
  let dpr = 1;
  let fontSize = 80;
  let lw = 0;
  let lh = 0;
  let layers: { text: HTMLCanvasElement; tint: HTMLCanvasElement } | null = null;

  function makeLayer(fill: string, blur = 0) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(lw * dpr);
    c.height = Math.ceil(lh * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    g.font = `${WEIGHT} ${fontSize}px ${FONT_STACK}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${fontSize * TRACK}px`;
    if (blur) g.filter = `blur(${blur}px)`;
    g.fillStyle = fill;
    g.fillText(word, lw / 2 + (fontSize * TRACK) / 2, lh / 2); // letterSpacing also pads the last letter
    return c;
  }

  function rebuild() {
    fontSize = Math.round(Math.min(W * 0.13, 58));
    ctx.font = `${WEIGHT} ${fontSize}px ${FONT_STACK}`;
    const textW = ctx.measureText(word).width + fontSize * TRACK * word.length;
    lw = Math.ceil(textW + fontSize * 0.6);
    lh = Math.ceil(fontSize * 1.4);
    layers = {
      text: makeLayer('rgba(255,255,255,0.96)'),
      tint: makeLayer('rgba(160,175,255,1)', Math.round(fontSize * 0.14)),
    };
  }

  // the web font arrives after first paint: redraw the word in it once it lands
  document.fonts?.load(`${WEIGHT} 58px Inter`).then(() => layers && rebuild(), () => {});

  return {
    setWord(next: string) {
      const clean = next.trim().slice(0, 12).toUpperCase() || 'RISE';
      if (clean === word && layers) return;
      word = clean;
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
    /** flow 0..1 (ignition × thrust), opacity 0..1, anchor = centre of the word in css px */
    draw(t: number, ax: number, ay: number, flow: number, opacity: number) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!layers || opacity < 0.01) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const x0 = ax - lw / 2;
      const y0 = ay - lh / 2;
      // pressure waves: bands that travel down the word, one every ~0.55 s
      const period = 0.55;
      const travel = lh * 1.6;
      const waveAt = (sy: number) => {
        let bump = 0;
        for (let k = 0; k < 2; k++) {
          const phase = ((t / period + k * 0.5) % 1) * travel - lh * 0.3;
          const d = (sy - phase) / (fontSize * 0.16);
          bump += Math.exp(-d * d);
        }
        return bump;
      };

      const draw = (img: HTMLCanvasElement, alpha: number, op: GlobalCompositeOperation) => {
        ctx.globalCompositeOperation = op;
        ctx.globalAlpha = alpha * opacity;
        if (flow < 0.02) {
          ctx.drawImage(img, x0, y0, lw, lh);
          return;
        }
        const slice = 2;
        for (let sy = 0; sy < lh; sy += slice) {
          // heat haze: fine ripples flowing downward with the exhaust
          const haze = Math.sin(sy * 0.32 - t * 22) * 1.6 + Math.sin(sy * 0.11 - t * 9) * 1.1;
          // a passing wave pushes the row sideways and stretches it a little
          const bump = waveAt(sy);
          const stretch = 1 + bump * 0.035 * flow;
          const dx = (haze * flow + bump * Math.sin(t * 30 + sy * 0.05) * 2.2 * flow) - (lw * (stretch - 1)) / 2;
          ctx.drawImage(img, 0, sy * dpr, img.width, slice * dpr, x0 + dx, y0 + sy, lw * stretch, slice);
        }
      };

      draw(layers.text, 1, 'source-over');
      // the plume's light washes over the letters while it fires
      if (flow > 0.02) draw(layers.tint, 0.38 * flow, 'lighter');
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    },
  };
}
