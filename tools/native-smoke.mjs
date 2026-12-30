import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const modulePath = process.env.MCCAG_PLAYWRIGHT
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : 'playwright')
const base = 'work/formats'
await mkdir(base, { recursive: true })
const endpoint = process.env.MCCAG_TEST_URL || pathToFileURL(resolve('release/MCCAG-3D.html')).href
const browser = await chromium.launch({
  executablePath: process.env.MCCAG_CHROME || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  colorScheme: 'light',
  acceptDownloads: true,
})
page.setDefaultTimeout(11000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 170))
})
page.on('request', (r) => {
  const u = new URL(r.url())
  if (u.protocol.startsWith('http') && u.origin !== new URL(endpoint).origin) errors.push(u.hostname)
})
const byKey = (key) => page.locator('[data-act="' + key + '"]').first()
const click = (key) => byKey(key).click()
const file = async (key) => {
  await click('files')
  await click(key)
}
const save = async (key, name) => {
  const pending = page.waitForEvent('download')
  await click(key)
  const dl = await pending
  assert.ok(dl.suggestedFilename().endsWith('.' + name.split('.').at(-1)))
  const path = resolve(base, name)
  await dl.saveAs(path)
  return JSON.parse(await readFile(path, 'utf8'))
}
const open = async (path, mode = 'open') => {
  if (mode === 'open') await file('open')
  else {
    await click('import')
    await click(mode)
  }
  const inp = page.locator('#input')
  assert.match(await inp.getAttribute('accept'), /\.mcmodel/)
  await inp.setInputFiles(resolve(path))
  await page
    .locator('#toast')
    .filter({ hasText: /已导入|工程已打开/ })
    .waitFor()
  await page.waitForFunction(() => !document.getElementById('modal').open)
}
const snapshot = async (name) => {
  await page.mouse.move(0, 0)
  await page.waitForTimeout(210)
  await page.locator('#modal').screenshot({ path: base + '/' + name + '.png' })
}
let stage = '启动'
try {
  await page.goto(endpoint)
  await page.waitForSelector('body[data-ready=true]', { timeout: 24000 })
  if ((await page.locator('html').getAttribute('data-theme')) === 'night') await click('theme')
  const sample = JSON.parse(await readFile('examples/星翼晴空.mccag3d', 'utf8'))
  const crown = sample.parts.find((n) => n.name === '星翼王冠' && n.parent === 'head')
  stage = '工程来源'
  await open('examples/星翼晴空.mccag3d')
  await file('rename')
  assert.doesNotMatch(await page.locator('#modal').innerText(), /编号|来源|3d\.mccag\.cn/)
  await page.fill('#authorName', 'MCCAG')
  await snapshot('credits')
  await click('confirmName')
  await click('files')
  const project = await save('save', '星翼晴空.mccag3d')
  assert.equal(project.identity.author, 'MCCAG')
  assert.equal(project.shots.length, 3)
  assert.ok(project.generator.website.includes('3d.mccag.cn'))
  stage = '选择配件后导出'
  if (!(await byKey('select:' + crown.id).isVisible())) await click('collapse:head')
  await click('select:' + crown.id)
  await file('modelExport')
  await page.locator('[value="selection"]').check()
  assert.equal(await page.inputValue('#modelName'), '星翼王冠')
  await snapshot('model')
  const model = await save('saveModel', '星翼王冠.mcmodel')
  assert.equal(model.format, 'mcmodel')
  assert.equal(model.identity.sourceProjectId, project.identity.projectId)
  assert.equal(model.parts.length, 32)
  assert.equal(model.textures.length, 1)
  assert.ok(!JSON.stringify(model).includes(project.textures[0].src))
  assert.ok(!model.camera && !model.world && !model.shots && !model.clips)
  stage = '挂载与来源'
  await file('new')
  await click('newPlayer')
  await click('select:head')
  await open(base + '/星翼王冠.mcmodel', 'attach')
  assert.doesNotMatch(await page.locator('body').innerText(), /模型编号|工程编号|来源工程/)
  await page.locator('.node .part').filter({ hasText: '星翼王冠' }).first().click({ button: 'right' })
  await page.locator('#quickMenu [aria-label="查看模型信息"]').click()
  assert.ok((await page.locator('#modal').textContent()).includes(model.identity.modelId))
  await snapshot('attached')
  await click('close')
  await click('files')
  const attached = await save('save', '试戴.mccag3d')
  const part = attached.parts.find((n) => n.name === '星翼王冠')
  assert.equal(part.parent, 'head')
  assert.deepEqual(part.pos, [0, 8, 0])
  assert.notEqual(part.id, crown.id)
  assert.equal(attached.sources[0].modelId, model.identity.modelId)
  assert.notEqual(attached.identity.projectId, project.identity.projectId)
  stage = '重复挂载'
  await open(base + '/星翼王冠.mcmodel', 'append')
  await click('files')
  const more = await save('save', '重复添加.mccag3d')
  assert.equal(more.parts.length, attached.parts.length + 32)
  assert.equal(more.sources.length, 1)
  stage = '时间线恢复'
  await open(base + '/星翼晴空.mccag3d')
  await click('mode:animate')
  await click('select:ra')
  await click('time:0.45')
  await click('files')
  const motion = await save('save', '动画进度.mccag3d')
  assert.equal(motion.workspace.time, 0.45)
  assert.equal(motion.identity.projectId, project.identity.projectId)
  await open(base + '/星翼王冠.mcmodel')
  await click('files')
  const only = await save('save', '单独打开.mccag3d')
  assert.equal(only.parts.length, 32)
  assert.equal(only.sources[0].modelId, model.identity.modelId)
  await open(base + '/动画进度.mccag3d')
  await page.locator('#timecode').filter({ hasText: '0.45s' }).waitFor()
  assert.equal(await byKey('mode:animate').getAttribute('aria-pressed'), 'true')
  assert.ok(await page.locator('.node.on[data-node="ra"]').count())
  assert.deepEqual(errors, [])
  console.log('通过 · 原生工程、作者、时间线恢复、单独导出配件、重复挂载、右键查看模型信息')
} catch (e) {
  console.error(
    stage,
    (
      await page
        .locator('#toast')
        .textContent()
        .catch(() => '')
    )?.slice(0, 60),
    errors.slice(0, 3),
  )
  await page.screenshot({ path: base + '/failed.png' }).catch(() => {})
  throw e
} finally {
  await browser.close()
}
