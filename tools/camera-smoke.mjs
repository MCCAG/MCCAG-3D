import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkProject } from '../src/storage.ts'

const pw = process.env.MCCAG_PLAYWRIGHT
const { chromium } = await import(pw ? pathToFileURL(pw).href : 'playwright')
const browser = await chromium.launch({
  executablePath: process.env.MCCAG_CHROME || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const base = 'work/camera'
await mkdir(base, { recursive: true })
const page = await browser.newPage({ viewport: { width: 1340, height: 834 }, colorScheme: 'light' })
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 180))
})
const $ = (selector) => page.locator(selector).first()
const act = (key) => $('[data-act="' + key + '"]')
const click = (key) => act(key).click()
const menu = (label) => $('#quickMenu button[aria-label="' + label + '"]').click()
const input = (key) => $('input[type=number][data-field="' + key + '"]')
const set = async (key, n) => {
  await input(key).fill(String(n))
  await input(key).blur()
}
const drag = async (button, dx, dy) => {
  const b = await $('#scene').boundingBox()
  const x = b.x + b.width / 2,
    y = b.y + b.height * 0.42
  await page.mouse.move(x, y)
  await page.mouse.down({ button })
  await page.mouse.move(x + dx, y + dy, { steps: 4 })
  await page.mouse.up({ button })
}
const download = async (key, name) => {
  const wait = page.waitForEvent('download', { timeout: 50000 })
  await click(key)
  const file = await wait
  const path = resolve(base, name)
  await file.saveAs(path)
  return readFile(path)
}
const save = async (name) => {
  await click('files')
  const data = JSON.parse(await download('save', name + '.mccag3d'))
  checkProject(data)
  return data
}
const seek = async (time, selector = '#cameraTime') => {
  await $(selector).evaluate((el, t) => {
    el.value = String(t)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }, time)
}
let phase = '启动'
try {
  await page.goto(process.env.MCCAG_TEST_URL || pathToFileURL(resolve('release/MCCAG-3D.html')).href)
  await page.waitForSelector('body[data-ready=true]', { timeout: 25000 })
  if ((await $('html').getAttribute('data-theme')) === 'night') await click('theme')
  phase = '绘制中键旋转和右键平移'
  await click('mode:paint')
  const before = await save('before')
  const axis = () => $('#cube').innerHTML()
  const originalAxis = await axis()
  await click('tool:pen')
  await drag('middle', 92, -42)
  const after = await save('after')
  const turned = await axis()
  assert.notEqual(originalAxis, turned)
  assert.deepEqual(before.camera, after.camera)
  const rotated = await $('#scene').screenshot()
  assert.deepEqual(before.textures, after.textures)
  assert.deepEqual(before.parts, after.parts)
  await drag('right', 21, 14)
  const panned = await save('pan')
  assert.equal(panned.camera.yaw, after.camera.yaw)
  assert.equal(turned, await axis())
  assert.notDeepEqual(rotated, await $('#scene').screenshot())
  assert.deepEqual(panned.camera, before.camera)
  assert.deepEqual(panned.textures, before.textures)
  assert.ok(await $('#quickMenu').isHidden())
  await click('mode:photo')
  await click('view')
  await click('angle:7')
  await click('frame:1:1')
  await set('c.yaw', 18)
  const photo = await save('photo')
  phase = '只为相机打帧，使用工具、畸变和画幅'
  await click('mode:animate')
  await click('track:camera')
  await page.keyboard.press('k')
  await act('cameraTime:0').waitFor()
  await $('#timecode').click()
  await $('.time-input').fill('1')
  await page.keyboard.press('Enter')
  assert.equal(await $('#timecode').textContent(), '1.00s')
  await drag('left', 110, 28)
  await act('cameraTime:1').waitFor()
  await drag('right', 14, -6)
  await page.mouse.wheel(0, -98)
  await page.waitForTimeout(350)
  await set('c.fov', 50)
  await set('c.lens', 22)
  await set('c.roll', 7)
  await page.selectOption('#videoSpec5 [data-field="video.aspect"]', '16:9')
  await click('ease:linear')
  const moving = await save('moving')
  assert.deepEqual(moving.camera, photo.camera)
  assert.deepEqual(moving.framing, photo.framing)
  const clip = moving.clips[0]
  assert.equal(Object.keys(clip.tracks).length, 0)
  assert.equal(clip.camera.keys.length, 2)
  const [k0, k1] = clip.camera.keys
  assert.deepEqual(k0.camera, { ...photo.camera, frame: '16:9' })
  assert.notEqual(k1.camera.yaw, k0.camera.yaw)
  assert.notEqual(k1.camera.x, k0.camera.x)
  assert.ok(k1.camera.zoom > k0.camera.zoom)
  assert.equal(k1.camera.fov, 50)
  assert.equal(k1.camera.lens, 22)
  assert.equal(k1.camera.roll, 7)
  assert.equal(k1.ease, 'linear')
  phase = '拖动镜头帧改时间和撤销'
  const marker = await act('cameraTime:1').boundingBox()
  const rail = await $('#cameraTime').boundingBox()
  const x = marker.x + marker.width / 2,
    y = marker.y + marker.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + rail.width * 0.12, y, { steps: 4 })
  await page.mouse.up()
  const retimed = await save('retimed')
  const moved = retimed.clips[0].camera.keys[1]
  assert.ok(moved.time > 1.2 && moved.time < 1.3)
  assert.deepEqual(moved.camera, k1.camera)
  await click('undo')
  await act('cameraTime:1').waitFor()
  phase = '镜头帧菜单和独立剪贴板'
  await act('cameraTime:0').click({ button: 'right' })
  await menu('复制镜头帧')
  await seek(2)
  await $('#scene').click({ button: 'right' })
  await menu('粘贴镜头帧')
  await act('cameraTime:2').waitFor()
  await page.keyboard.press('Delete')
  await act('cameraTime:2').waitFor({ state: 'detached' })
  await click('undo')
  await act('cameraTime:2').waitFor()
  await page.keyboard.press('ArrowLeft')
  assert.equal(await $('#timecode').textContent(), '1.00s')
  await seek(0.5)
  assert.equal(Number(await input('c.lens').inputValue()), 11)
  await click('play')
  await page.waitForTimeout(280)
  await click('play')
  assert.notEqual(await $('#timecode').textContent(), '0.50s')
  await click('cameraTime:1')
  phase = '16:9 纯运镜 GIF 与实际运动'
  await click('export')
  await click('moreFormat')
  assert.equal(await $('#exportFormat').inputValue(), 'gif')
  await page.selectOption('#exportSize', '256')
  await page.selectOption('#fps', '8')
  const gif = await download('download', 'only-camera.gif')
  assert.equal(gif.subarray(0, 3).toString(), 'GIF')
  assert.equal(gif.readUInt16LE(6), 256)
  assert.equal(gif.readUInt16LE(8), 144)
  const stats = await page.evaluate(async (base64) => {
    const decoder = new ImageDecoder({
      type: 'image/gif',
      data: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
    })
    await decoder.tracks.ready
    const count = decoder.tracks.selectedTrack.frameCount
    const canvas = new OffscreenCanvas(256, 144),
      ctx = canvas.getContext('2d', { willReadFrequently: true })
    async function frame(index) {
      const result = await decoder.decode({ frameIndex: index })
      ctx.drawImage(result.image, 0, 0)
      result.image.close()
      return ctx.getImageData(0, 0, 256, 144).data
    }
    const first = await frame(0),
      mid = await frame(Math.floor(count / 2))
    let changed = 0
    for (let i = 0; i < first.length; i += 4)
      if (
        Math.abs(first[i] - mid[i]) +
          Math.abs(first[i + 1] - mid[i + 1]) +
          Math.abs(first[i + 2] - mid[i + 2]) >
        40
      )
        changed++
    decoder.close()
    return { count, changed }
  }, gif.toString('base64'))
  assert.equal(stats.count, 16)
  assert.ok(stats.changed > 800, JSON.stringify(stats))
  phase = '切换工作区、同一工程内的片段和摄影机位'
  await click('mode:photo')
  assert.equal(await act('unfreeze').count(), 0)
  assert.equal(Number(await input('c.yaw').inputValue()), 18)
  await click('export')
  assert.ok(await $('#renderSave4').isVisible())
  await page.keyboard.press('Escape')
  await click('compose:half')
  await set('c.yaw', -63)
  await click('mode:animate')
  assert.equal(Number(await input('c.yaw').inputValue()), k1.camera.yaw)
  await click('addClip')
  assert.equal(await page.locator('.camera-marker').count(), 0)
  await click('motion:spin')
  assert.equal(await page.locator('.camera-marker').count(), 5)
  await page.selectOption('[data-field=clip]', '0')
  await click('track:parts')
  await drag('left', -80, 35)
  await act('returnCamera').waitFor()
  await click('returnCamera')
  await click('wave')
  const wave = await save('wave')
  assert.equal(wave.clips[0].camera.keys.length, 3)
  assert.equal(wave.clips[0].duration, 2)
  assert.equal(wave.clips[0].tracks.ra.at(-1).time, 2)
  assert.equal(wave.clips[0].output.format, 'gif')
  assert.equal(wave.output, undefined)
  assert.deepEqual(wave.clips[0].camera.keys[1], k1)
  assert.deepEqual(wave.clips[0].camera.keys[2].camera, k0.camera)
  assert.deepEqual(wave.clips[0].camera.keys[2].framing, k0.framing)
  await click('cameraTime:1')
  await click('freezeOptions')
  await click('freeze')
  await act('unfreeze').waitFor()
  assert.equal(Number(await input('c.yaw').inputValue()), k1.camera.yaw)
  await click('unfreeze')
  assert.equal(Number(await input('c.yaw').inputValue()), -63)
  await click('mode:animate')
  await click('cameraTime:1')
  await click('freezeOptions')
  await click('poseOnly')
  await act('unfreeze').waitFor()
  assert.equal(Number(await input('c.yaw').inputValue()), -63)
  await click('unfreeze')
  await click('mode:animate')
  const saved = await save('combined')
  assert.equal(saved.workspace.track, 'camera')
  assert.equal(saved.workspace.time, 1)
  assert.equal(saved.workspace.mode, 'animate')
  phase = '重新打开 .mccag3d 恢复镜头、时间和轨道'
  await click('mode:photo')
  await click('files')
  await click('open')
  await $('#input').setInputFiles(resolve(base, 'combined.mccag3d'))
  await $('#timecode').waitFor()
  assert.equal(await $('#timecode').textContent(), '1.00s')
  assert.equal(Number(await input('c.lens').inputValue()), 22)
  assert.equal(await page.locator('.camera-marker').count(), 3)
  assert.equal(await page.locator('[data-owner=ra] .marker').count(), 5)
  await page.setViewportSize({ width: 1024, height: 650 })
  await click('theme')
  await $('#toast').waitFor({ state: 'hidden' })
  await page.screenshot({ path: base + '/compact.png' })
  assert.ok((await $('#viewport').boundingBox()).height > 312)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1024)
  assert.deepEqual(errors, [])
  console.log('通过 · 中键旋转无笔触、镜头打帧和插值、相机独立、纯运镜 GIF、双轨同播、保存恢复')
} catch (error) {
  console.error(
    phase,
    errors.slice(0, 2),
    await $('#toast')
      .textContent()
      .catch(() => ''),
  )
  await page.screenshot({ path: base + '/failure.png' }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
