import { itemName, inventory } from '../src/inventory.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js'
import { example, blank, node, skinOf, emptyClip, camera, uid } from '../src/project.ts'
import { checkProject, projectJSON, readProject, snapshot } from '../src/storage.ts'
import { modelData, modelJSON, readModel } from '../src/mcmodel.ts'
import {
  avatarNames,
  anglePose,
  angles,
  changePose,
  applyLook,
  looks,
  readRig,
  poseText,
  importLook,
  presetRig,
} from '../src/avatar.ts'
import { patterns, expressions, firstItem, lastItem, outfits } from '../src/mccag/index.js'
import holidays from '../src/mccag/holidays.json' with { type: 'json' }
import { editFace, editStyle, shapes, filters, ornaments } from '../src/styleData.ts'
import { pixelOptions, silhouette, extrude, appendPixel, wearAt } from '../src/accessory.ts'
import { colorRegion, edges, replaceHue } from '../src/colorTools.ts'
import { mix, openEnds, closeLoop, stretch, follow, motions } from '../src/mixing.ts'
import { motion, dimensions4, outputName, splitPacks, uniqueFolder, zipGroup } from '../src/delivery.ts'
import { deliveryDefaults } from '../src/deliveryData.ts'
import { reusable, dressCharacter } from '../src/templateData.ts'
import { putCameraKey } from '../src/cameraMotion.ts'
import { makeSet, sets, configureSet } from '../src/sets.ts'
import { makeProp, props } from '../src/sceneKit.ts'
import { replaceSet, sceneLayer, sceneryIDs, arrangeRoot } from '../src/sceneGraph.ts'
import {
  validRatio,
  renderSize,
  frameSize,
  sampleScale,
  ratioLabel,
  validRender,
} from '../src/renderData.ts'

const data = (name) =>
  'data:image/png;base64,' +
  readFileSync(new URL('../public/' + name, import.meta.url)).toString('base64')
const skin = data('Default.png')
const texture = data('Logo.png')
const base = () => ({ camera: camera(), framing: { center: [0, 16, 0], span: 34, floor: 0 } })
const replay = (p) => readProject(JSON.parse(projectJSON(p))).project
const byId = (p, id) => p.parts.find((t) => t.id === id)

test('原站姿势、离线节日分享内容及头像新样式均能形成合法工程', () => {
  const p = example(skin)
  assert.equal(avatarNames.length, 24)
  assert.equal(holidays.length, 12)
  assert.equal(looks.length, 12)
  assert.equal(patterns.length, 12)
  assert.equal(lastItem - firstItem + 1, 666)
  assert.ok(expressions.length > 5 && outfits.length >= 20)
  for (let i = 0; i < avatarNames.length; i++) {
    changePose(p, i, true)
    const rig = readRig(poseText(p))
    assert.equal(rig.view, i)
    assert.equal(rig.onlyHead, presetRig(i).onlyHead)
    importLook(p, rig)
    checkProject(p)
  }
  for (const card of holidays) {
    importLook(p, readRig(card.code))
    const saved = replay(p)
    assert.equal(saved.face.expression, p.face.expression)
    assert.deepEqual(saved.photo, p.photo)
  }
  for (let i = 0; i < looks.length; i++) {
    applyLook(p, i)
    for (let k = 0; k < angles.length; k++) anglePose(p, k)
    checkProject(p)
  }
  assert.throws(() => readRig('任意短码'))
})

test('选区、特效、表情与交付参数逐项校验，不允许在文件里注入外来字段', () => {
  const p = example(skin)
  const fx = editStyle(p),
    face = editFace(p)
  const spec = (p.delivery = deliveryDefaults())
  for (const [obj, key, value] of [
    [fx, 'shape', shapes.length],
    [fx, 'filter', filters.length],
    [fx, 'ornament', ornaments.length],
    [fx, 'caption', 'x'.repeat(5000)],
    [fx, 'maskSize', 1],
    [fx, 'untrusted', 'x'],
    [face, 'expression', '???'],
    [face, 'pupilColor', 'red'],
    [spec, 'selected', ['avatar', 'avatar']],
    [spec, 'fps', 250],
    [spec, 'scale', 9],
    [spec, 'unexpected', 5],
  ]) {
    const prev = obj[key]
    obj[key] = value
    assert.throws(() => checkProject(p), undefined, key)
    if (prev === undefined) delete obj[key]
    else obj[key] = prev
  }
  checkProject(p)
})

