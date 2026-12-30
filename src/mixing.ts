import { Vector3 } from 'three'
import { clamp, round, vec, transform } from './project.ts'
import type { CameraView, Project, Clip, Transform, V3 } from './project.ts'
import { find, keyframe, locked, samplePart, worldMatrix } from './actions.ts'
import { putCameraKey, copyView, sampleCamera } from './cameraMotion.ts'

type Motion = (v: Transform, step: number, side: number) => void
interface Gesture {
  name: string
  tracks: string[]
  set: Motion
}
const turn = (v: Transform, axis: number, add: number) => (v.rot[axis] += add)
const wave = (v: Transform, k: number, sign: number) => {
  v.rot = [-145, -sign * 10, sign * [32, 9, 48, 9, 32][k]]
}
export const motions: Gesture[] = [
  { name: '点头', tracks: ['head'], set: (v, k) => turn(v, 0, [0, 16, -5, 10, 0][k]) },
  { name: '右手挥手', tracks: ['ra'], set: wave },
  { name: '左手挥手', tracks: ['la'], set: wave },
  { name: '摇头', tracks: ['head'], set: (v, k) => turn(v, 1, [0, 22, 0, -22, 0][k]) },
  { name: '歪头', tracks: ['head'], set: (v, k) => turn(v, 2, [0, -13, -14, 4, 0][k]) },
  {
    name: '双手欢呼',
    tracks: ['ra', 'la'],
    set: (v, k, d) => {
      v.rot = [-10, d * -7, d * [-18, -142, -130, -154, -18][k]]
    },
  },
  {
    name: '拍手',
    tracks: ['la', 'ra'],
    set: (v, k, d) => {
      v.rot = [-78, d * [-16, 34, -16, 34, -16][k], d * 4]
    },
  },
  {
    name: '摆臂',
    tracks: ['la', 'ra'],
    set: (v, k, d) => {
      v.rot = [d * [30, 0, -30, 0, 30][k], 0, -d * 5]
    },
  },
  {
    name: '迈步',
    tracks: ['rl', 'll'],
    set: (v, k, d) => {
      v.rot = [d * [-33, 0, 33, 0, -33][k], 0, -d * 3]
    },
  },
  {
    name: '跳跃',
    tracks: ['player'],
    set: (v, k) => {
      v.pos[1] += [0, 2, 6.2, 2, 0][k]
    },
  },
  {
    name: '左右摇摆',
    tracks: ['player'],
    set: (v, k) => {
      v.pos[0] += [0, -3, 0, 3, 0][k]
    },
  },
  { name: '转身', tracks: ['player'], set: (v, k) => turn(v, 1, 90 * k) },
]
export function mix(p: Project, original: Clip, ids: number[], prefix = '', replace = false) {
  const clip = structuredClone(original),
    conflicts = new Set<string>(),
    skipped = new Set<string>()
  const touched = new Set<string>()
  for (const index of ids) {
    const motion = motions[index]
    if (!motion) continue
    for (const name of motion.tracks) {
      const id = prefix + name,
        n = find(p, id)
      if (!n || locked(p, n)) {
        skipped.add(n?.name ?? '缺少骨骼')
        continue
      }
      if (clip.tracks[id]?.length) {
        conflicts.add(n.name)
        if (!replace) continue
      }
      touched.add(n.name)
      clip.tracks[id] = []
      for (let k = 0; k <= 4; k++) {
        const t = transform(n)
        motion.set(t, k, name[0] === 'l' ? -1 : 1)
        keyframe(clip, id, (k * clip.duration) / 4, t, index === 11 ? 'linear' : 'smooth')
      }
    }
  }
  return { clip, conflicts: [...conflicts], touched: [...touched], skipped: [...skipped] }
}
const difference = (a: number, b: number) => Math.abs(a - b) > 0.0005
const turnDiff = (a: number, b: number) => Math.abs(Math.sin(((a - b) * Math.PI) / 360)) > 0.00001
const vecDiff = (a: V3, b: V3, angle = false) =>
  a.some((n, i) => (angle ? turnDiff : difference)(n, b[i]))
