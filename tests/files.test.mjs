import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { example, blank, node, emptyClip } from '../src/project.ts'
import { projectJSON, readProject, parseData, checkProject } from '../src/storage.ts'
import { modelJSON, modelData, readModel } from '../src/mcmodel.ts'
import { generator, nativeKind, readHeader, collectSources } from '../src/provenance.ts'
import { captureWorkspace, restoreWorkspace, session as s } from '../src/session.ts'
import { find, reparent, removeNode, samplePart, waveClip } from '../src/actions.ts'
import { ungroup } from '../src/grouping.ts'

const load = (name) => parseData(readFileSync(new URL('../examples/' + name, import.meta.url), 'utf8'))
const sample = () => readProject(load('星翼晴空.mccag3d')).project
const crown = () => load('星翼王冠.mcmodel')
const skin =
  'data:image/png;base64,' +
  readFileSync(new URL('../public/Default.png', import.meta.url)).toString('base64')

test('工程文件头便于阅读，旧项目首次保存补齐来源，再次保存不改变工程编号', () => {
  const legacy = example(skin)
  delete legacy.identity
  const { project } = readProject(JSON.parse(JSON.stringify(legacy)))
  assert.match(project.identity.projectId, /^[0-9a-f-]{36}$/)
  const text = projectJSON(project)
  assert.match(text.slice(0, 220), /MCCAG 3D/)
  assert.ok(text.slice(0, 220).includes('https://3d.mccag.cn/'))
  const file = parseData('\ufeff' + text)
  assert.ok(!('author' in file.identity))
  assert.equal(readHeader(file).format, 'mccag3d')
  const p = readProject(file).project
  p.identity.author = '星云工作室'
  p.name = '重命名后'
  const newer = JSON.parse(projectJSON(p))
  assert.equal(newer.identity.author, '星云工作室')
  assert.equal(newer.identity.projectId, project.identity.projectId)
  assert.equal(newer.identity.createdAt, project.identity.createdAt)
  assert.notEqual(blank().identity.projectId, p.identity.projectId)
  assert.equal(newer.generator.version, generator.version)
})
test('保存全部场景数据，并恢复动画时间和选择，过滤临时播放和个人界面偏好', () => {
  const p = sample()
  p.clips.unshift(emptyClip())
  p.still = { id: p.clips[1].id, time: 0.45 }
  p.world.background = skin
  p.world.sky = 'image'
  p.output = { format: 'gif', size: 512, fps: 12, alpha: false, stand: true }
  Object.assign(s, {
    mode: 'animate',
    tool: 'rotate',
    selected: 'ra',
    activeClip: 1,
    time: 0.45,
    loop: false,
    playing: true,
    theme: 'night',
    ink: '#00ddcc',
    radius: 9,
  })
  const text = projectJSON(p, captureWorkspace(p))
  assert.doesNotMatch(text, /"playing"|"theme"|"accent"/)
  const { project, workspace } = readProject(JSON.parse(text))
  assert.deepEqual(project, p)
  Object.assign(s, { mode: 'model', selected: 'head', theme: 'day', activeClip: 0, time: 0, loop: true })
  restoreWorkspace(project, workspace)
  assert.deepEqual(
    [s.mode, s.selected, s.activeClip, s.time, s.loop, s.playing, s.theme],
    ['animate', 'ra', 1, 0.45, false, false, 'day'],
  )
  restoreWorkspace(project, {
    ...workspace,
    tool: 'not-a-tool',
    time: Infinity,
    selected: 'bogus',
    extra: ['n/a'],
    ink: '<script>',
  })
  assert.equal(s.tool, 'rotate')
  assert.equal(s.time, 0)
  assert.equal(s.ink, '#00ddcc')
  assert.equal(s.extra.size, 0)
})
test('只导出所选配件和实际使用的贴图，保留来源且不包含皮肤、时间轴和摄影数据', () => {
  const p = sample()
  const group = p.parts.find((n) => n.name === '星翼王冠')
  const before = structuredClone(p)
  const model = modelData(p, [group.id, p.parts.find((n) => n.parent === group.id).id])
  const file = JSON.parse(modelJSON(p, model, group.name))
  assert.equal(file.format, 'mcmodel')
  assert.equal(file.identity.sourceProjectId, p.identity.projectId)
  assert.equal(file.identity.author, p.identity.author)
  assert.notEqual(file.identity.modelId, JSON.parse(modelJSON(p, model)).identity.modelId)
  assert.equal(file.parts.length, 32)
  assert.equal(file.textures.length, 1)
  assert.deepEqual(file.parts.find((n) => !n.parent).pos, [0, 0, 0])
  assert.ok(!JSON.stringify(file).includes(p.textures[0].src))
  for (const key of [
    'clips',
    'world',
    'camera',
    'framing',
    'still',
    'workspace',
    'shots',
    'output',
    'v',
  ])
    assert.equal(Object.hasOwn(file, key), false)
  assert.deepEqual(p, before)
  assert.equal(crown().identity.sourceProjectId, p.identity.projectId)
  assert.equal(readModel(file).parts.length, 32)
})
test('独立打开保留皮肤骨骼，重复挂载会重建所有节点和纹理引用', () => {
  const p = example(skin, true)
  const data = JSON.parse(modelJSON(p, modelData(p)))
  const opened = readModel(data)
  assert.equal(opened.slim, true)
  assert.equal(find(opened, 'ra').role, 'ra')
  assert.equal(opened.textures[0].id, 'skin')
  const a = readModel(data, true),
    b = readModel(data, true)
  assert.equal(a.parts.filter((n) => n.role).length, 0)
  assert.notEqual(a.textures[0].id, b.textures[0].id)
  assert.ok(a.parts.every((n) => !find(b, n.id)))
  p.parts.push(...a.parts, ...b.parts)
  p.textures.push(...a.textures, ...b.textures)
  checkProject(p)
  assert.equal(collectSources(p.parts).length, 1)
  assert.equal(JSON.parse(projectJSON(p)).sources[0].modelId, data.identity.modelId)
})
test('模型重新分组、移出部件和再次分享后仍能追溯原始模型', () => {
  const m = crown(),
    p = readModel(m)
  const root = p.parts.find((n) => n.parent === null)
  const cube = p.parts.find((n) => n.kind === 'cube')
  assert.ok(cube)
  reparent(p, cube.id, null)
  assert.equal(cube.origins[0].modelId, m.identity.modelId)
  ungroup(p, root.id)
  assert.equal(collectSources(p.parts).length, 1)
  const next = JSON.parse(modelJSON(p, modelData(p, [cube.id])))
  assert.equal(next.sources[0].modelId, m.identity.modelId)
  assert.equal(next.identity.sourceProjectId, p.identity.projectId)
  const reload = readModel(next)
  assert.equal(collectSources(reload.parts).length, 2)
  removeNode(reload, reload.parts[0].id)
  assert.deepEqual(collectSources(reload.parts), [])
})
test('以当前动画帧导出静态模型，不修改原始动作；跨分组选择保留父级变换', () => {
  const p = example(skin),
    clip = waveClip(p)
  const original = structuredClone(p)
  const out = modelData(p, undefined, { clip, time: 0.45 })
  assert.deepEqual(find(out, 'ra').rot, samplePart(find(p, 'ra'), clip, 0.45).rot)
  assert.deepEqual(original, p)
  const a = node('星', 'head', { kind: 'cube' }),
    b = node('月', 'la', { kind: 'cube' })
  p.parts.push(a, b)
  const exportTwo = modelData(p, [a.id, b.id])
  assert.equal(exportTwo.parts.filter((n) => n.kind === 'cube').length, 2)
  assert.equal(exportTwo.textures.length, 0)
  assert.equal(
    exportTwo.parts.some((n) => n.role),
    false,
  )
  checkProject(readModel(JSON.parse(modelJSON(p, exportTwo))))
})
test('拒绝后缀不匹配、未知版本、外链贴图和异常层级', () => {
  const raw = crown()
  assert.equal(nativeKind(raw, 'MODEL.MCMODEL'), 'mcmodel')
  assert.throws(() => nativeKind(raw, 'model.mccag3d'), /后缀/)
  assert.throws(() => readProject(raw), /模型/)
  assert.throws(() => readModel({ ...raw, formatVersion: 999 }), /版本/)
  assert.throws(() => readModel({ ...raw, identity: { ...raw.identity, modelId: 'bogus' } }), /来源/)
  assert.throws(
    () => readModel({ ...raw, generator: { ...raw.generator, website: 'https://example.org' } }),
    /来源/,
  )
  assert.throws(
    () => readModel({ ...raw, textures: [{ ...raw.textures[0], src: 'https://example.org/img.png' }] }),
    /PNG/,
  )
  const p = sample()
  assert.throws(() => modelJSON(p, modelData(p), '模型', '乱\n名'), /署名/)
  p.parts[0].parent = p.parts[0].id
  assert.throws(() => projectJSON(p), /层级/)
})