test('成套交付继承原片段横竖画幅、自由视口和帧率，空模型回退为环绕展示', () => {
  const p = example(skin)
  const recipe = deliveryDefaults()
  assert.deepEqual(dimensions4(p, recipe, 'avatar'), [1024, 1024])
  assert.deepEqual(dimensions4(p, recipe, 'full'), [2048, 2048])
  assert.deepEqual(dimensions4(p, recipe, 'sheet'), [2048, 819])
  assert.equal(motion(p, recipe).mode, 1)
  assert.equal(motion(blank(), recipe).mode, 2)
  p.clips[0] = mix(p, p.clips[0], [1]).clip
  const track = (p.clips[0].camera = { base: base(), keys: [] })
  track.base.camera.frame = '9:16'
  assert.deepEqual(dimensions4(p, recipe, 'gif'), [288, 512])
  track.base.camera.frame = '16:9'
  assert.deepEqual(dimensions4(p, recipe, 'gif'), [512, 288])
  track.base.camera.frame = '自由'
  assert.deepEqual(dimensions4(p, recipe, 'gif', 0, 1.6), [512, 320])
  recipe.draft = true
  assert.deepEqual(dimensions4(p, recipe, 'full'), [1024, 1024])
  assert.match(outputName('../客户', 'avatar', recipe), /看稿\.png$/)
  assert.doesNotMatch(outputName('../客户', 'avatar', recipe), /[/\\]/)
})

test('批量重名、跨平台路径、分包及真实 ZIP 还原', async () => {
  const used = new Set()

  assert.deepEqual(
    ['小鹿', '小鹿', 'Wood', 'wood', 'CON', '../'].map((x) => uniqueFolder(x, used)),
    ['小鹿', '小鹿-2', 'Wood', 'wood-2', '_CON', '.._'],
  )
  const files = ['样本/头像.png', '样本-2/四面.png', '结果.gif'].map((path, i) => ({
    path,
    blob: new Blob([String(i).repeat(4)]),
  }))
  assert.deepEqual(
    splitPacks(files, 8).map((t) => t.length),
    [2, 1],
  )
  const entries = unzipSync(new Uint8Array(await (await zipGroup(files)).arrayBuffer()))
  assert.deepEqual(
    Object.keys(entries),
    files.map((t) => t.path),
  )
  assert.equal(new TextDecoder().decode(entries['样本-2/四面.png']), '1111')
  for (const path of ['../bad', 'a/../bad', 'bad\\file', '/bad', 'C:/bad', 'x//y'])
    await assert.rejects(zipGroup([{ path, blob: files[0].blob }]))
  await assert.rejects(zipGroup([files[0], files[0]]))
})

test('工作室同款移除客户素材、姓名与未知元数据，可选择带走布景；换肤保留手改偏移', () => {
  const p = example(skin)
  const secret = '客户不可见'
  p.identity.author = secret
  p.name = secret
  p.world.background = texture
  p.world.sky = 'image'
  p.world.secret = secret
  p.camera.secret = secret
  skinOf(p).name = secret
  changePose(p, 6)
  const fx = editStyle(p)
  fx.caption = fx.subtitle = secret
  p.delivery = { ...deliveryDefaults(), tag: secret, signature: secret }
  p.parts.push(node(secret, null, { kind: 'cube' }), ...makeSet(0))
  p.textures.push({ id: uid(), name: secret, w: 32, h: 32, src: texture })
  p.shots = [{ ...base(), name: secret, secret }]
  const m = mix(p, p.clips[0], [0, 2, 9])
  p.clips[0] = m.clip
  p.clips[0].name = secret
  p.clips[0].tracks.head[0].secret = secret
  p.clips[0].camera = { base: { ...base(), secret }, keys: [] }
  p.still = { id: p.clips[0].id, time: 0.5 }
  const options = { background: false, accessories: false, credits: false }
  const clean = reusable(p, skin, '模板', options)
  assert.notEqual(clean.identity.projectId, p.identity.projectId)
  assert.equal(clean.still.id, clean.clips[0].id)
  assert.ok(!projectJSON(clean).includes(secret))
  assert.ok(!projectJSON(clean).includes(texture))
  assert.equal(sceneryIDs(clean).size, 0)
  const restored = reusable(p, skin, '场景模板', { ...options, sets: true })
  assert.ok(sceneryIDs(restored).size > 100)
  const arm = byId(clean, 'ra')
  arm.pos[1] += 3
  arm.pos[2] += 9
  const t = { src: skin, name: '新客户.png', slim: false, opaqueHat: false, old: false }
  assert.deepEqual(byId(dressCharacter(clean, t), 'ra').pos, arm.pos)
  const switched = dressCharacter(clean, { ...t, slim: true })
  assert.equal(byId(switched, 'ra-base').size[0], 3)
  assert.deepEqual(byId(dressCharacter(switched, t), 'ra').pos, arm.pos)
  assert.ok(p.name === secret && p.world.background === texture)
})

