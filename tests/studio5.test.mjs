import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { blank, example, node, shapeNames, lampNames, uid } from '../src/project.ts'
import { session as s } from '../src/session.ts'
import { checkProject, projectJSON, readProject, snapshot } from '../src/storage.ts'
import { modelData, modelJSON, readModel } from '../src/mcmodel.ts'
import { shapeGeometry, addShape, mannequins, mannequin } from '../src/shapes.ts'
import { makeSet } from '../src/sets.ts'
import { Brush } from '../src/paint.ts'
import { editStyle } from '../src/styleData.ts'
import { applyLook, changePose } from '../src/avatar.ts'
import { videoDefaults, videoSize, videoSpec } from '../src/videoData.ts'
import { shotSize, savedFrame } from '../src/renderData.ts'
import { arrange, freeSlot, players } from '../src/people.ts'
import { batchCharacter } from '../src/templateData.ts'
import { toBB } from '../src/blockbench.ts'

const skin =
  'data:image/png;base64,' +
  readFileSync(new URL('../public/Default.png', import.meta.url)).toString('base64')
const copy = (p) => readProject(JSON.parse(projectJSON(p))).project
const file = (p) => readModel(JSON.parse(modelJSON(p, modelData(p))))
test('曲面有有效的顶点和贴图，场景圆环是单个有孔网格', () => {
  const p = blank()
  for (const k of Object.keys(shapeNames)) {
    const id = addShape(p, k, '')
    const n = p.parts.find((n) => n.id === id)
    const g = shapeGeometry(n)
    const v = g.getAttribute('position'),
      uv = g.getAttribute('uv')
    assert.ok(v.count >= 4, k)
    assert.equal(v.count, uv.count)
    assert.ok(v.array.every(Number.isFinite))
    assert.ok(
      uv.array.every((v) => v >= -0.001 && v <= 1.001),
      k,
    )
    if (k === 'torus') for (let i = 0; i < v.count; i++) assert.ok(Math.hypot(v.getX(i), v.getY(i)) > 3)
    g.dispose()
  }
  assert.deepEqual(
    file(p).parts.map((n) => n.primitive),
    p.parts.map((n) => n.primitive),
  )
  const candy = makeSet(1).filter((n) => n.primitive?.kind === 'torus')
  assert.equal(candy.length, 1)
  assert.equal(candy[0].primitive.segments, 96)
  const bb = toBB(p, () => ({ id: uid(), name: '色块', w: 64, h: 64, src: skin }))
  assert.equal(bb.elements.filter((e) => e.type === 'mesh').length, Object.keys(shapeNames).length)
  for (const e of bb.elements)
    for (const face of Object.values(e.faces)) {
      assert.equal(face.vertices.length, 3)
      assert.ok(face.vertices.every((id) => e.vertices[id] && face.uv[id]))
    }
  p.parts[0].primitive.segments = 500
  assert.throws(() => checkProject(p), /基础形状/)
})
test('三种人形均为可编辑层级，关节人偶包含独立的肘和膝', () => {
  const p = blank()
  for (const k of Object.keys(mannequins)) {
    const items = mannequin(k)
    assert.ok(items[0].figure)
    assert.equal(items.filter((n) => n.parent === items[0].id).length, 6)
    if (k === 'round') assert.equal(items.filter((n) => /[肘膝]$/.test(n.name)).length, 4)
    p.parts.push(...items)
  }
  assert.equal(file(p).parts.filter((n) => n.figure).length, 3)
  assert.equal(copy(p).parts.length, p.parts.length)
})
test('工程和模型保留四类光源、自发光颜色与亮度，过滤无效参数', () => {
  const p = blank()
  addShape(p, 'torus', '')
  const ring = p.parts[0]
  Object.assign(ring, { emission: 118, emissionColor: '#ffc3be' })
  for (const kind of Object.keys(lampNames)) {
    const lamp = { kind, power: 300, color: '#ffebce', distance: 60 }
    if (kind === 'area') Object.assign(lamp, { width: 12, height: 8.5 })
    if (kind === 'spot') Object.assign(lamp, { angle: 28, softness: 65 })
    p.parts.push(node(kind, null, { lamp, hidden: kind === 'sun', rot: [10, 35, 0] }))
  }
  p.world.lighting = false
  assert.equal(copy(p).world.lighting, false)
  for (const saved of [file(p), copy(p)]) {
    assert.equal(saved.parts[0].emission, 118)
    assert.equal(saved.parts[0].emissionColor, '#ffc3be')
    assert.deepEqual(
      saved.parts.map((n) => n.lamp),
      p.parts.map((n) => n.lamp),
    )
    assert.ok(saved.parts.at(-1).hidden)
  }
  p.parts[1].lamp.width = 0
  assert.throws(() => checkProject(p), /灯光参数/)
})
test('透明 64×64 贴图按面、部件及整张填充，边界不串色', () => {
  const p = example(skin)
  const base = p.parts.find((n) => n.id === 'head-base')
  const data = new Uint8ClampedArray(64 * 64 * 4)
  const tile = {
    canvas: { width: 64, height: 64 },
    meta: p.textures[0],
    texture: {},
    ctx: {
      getImageData() {
        return { data }
      },
      putImageData() {},
    },
  }
  const saved = { ...s }
  try {
    Object.assign(s, { selected: base.id, ink: '#3d4b66', tool: 'fill', mirror: false })
    for (const [scope, count] of [
      ['face', 64],
      ['part', 384],
      ['all', 4096],
    ]) {
      s.paintScope = scope
      data.fill(0)
      const [x, y, x2, y2] = base.faces.south.uv
      new Brush().apply(p, tile, (x + x2) / 128, (y + y2) / 128, false, 'south')
      assert.equal(new Uint32Array(data.buffer).filter((x) => x !== 0).length, count, scope)
    }
  } finally {
    Object.assign(s, saved)
  }
})
test('姿势和仅风格保持横幅机位，整套头像保留海报文案', () => {
  const p = example(skin)
  p.camera.frame = '16:9'
  Object.assign(editStyle(p), { caption: '晴空', subtitle: '工作室' })
  const before = snapshot(p)
  changePose(p, 9)
  assert.deepEqual(p.camera, before.camera)
  const parts = structuredClone(p.parts)
  applyLook(p, 1, true)
  assert.deepEqual(p.parts, parts)
  assert.deepEqual(p.camera, before.camera)
  applyLook(p, 0)
  assert.equal(p.photo.caption, '晴空')
  assert.equal(p.photo.subtitle, '工作室')
})
test('队形与新角色尊重锁定，批量换肤默认排除客人和文字，允许主动保留', () => {
  const p = example(skin),
    hero = players(p)[0]
  hero.pos = [7, 0, 2]
  hero.locked = true
  const camera = structuredClone(p.camera)
  const locked = structuredClone(hero)
  const guest = node('客人', null, { role: 'guest_player', pos: freeSlot(players(p)) })
  assert.notEqual(guest.pos[0], hero.pos[0])
  p.parts.push(guest)
  arrange(p, 1, 25)
  assert.deepEqual(hero, locked)
  assert.deepEqual(camera, p.camera)
  assert.equal(guest.pos[0] - hero.pos[0], 25)
  Object.assign(editStyle(p), { caption: '合影', subtitle: '旧标题', banner: 1 })
  const newSkin = { name: '新皮肤.png', src: skin, slim: p.slim, old: false, opaqueHat: false }
  const only = batchCharacter(p, newSkin)
  assert.equal(players(only).length, 1)
  assert.equal(only.photo.caption + only.photo.subtitle, '')
  assert.equal(only.photo.banner, 0)
  const group = batchCharacter(p, newSkin, true, true)
  assert.equal(players(group).length, 2)
  assert.equal(group.photo.caption, '合影')
  assert.equal(players(p).length, 2)
})
test('按机位画幅输出与视频规格可往返，拒绝不支持的帧率', () => {
  assert.equal(savedFrame('自由', 1280, 720), '16:9')
  assert.deepEqual(shotSize('16:9', 1, { width: 955, height: 444 }), { width: 955, height: 537 })
  assert.deepEqual(shotSize('9:16', 1, { width: 955, height: 444 }), { width: 537, height: 955 })
  const p = blank(),
    clip = p.clips[0]
  clip.video = { ...videoDefaults(), resolution: 2160, fps: 24 }
  const v = videoSpec(copy(p).clips[0])
  assert.deepEqual([v.width, v.height, v.count], [3840, 2160, 48])
  assert.deepEqual(videoSize('9:16', 1080), [1080, 1920])
  assert.deepEqual(videoSize('4:5', 1080), [1080, 1350])
  clip.video.fps = 999
  assert.throws(() => checkProject(p))
})
