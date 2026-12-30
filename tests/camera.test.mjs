import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, camera, emptyClip } from '../src/project.ts'
import { checkProject, projectJSON, readProject } from '../src/storage.ts'
import { captureWorkspace, restoreWorkspace, session, editingCamera } from '../src/session.ts'
import {
  copyView,
  ensureCamera,
  findCameraKey,
  hasMotion,
  putCameraKey,
  removeCameraKey,
  sampleCamera,
  presetMotion,
  setFrame,
} from '../src/cameraMotion.ts'

const framing = () => ({ center: [0, 16, 0], span: 32, floor: 0 })
const create = () => ensureCamera(emptyClip(), camera(), framing())
const view = (c = {}) => ({ camera: { ...camera(), ...c }, framing: framing() })

test('旧工程的首次取景复制到当前片段，摄影、相邻片段、取样结果互不改写', () => {
  const p = blank()
  p.framing = framing()
  const old = readProject(JSON.parse(projectJSON(p))).project
  const clip = old.clips[0]
  assert.equal(clip.camera, undefined)
  const first = ensureCamera(clip, old.camera, old.framing)
  const second = ensureCamera(emptyClip(), old.camera, old.framing)
  first.base.framing.center[1] = 2
  first.base.camera.yaw = -80
  assert.deepEqual(second.base, view())
  assert.deepEqual({ camera: old.camera, framing: old.framing }, view())
  assert.equal(ensureCamera(clip, camera(), framing()), first)
  const frame = sampleCamera(first, 0)
  frame.camera.fov = 90
  frame.framing.center[1] = 1
  assert.equal(first.base.camera.fov, 33)
  assert.equal(first.base.framing.center[1], 2)
})
test('在后半段首次调整自动保留首帧，更新保留过渡，删除末帧保留静态机位', () => {
  const clip = emptyClip()
  const track = ensureCamera(clip, camera(), framing())
  const changed = view({ yaw: -35 })
  putCameraKey(track, 1.8, changed)
  changed.camera.yaw = 140
  assert.equal(hasMotion(clip), true)
  assert.equal(sampleCamera(track, -1).camera.yaw, 25)
  assert.equal(sampleCamera(track, 2).camera.yaw, -35)
  putCameraKey(track, 0.75, view({ yaw: 20 }), 'linear')
  putCameraKey(track, 0.75001, view({ yaw: 10 }))
  assert.deepEqual(
    track.keys.map((k) => k.time),
    [0, 0.75, 1.8],
  )
  assert.equal(findCameraKey(track, 0.75).ease, 'linear')
  assert.equal(sampleCamera(track, 0.75).camera.yaw, 10)
  removeCameraKey(track, 0.75)
  removeCameraKey(track, 0)
  assert.equal(hasMotion(clip), false)
  removeCameraKey(track, 1.8)
  assert.equal(sampleCamera(track, 0).camera.yaw, -35)
  assert.throws(() => removeCameraKey(track, 0), /镜头关键帧/)
})
test('角度走最短路径，视角、畸变、缩放、平移和取景中心随时间平滑插值', () => {
  const track = create()
  const from = view({ yaw: 170, roll: -170, pitch: -40, zoom: 80, lens: -60, fov: 20, x: -5, y: 10 })
  const to = view({
    yaw: -170,
    roll: 170,
    pitch: 60,
    zoom: 140,
    lens: 90,
    fov: 80,
    x: 15,
    y: 20,
    kind: 'ortho',
  })
  to.framing = { center: [8, 24, 4], span: 16, floor: 2 }
  putCameraKey(track, 0, from, 'linear')
  putCameraKey(track, 2, to)
  const mid = sampleCamera(track, 1)
  assert.deepEqual(mid.camera, {
    ...camera(),
    yaw: -180,
    roll: -180,
    pitch: 10,
    zoom: 110,
    lens: 15,
    fov: 50,
    x: 5,
    y: 15,
  })
  assert.deepEqual(mid.framing, { center: [4, 20, 2], span: 24, floor: 1 })
  assert.deepEqual(sampleCamera(track, 2), to)
  assert.equal(sampleCamera(track, 0.5).camera.yaw, 175)
  track.keys[0].ease = 'smooth'
  assert.equal(sampleCamera(track, 0.5).camera.yaw, 173.125)
  track.keys[0].ease = 'step'
  assert.deepEqual(sampleCamera(track, 1.99), from)
  assert.deepEqual(sampleCamera(track, 2), to)
})
test('三种运镜预设可循环，整段画幅统一，重复套用不会覆盖已有镜头', () => {
  for (const kind of ['spin', 'orbit', 'push']) {
    const track = create()
    presetMotion(track, 2, kind)
    assert.deepEqual(sampleCamera(track, 0), sampleCamera(track, 2))
    assert.notDeepEqual(sampleCamera(track, 0), sampleCamera(track, 1))
    if (kind === 'spin') {
      assert.deepEqual(
        track.keys.map((k) => k.camera.yaw),
        [25, 115, -155, -65, 25],
      )
      assert.equal(sampleCamera(track, 0.75).camera.yaw, 160)
    }
    const before = structuredClone(track)
    assert.throws(() => presetMotion(track, 2, kind), /已存在/)
    assert.deepEqual(track, before)
    setFrame(track, '9:16')
    putCameraKey(track, 0.7, view({ frame: '16:9' }))
    assert.ok(track.keys.every((k) => k.camera.frame === '9:16'))
    assert.equal(track.base.camera.frame, '9:16')
    assert.equal(sampleCamera(track, 0.63).camera.frame, '9:16')
  }
})
test('工程保存镜头帧、动画出图配置和工作轨，拒绝损坏或越界的镜头', () => {
  const p = blank(),
    clip = p.clips[0]
  const track = ensureCamera(clip, p.camera, framing())
  presetMotion(track, clip.duration, 'orbit')
  clip.output = { format: 'gif', size: 384, fps: 20, stand: true, alpha: false }
  Object.assign(session, { mode: 'animate', track: 'camera', tool: 'pan', time: 0.71, activeClip: 0 })
  const stored = readProject(JSON.parse(projectJSON(p, captureWorkspace(p))))
  Object.assign(session, { mode: 'photo', track: 'parts', time: 0 })
  restoreWorkspace(stored.project, stored.workspace)
  assert.equal(editingCamera(), true)
  assert.equal(session.time, 0.71)
  assert.equal(session.tool, 'pan')
  assert.deepEqual(stored.project.clips[0], clip)
  assert.equal(stored.project.output, undefined)
  const bad = [
    (t) => (t.keys[1].time = 0),
    (t) => (t.keys[2].time = 2.001),
    (t) => (t.keys[1].camera.yaw = 181),
    (t) => (t.keys[1].camera.fov = Infinity),
    (t) => (t.keys[1].camera.frame = '3:4'),
    (t) => (t.keys[1].ease = 'invalid'),
    (t) => (t.keys[0].framing.span = 0),
    (t) => (t.base.camera.kind = 'invalid'),
    (t) => t.base.framing.center.pop(),
    (t) => (t.keys = Array(4001).fill(t.keys[0])),
  ]
  for (const mutate of bad) {
    const next = structuredClone(p)
    mutate(next.clips[0].camera)
    assert.throws(() => checkProject(next), /镜头/)
  }
  const other = copyView(track.keys[0])
  assert.deepEqual(Object.keys(other), ['camera', 'framing'])
})

test('导入非整毫秒片段，末尾的镜头帧不会超出时长', () => {
  const p = blank()
  const clip = p.clips[0]
  clip.duration = 1.2348
  const track = ensureCamera(clip, p.camera, framing())
  presetMotion(track, clip.duration, 'spin')
  assert.equal(track.keys.at(-1).time, clip.duration)
  assert.doesNotThrow(() => projectJSON(p))
})
