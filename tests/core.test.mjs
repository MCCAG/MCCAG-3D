import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { camera, example, one, zero, node, boxUV } from '../src/project.ts'
import { checkProject, projectJSON, readProject, History } from '../src/storage.ts'
import {
  pivot,
  reparent,
  worldMatrix,
  duplicate,
  samplePart,
  keyframe,
  waveClip,
} from '../src/actions.ts'
import { fromBB, toBB } from '../src/blockbench.ts'
const data =
  'data:image/png;base64,' +
  readFileSync(new URL('../public/Default.png', import.meta.url)).toString('base64')
const build = () => example(data)
test('示例工程可以无损保存和打开', () => {
  const p = build()
  assert.deepEqual(readProject(JSON.parse(projectJSON(p))).project, p)
  const h = new History()
  h.begin(p)
  p.camera.lens = 65
  h.commit(p)
  const prev = h.travel(p, true)
  assert.equal(prev.camera.lens, 0)
  assert.equal(h.travel(prev, false).camera.lens, 65)
})
test('变更轴心保留模型的世界坐标，层级变更不能产生循环', () => {
  const p = build(),
    head = p.parts.find((n) => n.id === 'head')
  const m = () => worldMatrix(p.parts, 'head-base').elements
  const before = m()
  pivot(p, head, [1, 26, 1])
  assert.ok(m().every((v, i) => Math.abs(v - before[i]) < 0.002))
  assert.throws(() => reparent(p, 'player', 'head'), /子级/)
  reparent(p, 'head', 'body')
  assert.ok(m().every((v, i) => Math.abs(v - before[i]) < 0.002))
})
test('左右镜像复制出独立部件并保留原件', () => {
  const p = build()
  const id = duplicate(p, 'ra', true),
    c = p.parts.find((n) => n.id === id)
  assert.equal(c.pos[0], 6)
  assert.equal(p.parts.filter((n) => n.parent === id).length, 2)
  assert.equal(p.parts.find((n) => n.id === 'ra').pos[0], -6)
  checkProject(JSON.parse(projectJSON(p)))
})
test('时间线支持定格、线性插值和姿势覆写', () => {
  const p = build(),
    c = p.clips[0],
    n = p.parts[0]
  keyframe(c, n.id, 0, n, 'linear')
  keyframe(c, n.id, 1, { ...n, rot: [0, 90, 0] })
  assert.equal(samplePart(n, c, 0.5).rot[1], 45)
  keyframe(c, n.id, 0, n, 'step')
  assert.equal(samplePart(n, c, 0.5).rot[1], 0)
  assert.equal(c.tracks[n.id].length, 2)
})
test('Blockbench 4.x 嵌套分组、独立纹理和旧旋转方向', () => {
  const { project: p } = fromBB(
    {
      meta: { format_version: '4.12', box_uv: true },
      resolution: { width: 64, height: 64 },
      textures: [{ name: 'test', source: data }],
      outliner: [{ name: '骨骼', uuid: 'g1', origin: [1, 4, 2], children: ['cube'] }],
      elements: [{ from: [0, 0, 0], to: [4, 4, 4], origin: [1, 1, 1], uuid: 'cube', uv_offset: [2, 2] }],
      animations: [
        {
          length: 1,
          animators: {
            g1: {
              keyframes: [
                { channel: 'rotation', time: 0, data_points: [{ x: '15', y: '-10', z: '0' }] },
              ],
            },
          },
        },
      ],
    },
    '样例.bbmodel',
  )
  const [g, c] = p.parts
  assert.equal(c.parent, g.id)
  assert.deepEqual(c.pos, [0, -3, -1])
  assert.deepEqual(c.faces.north.uv, [6, 6, 10, 10])
  assert.equal(c.faces.up.texture, p.textures[0].id)
  assert.deepEqual(p.clips[0].tracks[g.id][0].rot, [-15, 10, 0])
})
test('Blockbench 5.x 往返保留分组、六面贴图和骨骼动作', () => {
  const p = build()
  p.clips = [waveClip(p)]
  const out = toBB(p, () => {
    throw Error('unexpected solid')
  })
  const { project: back, warnings } = fromBB(out, 'p.bbmodel')
  assert.deepEqual(warnings, [])
  assert.equal(back.parts.length, p.parts.length)
  assert.equal(back.textures[0].src, data)
  const arm = back.parts.find((n) => n.name === '右臂')
  assert.deepEqual(
    back.clips[0].tracks[arm.id].map((k) => k.rot),
    p.clips[0].tracks.ra.map((k) => k.rot),
  )
  const head = back.parts.find((n) => n.name === '头部内层')
  assert.deepEqual(head.faces.south.uv, [8, 8, 16, 16])
  assert.deepEqual(head.size, [10.24, 10.24, 10.24])
})
test('拒绝外链纹理、循环引用和非数值参数', () => {
  const p = build()
  p.textures[0].src = 'https://example.org/skin.png'
  assert.throws(() => checkProject(p), /PNG/)
  p.textures[0].src = data
  p.parts[0].parent = 'head'
  assert.throws(() => checkProject(p), /层级/)
  p.parts[0].parent = null
  p.camera.zoom = NaN
  assert.throws(() => checkProject(p), /镜头/)
})
