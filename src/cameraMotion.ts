import { clamp, round, vec } from './project.ts'
import type { CameraKey, CameraState, CameraTrack, CameraView, Clip, Framing, Key } from './project.ts'

export function copyView({ camera, framing }: CameraView): CameraView {
  return { camera: { ...camera }, framing: { ...framing, center: [...framing.center] } }
}

export function ensureCamera(clip: Clip, camera: CameraState, framing: Framing): CameraTrack {
  return (clip.camera ??= { base: copyView({ camera, framing }), keys: [] })
}
export const nearTime = (a: number, b: number) => Math.abs(a - b) < 0.0005
export const findCameraKey = (track: CameraTrack, time: number) =>
  track.keys.find((k) => nearTime(k.time, time))
export function hasMotion(clip: Clip) {
  return (
    (clip.camera?.keys.length ?? 0) > 1 || Object.values(clip.tracks).some((keys) => keys.length > 1)
  )
}
export function setFrame(track: CameraTrack, frame: string) {
  // A single output has one aspect ratio for its entire duration.
  track.base.camera.frame = frame
  for (const key of track.keys) key.camera.frame = frame
}

export function putCameraKey(track: CameraTrack, time: number, view: CameraView, ease?: Key['ease']) {
  // The playhead already snaps to milliseconds and clamps to the clip.
  // A sub-millisecond imported end time must not round beyond its duration.
  const current = findCameraKey(track, time)
  const next = copyView(view)
  next.camera.frame = track.base.camera.frame
  if (current) {
    Object.assign(current, next)
    if (ease) current.ease = ease
    return current
  }
  if (track.keys.length >= 4000) throw Error('镜头轨道最多支持 4000 帧')
  // The first edit may be halfway through a clip. Keep the original view at t=0.
  if (!track.keys.length && time > 0)
    track.keys.push({ ...copyView(track.base), time: 0, ease: 'smooth' })
  const key: CameraKey = { ...next, time, ease: ease ?? 'smooth' }
  const index = track.keys.findIndex((k) => k.time > time)
  if (index < 0) track.keys.push(key)
  else track.keys.splice(index, 0, key)
  return key
}
export function removeCameraKey(track: CameraTrack, time: number) {
  const index = track.keys.findIndex((k) => nearTime(k.time, time))
  if (index < 0) throw Error('请先选中一个镜头关键帧')
  if (track.keys.length === 1) track.base = copyView(track.keys[0])
  track.keys.splice(index, 1)
}

function wrap(deg: number) {
  return ((((deg + 180) % 360) + 360) % 360) - 180
}
export function sampleCamera(track: CameraTrack, time: number): CameraView {
  const keys = track.keys
  if (!keys.length) return copyView(track.base)
  if (time <= keys[0].time) return copyView(keys[0])
  const last = keys[keys.length - 1]
  if (time >= last.time) return copyView(last)
  let lo = 0,
    hi = keys.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (keys[mid].time <= time) lo = mid
    else hi = mid
  }
  const a = keys[lo],
    b = keys[hi]
  if (time === a.time || a.ease === 'step') return copyView(a)
  const u = (time - a.time) / (b.time - a.time)
  const t = a.ease === 'smooth' ? u * u * (3 - 2 * u) : u
  const mix = (x: number, y: number) => x + (y - x) * t
  // Unwrap across the ±180° seam to avoid a nearly full turn on small pans.
  const angle = (x: number, y: number) => wrap(x + (Math.abs(y - x) === 180 ? y - x : wrap(y - x)) * t)
  const from = a.camera,
    to = b.camera
  return {
    camera: {
      kind: from.kind,
      frame: track.base.camera.frame,
      yaw: angle(from.yaw, to.yaw),
      pitch: mix(from.pitch, to.pitch),
      roll: angle(from.roll, to.roll),
      fov: mix(from.fov, to.fov),
      zoom: mix(from.zoom, to.zoom),
      lens: mix(from.lens, to.lens),
      x: mix(from.x, to.x),
      y: mix(from.y, to.y),
    },
    framing: {
      center: vec((i) => mix(a.framing.center[i], b.framing.center[i])),
      span: mix(a.framing.span, b.framing.span),
      floor: mix(a.framing.floor, b.framing.floor),
    },
  }
}

export function presetMotion(track: CameraTrack, duration: number, kind: string) {
  if (track.keys.length) throw Error('已存在镜头帧，可新建片段后使用预设')
  const start = copyView(track.base)
  function key(at: number, params: Partial<CameraState>, ease: Key['ease'] = 'smooth') {
    const view = copyView(start)
    Object.assign(view.camera, params)
    putCameraKey(track, Math.min(duration, round(duration * at)), view, ease)
  }
  const c = start.camera
  if (kind === 'spin') {
    for (let i = 0; i <= 4; i++) key(i / 4, { yaw: round(wrap(c.yaw + i * 90)) }, 'linear')
    return
  }
  key(0, {})
  if (kind === 'push') {
    const zoom = clamp(c.zoom * 1.42, 20, 300)
    key(0.5, { zoom: round(zoom), y: clamp(c.y + 9, -2000, 2000), pitch: clamp(c.pitch - 6, -89, 89) })
  } else {
    key(0.5, {
      yaw: round(wrap(c.yaw - 55)),
      pitch: clamp(c.pitch + 10, -89, 89),
      zoom: round(clamp(c.zoom * 1.1, 20, 300)),
    })
  }
  key(1, {})
}
