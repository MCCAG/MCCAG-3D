// End-to-end workflow checks for both the offline bundle and the extracted site.
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js'
import { checkProject } from '../src/storage.ts'
import { readModel } from '../src/mcmodel.ts'

const { crc32, deflateSync } = await import('node:zlib')
const uint32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
function chunk(kind, data) {
  const raw = Buffer.concat([Buffer.from(kind), data])
  return Buffer.concat([uint32(data.length), raw, uint32(crc32(raw))])
}
// Deterministic PNG fixtures. Alternating arms plus legacy and duplicate file names.
function fixture(index) {
  const w = 64,
    h = index === 5 ? 32 : 64
  const rows = Buffer.alloc((w * 4 + 1) * h)
  function box(x, y, width, height, rgba) {
    for (let j = y; j < Math.min(h, y + height); j++)
      for (let i = x; i < x + width; i++) rows.writeUInt32BE(rgba, (w * 4 + 1) * j + 4 * i + 1)
  }
  const tone = [
    0x687eeaff, 0x895deaff, 0xff735eff, 0x4cc6bfff, 0xffcf4cff, 0x60bc60ff, 0x3b64aaff, 0x97a7e7ff,
  ][index]
  box(0, 0, 32, 16, 0xf0bfabff)
  box(0, 16, 56, 16, tone)
  box(16, 48, 32, 16, tone)
  box(0, 0, 32, 10, 0x4c374eff)
  box(10, 12, 1, 2, 0x362840ff)
  box(13, 12, 1, 2, 0x362840ff)
  box(0, 28, 16, 4, 0x594570ff)
  box(16, 60, 16, 4, 0x594570ff)
  box(40, 26, 16, 6, 0xf0bfabff)
  box(32, 58, 16, 6, 0xf0bfabff)
  if (index % 2 === 1 && index !== 5) {
    box(54, 20, 2, 12, 0)
    box(46, 52, 2, 12, 0)
  }
  const ihdr = Buffer.concat([uint32(w), uint32(h), Buffer.from([8, 6, 0, 0, 0])])
  return {
    name: (index < 2 ? '双份' : '角色' + index) + '.png',
    mimeType: 'image/png',
    buffer: Buffer.concat([
      Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(rows)),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  }
}

const { chromium } = await import(
  process.env.MCCAG_PLAYWRIGHT ? pathToFileURL(process.env.MCCAG_PLAYWRIGHT).href : 'playwright'
)
const browser = await chromium.launch({
  executablePath: process.env.MCCAG_CHROME || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const path = process.env.MCCAG_TEST_URL || pathToFileURL(resolve('release/MCCAG-3D.html')).href
const root = 'work/creation'
const errors = []
await mkdir(root, { recursive: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 924 }, acceptDownloads: true })
page.setDefaultTimeout(35000)
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 175))
})
const act = async (action) => {
  const scope = (await page.locator('#modal[open]').count()) ? '#modal ' : ''
  await page
    .locator(scope + '[data-act="' + action + '"]')
    .first()
    .click()
}
const close = () => page.waitForSelector('#modal', { state: 'hidden' })
const ready = (selector) => page.waitForSelector(selector, { state: 'visible', timeout: 60000 })
const getFile = async (trigger, name) => {
  const file = root + '/' + name
  const download = page.waitForEvent('download', { timeout: 160000 })
  await trigger()
  await (await download).saveAs(file)
  return readFile(file)
}
const open = async (name) => {
  await act('files')
  await act('open')
  const data = JSON.parse(await readFile(resolve(root, name), 'utf8'))
  data.name = '用例-' + name + '-' + Date.now()
  await page
    .locator('#input')
    .setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) })
  await page.waitForFunction(
    (v) => document.getElementById('fileMenu').textContent.includes(v),
    data.name,
  )
  await close()
}
const save = async (name) => {
  await act('files')
  const data = await getFile(() => act('save'), name + '.mccag3d')
  return checkProject(JSON.parse(data.toString('utf8')))
}
const start = async () => {
  await page.goto(path)
  await ready('body[data-ready="true"]')
  await page.evaluate(() => document.fonts.ready)
  if ((await page.locator('html').getAttribute('data-theme')) === 'night') await act('theme')
}
const pick = async (fn, file) => {
  const wait = page.waitForEvent('filechooser')
  await fn()
  await (await wait).setFiles(file)
}
const drag = async (x, y, endX, endY) => {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(endX, endY, { steps: 4 })
  await page.mouse.up()
}
async function pixels(file) {
  return page.evaluate(async (bytes) => {
    const img = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))]))
    const canvas = new OffscreenCanvas(img.width, img.height)
    const g = canvas.getContext('2d')
    g.drawImage(img, 0, 0)
    const rgba = g.getImageData(0, 0, img.width, img.height).data
    let opaque = 0
    for (let j = 3; j < rgba.length; j += 4) if (rgba[j] > 0) opaque++
    return { opaque, corner: rgba[3], w: img.width, h: img.height }
  }, file.toString('base64'))
}
const check = (name) => {
  assert.deepEqual(errors, [])
  console.log('通过 · ' + name)
}
async function checkCostume(original) {
  await act('x:grab')
  await drag(540, 298, 505, 394)
  const hand = await save('hand')
  const arm = (p) => p.parts.find((n) => n.id === 'ra').rot
  assert.notDeepEqual(arm(original), arm(hand))
  await act('x:region')
  await drag(440, 142, 985, 627)
  assert.ok((await save('crop')).camera.zoom > 110)
  await open('initial.mccag3d')
  await act('tab:avatar')
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('img[data-sample]')].filter((x) => x.naturalWidth > 0).length === 12,
  )
  await act('x:look:0')
  await act('x:fullLook:0')
  await act('x:holidays')
  await page.waitForFunction(
    () => [...document.querySelectorAll('#season4 img')].filter((i) => i.naturalWidth > 0).length === 12,
  )
  await page.click('[data-season="9"]')
  await close()
  await act('x:section:face')
  const box = await page.locator('#expressionEdit4').boundingBox()
  await drag(box.x + 30, box.y + 32, box.x + 37, box.y + 25)
  await act('dock:pose')
  await act('x:rigIO')
  const rig = await getFile(() => act('x:saveRig'), 'pose.json')
  await page.fill('#poseInput', rig.toString('utf8'))
  await act('x:importRig')
  await close()
  await act('tab:dress')
  await act('x:ward:suit')
  await act('x:equip:suit:fox')
  await act('x:item:ra')
  await act('x:take:ra:655')
  await act('x:grip:ra:1')
  await act('x:item:la')
  await act('x:item:la:1119')
  await act('x:take:la:1153')
  const costume = await save('costume')
  assert.ok(costume.face.faceX && costume.parts.some((n) => n.wear?.slot === 'ra' && n.wear.grip))
  assert.ok(costume.parts.some((n) => n.wear?.slot === 'la'))
  check('手脚直拖、拖框构图、节日姿势往返、五官、套装与持物')
}

