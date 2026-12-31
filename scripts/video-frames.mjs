

import { app, BrowserWindow } from 'electron'
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { join, basename, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'

const source = process.argv[2]
const step = Number(process.argv[3] ?? 3)

if (!source) {
  console.error('Укажи путь к видео')
  process.exit(1)
}

const OUT = join(process.cwd(), 'build', 'frames')
mkdirSync(OUT, { recursive: true })

const page = join(dirname(source), '_aeterna-frames.html')
writeFileSync(
  page,
  `<!doctype html><meta charset="utf-8">
<body style="margin:0;background:#000">
<video id="v" style="max-width:100vw;max-height:100vh" muted playsinline></video>
<script>
  const v = document.getElementById('v');
  v.src = ${JSON.stringify(basename(source))};
  window.__err = null;
  v.addEventListener('error', () => { window.__err = v.error ? v.error.code + ': ' + v.error.message : 'ошибка'; });
</script>
</body>`,
  'utf8'
)

app.whenReady().then(async () => {
  setTimeout(() => {
    console.error('Истекло время')
    app.exit(1)
  }, 150000)

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    webPreferences: { offscreen: true }
  })

  await win.loadURL(pathToFileURL(page).href)

  const info = await win.webContents.executeJavaScript(
    `(async () => {
      const v = document.getElementById('v');
      await new Promise((res) => {
        if (v.readyState >= 1) return res();
        v.onloadedmetadata = res;
        v.onerror = res;
        setTimeout(res, 15000);
      });
      if (window.__err) return { error: window.__err };
      if (!v.duration) return { error: 'нет длительности' };
      return { duration: v.duration, width: v.videoWidth, height: v.videoHeight };
    })()`,
    true
  )

  if (info.error) {
    console.error('видео не прочиталось:', info.error)
    try { unlinkSync(page) } catch {}
    app.exit(1)
    return
  }

  console.log(`длительность ${info.duration.toFixed(1)} с, ${info.width}x${info.height}`)

  const times = []
  for (let t = 0; t < info.duration; t += step) times.push(Number(t.toFixed(2)))

  let i = 0
  for (const t of times) {
    const dataUrl = await win.webContents.executeJavaScript(
      `(async () => {
        const v = document.getElementById('v');
        v.currentTime = ${t};
        await new Promise((res) => { v.onseeked = res; setTimeout(res, 3000); });
        await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
        return v.toDataURL('image/png');
      })()`,
      true
    )
    const file = join(OUT, `frame-${String(i).padStart(2, '0')}-${t.toFixed(1)}s.png`)
    writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'))
    console.log(`кадр ${i} @ ${t.toFixed(1)} с`)
    i++
  }

  try { unlinkSync(page) } catch {}
  console.log(`\nГотово: ${i} кадров в build/frames/`)
  app.exit(0)
})
