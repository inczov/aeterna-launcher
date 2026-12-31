

const { app, BrowserWindow } = require('electron')
const { writeFileSync, mkdirSync, readFileSync } = require('node:fs')
const { join } = require('node:path')

const ROOT = join(__dirname, '..')
const SOURCE = process.argv[2] ?? 'D:\\IMG_20261018_224152_740.jpg'
const THRESHOLD = 128
const EPSILON = 1.1

app.whenReady().then(async () => {
  setTimeout(() => {
    console.error('Истекло время')
    app.exit(1)
  }, 90000)

  const dataUrl = `data:image/jpeg;base64,${readFileSync(SOURCE).toString('base64')}`

  const win = new BrowserWindow({
    width: 800,
    height: 800,
    show: false,
    webPreferences: { offscreen: true }
  })
  await win.loadURL('about:blank')
  console.log('страница готова')

  const script = `(async () => {
    const img = new Image();
    img.src = ${JSON.stringify(dataUrl)};
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      const lum = 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2];
      mask[i] = lum > ${THRESHOLD} ? 1 : 0;
    }
    const label = new Int32Array(w * h).fill(-1);
    const comps = [];
    const stack = new Int32Array(w * h);
    for (let start = 0; start < w * h; start++) {
      if (!mask[start] || label[start] !== -1) continue;
      const id = comps.length;
      let sp = 0;
      stack[sp++] = start;
      label[start] = id;
      let count = 0, minX = w, minY = h, maxX = 0, maxY = 0;
      while (sp > 0) {
        const p = stack[--sp];
        const x = p % w, y = (p / w) | 0;
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        const push = (q) => { if (mask[q] && label[q] === -1) { label[q] = id; stack[sp++] = q; } };
        if (x > 0) push(p - 1);
        if (x < w - 1) push(p + 1);
        if (y > 0) push(p - w);
        if (y < h - 1) push(p + w);
      }
      comps.push({ id, count, minX, minY, maxX, maxY });
    }
    comps.sort((a, b) => b.count - a.count);

    const target = comps[0].id;
    const isWhite = (x, y) => x >= 0 && y >= 0 && x < w && y < h && label[y * w + x] === target;
    const NEIGHBORS = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
    const trace = (targetId) => {
      const inside = (x, y) =>
        x >= 0 && y >= 0 && x < w && y < h && label[y * w + x] === targetId;
      let sx = -1, sy = -1;
      outer: for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) { if (inside(x, y)) { sx = x; sy = y; break outer; } }
      }
      if (sx < 0) return [];
      const contour = [];
      let cx = sx, cy = sy, dir = 0;
      for (let guard = 0; guard < 2000000; guard++) {
        contour.push([cx, cy]);
        let moved = false;
        for (let k = 0; k < 8; k++) {
          const idx = (dir + k) % 8;
          const nx = cx + NEIGHBORS[idx][0], ny = cy + NEIGHBORS[idx][1];
          if (inside(nx, ny)) {
            cx = nx; cy = ny; dir = (idx + 5) % 8; moved = true; break;
          }
        }
        if (!moved) break;
        if (cx === sx && cy === sy && contour.length > 8) break;
      }
      return contour;
    };
    const simplify = (pts, eps) => {
      if (pts.length < 3) return pts;
      const keep = new Uint8Array(pts.length);
      keep[0] = 1; keep[pts.length - 1] = 1;
      const st = [[0, pts.length - 1]];
      while (st.length) {
        const [a, b] = st.pop();
        let maxDist = 0, index = -1;
        const [ax, ay] = pts[a], [bx, by] = pts[b];
        const dx = bx - ax, dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        for (let i = a + 1; i < b; i++) {
          const [px, py] = pts[i];
          const dist = Math.abs(dy * px - dx * py + bx * ay - by * ax) / len;
          if (dist > maxDist) { maxDist = dist; index = i; }
        }
        if (maxDist > eps && index !== -1) {
          keep[index] = 1;
          st.push([a, index], [index, b]);
        }
      }
      const out = [];
      for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]);
      return out;
    };
    const parts = [];
    for (const comp of comps) {
      if (comp.count < 200) continue;
      const c = trace(comp.id);
      if (c.length < 8) continue;
      const s = simplify(c, ${EPSILON});
      parts.push({ id: comp.id, count: comp.count, points: s, box: [comp.minX, comp.minY, comp.maxX, comp.maxY] });
    }
    const g2 = c.getContext('2d');
    g2.fillStyle = 'rgba(0,0,0,0.55)';
    g2.fillRect(0, 0, w, h);
    g2.fillStyle = '#b79bff';
    for (const part of parts) {
      g2.beginPath();
      part.points.forEach(([x, y], i) => (i === 0 ? g2.moveTo(x, y) : g2.lineTo(x, y)));
      g2.closePath();
      g2.fill();
    }

    return {
      w, h,
      comps: comps.slice(0, 5),
      compCount: comps.length,
      parts,
      preview: c.toDataURL('image/png')
    };
  })()`

  const res = await win.webContents.executeJavaScript(script, true)

  console.log(`Источник: ${res.w}x${res.h}`)
  console.log(`Белых областей: ${res.compCount}`)
  for (const c of res.comps) {
    console.log(`  #${c.id}: ${c.count} px, рамка ${c.minX}..${c.maxX} / ${c.minY}..${c.maxY}`)
  }
  console.log(`Частей знака: ${res.parts.length}`)

  const paths = res.parts.map((part) =>
    part.points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z'
  )
  for (const part of res.parts) {
    console.log(`  часть #${part.id}: ${part.count} px, ${part.points.length} точек`)
  }

  mkdirSync(join(ROOT, 'build'), { recursive: true })
  writeFileSync(
    join(ROOT, 'build', 'traced.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${res.w} ${res.h}" width="${res.w}" height="${res.h}">\n  <path d="${paths.join(' ')}" fill="#ffffff" fill-rule="evenodd"/>\n</svg>\n`,
    'utf8'
  )
  writeFileSync(
    join(ROOT, 'build', 'trace-check.png'),
    Buffer.from(res.preview.split(',')[1], 'base64')
  )

  console.log('\nГотово: build/traced.svg, build/trace-check.png')
  app.exit(0)
})
