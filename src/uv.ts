import type { Studio } from './studio.ts'
import type { Project, Side, Surface, Part, UV } from './project.ts'
import { faces, clamp, round } from './project.ts'
import { session as s } from './session.ts'
import { find, locked } from './actions.ts'
import { $ } from './ui.ts'
import { setUV } from './mesh.ts'

const turn = (x: number, y: number, n: number) => {
  for (let i = 0; i < n; i++) [x, y] = [1 - y, x]
  return [x, y]
}
function mirrored(source: Surface, target: Surface, x: number, y: number) {
  const [a, b, c, d] = source.uv
  if (c === a || d === b) return
  const [u, v] = turn((x - a) / (c - a), (y - b) / (d - b), (source.rotation || 0) / 90)
  if (u < 0 || v < 0 || u > 1 || v > 1) return
  const [tx, ty] = turn(1 - u, v, (4 - (target.rotation || 0) / 90) % 4)
  const [l, t, r, e] = target.uv
  return [l + (r - l) * tx, t + (e - t) * ty]
}
// Reflect in model space. Mirroring the whole PNG would send face pixels to the hat.
export function mirrorUV(p: Project, id: string, side: Side, x: number, y: number) {
  const n = find(p, id),
    f = n?.faces[side]
  if (!n || !f) return
  const target = mirrorTarget(p, n, side)
  if (target) return mirrored(f, target.part.faces[target.side]!, x, y)
}
export function mirrorTarget(p: Project, n: Part, side: Side) {
  const match = /^(la|ra|ll|rl)(-.+)$/.exec(n.role || '')
  const other = match ? find(p, (match[1][0] === 'l' ? 'r' : 'l') + match[1][1] + match[2]) : n
  const to: Side = side === 'west' ? 'east' : side === 'east' ? 'west' : side
  const f = other?.faces[to]
  if (!other || locked(p, other) || !f || f.off || f.texture !== n.faces[side]?.texture) return
  return { part: other, side: to }
}
export function mirrorBrush(
  p: Project,
  texture: string,
  width: number,
  height: number,
  id: string,
  side?: Side,
) {
  const t = p.textures.find((t) => t.id === texture)!
  const wx = t.w / width,
    hy = t.h / height
  const cubes: Part[] = side
    ? []
    : p.parts.filter(
        (n) => n.kind === 'cube' && Object.values(n.faces).some((f) => f.texture === texture),
      )
  return (px: number, py: number) => {
    const x = (px + 0.5) * wx,
      y = (py + 0.5) * hy
    const pixel = (v: number[]) => [Math.floor(v[0] / wx), Math.floor(v[1] / hy)]
    if (side) {
      const result = mirrorUV(p, id, side, x, y)
      return result ? pixel(result) : undefined
    }
    for (const n of cubes)
      for (const face of faces) {
        if (n.faces[face]?.texture !== texture) continue
        const v = mirrorUV(p, n.id, face, x, y)
        if (v) return pixel(v)
      }
    return texture === 'skin' ? undefined : [width - 1 - px, py]
  }
}
function current(a: Studio) {
  const n = a.current,
    face = n?.faces[s.face]
  const tile = a.stage.model.tiles.get(face?.texture || '')
  const canvas = $<HTMLCanvasElement>('uvMap')
  if (!n || !face || !tile || !canvas) return
  return { n, face, tile, canvas }
}
export function drawMap(a: Studio) {
  const state = current(a)
  if (!state) return
  const { face, tile, canvas } = state
  const { w, h } = tile.meta
  const k = 640 / Math.max(w, h)
  canvas.width = Math.round(w * k)
  canvas.height = Math.round(h * k)
  const g = canvas.getContext('2d')!
  g.imageSmoothingEnabled = false
  g.drawImage(tile.canvas, 0, 0, canvas.width, canvas.height)
  const [l, t, r, b] = face.uv.map((q) => q * k)
  g.fillStyle = '#162e5040'
  g.beginPath()
  g.rect(0, 0, canvas.width, canvas.height)
  g.rect(l, t, r - l, b - t)
  g.fill('evenodd')
  g.lineWidth = 4
  g.strokeStyle = '#227dff'
  g.strokeRect(l, t, r - l, b - t)
  for (const [x, y] of [
    [l, t],
    [r, b],
  ]) {
    g.fillStyle = 'white'
    g.fillRect(x - 7, y - 7, 14, 14)
    g.strokeRect(x - 7, y - 7, 14, 14)
  }
}
export function mapping(a: Studio) {
  let drag: { x: number; y: number; start: UV; corner: number } | undefined
  document.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).id !== 'uvMap' || e.button !== 0 || a.busy || a.exporting) return
    const state = current(a)
    if (!state || locked(a.p, state.n)) return
    const { canvas, tile, face } = state
    const r = canvas.getBoundingClientRect()
    const dist = (i: number) =>
      Math.hypot(
        r.left + (face.uv[i] * r.width) / tile.meta.w - e.clientX,
        r.top + (face.uv[i + 1] * r.height) / tile.meta.h - e.clientY,
      )
    const d0 = dist(0),
      d1 = dist(2)
    drag = {
      x: e.clientX,
      y: e.clientY,
      start: [...face.uv],
      corner: Math.min(d0, d1) < 9 ? (d0 < d1 ? 0 : 2) : -1,
    }
    a.begin()
    canvas.setPointerCapture(e.pointerId)
  })
  document.addEventListener('pointermove', (e) => {
    if (!drag) return
    const state = current(a)
    if (!state) return
    const { n, canvas, tile, face } = state
    const { w, h } = tile.meta
    const rect = canvas.getBoundingClientRect()
    const snap = e.altKey ? round : Math.round
    const [l, t, r, b] = drag.start
    let dx = snap(((e.clientX - drag.x) / rect.width) * w),
      dy = snap(((e.clientY - drag.y) / rect.height) * h)
    const c = drag.corner
    if (c !== -1) {
      face.uv[c] = clamp(round(drag.start[c] + dx), 0, w)
      face.uv[c + 1] = clamp(round(drag.start[c + 1] + dy), 0, h)
    } else {
      dx = clamp(dx, -Math.min(l, r), w - Math.max(l, r))
      dy = clamp(dy, -Math.min(t, b), h - Math.max(t, b))
      face.uv = [l + dx, t + dy, r + dx, b + dy].map(round) as UV
    }
    const mesh = a.stage.model.cubes.get(n.id)
    if (mesh) setUV(mesh.geometry, n, a.stage.model.tiles)
    face.uv.forEach((v, i) => {
      const val = document.querySelector<HTMLInputElement>(`[data-field="uv.${i}"]`)
      if (val) val.value = String(v)
    })
    drawMap(a)
    a.invalidate()
  })
  const end = () => {
    if (!drag) return
    drag = undefined
    a.finish()
    a.stage.model.build(a.p.parts)
    a.gizmo.configure(a.p)
    a.invalidate()
  }
  document.addEventListener('pointerup', end)
  document.addEventListener('pointercancel', end)
}
