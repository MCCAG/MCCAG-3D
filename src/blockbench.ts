import { shapeGeometry, shapeUV } from './shapes.ts'
/**
 * Read and write the cuboid subset of .bbmodel. Only project data is considered.
 * No paths, plugins, external images, Molang or script strings are executed.
 * Format notes: https://blockbench.net/wiki/docs/bbmodel/
 */
import { add, blank, boxUV, clamp, faces, node, one, round, sub, uid, vec, zero } from './project.ts'
import type { Part, FaceMap, Project, Texture, UV, V3, Key, Surface, Clip } from './project.ts'
import { evaluate, keyframe } from './actions.ts'
import { checkProject, pngSize } from './storage.ts'
type Dict = Record<string, unknown>
const record = (v: unknown): Dict =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Dict) : {}
const arr = (v: unknown, limit = 4096): unknown[] => {
  if (!Array.isArray(v)) return []
  if (v.length > limit) throw Error('工程内容过多，请先拆分模型')
  return v
}
const numeric = (v: unknown, d = 0) =>
  typeof v === 'number' && Number.isFinite(v)
    ? v
    : typeof v === 'string' && v.trim() && Number.isFinite(+v)
      ? +v
      : d
const triple = (v: unknown, def: V3 = zero()): V3 =>
  Array.isArray(v) ? vec((i) => numeric(v[i], def[i])) : [...def]
const str = (v: unknown, fallback = '') =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : fallback
const named = (name: string) =>
  name.replace(/\.(bbmodel|geo\.json|json)$/i, '').slice(0, 72) || '自定义模型'
