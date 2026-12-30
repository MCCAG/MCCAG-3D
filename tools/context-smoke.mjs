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
const base = 'work/context'
await mkdir(base, { recursive: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, colorScheme: 'light' })
const endpoint = process.env.MCCAG_TEST_URL || pathToFileURL(resolve('release/MCCAG-3D.html')).href
page.setDefaultTimeout(7000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 170))
})
const $ = (s) => page.locator(s).first()
const click = (key) => $('[data-act="' + key + '"]').click()
const right = async (selector, pos) => $(selector).click({ button: 'right', position: pos })
const q = $('#quickMenu')
const item = (name) => q.locator('button[aria-label="' + name + '"]').first()
const choose = async (name) => item(name).click()
const visible = async (name) => item(name).waitFor({ state: 'visible' })
const escape = () => page.keyboard.press('Escape')
const capture = async (name) => {
  await page.waitForTimeout(165)
  const rects = await page
    .locator('.quick:visible')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
  const left = Math.min(...rects.map((r) => r.left)),
    right = Math.max(...rects.map((r) => r.right)),
    top = Math.min(...rects.map((r) => r.top)),
    bottom = Math.max(...rects.map((r) => r.bottom))
  const { width, height } = page.viewportSize()
  assert.ok(left >= 0 && right <= width && top >= 0 && bottom <= height, JSON.stringify(rects))
  const x = Math.max(0, Math.floor(left) - 30),
    y = Math.max(0, Math.floor(top) - 24)
  await page.screenshot({
    path: base + '/' + name + '.png',
    clip: {
      x,
      y,
      width: Math.min(width, Math.ceil(right) + 30) - x,
      height: Math.min(height, Math.ceil(bottom) + 24) - y,
    },
  })
}
const save = async (name) => {
  await click('files')
  const wait = page.waitForEvent('download')
  await click('save')
  const file = await wait
  const target = base + '/' + name + '.mccag3d'
  await file.saveAs(target)
  return JSON.parse(await readFile(target, 'utf8'))
}
let stage = '载入工作室'
try {
  await page.goto(endpoint)
  await page.waitForSelector('body[data-ready=true]', { timeout: 20000 })
  await page.evaluate(() => document.fonts.ready)
  if ((await $('html').getAttribute('data-theme')) === 'night') await click('theme')
  assert.equal(
    await page.evaluate(() =>
      ['#header', '.models', '.tex', '#scene', '#bottom', '#properties', 'body'].every((selector) => {
        const event = new MouseEvent('contextmenu', {
          clientX: 300,
          clientY: 210,
          bubbles: true,
          cancelable: true,
          button: 2,
        })
        return !document.querySelector(selector).dispatchEvent(event) && event.defaultPrevented
      }),
    ),
    true,
  )
  await escape()
  const canvas = await $('#scene').boundingBox()
  const blank = { x: 120, y: 98 }
  stage = '主题右侧展开'
  await right('#scene', blank)
  await visible('主题')
  await item('主题').hover()
  await visible('樱花粉')
  assert.equal(await q.locator('.flyout:visible button').count(), 6)
  const fly = await q.locator('.flyout:visible').boundingBox()
  assert.ok(fly.x > (await q.boundingBox()).x)
  await capture('themes')
  await choose('樱花粉')
  assert.equal(await $('html').getAttribute('data-accent'), 'rose')
  await page.screenshot({ path: base + '/pink.png' })
  await right('#scene', blank)
  await item('主题').hover()
  await visible('樱花粉')
  await capture('pink-menu')
  await escape()
  stage = '场景背景与界面主题分开保存'
  await right('#scene', blank)
  await item('背景').hover()
  await visible('黄昏')
  await capture('background')
  await choose('黄昏')
  assert.equal(await $('html').getAttribute('data-accent'), 'rose')
  const sunset = await save('黄昏')
  assert.equal(sunset.world.top, '#8a87e6')
  assert.equal(sunset.world.bottom, '#ffc196')
  assert.ok(!JSON.stringify(sunset.workspace).includes('rose'))
  await page.mouse.move(2, 2)
  await $('#toast').waitFor({ state: 'hidden' })
  await page.screenshot({ path: base + '/sunset.png' })
  await click('undo')
  stage = '右键平移与模型信息'
  await page.mouse.move(canvas.x + 150, canvas.y + 190)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(canvas.x + 198, canvas.y + 201, { steps: 4 })
  await page.mouse.up({ button: 'right' })
  assert.equal(await q.isVisible(), false)
  assert.notEqual((await save('平移')).camera.x, 0)
  await click('fit')
  await right('#scene')
  await visible('查看模型信息')
  await choose('查看模型信息')
  await $('.model-info').waitFor()
  assert.match(await $('.model-info').innerText(), /工程编号/)
  await click('close')
  stage = '工程菜单和文本框'
  await right('#fileMenu')
  await capture('project')
  await choose('名称与署名')
  await right('#projectName')
  await visible('全选')
  await choose('全选')
  await click('close')
  stage = '贴图列表'
  await right('.tex')
  await capture('texture')
  await choose('复制为独立贴图')
  assert.equal(await page.locator('.tex').count(), 2)
  await click('undo')
  stage = '建模'
  await click('mode:model')
  await right('[data-node=head] .part')
  await visible('镜像复制')
  await capture('model')
  await choose('镜像复制')
  const modified = await save('镜像')
  assert.ok(modified.parts.some((n) => n.name.includes('镜像')))
  await click('undo')
  await right('#scene', blank)
  await item('背景').hover()
  await choose('透明背景')
  assert.equal((await save('建模透明背景')).world.sky, 'clear')
  assert.equal(await $('[data-act="mode:model"]').getAttribute('aria-pressed'), 'true')
  await click('undo')
  stage = '贴图右键不会落笔'
  await click('mode:paint')
  const before = await save('绘制前')
  await right('#textureCanvas', { x: 45, y: 45 })
  await visible('开启镜像绘制')
  await capture('paint')
  await choose('开启镜像绘制')
  const after = await save('绘制后')
  assert.equal(before.textures[0].src, after.textures[0].src)
  assert.ok(after.workspace.mirror)
  await right('#textureCanvas', { x: 45, y: 45 })
  await choose('吸取此处颜色')
  const eyedropper = await save('取色')
  assert.notEqual(eyedropper.workspace.ink, before.workspace.ink)
  assert.equal(eyedropper.textures[0].src, before.textures[0].src)
  stage = '时间线复制与粘贴'
  await click('mode:animate')
  await click('wave')
  await right('[data-act="time:0.45"]')
  await visible('复制关键帧')
  await capture('animation')
  await choose('复制关键帧')
  const track = await $('[data-owner="ra"] .frames').boundingBox()
  await page.mouse.click(track.x + track.width / 3, track.y + 14, { button: 'right' })
  await choose('粘贴关键帧')
  const result = await save('粘贴关键帧')
  assert.equal(result.clips[0].tracks.ra.length, 6)
  assert.deepEqual(result.clips[0].tracks.ra[2].rot, result.clips[0].tracks.ra[1].rot)
  stage = '界面配色恢复与边缘菜单'
  await page.reload()
  await page.waitForSelector('body[data-ready=true]', { timeout: 20000 })
  assert.equal(await $('html').getAttribute('data-accent'), 'rose')
  await page.setViewportSize({ width: 1024, height: 650 })
  await page.mouse.click(982, 614, { button: 'right' })
  await visible('主题')
  await page.evaluate(() => window.dispatchEvent(new Event('resize')))
  await item('主题').hover()
  await visible('湖水青')
  await capture('edge')
  await choose('湖水青')
  await $('#toast').waitFor({ state: 'hidden' })
  await click('theme')
  await page.waitForTimeout(160)
  await page.screenshot({ path: base + '/dark.png' })
  assert.deepEqual(errors, [])
  console.log('通过 · 六色主题和右键平移，工程、输入、场景树、纹理、建模、绘制和时间线菜单')
} catch (e) {
  console.error(
    stage,
    errors.slice(0, 3),
    (await q.innerText({ timeout: 350 }).catch(() => ''))?.slice(0, 90),
  )
  await page.screenshot({ path: base + '/failed.png' }).catch(() => {})
  throw e
} finally {
  await browser.close()
}
