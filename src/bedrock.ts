/** Bedrock geometry is converted once at the file boundary. Bind pivots and
 * cube origins in .geo.json are absolute model-space coordinates.
 * https://learn.microsoft.com/minecraft/creator/reference/content/visualreference/geometry.v1.12.0
 */
import { faces, node, uid, round } from './project.ts'
import type { V3 } from './project.ts'
import { fromBB } from './blockbench.ts'
import type { Imported } from './blockbench.ts'
type Data = Record<string, unknown>
interface Branch {
  uuid: string
  children: (string | Branch)[]
}
const object = (x: unknown): Data => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Data) : {})
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const xyz = (val: unknown): V3 => {
  const v = list(val)
  return [num(v[0]), num(v[1]), num(v[2])]
}
const pivot = (value: unknown) => {
  const [x, y, z] = xyz(value)
  return [-x, y, z]
}
const rot = (value: unknown) => {
  const [x, y, z] = xyz(value)
  return [-x, -y, z]
}
export function isBedrock(data: unknown) {
  const d = object(data)
  return (
    Array.isArray(d['minecraft:geometry']) ||
    Object.keys(d).some((k) => k.startsWith('geometry.') && Array.isArray(object(d[k]).bones))
  )
}
export function fromBedrock(
  data: unknown,
  name: string,
  images: Map<string, string>,
  empty?: (w: number, h: number) => string,
): Imported {
  const d = object(data)
  const models = list(d['minecraft:geometry']).length
    ? list(d['minecraft:geometry'])
    : Object.entries(d)
        .filter(([k]) => k.startsWith('geometry.'))
        .map(([, v]) => v)
  const model = object(models.find((m) => list(object(m).bones).length))
  const spec = object(model.description)
  const width = num(spec.texture_width, num(model.texturewidth, 64)),
    height = num(spec.texture_height, num(model.textureheight, 64))
  if (width <= 0 || height <= 0 || width > 4096 || height > 4096) throw Error('基岩版模型的纹理尺寸有误')
  const bones = list(model.bones).map(object)
  if (!bones.length || bones.length > 1024) throw Error('未找到有效的基岩版骨骼')
  const groups: Data[] = [],
    elements: Data[] = [],
    roots: Branch[] = []
  const byName = new Map<string, Branch>()
  const warnings: string[] = []
  const branches = bones.map((b, i) => {
    const label = typeof b.name === 'string' ? b.name : '分组 ' + i
    if (byName.has(label)) throw Error('骨骼重名，请先在原工程修正')
    const uuid = uid(),
      branch: Branch = { uuid, children: [] }
    byName.set(label, branch)
    groups.push({ name: label, uuid, origin: pivot(b.pivot), rotation: rot(b.rotation) })
    return branch
  })
  for (const [i, bone] of bones.entries()) {
    const parent = byName.get(String(bone.parent || ''))
    if (parent) parent.children.push(branches[i])
    else roots.push(branches[i])
    for (const raw of list(bone.cubes)) {
      if (elements.length + groups.length > 1022) throw Error('模型过大，请先拆分')
      const cube = object(raw),
        uuid = uid(),
        [x, y, z] = xyz(cube.origin),
        [w, h, depth] = xyz(cube.size)
      const from = [-x - w, y, z],
        to = [-x, y + h, z + depth]
      const e: Data = {
        uuid,
        type: 'cube',
        name: typeof cube.name === 'string' ? cube.name : '方块 ' + (elements.length + 1),
        from,
        to,
        origin: cube.pivot
          ? pivot(cube.pivot)
          : [round(-x - w / 2), round(y + h / 2), round(z + depth / 2)],
        rotation: rot(cube.rotation),
        inflate: num(cube.inflate, num(bone.inflate)),
        mirror_uv: Boolean(cube.mirror ?? bone.mirror),
      }
      if (Array.isArray(cube.uv)) {
        e.uv_offset = cube.uv
        e.box_uv = true
      } else {
        const map: Data = {}
        for (const side of faces) {
          const surface = object(object(cube.uv)[side])
          const point = list(surface.uv)
          if (!point.length) {
            map[side] = { texture: null }
            continue
          }
          const [u, v] = [num(point[0]), num(point[1])]
          const end = side === 'up' || side === 'down'
          const a = num(list(surface.uv_size)[0], side === 'east' || side === 'west' ? depth : w)
          const b = num(list(surface.uv_size)[1], end ? depth : h)
          map[side] = {
            uv: end ? [u + a, v + b, u, v] : [u, v, u + a, v + b],
            texture: 0,
            rotation: num(surface.uv_rotation),
          }
        }
        e.faces = map
      }
      branches[i].children.push(uuid)
      elements.push(e)
    }
    if (bone.poly_mesh || bone.texture_meshes) warnings.push('只读取基岩版方块')
  }
  const seen = new Set<string>()
  function validate(o: Branch, depth: number) {
    if (seen.has(o.uuid) || depth > 56) throw Error('模型骨骼层级存在循环或嵌套过深')
    seen.add(o.uuid)
    for (const child of o.children) if (typeof child !== 'string') validate(child, depth + 1)
  }
  for (const root of roots) validate(root, 0)
  if (seen.size !== branches.length) throw Error('请检查基岩版骨骼的父子关系')
  const entry = images.entries().next().value
  const src = entry?.[1] || empty?.(width, height)
  const loaded = fromBB(
    {
      meta: { format_version: '5.0' },
      resolution: { width, height },
      groups,
      outliner: roots,
      elements,
      textures: src ? [{ name: entry?.[0] || '待替换纹理.png', source: src }] : [],
    },
    name,
  )
  const root = node(loaded.project.name, null, { rot: [0, 180, 0] })
  for (const n of loaded.project.parts) if (!n.parent) n.parent = root.id
  loaded.project.parts.unshift(root)
  if (!entry) warnings.push('未提供 PNG，可在绘制面板替换纹理')
  if (models.length > 1) warnings.push('含多个模型，已读取首个可用模型')
  if (images.size > 1) warnings.push('已使用第一张 PNG')
  return { project: loaded.project, warnings: Array.from(new Set([...warnings, ...loaded.warnings])) }
}
