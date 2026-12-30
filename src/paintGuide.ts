import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments } from 'three'
import { faces } from './project.ts'
import type { Part, Side } from './project.ts'
import type { Stage } from './stage.ts'
import { session as s } from './session.ts'

// The guide is a separate editor overlay. It follows bent limb edges and
// never appears in textures, screenshots rendered for export, or thumbnails.
export class PaintGuide {
  line = new LineSegments(
    new BufferGeometry(),
    new LineBasicMaterial({ color: 0x168afa, depthTest: false, transparent: true, opacity: 0.84 }),
  )
  key = ''
  constructor() {
    this.line.matrixAutoUpdate = false
    this.line.visible = false
    this.line.renderOrder = 5000
  }
  clear() {
    this.line.visible = false
    this.key = ''
  }
  show(stage: Stage, n: Part, side: Side) {
    const mesh = stage.model.cubes.get(n.id)
    if (!mesh || n.primitive || s.paintScope === 'all') {
      this.clear()
      return
    }
    const key = mesh.uuid + side + s.paintScope
    if (this.key === key) return
    this.key = key
    const coords: number[] = [],
      p = mesh.geometry.getAttribute('position')
    const edge = (a: number, b: number) =>
      coords.push(p.getX(a), p.getY(a), p.getZ(a), p.getX(b), p.getY(b), p.getZ(b))
    let start = 0
    for (const k of faces) {
      const rows = mesh.userData.jointed && k !== 'up' && k !== 'down' ? 12 : 1
      if (s.paintScope === 'part' || side === k) {
        edge(start, start + 1)
        for (let i = start; i < start + rows * 2; i += 2) {
          edge(i, i + 2)
          edge(i + 1, i + 3)
        }
        edge(start + rows * 2, start + rows * 2 + 1)
      }
      start += (rows + 1) * 2
    }
    this.line.geometry.dispose()
    this.line.geometry = new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute(coords, 3),
    )
    this.line.matrix.copy(mesh.matrixWorld)
    this.line.matrixWorldNeedsUpdate = true
    this.line.visible = true
  }
}
