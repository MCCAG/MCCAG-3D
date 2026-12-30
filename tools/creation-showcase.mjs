import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { checkProject } from '../src/storage.ts'

const modulePath = process.env.MCCAG_PLAYWRIGHT
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : 'playwright')
const browser = await chromium.launch({
  executablePath: process.env.MCCAG_CHROME || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 924 }, colorScheme: 'light' })
page.setDefaultTimeout(42000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 240))
})
const click = (k) =>
  page
    .locator('[data-act="' + k + '"]')
    .first()
    .click()
const download = async (key, file) => {
  const wait = page.waitForEvent('download', { timeout: 60000 })
  await click(key)
  const dl = await wait
  await dl.saveAs(file)
}
const remember = async (name) => {
  await click('shotDialog')
  await page.locator('#shotName').fill(name)
  await click('saveShot')
}
const shot = async (filename) => {
  await page.locator('#toast').waitFor({ state: 'hidden' })
  await page.mouse.move(2, 2)
  await page.waitForTimeout(240)
  await page.screenshot({ path: filename })
}
const path = pathToFileURL(resolve('release/MCCAG-3D.html')).href
const nameProject = async (name) => {
  await click('files')
  await click('rename')
  await page.fill('#projectName', name)
  await page.fill('#authorName', 'MCCAG')
  await click('confirmName')
}
const save = async (name) => {
  await click('files')
  const f = 'release/' + name + '.mccag3d'
  await download('save', f)
  return checkProject(JSON.parse(await readFile(f, 'utf8')))
}
const render = async (file, layer = 'all', capture = false) => {
  await click('tab:camera')
  await click('export')
  await page.selectOption('#layer4', layer)
  await page.waitForSelector('#renderPreview4[data-ready="true"]')
  if (capture) await shot('docs/render.png')
  const image = page.waitForEvent('download', { timeout: 100000 })
  await page.click('#renderSave4')
  await (await image).saveAs('release/' + file + '.png')
  await page.waitForSelector('#modal', { state: 'hidden' })
}
const samples = async () =>
  page.waitForFunction(
    () =>
      [...document.querySelectorAll('img[data-sample]')].filter((e) => e.naturalWidth > 0).length === 12,
  )
try {
  await mkdir('work/showcase', { recursive: true })
  await page.goto(path + '#avatar')
  await page.waitForSelector('body[data-ready="true"]')
  await page.evaluate(() => document.fonts.ready)
  if ((await page.locator('html').getAttribute('data-theme')) === 'night') await click('theme')
  await samples()
  await click('x:look:0')
  await click('x:fullLook:0')
  await samples()
  await shot('docs/avatar.png')
  await click('x:holidays')
  await page.waitForFunction(
    () => [...document.querySelectorAll('#season4 img')].filter((e) => e.naturalWidth > 0).length === 12,
  )
  await shot('docs/festive.png')
  await click('close')
  await click('x:section:face')
  await click('x:expression:2')
  await nameProject('晴空贴纸')
  await click('tab:avatar')
  await click('x:section:looks')
  await render('晴空贴纸')
  const sticker = await save('晴空贴纸')
  assert.ok(sticker.photo.shape === 1 && sticker.face.expression !== 'none')
  await click('tab:dress')
  await click('x:item:ra')
  await page.fill('#itemSearch4', '钻石剑')
  assert.equal(await page.locator('#items4 button').count(), 1)
  await page.click('#items4 button')
  await click('x:item:ra')
  await page.click('[data-cat4="最近"]')
  assert.equal(await page.locator('#items4 button').count(), 1)
  await page.click('[data-cat4="工具"]')
  await shot('work/showcase/toolbox.png')
  await page.click('#modal [data-act="close"]')
  await click('x:checkArms')
  await page.waitForFunction(() => document.querySelector('#armsPreview1')?.width === 420)
  await shot('work/showcase/arms.png')
  await page.click('#modal [data-act="arms:wide"]')
  await page.waitForSelector('#modal', { state: 'hidden' })
  await click('files')
  await click('new')
  await click('newPlayer')
  await page.waitForSelector('#modal', { state: 'hidden' })
  await click('mode:photo')
  await nameProject('樱花小径')
  await click('x:scenes')
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('img[data-piece]')].filter((e) => e.naturalWidth > 0).length === 6,
  )
  await click('x:makePiece:set:0')
  await page.waitForSelector('#applySet5:enabled')
  await shot('docs/scenes.png')
  await click('x:applySet')
  await page.waitForSelector('#modal', { state: 'hidden' })
  await remember('小径全景')
  await click('compose:half')
  await remember('樱花近照')
  await click('shot:0')
  await shot('docs/garden.png')
  await render('樱花小径', 'all', true)
  await render('樱花小径-空镜', 'set')
  await render('樱花小径-透明角色', 'subject')
  await click('export')
  await page.selectOption('#backdrop4', 'original')
  await page.click('#useFrame4')
  await page.waitForSelector('#modal', { state: 'hidden' })
  const garden = await save('樱花小径')
  assert.equal(garden.shots.length, 2)
  assert.equal(garden.parts.filter((n) => n.lamp).length, 2)
  const scene = garden.parts.find((n) => n.setPiece === 'set')
  await click('x:scenes')
  await click('x:sceneSave:' + scene.id)
  const selected = page.waitForEvent('download')
  await page.click('#setOnly5')
  await (await selected).saveAs('release/樱花小径.mcmodel')
  await click('x:hub')
  await click('x:bundle')
  await page.waitForSelector('#sample-gif[data-done=true]')
  await shot('docs/delivery.png')
  await page.click('#modal [data-act="close"]')
  await click('files')
  await click('new')
  await click('newPlayer')
  await page.waitForSelector('#modal', { state: 'hidden' })
  await nameProject('糖果影棚')
  await click('x:scenes')
  await click('x:makePiece:set:1')
  await click('x:applySet')
  await page.waitForSelector('#modal', { state: 'hidden' })
  await click('tab:light')
  await click('x:newLight:area')
  const field = async (key, value) => {
    const f = page.locator('input[type=number][data-field="' + key + '"]')
    await f.fill(String(value))
    await f.blur()
  }
  await field('lamp.power', 65)
  await shot('docs/lighting.png')
  await page.locator('#treeSearch5').fill('环形灯')
  await page.locator('#tree .part').filter({ hasText: '环形灯' }).click()
  await field('n.emission', 122)
  await page.locator('[data-field="n.tint"]').check()
  await shot('docs/emission.png')
  const studio = await save('糖果影棚')
  assert.ok(studio.parts.some((n) => n.primitive?.kind === 'torus' && n.emission === 122))
  assert.ok(studio.parts.some((n) => n.lamp?.kind === 'area'))
  await click('files')
  await click('modelExport')
  await page.locator('[value="selection"]').check()
  await download('saveModel', 'release/环形灯.mcmodel')
  await click('mode:photo')
  await render('糖果影棚')
  assert.deepEqual(errors, [])
  console.log('通过 · 头像直达、节日造型、持物搜索、宽细臂对照、场景、独立布景和分层渲染示例')
} catch (e) {
  console.error(
    (
      await page
        .locator('#modal')
        .innerText()
        .catch(() => '')
    ).slice(-180),
    errors.slice(0, 3),
  )
  await page.screenshot({ path: 'work/showcase/creation-error.png' }).catch(() => {})
  throw e
} finally {
  await browser.close()
}
