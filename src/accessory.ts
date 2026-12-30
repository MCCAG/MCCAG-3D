import { add, clamp, descendants, node, round, sub, uid, vec } from './project.ts'
import type { Part, Project, V3, Texture } from './project.ts'
import { mounts } from './styleData.ts'

export const anchors: { parent: string | null; pos: V3; rot: V3 }[] = [
  { parent: 'head', pos: [0, 8, 0], rot: [0, 0, 0] },
  { parent: 'head', pos: [0, 4, 4.8], rot: [0, 0, 0] },
  { parent: 'body', pos: [0, 6, -2.8], rot: [0, 180, 0] },
  { parent: 'la', pos: [0, -8, 2.3], rot: [0, 35, -20] },
  { parent: 'ra', pos: [0, -8, 2.3], rot: [0, -35, 20] },
  { parent: 'body', pos: [0, 7, 2.8], rot: [0, 0, 0] },
  { parent: 'body', pos: [0, 1.7, 2.8], rot: [0, 0, 0] },
  { parent: 'la', pos: [0, 2, 0], rot: [0, 0, 0] },
  { parent: 'ra', pos: [0, 2, 0], rot: [0, 0, 0] },
  { parent: null, pos: [0, 0, 0], rot: [0, 0, 0] },
]
export function available(p: Project, i: number) {
  const anchor = anchors[i]
  return (
    !!anchor &&
    (!anchor.parent || p.parts.some((n) => n.id === anchor.parent && n.kind === 'group' && !n.locked))
  )
}
export const nearestMount = (part: string | null) =>
  Math.max(
    0,
    anchors.findIndex((a) => a.parent === part),
  )
export function anchorFor(n: Part) {
  return n.mount !== undefined && anchors[n.mount].parent === n.parent ? n.mount : nearestMount(n.parent)
}
export function toLocal(n: Part, mount: number) {
  n.mount = mount
  n.pos = sub(n.pos, anchors[mount].pos)
  n.parent = null
}
export function wearAt(n: Part, mount: number, keepOffset = true) {
  const a = anchors[mount]
  if (!a) throw Error('未找到挂点')
  const prev = n.mount
  n.mount = mount
  n.parent = a.parent
  n.pos = keepOffset ? add(a.pos, n.pos) : [...a.pos]
  if (!keepOffset) n.rot = [...a.rot]
  else if (prev !== undefined && prev !== mount) n.rot = add(a.rot, sub(n.rot, anchors[prev].rot))
}