async function checkScene() {
  await open('initial.mccag3d')
  await act('x:scenes')
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('img[data-piece]')].filter((e) => e.naturalWidth > 0).length === 6,
  )
  await act('x:makePiece:set:0')
  await act('x:applySet')
  await close()
  const scene = await save('scene')
  const group = scene.parts.find((n) => n.setPiece === 'set')
  await act('x:scenes')
  await act('x:sceneSave:' + group.id)
  const data = await getFile(() => page.click('#setOnly5'), 'garden.mcmodel')
  await act('x:scenes')
  const model = readModel(JSON.parse(data.toString()))
  assert.ok(model.parts.length > 100 && model.parts.filter((n) => n.lamp).length === 2)
  await act('x:scenes:prop')
  await act('x:makePiece:prop:10')
  const parcel = await save('newprop')
  assert.ok(parcel.parts.some((n) => n.setPiece === 'prop'))
  await act('x:photoScene')
  await act('tab:light')
  await act('x:newLight:point')
  const power = page.locator('input[type=number][data-field="lamp.power"]')
  await power.fill('1250')
  await power.blur()
  assert.equal((await save('lamp')).parts.at(-1).lamp.power, 1250)
  await act('tab:camera')
  await act('x:scenes')
  await act('x:sceneSave:' + group.id)
  const complete = readModel(
    JSON.parse((await getFile(() => page.click('#setAll5'), 'complete.mcmodel')).toString()),
  )
  assert.equal(complete.parts.filter((n) => n.lamp).length, 3)
  assert.ok(complete.parts.some((n) => n.setPiece === 'prop'))
  assert.ok(!complete.parts.some((n) => n.role === 'player'))
  await open('scene.mccag3d')
  await act('shotDialog')
  await page.fill('#shotName', '场景机位')
  await act('saveShot')
  const render = async (layer, format) => {
    await act('export')
    await page.selectOption('#layer4', layer)
    await page.selectOption('#format4', format)
    await page.fill('#rw4', '640')
    await page.fill('#rh4', '360')
    await ready('#renderPreview4[data-ready=true]')
    const bytes = await getFile(() => page.click('#renderSave4'), layer + '.' + format)
    await close()
    const img = await pixels(bytes)
    assert.deepEqual([img.w, img.h], [640, 360])
    return img
  }
  const whole = await render('all', 'png')
  const env = await render('set', 'webp')
  const cut = await render('subject', 'png')
  assert.equal(whole.corner, 255)
  assert.equal(env.corner, 255)
  assert.equal(cut.corner, 0)
  assert.ok(cut.opaque > 500 && cut.opaque < whole.opaque / 2)
  const selected = await render('part', 'jpeg')
  assert.equal(selected.opaque, 640 * 360)
  await act('export')
  await page.fill('#rw4', '955')
  await page.fill('#rh4', '444')
  await page.uncheck('#shadow4')
  await ready('#renderPreview4[data-ready=true]')
  await page.click('#useFrame4')
  const custom = await save('custom')
  assert.equal(custom.camera.frame, '955:444')
  assert.equal(custom.render.width, 955)
  await open('custom.mccag3d')
  await act('export')
  await ready('#renderPreview4[data-ready=true]')
  assert.equal(await page.inputValue('#rw4'), '955')
  assert.equal(await page.inputValue('#rh4'), '444')
  assert.equal(await page.isChecked('#shadow4'), false)
  const album = unzipSync(await getFile(() => page.click('#renderAlbum4'), 'shots.zip'))
  await close()
  const shot = Object.entries(album).find(([name]) => name.endsWith('场景机位.jpg'))
  assert.ok(shot)
  const framed = await pixels(Buffer.from(shot[1]))
  assert.deepEqual([framed.w, framed.h], [955, 537])
  check('布景、道具、点光源、分层 PNG / WebP / JPEG、自定义构图恢复和机位打包')
}

