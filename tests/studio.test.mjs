import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { example, node, zero } from '../src/project.ts'
import { fromBB, toBB } from '../src/blockbench.ts'
import { isBedrock, fromBedrock } from '../src/bedrock.ts'
import { checkProject, projectJSON } from '../src/storage.ts'
import { find, worldMatrix, keyframe } from '../src/actions.ts'
import { groupParts, ungroup, selectionRoots } from '../src/grouping.ts'
import { mirrorUV } from '../src/uv.ts'
import { lensPoint } from '../src/stage.ts'
import { crown } from '../tools/crown.mjs'

const src =
  'data:image/png;base64,' +
  readFileSync(new URL('../public/Default.png', import.meta.url)).toString('base64')
test('方块配件的贴图和分组能再次导出', () => {
  const initial = crown()
  const { project, warnings } = fromBB(initial, '星翼王冠.bbmodel')
  assert.deepEqual(warnings, [])
  assert.equal(project.parts.filter((n) => n.kind === 'cube').length, 27)
  const result = toBB(project, () => assert.fail('配件不应丢失贴图'))
  assert.equal(result.elements.length, initial.elements.length)
  assert.equal(result.groups.length, initial.groups.length)
  assert.equal(result.textures[0].source, initial.textures[0].source)
})
test('基岩版方块坐标、骨骼层级和每面 UV', () => {
  const data = {
    'minecraft:geometry': [
      {
        description: { texture_width: 64, texture_height: 64 },
        bones: [
          {
            name: 'arm',
            parent: 'body',
            pivot: [-5, 11, 0],
            rotation: [0, 0, 5],
            cubes: [
              {
                origin: [-8, 0, -2],
                size: [4, 12, 4],
                uv: { north: { uv: [44, 20], uv_size: [4, 12] } },
              },
            ],
          },
          {
            name: 'body',
            pivot: [0, 6, 0],
            cubes: [{ origin: [-4, 0, -2], size: [8, 12, 4], uv: [16, 16] }],
          },
        ],
      },
    ],
  }
  assert.equal(isBedrock(data), true)
  const { project, warnings } = fromBedrock(data, 'demo.geo.json', new Map([['skin.png', src]]))
  assert.equal(warnings.length, 0)
  const arm = project.parts.find((n) => n.name === 'arm')
  assert.deepEqual(arm.pos, [5, 5, 0])
  assert.equal(find(project, arm.parent).name, 'body')
  const cube = project.parts.find((n) => n.parent === arm.id)
  assert.deepEqual(cube.faces.north.uv, [44, 20, 48, 32])
  assert.equal(cube.faces.south.off, true)
  checkProject(JSON.parse(projectJSON(project)))
  data['minecraft:geometry'][0].bones[1].parent = 'arm'
  assert.throws(() => fromBedrock(data, 'demo.geo.json', new Map()), /父子|循环/)
})
test('分组、解散和多选保持子部件位置与关键帧', () => {
  const p = example(src)
  const a = node('A', 'head', { pos: [-2, 5, 0], kind: 'cube' }),
    b = node('B', 'head', { pos: [2, 5, 0], kind: 'cube' })
  p.parts.push(a, b)
  keyframe(p.clips[0], a.id, 0, a)
  assert.deepEqual(selectionRoots(p, ['head', a.id, b.id]), ['head'])
  const before = worldMatrix(p.parts, a.id).elements
  const group = groupParts(p, [a.id, b.id])
  assert.equal(a.parent, group)
  assert.deepEqual(p.clips[0].tracks[a.id][0].pos, [-2, 0, 0])
  assert.ok(worldMatrix(p.parts, a.id).elements.every((v, i) => Math.abs(v - before[i]) < 1e-6))
  ungroup(p, group)
  assert.equal(a.parent, 'head')
  assert.deepEqual(a.pos, [-2, 5, 0])
  assert.deepEqual(p.clips[0].tracks[a.id][0].pos, a.pos)
})
test('镜像按身体部件对应，脸不会画到帽子层', () => {
  const p = example(src)
  assert.deepEqual(mirrorUV(p, 'head-base', 'south', 8.5, 11.5), [15.5, 11.5])
  assert.deepEqual(mirrorUV(p, 'ra-base', 'south', 44.5, 20.5), [39.5, 52.5])
  assert.deepEqual(mirrorUV(p, 'la-base', 'south', 39.5, 52.5), [44.5, 20.5])
})
test('畸变的采样边界包含在扩展画幅内', () => {
  for (const k of [-1, -0.4, 0, 0.3, 0.83, 1]) {
    const limit = Math.max(1, lensPoint(1, 1, k).x) + 0.002
    for (let i = -10; i <= 10; i++)
      for (let j = -10; j <= 10; j++) {
        const { x, y } = lensPoint(i / 10, j / 10, k)
        assert.ok(Math.abs(x) <= limit && Math.abs(y) <= limit)
      }
  }
})