test('像素轮廓合并连续行、忽略空洞、镜像反转 UV，配件导回后能更换挂点', () => {
  const rgba = new Uint8ClampedArray(4 * 4 * 4)
  for (const n of [0, 1, 3, 4, 5, 7, 8, 9, 10, 11]) rgba[n * 4 + 3] = 255
  const tiles = silhouette(rgba, 4, 4)
  assert.deepEqual(tiles, [
    { u: 0, v: 0, r: 2, b: 2 },
    { u: 3, v: 0, r: 4, b: 2 },
    { u: 0, v: 2, r: 4, b: 3 },
  ])
  assert.throws(() => silhouette(rgba, 1, 0))
  const stamp = { name: '发夹', texture: { name: '配件.png', id: uid(), src: skin, w: 4, h: 4 }, tiles }
  const settings = pixelOptions(0)
  const mirrored = extrude(stamp, { ...settings, mirror: true })
  assert.deepEqual(mirrored.parts[1].faces.south.uv, [2, 0, 0, 2])
  const p = example(skin)
  const n = appendPixel(p, stamp, settings)
  assert.equal(n.parent, 'head')
  const json = modelJSON(p, modelData(p, [n.id]), '小发夹')
  const model = readModel(JSON.parse(json), true)
  const root = model.parts.find((n) => !n.parent)
  assert.equal(root.mount, 0)
  wearAt(root, 2)
  assert.equal(root.parent, 'body')
  assert.equal(root.mount, 2)
  assert.throws(() => extrude({ ...stamp, tiles: new Array(561).fill(tiles[0]) }, settings))
})

test('换色只修改选中且未共享的像素；方块内层的 12 对接缝均可比对', () => {
  const p = example(skin),
    mask = colorRegion(p, 'head-base', 'skin', 64, 64)
  assert.equal(mask[8 * 64 + 8], 1)
  assert.equal(mask[8 * 64 + 40], 2)
  const pixels = new Uint8ClampedArray([
    110, 40, 10, 255, 110, 40, 10, 255, 110, 40, 10, 0, 110, 40, 10, 254,
  ])
  const { next, count } = replaceHue(
    pixels,
    new Uint8Array([1, 2, 1, 3]),
    '#6e280a',
    '#ff00bb',
    5,
    false,
  )
  assert.equal(count, 1)
  assert.deepEqual([...next.slice(0, 4)], [255, 0, 187, 255])
  assert.deepEqual(next.slice(4), pixels.slice(4))
  const tiles = new Map([['skin', { meta: skinOf(p), canvas: { width: 64, height: 64 } }]])
  assert.equal(edges(byId(p, 'ra-base'), tiles).length, 12)
})

