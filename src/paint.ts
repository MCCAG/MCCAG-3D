import { contains, paintBounds, faceAt } from './paintBounds.ts'
import { locked } from './actions.ts'
import type { PaintSurface } from './mesh.ts'
import { boxUV, clamp } from './project.ts'
import type { Project, Part, Side } from './project.ts'
import { session as s } from './session.ts'
import { blankTexture } from './images.ts'
import type { Stage } from './stage.ts'
import { $ } from './ui.ts'
import { mirrorBrush } from './uv.ts'

export function unwrap(p: Project, n: Part) {
  if (p.textures.length >= 64) throw Error('最多 64 张贴图，请先整理现有贴图')
  const w = Math.max(1, Math.ceil(n.size[0])),
    h = Math.max(1, Math.ceil(n.size[1])),
    d = Math.max(1, Math.ceil(n.size[2]))
  const width = n.primitive ? Math.max(64, Math.ceil(w * Math.PI) * 2) : 2 * (w + d),
    height = n.primitive ? Math.max(64, h * 4) : h + d
  if (width > 2048 || height > 2048) throw Error('请先减小方块尺寸再展开')
  const t = blankTexture((n.name + '-UV.png').slice(0, 120), width, height, n.color)
  p.textures.push(t)
  n.faces = n.primitive
    ? { south: { texture: t.id, uv: [0, 0, width, height] } }
    : boxUV(t.id, 0, 0, [w, h, d])
  if (n.primitive) s.face = 'south'
  s.texture = t.id
  return t.id
}
export function drawAtlas(p: Project, stage: Stage, id = s.selected, side = s.face) {
  const canvas = $<HTMLCanvasElement>('textureCanvas')
  if (!canvas) return
  const tile = stage.model.tiles.get(s.texture)
  if (!tile) return
  const w = tile.canvas.width,
    h = tile.canvas.height
  const scale = Math.min(8, 1024 / Math.max(w, h))
  const W = Math.max(1, Math.ceil(w * scale)),
    H = Math.max(1, Math.ceil(h * scale))
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, W, H)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(tile.canvas, 0, 0, W, H)
  if (s.uvGrid && scale >= 4) {
    ctx.beginPath()
    for (let x = scale; x < W; x += scale) {
      ctx.moveTo(x + 0.5, 0)
      ctx.lineTo(x + 0.5, H)
    }
    for (let y = scale; y < H; y += scale) {
      ctx.moveTo(0, y + 0.5)
      ctx.lineTo(W, y + 0.5)
    }
    ctx.strokeStyle = '#67759944'
    ctx.lineWidth = 1
    ctx.stroke()
  }
  const bounds = paintBounds(p, tile.meta, w, h, id, side, s.paintScope, s.mirror)
  if (s.paintScope !== 'all')
    for (const [l, t, r, b] of bounds) {
      ctx.strokeStyle = '#2788ff'
      ctx.lineWidth = Math.max(2, W / 165)
      ctx.strokeRect((l * W) / w, (t * H) / h, ((r - l) * W) / w, ((b - t) * H) / h)
    }
}
function fill(
  tile: PaintSurface,
  x: number,
  y: number,
  color: string,
  allowed: (x: number, y: number) => boolean,
) {
  const {
    ctx,
    canvas: { width: w, height: h },
  } = tile
  if (w * h > 2048 * 2048) throw Error('填充支持最高 2048 × 2048 的贴图')
  const image = ctx.getImageData(0, 0, w, h)
  const pixels = new Uint32Array(image.data.buffer)
  const i = y * w + x,
    base = pixels[i]
  const target =
    parseInt(color.slice(1, 3), 16) |
    (parseInt(color.slice(3, 5), 16) << 8) |
    (parseInt(color.slice(5), 16) << 16) |
    (255 << 24)
  if (base === target >>> 0) return
  const queue = new Uint32Array(w * h)
  let len = 0
  const add = (at: number) => {
    if (pixels[at] === base && allowed(at % w, Math.floor(at / w))) {
      pixels[at] = target
      queue[len++] = at
    }
  }
  add(i)
  while (len) {
    const k = queue[--len]
    if (k % w) add(k - 1)
    if ((k + 1) % w) add(k + 1)
    if (k >= w) add(k - w)
    if (k + w < w * h) add(k + w)
  }
  ctx.putImageData(image, 0, 0)
}
interface Point {
  tile: PaintSurface
  x: number
  y: number
  side?: Side
}
export class Brush {
  last?: Point
  start?: { id: string; side?: Side; tile: PaintSurface }
  edited = new Set<PaintSurface>()
  apply(p: Project, tile: PaintSurface, u: number, v: number, pick: boolean, side?: Side) {
    const { canvas, ctx } = tile,
      w = canvas.width,
      h = canvas.height
    const x = clamp(Math.floor(w * u), 0, w - 1),
      y = clamp(Math.floor(h * v), 0, h - 1)
    if (pick || s.tool === 'pick') {
      const pixel = ctx.getImageData(x, y, 1, 1).data
      if (pixel[3])
        s.ink = '#' + [...pixel.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('')
      return
    }
    if (s.tool === 'select') return
    let id = s.selected
    if (!side && s.paintScope !== 'all') {
      const owner = faceAt(p, tile.meta, w, h, x, y, id)
      if (owner) {
        if (locked(p, owner.n)) return
        id = owner.n.id
        side = owner.side
        s.selected = id
        s.face = side
      } else if (p.parts.some((n) => Object.values(n.faces).some((f) => f.texture === tile.meta.id)))
        return
    }
    this.start ??= { id, side, tile }
    if (
      this.start.tile !== tile ||
      (s.paintScope !== 'all' &&
        (id !== this.start.id || (s.paintScope === 'face' && side !== this.start.side)))
    ) {
      this.last = undefined
      return
    }
    const areas = paintBounds(p, tile.meta, w, h, id, side, s.paintScope, s.mirror)
    const allowed = (a: number, b: number) => contains(areas, a, b)
    const mirror = s.mirror ? mirrorBrush(p, tile.meta.id, w, h, s.selected, side) : undefined
    const stamp = (a: number, b: number) => {
      if (s.tool === 'fill') {
        if (allowed(a, b)) fill(tile, a, b, s.ink, allowed)
        return
      }
      const r = Math.floor(s.radius / 2)
      ctx.fillStyle = s.ink
      for (const [l, t, right, bottom] of areas) {
        const left = Math.max(l, a - r),
          top = Math.max(t, b - r)
        const dx = Math.min(right, a - r + s.radius) - left,
          dy = Math.min(bottom, b - r + s.radius) - top
        if (dx <= 0 || dy <= 0) continue
        if (s.tool === 'rubber') ctx.clearRect(left, top, dx, dy)
        else ctx.fillRect(left, top, dx, dy)
      }
    }
    if (s.tool === 'fill' && this.last) return
    const last = this.last?.tile === tile && this.last.side === side ? this.last : undefined
    const steps = last ? Math.max(1, Math.abs(last.x - x), Math.abs(last.y - y)) : 1
    for (let j = 1; j <= steps; j++) {
      const a = last ? Math.round(last.x + ((x - last.x) * j) / steps) : x
      const b = last ? Math.round(last.y + ((y - last.y) * j) / steps) : y
      stamp(a, b)
      const flipped = mirror?.(a, b)
      if (flipped && flipped[0] >= 0 && flipped[1] >= 0 && flipped[0] < w && flipped[1] < h)
        stamp(flipped[0], flipped[1])
    }
    this.last = { tile, x, y, side }
    this.edited.add(tile)
    tile.texture.needsUpdate = true
  }
  finish(p: Project) {
    for (const tile of this.edited) {
      const t = p.textures.find((t) => t.id === tile.meta.id)
      if (t) t.src = tile.meta.src = tile.canvas.toDataURL()
    }
    if (this.edited.size && s.tool !== 'rubber')
      s.recentInk = [s.ink, ...s.recentInk.filter((c) => c !== s.ink)].slice(0, 8)
    this.start = undefined
    this.edited.clear()
    this.last = undefined
  }
}
