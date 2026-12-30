import { clamp, faces } from './project.ts'
import type { Part, Side, Surface, Texture, Project } from './project.ts'
import { find } from './actions.ts'
import { mirrorTarget } from './uv.ts'

type Bounds = [number, number, number, number]
type Scope = 'face' | 'part' | 'all'
function rect(f: Surface, t: Texture, w: number, h: number): Bounds {
  const [a, b, c, d] = f.uv
  const x = (u: number) => clamp(Math.ceil((u * w) / t.w - 0.5), 0, w)
  const y = (v: number) => clamp(Math.ceil((v * h) / t.h - 0.5), 0, h)
  return [x(Math.min(a, c)), y(Math.min(b, d)), x(Math.max(a, c)), y(Math.max(b, d))]
}
export const contains = (areas: Bounds[], x: number, y: number) =>
  areas.some(([l, t, r, b]) => l <= x && x < r && t <= y && y < b)
export function faceAt(p: Project, t: Texture, w: number, h: number, x: number, y: number, id: string) {
  const part = find(p, id)
  const match = (n: Part) =>
    faces.find((k) => {
      const f = n.faces[k]
      return f?.texture === t.id && !f.off && contains([rect(f, t, w, h)], x, y)
    })
  if (part) {
    const side = match(part)
    if (side) return { n: part, side }
  }
  for (const n of p.parts) {
    if (n.kind !== 'cube') continue
    const side = match(n)
    if (side) return { n, side }
  }
}
export function paintBounds(
  p: Project,
  t: Texture,
  w: number,
  h: number,
  id: string,
  side: Side | undefined,
  scope: Scope,
  mirror = false,
): Bounds[] {
  if (scope === 'all' || !side) return [[0, 0, w, h]]
  const n = find(p, id)
  if (!n) return []
  const areas: Bounds[] = []
  const add = (part: Part, k: Side) => {
    const f = part.faces[k]
    if (f?.texture === t.id && !f.off) areas.push(rect(f, t, w, h))
  }
  for (const k of scope === 'part' ? faces : [side]) {
    add(n, k)
    if (mirror) {
      const target = mirrorTarget(p, n, k)
      if (target) add(target.part, target.side)
    }
  }
  return areas
}