export function openEnds(clip: Clip) {
  const tracks = Object.keys(clip.tracks).filter((id) => {
    const list = clip.tracks[id]
    if (list.length < 2) return false
    const first = list[0],
      last = list.at(-1)!
    return (
      vecDiff(first.pos, last.pos) ||
      vecDiff(first.rot, last.rot, true) ||
      vecDiff(first.scale, last.scale)
    )
  })
  const cam = clip.camera
  if (cam && cam.keys.length > 1) {
    const a = cam.keys[0],
      b = cam.keys.at(-1)!
    if (
      vecDiff(a.framing.center, b.framing.center) ||
      difference(a.framing.span, b.framing.span) ||
      difference(a.framing.floor, b.framing.floor) ||
      a.camera.kind !== b.camera.kind ||
      (['yaw', 'pitch', 'roll'] as const).some((k) => turnDiff(a.camera[k], b.camera[k])) ||
      (['fov', 'lens', 'x', 'y', 'zoom'] as const).some((k) => difference(a.camera[k], b.camera[k]))
    )
      tracks.push('@camera')
  }
  return tracks
}
export function stretch(clip: Clip, seconds: number) {
  const next = clamp(seconds, 0.05, 600)
  const ratio = next / clip.duration
  for (const key of [...Object.values(clip.tracks).flat(), ...(clip.camera?.keys ?? [])])
    key.time = Math.min(next, key.time * ratio)
  clip.duration = next
}
export function closeLoop(clip: Clip, blend = 0.25) {
  const gaps = openEnds(clip)
  if (!gaps.length) return
  const duration = clip.duration
  const tail = Math.min(600, duration + Math.max(0.05, blend))
  if (tail === duration) stretch(clip, Math.max(0.05, tail - blend))
  clip.duration = tail
  for (const id of gaps) {
    if (id === '@camera') {
      const track = clip.camera!
      track.keys.at(-1)!.ease = 'smooth'
      putCameraKey(track, tail, track.keys[0], 'smooth')
    } else {
      clip.tracks[id].at(-1)!.ease = 'smooth'
      keyframe(clip, id, tail, clip.tracks[id][0], 'smooth')
    }
  }
}
export function targetAt(p: Project, clip: Clip, id: string, t: number) {
  const n = find(p, id)
  if (!n) throw Error('请先选择镜头跟随的部件')
  const body =
    n.kind === 'group' ? p.parts.find((v) => v.parent === id && v.role?.endsWith('-base')) : undefined
  const at = body ?? n
  const chain = []
  let next: typeof n | undefined = at
  while (next) {
    chain.push({ ...next, ...samplePart(next, clip, t) })
    next = find(p, next.parent)
  }
  const point = new Vector3(...(at.kind === 'cube' ? at.center : ([0, 0, 0] as V3)))
  return point.applyMatrix4(worldMatrix(chain, at.id))
}
// Bake an independent camera track. Every key remains editable in the regular timeline.
export function follow(
  p: Project,
  clip: Clip,
  id: string,
  base: CameraView,
  smooth: number,
  center: boolean,
  overlay: boolean,
  fps: number,
) {
  const saved = clip.camera
  const view = copyView(base)
  const anchor = targetAt(p, clip, id, 0)
  if (center) {
    view.framing.center = anchor.toArray()
    view.camera.x = view.camera.y = 0
  }
  const steps = Math.max(1, Math.min(480, Math.round(clip.duration * fps)))
  const path = Array.from({ length: steps + 1 }, (_, i) =>
    targetAt(p, clip, id, (i * clip.duration) / steps),
  )
  const range = Math.round((clamp(smooth, 0, 100) / 100) * Math.min(steps * 0.22, 6))
  const track = (clip.camera = { base: copyView(view), keys: [] } as NonNullable<Clip['camera']>)
  for (let i = 0; i <= steps; i++) {
    const t = (i * clip.duration) / steps
    const pt = new Vector3()
    let weight = 0
    const radius = Math.min(range, i, steps - i)
    for (let j = -radius; j <= radius; j++) {
      const w = radius + 1 - Math.abs(j)
      pt.addScaledVector(path[i + j], w)
      weight += w
    }
    pt.divideScalar(weight).sub(anchor)
    const frame = overlay && saved ? sampleCamera(saved, t) : copyView(view)
    if (overlay && saved && center) {
      const first = sampleCamera(saved, 0)
      frame.framing.center = vec(
        (k) => anchor.getComponent(k) + frame.framing.center[k] - first.framing.center[k],
      )
      frame.camera.x -= first.camera.x
      frame.camera.y -= first.camera.y
    }
    frame.framing.center = vec((k) => round(frame.framing.center[k] + pt.getComponent(k)))
    putCameraKey(track, t, frame, 'linear')
  }
  return track
}