test('组合动作在副本中处理重叠与锁定，跟随、变速和补循环不修改摄影机位', () => {
  const p = example(skin)
  const setup = snapshot(p)
  assert.equal(motions.length, 12)
  let m = mix(p, emptyClip(), [0, 1, 8, 9])
  assert.deepEqual(Object.keys(m.clip.tracks).sort(), ['head', 'll', 'player', 'ra', 'rl'])
  const second = mix(p, m.clip, [3])
  assert.deepEqual(second.conflicts, ['头部'])
  assert.deepEqual(second.clip.tracks.head, m.clip.tracks.head)
  assert.notDeepEqual(mix(p, m.clip, [3], '', true).clip.tracks.head, m.clip.tracks.head)
  assert.deepEqual(p, setup)
  const track = follow(p, m.clip, 'head', base(), 35, false, false, 4)
  assert.equal(track.keys.length, 9)
  assert.ok(track.keys.some((k) => k.framing.center[1] > 19))
  assert.deepEqual(track.keys[0].framing.center, track.keys.at(-1).framing.center)
  putCameraKey(track, m.clip.duration, { ...base(), camera: { ...camera(), yaw: 135 } })
  m.clip.tracks.head.at(-1).scale[1] = 1.2
  assert.deepEqual(openEnds(m.clip), ['head', '@camera'])
  closeLoop(m.clip)
  assert.deepEqual(openEnds(m.clip), [])
  stretch(m.clip, 3)
  assert.equal(track.keys.at(-1).time, 3)
  assert.equal(m.clip.tracks.head.at(-1).time, 3)
  assert.deepEqual(p.camera, setup.camera)
  p.clips = [m.clip]
  replay(p)
  byId(p, 'head').locked = true
  assert.deepEqual(mix(p, emptyClip(), [0]).skipped, ['头部'])
})
test('六套场景和十二件道具都是可编辑部件，工程和整组模型保留灯光，剥离非场景数据', () => {
  assert.equal(sets.length, 6)
  assert.equal(props.length, 12)
  const p = example(skin)
  for (let i = 0; i < sets.length; i++) {
    const kit = makeSet(i)
    replaceSet(p, kit)
    configureSet(p, i)
    assert.equal(p.parts.filter((n) => n.setPiece === 'set').length, 1)
    const copy = replay(p)
    const raw = JSON.parse(modelJSON(copy, modelData(copy, [kit[0].id]), kit[0].name))
    assert.equal(raw.textures.length, 0)
    assert.ok(!('camera' in raw) && !('world' in raw))
    const file = readModel(raw, true)
    assert.equal(file.parts[0].setPiece, 'set')
    assert.deepEqual(
      file.parts.map((n) => n.lamp),
      kit.map((n) => n.lamp),
    )
    assert.ok(file.parts.some((n) => n.kind === 'cube'))
  }
  for (let i = 0; i < props.length; i++) {
    const piece = makeProp(i)
    p.parts.push(...piece)
    assert.equal(arrangeRoot(p, piece.at(-1).id).id, piece[0].id)
  }
  checkProject(p)
  const set = snapshot(p)
  sceneLayer(set, 'set')
  assert.ok(byId(set, 'player').hidden)
  const portrait = snapshot(p)
  sceneLayer(portrait, 'subject')
  assert.ok(portrait.parts.filter((n) => n.setPiece).every((n) => n.hidden))
  assert.ok(!byId(p, 'player').hidden)
  const head = snapshot(p)
  sceneLayer(head, 'part', 'head')
  assert.ok(byId(head, 'body').hidden && !byId(head, 'head-base').hidden)
  const lamp = p.parts.find((n) => n.lamp)
  lamp.lamp.power = -1
  assert.throws(() => checkProject(p), /光源/)
})
test('再次渲染时保留非标准尺寸，切换不同宽高比机位时重新计算', () => {
  const saved = { width: 955, height: 444 }
  assert.deepEqual(renderSize('955:444', 1, saved), [955, 444])
  assert.deepEqual(renderSize('1910:888', 1, saved), [955, 444])
  assert.deepEqual(renderSize('自由', 955 / 444, saved), [955, 444])
  assert.deepEqual(renderSize('16:9', 1, saved), [1920, 1080])
  assert.deepEqual(renderSize('自由', 0.001), [64, 4096])
  assert.deepEqual(renderSize('自由', 64), [4096, 64])
})

test('自定义构图、图片渲染与超采样尺寸设有边界', () => {
  const p = example(skin)
  p.camera.frame = ratioLabel(955, 444)
  assert.equal(ratioLabel(3840, 2160), '16:9')
  assert.deepEqual(frameSize(9 / 16), [1080, 1920])
  for (const t of ['0:3', '0:0', '9999:1', '900:0', '12px', 'a:b']) assert.ok(!validRatio(t))
  const o = (p.render = {
    width: 3840,
    height: 2160,
    quality: 95,
    format: 'webp',
    backdrop: 'original',
    high: true,
    effects: false,
    shadows: true,
  })
  assert.ok(validRender(o))
  assert.equal(sampleScale(o) * o.width, 4096)
  assert.equal(sampleScale({ ...o, width: 1280, height: 720 }), 2)
  assert.throws(() => sampleScale(o, 2048))
  assert.deepEqual(replay(p).render, o)
  assert.equal(replay(p).camera.frame, '955:444')
  p.render.quality = 150
  assert.throws(() => checkProject(p))
})

test('持物图鉴按图集顺序筛选，名称与类别都可用于搜索', () => {
  assert.equal(inventory('全部', '').length, 666)
  assert.equal(itemName(1153), '三叉戟')
  assert.deepEqual(inventory('武器', '三叉戟'), [1153])
  assert.equal(itemName(inventory('食物', '蛋糕')[0]), '蛋糕')
  assert.equal(inventory('全部', '钻石剑').length, 1)
  assert.equal(itemName(639 + 8 * 26 + 12), '蜘蛛眼')
  assert.deepEqual(inventory('装备', '盾牌'), [639 + 18 * 26 + 21])
  assert.deepEqual(inventory('装饰', '灯笼'), [639 + 20 * 26 + 17, 639 + 20 * 26 + 18])
  assert.deepEqual(inventory('工具', '望远镜'), [639 + 22 * 26 + 15])
  assert.deepEqual(inventory('全部', '粉红色蜡烛'), [639 + 21 * 26 + 25])
  assert.equal(inventory('药水', '药水').length, 126)
})