function boxFaces(tex: string, u: number, v: number, size: V3, mirror: boolean): FaceMap {
  const m = boxUV(tex, u, v, size, mirror)
  const reverse = (f: Surface): Surface => ({ ...f, uv: [f.uv[2], f.uv[3], f.uv[0], f.uv[1]] })
  return {
    east: m.west,
    west: m.east,
    south: m.north,
    north: m.south,
    up: reverse(m.up!),
    down: reverse(m.down!),
  }
}
export type Imported = { project: Project; warnings: string[] }
export function fromBB(
  data: unknown,
  fileName: string,
  external: Map<string, string> = new Map(),
): Imported {
  const d = record(data),
    meta = record(d.meta)
  if (!Array.isArray(d.elements) || !d.elements.length) throw Error('文件中没有可用的 Blockbench 方块')
  const p = blank(),
    warnings = new Set<string>()
  p.name = named(fileName)
  const res = record(d.resolution),
    v5 = parseFloat(String(meta.format_version)) >= 5
  const textures = arr(d.textures, 64),
    index = new Map<string, string>()
  let missing = 0
  for (const [i, raw] of textures.entries()) {
    const item = record(raw),
      name = str(item.name, '贴图 ' + (i + 1))
    let src = str(item.source).startsWith('data:image/png;base64,')
      ? String(item.source)
      : external.get(name.toLowerCase())
    if (!src) {
      missing++
      continue
    }
    const dim = pngSize(src)
    const w = numeric(item.uv_width, numeric(res.width, dim.w)),
      h = numeric(item.uv_height, numeric(res.height, dim.h))
    const id = uid()
    p.textures.push({ id, src, w, h, name })
    index.set(String(i), id)
    if (item.uuid) index.set(String(item.uuid), id)
  }
  if (missing) warnings.add(`缺少 ${missing} 张贴图，可将所需 PNG 与模型一起拖入`)
  const elements = new Map<string, Dict>(),
    groups = new Map<string, Dict>()
  let omitted = 0
  for (const [i, raw] of arr(d.elements, 2048).entries()) {
    const item = record(raw)
    if ((item.type && item.type !== 'cube') || !Array.isArray(item.from) || !Array.isArray(item.to)) {
      omitted++
      continue
    }
    elements.set(str(item.uuid, 'cube-' + i), item)
  }
  if (omitted) warnings.add(`已略过 ${omitted} 个非方块元素`)
  if (!elements.size) throw Error('当前只支持包含方块的 .bbmodel，未找到可编辑方块')
  for (const g of arr(d.groups, 1024)) {
    const a = record(g)
    if (a.uuid) groups.set(String(a.uuid), a)
  }
  const visited = new Set<string>(),
    ids = new Map<string, Part>()
  function readEntry(ref: unknown, parent: string | null, anchor: V3, depth: number) {
    if (depth > 60 || p.parts.length >= 1024) throw Error('模型超过 60 层或 1024 个部件，请先拆分')
    const link = record(ref),
      key = typeof ref === 'string' ? ref : str(link.uuid, uid())
    if (visited.has(key)) return
    visited.add(key)
    const cube = elements.get(key)
    const obj = cube || groups.get(key) || link
    if (!cube && typeof ref === 'string' && !groups.has(key)) return
    const origin = triple(obj.origin)
    const part = node(str(obj.name, cube ? '方块' : '分组'), parent, {
      pos: sub(origin, anchor),
      rot: triple(obj.rotation),
      hidden: obj.visibility === false,
      locked: obj.locked === true,
    })
    ids.set(key, part)
    p.parts.push(part)
    if (!cube) {
      for (const sub of arr(link.children || obj.children, 1024))
        readEntry(sub, part.id, origin, depth + 1)
      return
    }
    const a = triple(cube.from),
      b = triple(cube.to)
    part.kind = 'cube'
    part.center = vec((i) => round((a[i] + b[i]) / 2 - origin[i]))
    part.size = vec((i) => round(Math.abs(b[i] - a[i])))
    part.inflate = numeric(cube.inflate)
    part.color = [
      '#9cbfe6',
      '#e8a389',
      '#9dd3cb',
      '#ffcd8a',
      '#a99cdb',
      '#eaacbc',
      '#9eb9d0',
      '#acd899',
    ][Math.abs(Math.floor(numeric(cube.color))) % 8]
    const uv = arr(cube.uv_offset),
      map = record(cube.faces)
    const useBox = (cube.box_uv ?? meta.box_uv) === true || (!Object.keys(map).length && uv.length === 2)
    const auto = boxFaces(
      p.textures[0]?.id || '',
      numeric(uv[0]),
      numeric(uv[1]),
      part.size,
      cube.mirror_uv === true,
    )
    for (const side of faces) {
      const face = record(map[side]),
        values = arr(face.uv)
      const texture = face.texture == null ? index.get('0') : index.get(String(face.texture))
      const coord: UV =
        useBox || values.length < 4
          ? [...auto[side]!.uv]
          : [numeric(values[0]), numeric(values[1]), numeric(values[2]), numeric(values[3])]
      const rotation = (((Math.round(numeric(face.rotation) / 90) * 90) % 360) + 360) % 360
      part.faces[side] = {
        uv: coord,
        texture,
        rotation,
        off: face.texture === null || face.enabled === false,
      }
    }
  }
  for (const ref of arr(d.outliner, 2048)) readEntry(ref, null, zero(), 0)
  for (const k of elements.keys()) if (!visited.has(k)) readEntry(k, null, zero(), 0)
  const clips: Clip[] = []
  for (const raw of arr(d.animations, 128)) {
    const anim = record(raw)
    const clip: Clip = {
      name: str(anim.name, '动作 ' + (clips.length + 1)),
      id: uid(),
      duration: clamp(numeric(anim.length, 1) || 1, 0.05, 600),
      tracks: {},
    }
    for (const [ref, rawTrack] of Object.entries(record(anim.animators))) {
      const target = ids.get(ref)
      if (!target) continue
      const groups: { position: Key[]; rotation: Key[]; scale: Key[] } = {
        position: [],
        rotation: [],
        scale: [],
      }
      const times = new Set<number>()
      for (const rawKey of arr(record(rawTrack).keyframes, 4000)) {
        const k = record(rawKey)
        if (k.channel !== 'position' && k.channel !== 'rotation' && k.channel !== 'scale') continue
        const point = record(arr(k.data_points)[0])
        const values = vec((i) => numeric(point['xyz'[i]], k.channel === 'scale' ? 1 : 0))
        if (Object.values(point).some((t) => typeof t === 'string' && !Number.isFinite(+t)))
          warnings.add('复杂表达式已按静态值读取')
        if (!v5 && k.channel !== 'scale') {
          values[0] *= -1
          if (k.channel === 'rotation') values[1] *= -1
        }
        const time = round(clamp(numeric(k.time), 0, 600))
        clip.duration = Math.max(clip.duration, time)
        times.add(time)
        groups[k.channel].push({
          time,
          pos: values,
          rot: zero(),
          scale: one(),
          ease: k.interpolation === 'step' ? 'step' : k.interpolation === 'linear' ? 'linear' : 'smooth',
        })
      }
      for (const a of Object.values(groups)) a.sort((a, b) => a.time - b.time)
      for (const time of times) {
        const at = (a: Key[], def: V3) => (a.length ? evaluate(a, time).pos : def)
        const scale = at(groups.scale, one())
        const ease = [...groups.rotation, ...groups.position, ...groups.scale].find(
          (k) => k.time === time,
        )?.ease
        keyframe(
          clip,
          target.id,
          time,
          {
            pos: add(target.pos, at(groups.position, zero())),
            rot: add(target.rot, at(groups.rotation, zero())),
            scale: vec((i) => Math.max(0.001, scale[i])),
          },
          ease,
        )
      }
    }
    if (Object.keys(clip.tracks).length) clips.push(clip)
  }
  if (clips.length) p.clips = clips
  return { project: checkProject(p), warnings: Array.from(warnings) }
}

