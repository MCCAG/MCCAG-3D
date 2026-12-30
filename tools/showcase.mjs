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
page.setDefaultTimeout(18000)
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
const field = async (key, value) => {
  const input = page.locator('input[type=number][data-field="' + key + '"]')
  await input.fill(String(value))
  await input.blur()
}
const download = async (key, file) => {
  const wait = page.waitForEvent('download', { timeout: 60000 })
  await click(key)
  const dl = await wait
  await dl.saveAs(file)
}
const render = async (name, format, size) => {
  await click('export')
  if (format === 'png') {
    await page.fill('#rw4', String(size))
    await page.fill('#rh4', String(size))
    const pending = page.waitForEvent('download', { timeout: 80000 })
    await page.click('#renderSave4')
    await (await pending).saveAs(name)
    await page.waitForSelector('#modal', { state: 'hidden' })
    return
  }
  await click('moreFormat')
  assert.equal(await page.inputValue('#exportFormat'), format)
  await page.selectOption('#exportSize', String(size))
  if (format === 'gif') await page.selectOption('#fps', '12')
  await download('download', name)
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
try {
  await mkdir('work/showcase', { recursive: true })
  await page.goto(pathToFileURL(resolve('release/MCCAG-3D.html')).href)
  await page.waitForSelector('body[data-ready=true]')
  await page.evaluate(() => document.fonts.ready)
  if ((await page.locator('html').getAttribute('data-theme')) === 'night') await click('theme')
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('#bottom img')).every((x) => x.naturalWidth > 0),
  )
  await shot('docs/studio.png')
  await click('mode:model')
  await click('add')
  await page.locator('#modal').screenshot({ path: 'docs/shapes.png' })
  await click('close')
  await click('mode:photo')
  await click('files')
  await click('rename')
  await page.fill('#projectName', '星翼晴空')
  await page.fill('#authorName', 'MCCAG')
  await click('confirmName')
  await click('select:head')
  await click('import')
  await click('attach')
  await page.locator('#input').setInputFiles(resolve('release/星翼王冠.bbmodel'))
  await page.getByText('星翼王冠', { exact: true }).first().waitFor()
  await click('tool:rotate')
  await shot('work/showcase/edit.png')
  await click('mode:photo')
  await click('compose:full')
  await render('release/星翼晴空-四面展示.png', 'sheet', 2048)
  await render('work/showcase/sheet.png', 'sheet', 1024)
  await click('frame:1:1')
  await click('compose:full')
  await remember('方形全身')
  await click('compose:half')
  await field('c.roll', -4)
  await remember('半身头像')
  await render('release/星翼晴空-半身.png', 'png', 1024)
  await click('compose:face')
  await click('dock:angle')
  await click('lens:2')
  await field('c.roll', -9)
  await field('c.pitch', 26)
  await field('c.yaw', -19)
  await remember('鱼眼俯拍')
  await render('release/星翼晴空-鱼眼.png', 'png', 1024)
  await click('shot:0')
  await click('mode:animate')
  await click('wave')
  await render('release/星翼晴空-挥手.gif', 'gif', 384)
  await click('track:camera')
  await page.selectOption('#videoSpec5 [data-field="video.aspect"]', '16:9')
  await click('motion:orbit')
  await click('cameraTime:0.9')
  await shot('docs/animation.png')
  await click('export')
  await page.waitForSelector('#videoGo5:enabled')
  await shot('docs/video.png')
  await click('close')
  await page.locator('#bottom').screenshot({ path: 'work/showcase/tracks.png' })
  await render('release/星翼晴空-运镜.gif', 'gif', 512)
  await click('cameraTime:0')
  await click('files')
  await download('save', 'release/星翼运镜.mccag3d')
  const moving = checkProject(JSON.parse(await readFile('release/星翼运镜.mccag3d', 'utf8')))
  assert.equal(moving.clips[0].camera.keys.length, 3)
  await click('undo')
  await click('mode:photo')
  assert.equal(await page.locator('[data-act="unfreeze"]').count(), 0)
  await click('shot:1')
  await shot('work/showcase/portrait.png')
  await click('files')
  const project = 'release/星翼晴空.mccag3d'
  await download('save', project)
  const result = checkProject(JSON.parse(await readFile(project, 'utf8')))
  assert.equal(result.shots.length, 3)
  assert.equal(result.clips[0].tracks.ra.length, 5)
  assert.equal(result.name, '星翼晴空')
  assert.equal(result.clips[0].camera.keys.length, 0)
  const accessory = result.parts.find((n) => n.name === '星翼王冠' && n.parent === 'head')
  await click('select:' + accessory.id)
  await click('files')
  await click('modelExport')
  await page.locator('[value="selection"]').check()
  await download('saveModel', 'release/星翼王冠.mcmodel')
  const item = JSON.parse(await readFile('release/星翼王冠.mcmodel', 'utf8'))
  assert.equal(item.identity.sourceProjectId, result.identity.projectId)
  assert.equal(item.parts.length, 32)
  assert.equal(item.textures.length, 1)
  assert.deepEqual(errors, [])
  console.log('通过 · 外置 .bbmodel 挂载、三个机位、四面展示图、半身照、鱼眼、挥手和镜头动画 GIF')
} finally {
  await browser.close()
}
