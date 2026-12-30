import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkProject } from '../src/storage.ts'
const base = 'work/verification'
await mkdir(base, { recursive: true })
const pw = process.env.MCCAG_PLAYWRIGHT
const { chromium } = await import(pw ? pathToFileURL(pw).href : 'playwright')
const browser = await chromium.launch({
  executablePath: process.env.MCCAG_CHROME || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const errors = []
const page = await browser.newPage({
  viewport: { width: 1440, height: 878 },
  acceptDownloads: true,
  colorScheme: 'light',
})
page.on('pageerror', (err) => {
  errors.push(err.message)
  console.error(err.message)
})
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 180))
})
const endpoint = process.env.MCCAG_TEST_URL || pathToFileURL(resolve('release/MCCAG-3D.html')).href
page.on('request', (r) => {
  const url = new URL(r.url())
  if (url.protocol.startsWith('http') && url.origin !== new URL(endpoint).origin)
    errors.push('意外外部请求 ' + url.host)
})
page.setDefaultTimeout(20000)
const act = (k) => page.locator(`[data-act="${k}"]`).first()
const click = async (k) => {
  await act(k).click()
}
const field = (k) => page.locator(`[data-field="${k}"]`).last()
const setNum = async (name, n) => {
  const el = page.locator(`input[type=number][data-field="${name}"]`)
  await el.fill(String(n))
  await el.blur()
}
const wait = (ms) => page.waitForTimeout(ms)
const shot = async (name) => {
  await wait(200)
  await page.screenshot({ path: base + '/' + name + '.png' })
}
const buttonVisible = async (key) => act(key).waitFor({ state: 'visible' })
async function download(key, name) {
  const evt = page.waitForEvent('download', { timeout: 50000 })
  if (key === '#renderSave4') await page.click(key)
  else await click(key)
  const d = await evt
  const path = resolve(base, name)
  await d.saveAs(path)
  return readFile(path)
}
async function save(name) {
  await click('files')
  const bytes = await download('save', name + '.mccag3d')
  return checkProject(JSON.parse(bytes.toString('utf8')))
}
async function open(file) {
  await click('files')
  await click('open')
  await page.locator('#input').setInputFiles(file)
  await page
    .locator('#toast')
    .filter({ hasText: /已导入|工程已打开/ })
    .waitFor()
  await wait(100)
}
async function png(name, size, transparent = false) {
  await click('export')
  await page.fill('#rw4', String(size))
  await page.fill('#rh4', String(size))
  await page.selectOption('#backdrop4', transparent ? 'clear' : 'original')
  const out = await download('#renderSave4', name + '.png')
  assert.equal(out.subarray(1, 4).toString(), 'PNG')
  assert.equal(Math.max(out.readUInt32BE(16), out.readUInt32BE(20)), size)
  return out
}
let phase = '进入主界面'
try {
  await page.goto(endpoint)
  await page.waitForSelector('body[data-ready=true]', { timeout: 22000 })
  await page.evaluate(() => document.fonts.ready)
  await shot('01-studio')
  assert.equal(await page.locator('#bottom [data-act^="pose:"]').count(), 8)
  phase = '镜头与导出'
  await click('frame:1:1')
  await click('dock:angle')
  const lens = []
  for (const i of [0, 1, 2, 3]) {
    await click('lens:' + i)
    const image = await png('lens-' + i, 512)
    assert.equal(image.readUInt32BE(16), image.readUInt32BE(20))
    lens.push(image.length)
  }
  assert.equal(new Set(lens).size, 4)
  await click('lens:0')
  const transparent = await png('alpha', 1024, true)
  assert.equal(transparent[25], 6)
  await click('resetTab')
  await click('tab:light')
  await click('light:1')
  await click('resetTab')
  await click('tab:bg')
  await click('sky:clear')
  await click('palette:0')
  await click('tab:camera')
  phase = '新建、镜像、撤销和重做'
  await click('mode:model')
  await click('select:head')
  await click('newCube')
  await buttonVisible('mirror')
  await click('mirror')
  assert.equal(await page.locator('.node[data-node]').count(), 11)
  await click('undo')
  assert.equal(await page.locator('.node[data-node]').count(), 10)
  await click('redo')
  assert.equal(await page.locator('.node[data-node]').count(), 11)
  await shot('02-edit')
  phase = '绘制和轴心'
  await click('mode:paint')
  await click('tool:pen')
  await click('ink:#c72458')
  const atlas = page.locator('#textureCanvas')
  await atlas.click({ position: { x: 55, y: 55 } })
  const changed = await save('drawn')
  assert.notEqual(
    changed.textures[0].src,
    'data:image/png;base64,' + (await readFile('public/Default.png')).toString('base64'),
  )
  await shot('03-paint')
  await click('undo')
  const restored = await save('restored')
  assert.equal(
    restored.textures[0].src,
    'data:image/png;base64,' + (await readFile('public/Default.png')).toString('base64'),
  )
  phase = '切换动画与关键帧'
  await click('mode:animate')
  await click('wave')
  await click('time:0.45')
  assert.equal(await page.locator('#timecode').innerText(), '0.45s')
  await shot('04-animate')
  await click('play')
  await wait(250)
  await click('play')
  await click('time:0.45')
  await click('freezeOptions')
  await click('freeze')
  await buttonVisible('unfreeze')
  await click('unfreeze')
  await click('frame:1:1')
  await click('mode:animate')
  phase = 'GIF 动画导出'
  await click('export')
  await click('moreFormat')
  await page.selectOption('#exportSize', '256')
  await page.selectOption('#fps', '8')
  const gif = await download('download', 'wave.gif')
  assert.equal(gif.subarray(0, 3).toString(), 'GIF')
  assert.equal(gif.at(-1), 59)
  phase = '工程与 Blockbench 读写'
  await click('mode:photo')
  const model = await save('scene')
  assert.equal(model.parts.length, 21)
  assert.equal(model.clips[0].tracks.ra.length, 5)
  await click('files')
  const bb = JSON.parse((await download('saveBB', 'test.bbmodel')).toString('utf8'))
  assert.equal(bb.elements.length, 14)
  await open(resolve(base, 'test.bbmodel'))
  await shot('05-bb')
  const reload = await save('bb-imported')
  assert.equal(reload.parts.length, model.parts.length)
  await open(resolve(base, 'scene.mccag3d'))
  await click('theme')
  await page.setViewportSize({ width: 1280, height: 720 })
  await shot('06-night')
  phase = '本地草稿恢复和尺寸'
  await wait(550)
  await page.reload()
  await page.waitForSelector('body[data-ready=true]', { timeout: 22000 })
  assert.equal((await save('reopened')).parts.length, 21)
  for (const [width, height] of [
    [1024, 650],
    [1366, 768],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await wait(150)
    const result = await page.evaluate(() => {
      const obj = (id) => document.getElementById(id)
      return {
        body: document.documentElement.scrollWidth <= innerWidth,
        space: obj('viewport').clientHeight > 330,
        tree: obj('tree').clientHeight >= 152,
        header: obj('header').scrollWidth <= innerWidth,
        side: obj('properties').scrollWidth <= obj('properties').clientWidth + 1,
      }
    })
    for (const [k, v] of Object.entries(result)) assert.ok(v, width + ' × ' + height + ' ' + k)
  }
  assert.deepEqual(errors, [])
  console.log(
    '通过 · 4 种镜头 / 透明 PNG / 复制与撤销 / 贴图 / 关键帧 GIF / .bbmodel / 本地恢复 / PC 尺寸',
  )
} catch (e) {
  await shot('failed').catch(() => {})
  console.error(
    phase,
    (
      await page
        .locator('#toast')
        .textContent()
        .catch(() => '')
    )?.slice(0, 125),
    errors.slice(0, 3),
  )
  throw e
} finally {
  await browser.close()
}
