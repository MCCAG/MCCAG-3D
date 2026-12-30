import { BoxGeometry } from 'three'
import { setUV } from './mesh.ts'
import type { PaintSurface } from './mesh.ts'
import type { Part, Project, Side } from './project.ts'
import { clamp, faces, descendants } from './project.ts'
import { locked } from './actions.ts'

export const hexOf = (rgb: ArrayLike<number>) =>
  '#' + [0, 1, 2].map((i) => Math.round(rgb[i]).toString(16).padStart(2, '0')).join('')
const channels = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
export function colorRegion(p: Project, id: string, textureId: string, width: number, height: number) {
  const texture = p.textures.find((t) => t.id === textureId)
  if (!texture) throw Error('请先选择贴图')
  const selected = descendants(p.parts, id)
  const marks = new Uint8Array(width * height)
  for (const n of p.parts) {
    if (n.kind !== 'cube') continue
    const flag = selected.has(n.id) && !locked(p, n) ? 1 : 2
    for (const f of Object.values(n.faces)) {
      if (f.texture !== textureId || f.off) continue
      const [x, y, u, v] = f.uv
      const a = clamp(Math.floor((Math.min(x, u) * width) / texture.w), 0, width)
      const b = clamp(Math.ceil((Math.max(x, u) * width) / texture.w), 0, width)
      const c = clamp(Math.floor((Math.min(y, v) * height) / texture.h), 0, height)
      const d = clamp(Math.ceil((Math.max(y, v) * height) / texture.h), 0, height)
      for (let row = c; row < d; row++)
        for (let col = a; col < b; col++) marks[row * width + col] |= flag
    }
  }
  return marks
}
export function swatches(data: Uint8ClampedArray, mask: Uint8Array) {
  const count = new Map<number, number>()
  for (let i = 0; i < mask.length; i++) {
    const j = i * 4
    if (mask[i] !== 1 || data[j + 3] < 6) continue
    const hex = data[j] * 65536 + data[j + 1] * 256 + data[j + 2]
    count.set(hex, (count.get(hex) ?? 0) + 1)
  }
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([color]) => '#' + color.toString(16).padStart(6, '0'))
}
export function replaceHue(
  pixels: Uint8ClampedArray,
  mask: Uint8Array,
  source: string,
  destination: string,
  tolerance: number,
  shade = true,
) {
  const before = channels(source),
    after = channels(destination)
  const next = pixels.slice()
  let count = 0
  for (let i = 0; i < mask.length; i++) {
    const j = i * 4
    if (mask[i] !== 1 || pixels[j + 3] < 6) continue
    const r = pixels[j] - before[0],
      g = pixels[j + 1] - before[1],
      b = pixels[j + 2] - before[2]
    if (r * r + g * g + b * b > 3 * tolerance * tolerance) continue
    const value = shade ? 0.213 * r + 0.715 * g + 0.072 * b : 0
    for (let k = 0; k < 3; k++) next[j + k] = clamp(after[k] + value, 0, 255)
    count++
  }
  return { next, count }
}

export const faceNames: Record<Side, string> = {
  east: '左面',
  west: '右面',
  south: '正面',
  north: '背面',
  up: '顶面',
  down: '底面',
}
export interface Rim {
  side: Side
  start: number[]
  end: number[]
  inside: number[]
  tile: PaintSurface
}
export interface Join {
  a: Rim
  b: Rim
  label: string
}
export function edges(n: Part, tiles: Map<string, PaintSurface>) {
  const g = new BoxGeometry()
  setUV(g, n, tiles)
  const pos = g.getAttribute('position'),
    uv = g.getAttribute('uv')
  const pending = new Map<string, Rim>()
  const result: Join[] = []
  for (const [i, side] of faces.entries()) {
    const f = n.faces[side]
    const tile = tiles.get(f?.texture ?? '')
    if (!tile || f?.off) continue
    const coord = (j: number) => [uv.getX(j) * tile.canvas.width, (1 - uv.getY(j)) * tile.canvas.height]
    const point = (j: number) => [pos.getX(j), pos.getY(j), pos.getZ(j)].join(',')
    for (const [u, v, adj] of [
      [0, 1, 2],
      [1, 3, 0],
      [3, 2, 1],
      [2, 0, 3],
    ]) {
      const at = 4 * i
      const x = point(at + u),
        y = point(at + v),
        id = x < y ? x + ':' + y : y + ':' + x
      const start = coord(at + u),
        end = coord(at + v),
        opp = coord(at + adj)
      const inside = opp.map((k, j) => k - start[j])
      const b: Rim = { side, start: x < y ? start : end, end: x < y ? end : start, inside, tile }
      const a = pending.get(id)
      if (a) result.push({ a, b, label: faceNames[a.side] + ' ↔ ' + faceNames[b.side] })
      else pending.set(id, b)
    }
  }
  g.dispose()
  return result
}
export function rimSamples(rim: Rim, count: number, lines: number) {
  const { tile, start, end, inside } = rim
  const { width, height } = tile.canvas
  const span = Math.max(0.01, Math.hypot(...inside))
  const pixels = tile.ctx.getImageData(0, 0, width, height).data
  function pixel(col: number, row: number) {
    const sample = (i: number) =>
      Math.floor(
        start[i] +
          ((end[i] - start[i]) * (col + 0.5)) / count +
          inside[i] * Math.min(0.999, (row + 0.5) / span),
      )
    const x = clamp(sample(0), 0, width - 1),
      y = clamp(sample(1), 0, height - 1)
    const k = (y * width + x) * 4
    return { x, y, data: pixels.slice(k, k + 4) }
  }
  return Array.from({ length: lines }, (_, y) => Array.from({ length: count }, (_, x) => pixel(x, y)))
}
