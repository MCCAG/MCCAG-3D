// v0.5 adds shared viewport gestures, per-tab drafts and a dedicated lighting inspector.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readModel } from '../src/mcmodel.ts'
import { readProject } from '../src/storage.ts'

const root = 'work/studio5'
await mkdir(root, { recursive: true })
const pw = process.env.MCCAG_PLAYWRIGHT
const { chromium } = await import(pw ? pathToFileURL(pw).href : 'playwright')
const browser = await chromium.launch({
  executablePath: process.env.MCCAG_CHROME || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const context = await browser.newContext({
  viewport: { width: 1366, height: 820 },
  acceptDownloads: true,
})
const page = await context.newPage()
const errors = []
const url = process.env.MCCAG_TEST_URL || pathToFileURL(resolve('release/MCCAG-3D.html')).href
async function start(tab) {
  tab.setDefaultTimeout(25000)
  tab.on('pageerror', (e) => errors.push(e.message))
  tab.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-200))
  })
  await tab.goto(url)
  await tab.waitForSelector('body[data-ready=true]')
}
const action = (key, tab = page) => tab.locator('[data-act="' + key + '"]').first()
const click = async (key, tab = page) => action(key, tab).click()
const field = (key) => page.locator('input[type=number][data-field="' + key + '"]').first()
const change = async (key, n) => {
  await field(key).fill(String(n))
  await field(key).blur()
}
async function download(key, name) {
  const pending = page.waitForEvent('download')
  await click(key)
  const file = await pending
  await file.saveAs(root + '/' + name)
  return JSON.parse(await readFile(root + '/' + name, 'utf8'))
}
async function save(name) {
  await click('files')
  const data = await download('save', name + '.mccag3d')
  readProject(data)
  return data
}
async function rename(tab, name) {
  await click('files', tab)
  await click('rename', tab)
  await tab.fill('#projectName', name)
  await click('confirmName', tab)
  await tab.waitForFunction((name) => document.getElementById('fileMenu').innerText.includes(name), name)
  await tab.waitForFunction(() => sessionStorage.getItem('mccag3d.draft'))
}
const checkControls = async () => {
  const raw = await page
    .locator('select:visible,input[type=checkbox]:visible,input[type=radio]:visible')
    .evaluateAll((items) =>
      items
        .filter((el) => getComputedStyle(el).appearance !== 'none')
        .map((el) => el.id || el.dataset.field),
    )
  assert.deepEqual(raw, [])
}
async function checkGestures() {
  for (const mode of ['model', 'paint', 'animate', 'photo']) {
    await click('mode:' + mode)
    assert.ok(await page.locator('[data-act="tool:select"].on').isVisible(), mode)
    const editing = mode === 'model' || mode === 'paint'
    assert.equal(await action('lighting5').count(), editing ? 0 : 1)
    assert.equal(await action('tab:light').count(), editing ? 0 : 1)
    if (editing) assert.equal(await page.locator('#bottom>*').count(), 0)
    await checkControls()
    const bounds = await page.locator('#scene').boundingBox()
    const x = bounds.x + bounds.width * 0.36,
      y = bounds.y + bounds.height * 0.46
    const axis = () => page.locator('#cube').innerHTML()
    const drag = async (button, dx, dy) => {
      await page.mouse.move(x, y)
      await page.mouse.down({ button })
      await page.mouse.move(x + dx, y + dy, { steps: 2 })
      await page.mouse.up({ button })
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      )
    }
    const start = await axis()
    await drag('left', 35, 12)
    assert.notEqual(start, await axis(), mode + ' left rotation')
    await drag('middle', -35, -12)
    const after = await axis()
    assert.equal(start, after, mode + ' middle rotation')
    await drag('right', 14, 12)
    assert.equal(after, await axis())
    assert.ok(!(await page.locator('#quickMenu').isVisible()))
    await drag('right', -14, -12)
  }
}
async function draftNames(tab = page) {
  await click('files', tab)
  await click('drafts', tab)
  // The dialog is built after the IndexedDB transaction completes.
  const names = tab.locator('#modal[open] .draftItem5 strong')
  await names.first().waitFor({ state: 'visible' })
  return names.allTextContents()
}
async function checkLegacy() {
  const tab = await browser.newPage()
  try {
    await start(tab)
    const project = readProject(JSON.parse(await readFile('examples/星翼晴空.mccag3d', 'utf8'))).project
    await tab.evaluate(
      (project) =>
        new Promise((done, fail) => {
          const request = indexedDB.open('mccag-3d', 1)
          request.onsuccess = () => {
            const db = request.result
            const tx = db.transaction('draft', 'readwrite')
            tx.objectStore('draft').put({ ...project, name: '原有草稿' }, 'latest')
            tx.oncomplete = () => {
              db.close()
              done()
            }
            tx.onabort = () => fail(tx.error)
          }
          request.onerror = () => fail(request.error)
        }),
      project,
    )
    await tab.reload()
    await tab.waitForSelector('body[data-ready=true]')
    assert.equal((await tab.locator('#fileMenu').innerText()).trim(), '原有草稿')
    await rename(tab, '继续编辑')
    const list = await draftNames(tab)
    assert.ok(list.includes('原有草稿') && list.includes('继续编辑'))
  } finally {
    await tab.close()
  }
}
async function checkDrafts() {
  await rename(page, '甲 · 影棚')
  const second = await context.newPage()
  await start(second)
  await rename(second, '乙 · 机位')
  await page.bringToFront()
  await rename(page, '甲 · 工作室')
  await page.waitForTimeout(700)
  for (const [tab, name] of [
    [second, '乙 · 机位'],
    [page, '甲 · 工作室'],
  ]) {
    await tab.bringToFront()
    await tab.reload()
    await tab.waitForSelector('body[data-ready=true]')
    assert.equal((await tab.locator('#fileMenu').innerText()).trim(), name)
  }
  await second.close()
  const list = await draftNames()
  assert.ok(list.includes('甲 · 工作室') && list.includes('乙 · 机位'))
  await click('close')
}
async function checkLights() {
  await click('mode:photo')
  await click('x:scenes')
  await click('x:makePiece:set:1')
  await click('x:applySet')
  await page.waitForSelector('#modal', { state: 'hidden' })
  await click('tab:light')
  assert.equal(await page.locator('#objects [data-act^="x:newLight:"]').count(), 4)
  assert.equal(
    await page.locator('#objects input[type=range], #properties [data-act^="x:newLight:"]').count(),
    0,
  )
  await click('x:newLight:area')
  await change('lamp.power', 65)
  await change('lamp.width', 18)
  await change('lamp.height', 11)
  await page.locator('#scene').click()
  await page.locator('.emission5').waitFor()
  assert.match(await page.locator('.emission5 h2').innerText(), /玩家模型/)
  await click('select:head')
  assert.match(await page.locator('.emission5 h2').innerText(), /头部/)
  await page.locator('#treeSearch5').fill('环形灯')
  await page.locator('#tree .part').filter({ hasText: '环形灯' }).click()
  await change('n.emission', 118)
  await page.check('[data-field="n.tint"]')
  await checkControls()
  await click('files')
  await click('modelExport')
  await page.check('input[value=selection]')
  await checkControls()
  const selected = await download('saveModel', 'ring.mcmodel')
  const ring = readModel(selected, true).parts.find((n) => n.primitive)
  assert.equal(ring.emission, 118)
  assert.equal(ring.primitive.kind, 'torus')
  assert.equal(ring.primitive.segments, 96)
  assert.ok(ring.emissionColor)
  await page.locator('.lampRow5').first().click({ button: 'right' })
  await page.locator('#quickMenu [aria-label="调整灯光"]').click()
  assert.ok(await field('lamp.distance').isVisible())
  await page.locator('.lampRow5').last().locator('button').first().click()
  assert.equal(await field('lamp.width').inputValue(), '18')
  await click('lighting5')
  for (const mode of ['model', 'paint']) {
    await click('mode:' + mode)
    assert.equal(
      await page.locator('.lightList5,.lights5,[data-field^="lamp."],[data-field="n.emission"]').count(),
      0,
    )
  }
  assert.equal(await page.locator('#treeType5 [value=glow]').count(), 0)
  await click('mode:animate')
  assert.equal(await action('lighting5').getAttribute('aria-pressed'), 'false')
  await click('lighting5')
  await click('tab:light')
  await click('x:newLight:spot')
  await change('lamp.angle', 39)
  await change('n.pos.0', 12)
  await click('x:newLight:sun')
  assert.ok(await field('n.rot.0').isVisible())
  await click('x:newLight:point')
  await change('lamp.distance', 80)
  const p = await save('light')
  const lights = p.parts.filter((n) => n.lamp)
  const spot = lights.find((n) => n.lamp.kind === 'spot')
  assert.equal(spot.lamp.angle, 39)
  assert.equal(p.clips[0].tracks[spot.id][0].pos[0], 12)
  assert.equal(lights.find((n) => n.lamp.kind === 'area').lamp.height, 11)
  assert.equal(lights.at(-1).lamp.distance, 80)
  assert.equal(p.world.lighting, true)
  await click('track:camera')
  await page
    .locator('[data-owner="' + spot.id + '"] .marker')
    .first()
    .click()
  assert.ok(await page.locator('[data-act="tab:light"].on').isVisible())
  assert.equal(await field('n.pos.0').inputValue(), '12')
  assert.equal(await field('lamp.angle').inputValue(), '39')
  await click('ease:linear')
  assert.equal(await action('ease:linear').getAttribute('aria-pressed'), 'true')
  await click('track:parts')
  await click('wave')
  for (const id of ['ra', 'head'])
    assert.equal(await page.locator('[data-owner="' + id + '"] .marker').count(), 5)
  await page.locator('[data-owner="head"] .marker').nth(1).click()
  assert.ok(await page.locator('[data-owner="head"].current').count())
  await click('zoomTrack:1')
  assert.ok(await page.locator('.timeline').evaluate((el) => el.scrollWidth > el.clientWidth))
  await click('mode:photo')
  await click('tab:light')
  assert.equal(await page.locator('.lampRow5').count(), 6)
  await click('ambient')
  assert.ok(await field('w.ambient').isVisible())
  await click('tab:camera')
}
async function checkDrop() {
  await click('files')
  await click('new')
  await click('newPlayer')
  await page.waitForSelector('#modal', { state: 'hidden' })
  const user = await save('before')
  const file = await readFile('examples/樱花小径.mcmodel', 'utf8')
  await page.locator('#scene').evaluate((el, file) => {
    const dt = new DataTransfer(),
      box = el.getBoundingClientRect()
    dt.items.add(new File([file], 'garden.mcmodel', { type: 'application/json' }))
    el.dispatchEvent(
      new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer: dt,
        clientX: box.x + box.width / 2,
        clientY: box.y + box.height * 0.3,
      }),
    )
  }, file)
  await page.locator('#toast').filter({ hasText: '已加入场景' }).waitFor()
  const joined = await save('joined')
  assert.equal(joined.identity.projectId, user.identity.projectId)
  assert.ok(
    joined.parts.some((n) => n.role === 'player') && joined.parts.some((n) => n.setPiece === 'set'),
  )
  await click('mode:model')
  await click('add')
  await click('human:round')
  await click('add')
  await click('shape:torus')
  await change('shape.tube', 2.5)
  const p = await save('shapes')
  assert.ok(
    p.parts.some((n) => n.figure) &&
      p.parts.some((n) => n.primitive?.kind === 'torus' && n.size[2] === 2.5),
  )
  await page.click('#treeType5')
  await page.waitForSelector('#picker5 [role=option]')
  await page.evaluate(() => window.dispatchEvent(new Event('resize')))
  assert.ok(await page.locator('#picker5').isVisible())
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await page.inputValue('#treeType5'), 'player')
  assert.ok((await draftNames()).includes('甲 · 工作室'))
}
try {
  await start(page)
  for (const [label, fn] of [
    ['四区视角和选择', checkGestures],
    ['双标签页草稿', checkDrafts],
    ['旧草稿保留', checkLegacy],
    ['打光分栏、独立光源、发光模型与时间线', checkLights],
    ['场景拖入、曲面、关节人形和菜单', checkDrop],
  ]) {
    await fn()
    assert.deepEqual(errors, [])
    console.log('通过 · ' + label)
  }
} catch (e) {
  await page.screenshot({ path: root + '/failed.png' }).catch(() => {})
  console.error(
    (
      await page
        .locator('#toast')
        .textContent()
        .catch(() => '')
    )?.slice(0, 100),
    errors.slice(-2),
  )
  throw e
} finally {
  await browser.close()
}