export function toBB(p: Project, solid: (color: string) => Texture) {
  const elements: Dict[] = [],
    groups: Dict[] = [],
    ids = new Map(p.parts.map((n) => [n.id, uid()]))
  const textures = [...p.textures],
    palette = new Map<string, number>()
  const scaleByID = new Map<string, V3>()
  function colorIndex(color: string) {
    if (!palette.has(color)) {
      palette.set(color, textures.length)
      textures.push(solid(color))
    }
    return palette.get(color)!
  }
  function collect(parent: string | null, anchor: V3, parentScale: V3): unknown[] {
    return p.parts
      .filter((t) => t.parent === parent)
      .map((n) => {
        const origin = vec((i) => round(anchor[i] + n.pos[i] * parentScale[i]))
        const scale = vec((i) => parentScale[i] * n.scale[i])
        scaleByID.set(n.id, parentScale)
        const base = {
          name: n.name,
          uuid: ids.get(n.id),
          origin,
          rotation: n.rot,
          visibility: !n.hidden,
          locked: n.locked,
          export: true,
        }
        if (n.kind === 'group') {
          groups.push({ ...base, type: 'group', isOpen: true })
          return { uuid: base.uuid, children: collect(n.id, origin, scale) }
        }
        if (n.primitive) {
          // Generic Blockbench models store editable triangles in local coordinates.
          const g = shapeGeometry(n),
            pos = g.getAttribute('position'),
            uv = g.getAttribute('uv')
          const vertices: Record<string, V3> = {},
            triangles: Dict = {}
          const f = n.faces.south
          let texture = f?.texture ? textures.findIndex((t) => t.id === f.texture) : -1
          const mapped = texture >= 0
          if (!mapped) texture = colorIndex(n.color)
          const vertex = (i: number) => 'v' + i.toString(36)
          for (let i = 0; i < pos.count; i++)
            vertices[vertex(i)] = vec((j) => round((n.center[j] + pos.getComponent(i, j)) * scale[j]))
          for (let i = 0; i < (g.index?.count ?? pos.count); i += 3) {
            const indices = [0, 1, 2].map((j) => (g.index ? g.index.getX(i + j) : i + j))
            const coords = Object.fromEntries(
              indices.map((j) => [
                vertex(j),
                (mapped ? shapeUV(uv.getX(j), uv.getY(j), n) : [uv.getX(j), 1 - uv.getY(j)]).map(round),
              ]),
            )
            triangles['f' + (i / 3).toString(36)] = {
              vertices: indices.map(vertex),
              uv: coords,
              texture: f?.off ? null : texture,
            }
          }
          g.dispose()
          elements.push({ ...base, type: 'mesh', vertices, faces: triangles })
          return base.uuid
        }
        const surface: Record<string, unknown> = {}
        for (const side of faces) {
          const f = n.faces[side]
          let idx = f?.texture ? textures.findIndex((t) => t.id === f.texture) : -1
          const rect = idx >= 0 ? f!.uv : [0, 0, 1, 1]
          if (idx === -1 && !f?.off) idx = colorIndex(n.color)
          surface[side] = { uv: rect, rotation: f?.rotation || 0, texture: f?.off ? null : idx }
        }
        const corner = (sign: number) =>
          vec((i) => round(origin[i] + (n.center[i] + sign * (n.size[i] / 2 + n.inflate)) * scale[i]))
        elements.push({
          ...base,
          type: 'cube',
          box_uv: false,
          autouv: 0,
          inflate: 0,
          from: corner(-1),
          to: corner(1),
          faces: surface,
        })
        return base.uuid
      })
  }
  const outliner = collect(null, zero(), one())
  const animations: Dict[] = []
  for (const clip of p.clips) {
    const animators: Record<string, unknown> = {}
    for (const [id, track] of Object.entries(clip.tracks)) {
      const part = p.parts.find((n) => n.id === id)
      if (!part || !track.length || part.kind !== 'group') continue
      const ps = scaleByID.get(id)!
      const keyframes = track.flatMap((k) => {
        const points = {
          position: vec((i) => round((k.pos[i] - part.pos[i]) * ps[i])),
          rotation: sub(k.rot, part.rot),
          scale: vec((i) => round(k.scale[i] / part.scale[i])),
        }
        return Object.entries(points).map(([channel, [x, y, z]]) => ({
          channel,
          time: k.time,
          uuid: uid(),
          interpolation: k.ease === 'smooth' ? 'catmullrom' : k.ease,
          data_points: [{ x: String(x), y: String(y), z: String(z) }],
        }))
      })
      animators[ids.get(id)!] = { type: 'bone', name: part.name, keyframes }
    }
    if (Object.keys(animators).length)
      animations.push({
        uuid: uid(),
        name: clip.name,
        length: clip.duration,
        loop: 'loop',
        animators,
        snapping: 20,
      })
  }
  return {
    meta: { format_version: '5.0', model_format: 'free', box_uv: false },
    name: p.name,
    model_identifier: '',
    resolution: { width: textures[0]?.w || 64, height: textures[0]?.h || 64 },
    elements,
    groups,
    outliner,
    animations,
    textures: textures.map((t, i) => ({
      name: t.name,
      id: String(i),
      uuid: uid(),
      source: t.src,
      uv_width: t.w,
      uv_height: t.h,
      mode: 'bitmap',
      visible: true,
      internal: true,
      relative_path: '',
      path: '',
    })),
  }
}