async function checkEditing(original) {
  await open('initial.mccag3d')
  await act('x:hub')
  await act('x:closet')
  await act('x:pixel')
  await page.click('#samplePixel4')
  await page.waitForFunction(
    () => document.querySelector('#try4')?.getContext('2d').getImageData(0, 0, 1, 1).data[3],
  )
  const pixel = readModel(
    JSON.parse((await getFile(() => page.click('#pixelSave4'), 'pixel.mcmodel')).toString()),
  )
  assert.equal(pixel.parts.filter((n) => n.kind === 'cube').length, 16)
  await page.click('#pixelCollect4')
  await ready('[data-shelf]')
  await page.locator('button[data-act^="x:closet:use"]').first().click()
  await page.selectOption('#mount4', '2')
  await page.click('#wear4')
  const twins = await save('twins')
  assert.deepEqual(
    twins.parts.filter((n) => n.mount !== undefined).map((n) => n.parent),
    ['head', 'body'],
  )
  await act('mode:photo')
  await act('x:hub')
  await act('x:group')
  await pick(() => act('x:guest'), fixture(2))
  await page.locator('[data-dir4="1"]').fill('-32')
  await act('x:layout:4')
  await page.check('#groupFit5')
  await act('x:groupApply')
  await close()
  await act('tab:fx')
  await act('x:effect:3')
  await act('x:posterStyle:2')
  const caption = page.locator('input[data-field="ph.caption"]')
  await caption.fill('工作室合影')
  await caption.blur()
  const photo = await save('group')
  assert.equal(photo.parts.find((n) => n.role === 'guest_player').rot[1], -32)
  assert.ok(photo.parts.some((n) => n.role === 'guest_player') && photo.photo.caption === '工作室合影')
  await act('x:hub')
  await act('x:templates')
  await act('x:saveTemplate')
  await page.fill('#tmplName4', '日常交付')
  const share = await getFile(() => page.click('#portable4'), 'share.mccag3d')
  assert.ok(!share.toString().includes('工作室合影') && !share.toString().includes('角色2.png'))
  await page.click('#local4')
  await page.locator('button[data-act^="x:templates:use"]').first().click()
  await page.click('#applySame4')
  await close()
  await act('undo')
  check('像素挤出、配件库、换挂点、独立合影、海报和可复用模板')

  await open('initial.mccag3d')
  await act('mode:paint')
  await act('x:dye')
  await page.selectOption('#dyePart4', 'body-base')
  await page.click('#dyeTargets4 button:nth-child(2)')
  await ready('#dyeSample4[data-done=true]')
  await page.click('#dyeApply4')
  await act('x:seams')
  await page.selectOption('#seamCube4', 'ra-base')
  await page.click('#changeLayer4')
  await page.selectOption('#seamArms4', 'slim')
  await page.locator('[data-edge="4"]').click()
  await page.click('#toPaint4')
  const painted = await save('painted')
  assert.ok(painted.slim && painted.textures[0].src !== original.textures[0].src)
  await act('x:hub')
  await act('x:compare')
  await page.waitForFunction(() =>
    ['before4', 'after4'].every(
      (id) => document.getElementById(id)?.getContext('2d').getImageData(0, 0, 1, 1).data[3],
    ),
  )
  await act('close')
  await act('mode:animate')
  await act('x:moves')
  await page.locator('[data-move="9"]').check()
  await page.locator('[data-move="8"]').check()
  await ready('#movePreview4[data-done=true]')
  await page.click('#makeMove4')
  await act('x:follow')
  await page.selectOption('#trackTarget4', 'head')
  await ready('#movePreview4[data-done=true]')
  await page.click('#makeMove4')
  await act('x:loopFix')
  await page.fill('input[data-tweak=length]', '3')
  await page.click('#makeMove4')
  const clip = (await save('motion')).clips.at(-1)
  assert.equal(clip.duration, 3)
  assert.equal(clip.camera.keys.length, 9)
  assert.ok(clip.camera.keys.some((k) => k.framing.center[1] !== clip.camera.base.framing.center[1]))
  check('局部换色、内外层接缝、同机位对照、组合动作和跟随镜头')

  await open('initial.mccag3d')
  await page.evaluate(
    ({ buffer, name }) => {
      const dt = new DataTransfer()
      dt.items.add(
        new File([Uint8Array.from(atob(buffer), (c) => c.charCodeAt(0))], name, { type: 'image/png' }),
      )
      document.getElementById('scene').dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          dataTransfer: dt,
          clientX: 325,
          clientY: 565,
        }),
      )
    },
    { buffer: fixture(1).buffer.toString('base64'), name: '来稿.png' },
  )
  await ready('#skinQuick4')
  await page.click('#skinQuick4 [data-act="x:bundle"]')
  await ready('#sample-gif[data-done=true]')
  await page.fill('#sign4', '星翼工作室')
  await page.selectOption('#sky4', '2')
  await page.click('#circle4')
  await page.click('#advanced4')
  await page.selectOption('#scale4', '0')
  const single = unzipSync(await getFile(() => page.click('#go4'), 'set.zip'))
  assert.equal(Object.keys(single).length, 4)
  const animation = Object.entries(single).find(([name]) => name.endsWith('.gif'))[1]
  assert.equal(Buffer.from(animation).readUInt16LE(6), 256)
  const avatar = Object.entries(single).find(([name]) => name.endsWith('头像.png'))[1]
  assert.equal((await pixels(Buffer.from(avatar))).corner, 0)
  await close()
  await act('x:hub')
  await act('x:bundle')
  await page.click('#still4')
  await page.click('#startBatch4')
  assert.equal(await page.inputValue('#sign4'), '星翼工作室')
  assert.equal(await page.inputValue('#sky4'), '2')
  assert.equal(await page.locator('#select-gif').isChecked(), false)
  await pick(
    () => page.click('#more4'),
    [
      ...Array.from({ length: 8 }, (_, i) => fixture(i)),
      { name: '损坏.png', mimeType: 'image/png', buffer: Buffer.from('bad') },
    ],
  )
  await ready('#r-7-sheet[data-done=true]')
  assert.equal(await page.locator('.batch-row4').count(), 9)
  assert.deepEqual(
    new Set(await page.locator('.arms4').allInnerTexts()),
    new Set(['旧版', '细臂', '宽臂']),
  )
  await page.locator('.arms4').first().click()
  await page.click('#chooseArm-0')
  await page.locator('.fit4').first().click()
  await page.locator('[data-tweak=adjust]').fill('85')
  await page.click('#saveFit4')
  await page.selectOption('#quality4', '1')
  const batch = unzipSync(await getFile(() => page.click('#go4'), 'batch.zip'))
  const files = Object.keys(batch)
  assert.equal(files.length, 24)
  assert.ok(files.every((n) => n.endsWith('-看稿.png')))
  assert.equal(new Set(files.map((n) => n.split('/')[0])).size, 8)
  await page.waitForFunction(() => !document.querySelector('#choose4').disabled)
  await page.click('#retry4')
  await page.waitForFunction(() =>
    document.getElementById('packError4').textContent.includes('已完成 0'),
  )
  await pick(() => page.click('.replace4'), fixture(3))
  await page.waitForFunction(() => !document.querySelector('.failed4'))
  check('拖入皮肤、四种成品、圆形署名、批量 8 人 24 张看稿、异常隔离与替换')
}

try {
  await start()
  const original = await save('initial')
  const sceneOnly = process.argv.includes('--scene')
  if (!sceneOnly) await checkCostume(original)
  await checkScene()
  if (!sceneOnly) await checkEditing(original)
} catch (e) {
  await page.screenshot({ path: root + '/failure.png' }).catch(() => {})
  console.error(
    '界面提示',
    await page
      .locator('#toast')
      .innerText()
      .catch(() => ''),
    errors.slice(-3),
  )
  throw e
} finally {
  await browser.close()
}
