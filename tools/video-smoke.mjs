import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const pw = process.env.MCCAG_PLAYWRIGHT
const { chromium } = await import(pw ? pathToFileURL(pw).href : 'playwright')
const browser = await chromium.launch({
  executablePath: process.env.MCCAG_CHROME || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const path = 'work/video'
await mkdir(path, { recursive: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 920 } })
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-160))
})
const click = (key) =>
  page
    .locator('[data-act="' + key + '"]')
    .first()
    .click()
const spec = (where, key, value) =>
  page.locator(where + ' select[data-field="video.' + key + '"]').selectOption(String(value))
async function inspect(payload, format) {
  return page.evaluate(
    async ({ payload, format }) => {
      const v = document.createElement('video')
      v.muted = true
      const url = URL.createObjectURL(
        new Blob([Uint8Array.from(atob(payload), (ch) => ch.charCodeAt(0))], {
          type: 'video/' + format,
        }),
      )
      const fail = () => new Error(v.error?.message || '视频解码失败')
      try {
        await new Promise((yes, no) => {
          v.onloadeddata = yes
          v.onerror = () => no(fail())
          v.src = url
          v.load()
        })
        const d = v.duration
        const c = document.createElement('canvas')
        c.width = 128
        c.height = 100
        const g = c.getContext('2d', { willReadFrequently: true })
        const pixels = () => {
          g.drawImage(v, 0, 0, 128, 100)
          return g.getImageData(0, 0, 128, 100).data
        }
        await new Promise((yes, no) => {
          v.onseeked = yes
          v.onerror = () => no(fail())
          v.currentTime = 0.02
        })
        const start = pixels()
        await new Promise((yes, no) => {
          v.onseeked = yes
          v.onerror = () => no(fail())
          v.currentTime = d * 0.56
        })
        const mid = pixels()
        if (start[3] !== 255 || mid[3] !== 255) throw Error('无法读取视频画面')
        return {
          width: v.videoWidth,
          height: v.videoHeight,
          duration: d,
          changed: mid.filter((x, i) => Math.abs(start[i] - x) > 20).length,
        }
      } finally {
        v.removeAttribute('src')
        v.load()
        URL.revokeObjectURL(url)
      }
    },
    { payload: payload.toString('base64'), format },
  )
}
async function render(format, width, height, fps, duration, label) {
  await click('export')
  await spec('#modal', 'format', format)
  await page.waitForFunction(
    () =>
      !document.getElementById('videoGo5').disabled ||
      document.getElementById('videoStatus5').textContent.includes('不支持'),
  )
  assert.ok(await page.locator('#videoGo5').isEnabled(), await page.locator('#videoStatus5').innerText())
  if (label === 'demo') await page.locator('#modal').screenshot({ path: path + '/dialog.png' })
  const download = page.waitForEvent('download', { timeout: 180000 })
  await click('videoGo')
  await page.waitForFunction(
    () => !document.getElementById('modal').open || !document.getElementById('videoGo5').disabled,
    undefined,
    { timeout: 180000 },
  )
  if (await page.locator('#modal[open]').count())
    throw Error(await page.locator('#videoStatus5').innerText())
  const file = await download
  assert.equal(file.suggestedFilename().split('.').at(-1), format)
  const output = resolve(path, label + '.' + format)
  await file.saveAs(output)
  const stats = await inspect(await readFile(output), format)
  assert.equal(stats.width, width)
  assert.equal(stats.height, height)
  assert.ok(Math.abs(stats.duration - duration) <= 1 / fps + 0.01, JSON.stringify(stats))
  assert.ok(stats.changed > 90, JSON.stringify(stats))
  console.log(format, stats)
}
try {
  await page.goto(process.env.MCCAG_TEST_URL || pathToFileURL(resolve('release/MCCAG-3D.html')).href)
  await page.waitForSelector('body[data-ready=true]')
  if ((await page.locator('html').getAttribute('data-theme')) === 'night') await click('theme')
  await click('mode:animate')
  await click('track:camera')
  await click('motion:orbit')
  await spec('#videoSpec5', 'aspect', '16:9')
  await spec('#videoSpec5', 'fps', 24)
  await page.screenshot({ path: path + '/timeline.png' })
  await page.setViewportSize({ width: 1024, height: 660 })
  await page.screenshot({ path: path + '/compact.png' })
  await page.setViewportSize({ width: 1440, height: 920 })
  const seconds = Number(
    await page.locator('[data-field="duration"][type="number"]').first().inputValue(),
  )
  await render('mp4', 1920, 1080, 24, seconds, 'demo')
  await spec('#videoSpec5', 'aspect', '9:16')
  await spec('#videoSpec5', 'resolution', 720)
  await spec('#videoSpec5', 'fps', 12)
  await render('webm', 720, 1280, 12, seconds, 'vertical')
  await spec('#videoSpec5', 'aspect', '16:9')
  await spec('#videoSpec5', 'resolution', 2160)
  await click('export')
  await page.locator('#videoGo5').click()
  await page.locator('#movieCancel5').click()
  await page.waitForFunction(() =>
    document.querySelector('#videoStatus5').textContent.includes('已取消'),
  )
  await click('close')
  if (process.argv.includes('--4k')) await render('mp4', 3840, 2160, 12, seconds, 'uhd')
  assert.deepEqual(errors, [])
} catch (e) {
  await page.screenshot({ path: path + '/failure.png' })
  console.log(await page.locator('#videoStatus5').allTextContents(), errors)
  throw e
} finally {
  await browser.close()
}
