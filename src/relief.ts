import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import type { BoxGeometry } from 'three'
import type { Part } from './project.ts'
import type { PaintSurface } from './mesh.ts'
import { faces } from './project.ts'

/** Join each opaque run on the skin's outer layer to the base cuboid.
 * The six UV planes are read from the mesh itself, including flipped legacy faces.
 * Adjacent opaque pixels never produce internal walls.
 */
export function relief(n: Part, box: BoxGeometry, tile: PaintSurface, rgba: Uint8ClampedArray) {
  const width = tile.canvas.width,
    height = tile.canvas.height
  const points: number[] = [],
    coords: number[] = [],
    indices: number[] = []
  const position = box.getAttribute('position'),
    tex = box.getAttribute('uv')
  const ratio = new Vector3(...(n.size.map((d) => d / (d + n.inflate * 2)) as [number, number, number]))
  for (const [i, face] of faces.entries()) {
    if (n.faces[face]?.texture !== 'skin' || n.faces[face]?.off) continue
    const at = i * 4
    const point = (k: number) => new Vector3().fromBufferAttribute(position, at + k)
    const origin = point(0),
      across = point(1).sub(origin),
      down = point(2).sub(origin)
    const u0 = tex.getX(at),
      du = tex.getX(at + 1) - u0,
      dv = tex.getX(at + 2) - u0
    const v0 = tex.getY(at),
      eu = tex.getY(at + 1) - v0,
      ev = tex.getY(at + 2) - v0
    // Keep detail bounded for very large skins.
    const X = Math.min(128, Math.round(Math.hypot(du * width, eu * height)))
    const Y = Math.min(160, Math.round(Math.hypot(dv * width, ev * height)))
    if (!X || !Y) continue
    const uv = (x: number, y: number) => [
      u0 + (du * (x + 0.5)) / X + (dv * (y + 0.5)) / Y,
      v0 + (eu * (x + 0.5)) / X + (ev * (y + 0.5)) / Y,
    ]
    const mask = new Uint8Array(X * Y)
    for (let y = 0; y < Y; y++)
      for (let x = 0; x < X; x++) {
        const [u, v] = uv(x, y)
        mask[x + y * X] =
          rgba[4 * (Math.floor(u * width) + Math.floor((1 - v) * height) * width) + 3] > 65 ? 1 : 0
      }
    const surface = (x: number, y: number) =>
      origin
        .clone()
        .addScaledVector(across, x / X)
        .addScaledVector(down, y / Y)
    const wall = (x: number, y: number, a: number, b: number, u: number, v: number) => {
      const A = surface(x, y),
        B = surface(a, b),
        start = points.length / 3
      points.push(
        ...A.toArray(),
        ...B.toArray(),
        ...B.multiply(ratio).toArray(),
        ...A.multiply(ratio).toArray(),
      )
      coords.push(u, v, u, v, u, v, u, v)
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
    }
    for (let y = 0; y < Y; y++)
      for (let x = 0; x < X; x++) {
        const j = x + y * X
        if (!mask[j]) continue
        const [u, v] = uv(x, y)
        if (x === 0 || !mask[j - 1]) wall(x, y, x, y + 1, u, v)
        if (x === X - 1 || !mask[j + 1]) wall(x + 1, y + 1, x + 1, y, u, v)
        if (y === 0 || !mask[j - X]) wall(x + 1, y, x, y, u, v)
        if (y === Y - 1 || !mask[j + X]) wall(x, y + 1, x + 1, y + 1, u, v)
        if (points.length > 600000) return
      }
  }
  if (points.length === 0) return
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(coords, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
