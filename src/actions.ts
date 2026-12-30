import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { add, clamp, descendants, node, one, round, sub, transform, uid, vec, zero } from './project.ts'
import type { Clip, Key, Part, Project, Transform, V3 } from './project.ts'
import { uniqueSources } from './provenance.ts'

const rad = Math.PI / 180
const matrix = (p: Transform) =>
  new Matrix4().compose(
    new Vector3(...p.pos),
    new Quaternion().setFromEuler(new Euler(...(p.rot.map((v) => v * rad) as V3), 'ZYX')),
    new Vector3(...p.scale),
  )
const toArray = (v: Vector3): V3 => [round(v.x), round(v.y), round(v.z)]
export const find = (p: Project, id?: string | null) => p.parts.find((n) => n.id === id)
export function locked(p: Project, n?: Part) {
  while (n) {
    if (n.locked) return true
    n = find(p, n.parent)
  }
  return false
}
export function worldMatrix(parts: Part[], id: string | null) {
  const m = new Matrix4()
  for (let i = 0; id && i < parts.length; i++) {
    const n = parts.find((t) => t.id === id)
    if (!n) break
    m.premultiply(matrix(n))
    id = n.parent
  }
  return m
}
export function reparent(p: Project, id: string, newParent: string | null) {
  const n = find(p, id)
  if (!n || newParent === n.parent) return
  if (newParent && descendants(p.parts, id).has(newParent)) throw Error('不能拖到自己的子级')
  if (locked(p, n) || locked(p, find(p, newParent))) throw Error('请先解锁部件')
  if (newParent && find(p, newParent)?.kind !== 'group') throw Error('只能放入分组')
  const a = worldMatrix(p.parts, newParent).invert().multiply(worldMatrix(p.parts, id))
  const pos = new Vector3(),
    rot = new Quaternion(),
    scale = new Vector3()
  a.decompose(pos, rot, scale)
  const rotation = new Euler().setFromQuaternion(rot, 'ZYX')
  const b = {
    pos: toArray(pos),
    scale: toArray(scale),
    rot: vec((i) => round([rotation.x, rotation.y, rotation.z][i] / rad)),
  }
  const reconstructed = matrix(b)
  if (a.elements.some((v, i) => Math.abs(v - reconstructed.elements[i]) > 0.005))
    throw Error('上级缩放不均匀，请先将各轴设为相同比例')
  // When a group is dissolved or a child is moved out of an imported model,
  // keep the credits it used to inherit from its ancestors.
  let ancestor = find(p, n.parent)
  const inherited = [...(n.origins ?? [])]
  while (ancestor && ancestor.id !== newParent) {
    if (ancestor.origins) inherited.push(...ancestor.origins)
    ancestor = find(p, ancestor.parent)
  }
  if (inherited.length) n.origins = uniqueSources(inherited)
  Object.assign(n, b)
  n.parent = newParent
}
export function pivot(p: Project, n: Part, next: V3) {
  const delta = new Vector3(...sub(next, n.pos))
  const inverse = matrix({ ...n, pos: zero() }).invert()
  const local = toArray(delta.applyMatrix4(inverse))
  if (n.kind === 'cube') n.center = sub(n.center, local)
  for (const c of p.parts) if (c.parent === n.id) c.pos = sub(c.pos, local)
  n.pos = next
}
export function makePart(p: Project, selected: string, asGroup = false) {
  if (p.parts.length >= 1024) throw Error('单个工程最多 1024 个部件')
  const target = find(p, selected)
  if (locked(p, target)) throw Error('请先解锁部件')
  let parent = target?.kind === 'group' ? target.id : target?.parent || null
  const head = target?.role === 'head' || parent === 'head'
  const pos: V3 =
    target?.kind === 'cube'
      ? add(add(target.pos, target.center), [0, target.size[1] / 2 + 1, 0])
      : head
        ? [3, 9, 0]
        : parent === 'player'
          ? [0, 35, 0]
          : parent
            ? [0, 5, 0]
            : [0, 2, 0]
  const count = p.parts.filter((n) => n.kind === (asGroup ? 'group' : 'cube') && !n.role).length + 1
  const n = node((asGroup ? '分组 ' : '方块 ') + count, parent, {
    kind: asGroup ? 'group' : 'cube',
    pos: asGroup ? zero() : pos,
    size: head ? [2, 2, 3] : [4, 4, 4],
    color: head ? '#f5b7ac' : '#78acef',
  })
  p.parts.push(n)
  return n.id
}
export function duplicate(p: Project, id: string, mirror = false) {
  const root = find(p, id)
  if (!root) throw Error('先选择一个部件')
  if (locked(p, root)) throw Error('请先解锁部件')
  const ids = descendants(p.parts, id)
  if (p.parts.filter((n) => n.lamp).reduce((c, n) => c + (ids.has(n.id) ? 2 : 1), 0) > 8)
    throw Error('最多 8 盏独立灯光')
  if (p.parts.length + ids.size > 1024) throw Error('单个工程最多 1024 个部件')
  const map = new Map(Array.from(ids, (k) => [k, uid()]))
  const list = structuredClone(p.parts.filter((n) => ids.has(n.id)))
  for (const n of list) {
    const old = n.id
    n.id = map.get(old)!
    delete n.role
    if (old === id) n.name = (n.name + (mirror ? ' · 镜像' : ' · 副本')).slice(0, 75)
    if (n.parent) n.parent = map.get(n.parent) ?? n.parent
    if (mirror) {
      n.pos[0] *= -1
      n.center[0] *= -1
      n.rot[1] *= -1
      n.rot[2] *= -1
      const { east, west } = n.faces
      if (west) n.faces.east = west
      else delete n.faces.east
      if (east) n.faces.west = east
      else delete n.faces.west
      for (const f of Object.values(n.faces))
        if (f) {
          const [a, b, c, d] = f.uv
          f.uv = [c, b, a, d]
          if (f.rotation) f.rotation = (360 - f.rotation) % 360
        }
    } else if (old === id) n.pos[0] += n.kind === 'cube' ? n.size[0] + 1 : 5
  }
  p.parts.push(...list)
  return map.get(id)!
}
export function removeNode(p: Project, id: string) {
  const n = find(p, id)
  if (!n || locked(p, n)) throw Error('请先选中未锁定的部件')
  const ids = descendants(p.parts, id)
  if (p.parts.some((t) => ids.has(t.id) && t.locked)) throw Error('分组中有锁定部件')
  p.parts = p.parts.filter((t) => !ids.has(t.id))
  for (const clip of p.clips) for (const key of ids) delete clip.tracks[key]
  if (ids.has('player'))
    p.textures = p.textures.filter(
      (t) =>
        t.id !== 'skin' ||
        p.parts.some((x) => Object.values(x.faces).some((f) => f?.texture === 'skin')),
    )
  return n.parent || p.parts[0]?.id || ''
}
export function evaluate(keys: Key[], time: number): Transform {
  const last = keys.at(-1)!
  if (time <= keys[0].time) return transform(keys[0])
  if (time >= last.time) return transform(last)
  const i = keys.findIndex((k) => k.time > time)
  const a = keys[i - 1],
    b = keys[i],
    u = (time - a.time) / (b.time - a.time)
  const t = a.ease === 'step' ? 0 : a.ease === 'smooth' ? u * u * (3 - 2 * u) : u
  const mix = (v: V3, w: V3) => vec((i) => round(v[i] + (w[i] - v[i]) * t))
  return { pos: mix(a.pos, b.pos), rot: mix(a.rot, b.rot), scale: mix(a.scale, b.scale) }
}
export function keyframe(clip: Clip, id: string, time: number, t: Transform, ease?: Key['ease']) {
  const list = (clip.tracks[id] ??= [])
  time = clamp(round(time), 0, clip.duration)
  const old = list.find((k) => Math.abs(k.time - time) < 0.0005)
  const key = { time, ...transform(t), ease: ease || old?.ease || ('smooth' as const) }
  if (old) Object.assign(old, key)
  else {
    list.push(key)
    list.sort((a, b) => a.time - b.time)
  }
}
export function samplePart(n: Part, clip: Clip, time: number) {
  const keys = clip.tracks[n.id]
  return keys?.length ? evaluate(keys, time) : transform(n)
}
export function keyTimes(clip: Clip) {
  return Array.from(new Set(Object.values(clip.tracks).flatMap((a) => a.map((k) => k.time)))).sort(
    (a, b) => a - b,
  )
}
export function waveClip(p: Project) {
  const clip: Clip = { name: '挥手问好', id: uid(), duration: 1.8, tracks: {} }
  const arm = p.parts.find((t) => t.role === 'ra'),
    head = p.parts.find((t) => t.role === 'head')
  if (!arm || !head) throw Error('请先导入玩家皮肤')
  for (const [i, z] of [34, 13, 44, 13, 34].entries()) {
    keyframe(clip, arm.id, i * 0.45, { ...arm, rot: [-147, -10, z] })
    keyframe(clip, head.id, i * 0.45, { ...head, rot: [i % 2 ? 4 : -1, 5, i % 2 ? -3 : -10] })
  }
  return clip
}
export function defaultTransform(n: Part): Transform {
  const pos: Record<string, V3> = {
    player: [0, 0, 0],
    head: [0, 24, 0],
    body: [0, 12, 0],
    ra: [-6, 22, 0],
    la: [6, 22, 0],
    rl: [-2, 12, 0],
    ll: [2, 12, 0],
  }
  return { pos: n.role && pos[n.role] ? [...pos[n.role]] : [...n.pos], rot: zero(), scale: one() }
}