export interface Run {
  u: number
  v: number
  r: number
  b: number
}
export function silhouette(rgba: Uint8ClampedArray, w: number, h: number) {
  if (rgba.length !== w * h * 4 || !Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1)
    throw Error('无效图像')
  const tiles: Run[] = []
  let line = new Map<number, Run>()
  const alpha = (x: number, y: number) => rgba[(x + w * y) * 4 + 3] >= 66
  for (let y = 0; y < h; y++) {
    const current = new Map<number, Run>()
    for (let x = 0; x < w;) {
      if (!alpha(x, y)) {
        x++
        continue
      }
      const u = x
      while (x < w && alpha(x, y)) x++
      const last = line.get(u)
      if (last && last.r === x) {
        last.b++
        current.set(u, last)
      } else {
        const run = { u, v: y, r: x, b: y + 1 }
        current.set(u, run)
        tiles.push(run)
      }
    }
    line = current
  }
  return tiles
}
export interface PixelOptions {
  mount: number
  width: number
  depth: number
  offset: V3
  rot: V3
  mirror: boolean
  flat: boolean
}
export function pixelOptions(mount: number): PixelOptions {
  return {
    mount,
    width: [6, 7, 9, 10, 10, 4, 3, 4, 4, 10][mount],
    depth: 0.55,
    offset: [0, 0, 0],
    rot: [...anchors[mount].rot],
    mirror: false,
    flat: false,
  }
}
export interface Stamp {
  texture: Texture
  tiles: Run[]
  name: string
}
export function fromPixels(c: HTMLCanvasElement, name: string, max = 64): Stamp {
  const tile = document.createElement('canvas')
  const scale = Math.min(1, max / Math.max(c.width, c.height))
  const w = (tile.width = Math.max(1, Math.round(c.width * scale))),
    h = (tile.height = Math.max(1, Math.round(c.height * scale)))
  const ctx = tile.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(c, 0, 0, w, h)
  const tiles = silhouette(ctx.getImageData(0, 0, w, h).data, w, h)
  if (!tiles.length) throw Error('图片没有可见像素，请换一张透明 PNG')
  return { name, tiles, texture: { id: uid(), name: name + '.png', src: tile.toDataURL(), w, h } }
}
export function extrude(stamp: Stamp, settings: PixelOptions) {
  const { texture, tiles, name } = stamp
  const { w, h } = texture
  const { mount, width, depth, offset, rot, mirror, flat } = settings
  const unit = clamp(width, 0.1, 100) / Math.max(w, h)
  const pieces = flat ? [{ u: 0, v: 0, r: w, b: h }] : tiles
  if (!pieces.length || pieces.length > 560) throw Error('轮廓太复杂，请降低精度或选择平面贴片')
  const position = add(anchors[mount].pos, offset)
  const root = node(name, anchors[mount].parent, { mount, pos: position, rot: [...rot] })
  const face = (u: number, v: number, r: number, b: number) => ({
    texture: texture.id,
    uv: [u, v, r, b] as [number, number, number, number],
  })
  const bottom = Math.max(...pieces.map((t) => t.b))
  const anchorY = [0, 7, 8].includes(mount)
    ? bottom - 0.45
    : mount === 3 || mount === 4
      ? h * 0.68
      : h / 2
  const parts = [root]
  for (const [i, { u, v, r, b }] of pieces.entries()) {
    const left = mirror ? r : u,
      right = mirror ? u : r
    const x0 = mirror ? r - 1 : u,
      x1 = mirror ? u : r - 1
    const size: V3 = [(r - u) * unit, (b - v) * unit, flat ? 0.025 : depth]
    const center: V3 = [((mirror ? -1 : 1) * (u + r - w) * unit) / 2, (anchorY - (v + b) / 2) * unit, 0]
    parts.push(
      node(flat ? '贴片' : '像素块 ' + (i + 1), root.id, {
        kind: 'cube',
        center: vec((j) => round(center[j])),
        size: vec((j) => round(size[j])),
        faces: {
          south: face(left, v, right, b),
          north: face(right, v, left, b),
          west: face(x0, v, x0 + 1, b),
          east: face(x1, v, x1 + 1, b),
          up: face(left, v, right, v + 1),
          down: face(left, b, right, b - 1),
        },
      }),
    )
  }
  return { root, parts, texture }
}
export function appendPixel(p: Project, stamp: Stamp, settings: PixelOptions) {
  if (!available(p, settings.mount)) throw Error('请先解锁' + mounts[settings.mount] + '对应的骨骼')
  const { root, parts, texture } = extrude(stamp, settings)
  if (p.parts.length + parts.length > 1024) throw Error('合计超过 1024 个部件，请降低轮廓精度')
  if (p.textures.length >= 64) throw Error('合计超过 64 张贴图，请先清理工程')
  p.parts.push(...parts)
  p.textures.push(texture)
  return root
}
export function removeBranch(p: Project, root: string) {
  const ids = descendants(p.parts, root)
  const textures = (parts: Part[]) =>
    new Set(parts.flatMap((n) => Object.values(n.faces).map((f) => f.texture)))
  const old = textures(p.parts.filter((n) => ids.has(n.id)))
  p.parts = p.parts.filter((n) => !ids.has(n.id))
  const live = textures(p.parts)
  p.textures = p.textures.filter((t) => !old.has(t.id) || live.has(t.id))
  for (const clip of p.clips) for (const id of ids) delete clip.tracks[id]
}
export function accessoryOf(p: Project, selected: string) {
  let n = p.parts.find((n) => n.id === selected)
  if (!n || n.role) return
  while (n.parent) {
    const prev = p.parts.find((t) => t.id === n?.parent)
    if (!prev || prev.role) break
    n = prev
  }
  return n
}
