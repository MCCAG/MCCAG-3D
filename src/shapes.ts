import {
  CapsuleGeometry,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Path,
  PlaneGeometry,
  Shape as Outline,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import type { BufferGeometry } from 'three'
import { node, shapeNames, skinParts, vec, round, clamp } from './project.ts'
import type { Part, Project, V3, Shape } from './project.ts'
import { makePart, find } from './actions.ts'

export const defaultSizes: Record<Shape, V3> = {
  sphere: [8, 8, 8],
  cylinder: [7, 10, 7],
  cone: [8, 10, 8],
  torus: [12, 12, 1.6],
  disc: [8, 8, 0],
  plane: [10, 8, 0],
  capsule: [5, 10, 5],
  tube: [8, 9, 8],
}
export function shapeGeometry(n: Part) {
  const { kind, segments: s } = n.primitive!
  const [x, y, z] = vec((i) => Math.max(0.001, n.size[i] + n.inflate * 2))
  let g: BufferGeometry
  switch (kind) {
    case 'torus': {
      // Size stores the outer diameter in X/Y and the tube diameter in Z.
      const t = clamp(z / (2 * Math.min(x, y)), 0.00001, 0.2499)
      g = new TorusGeometry(0.5 - t, t, clamp(Math.ceil(s / 3), 6, 24), s)
      g.scale(x, y, z / (2 * t))
      break
    }
    case 'cone':
    case 'cylinder': {
      g = new CylinderGeometry(kind === 'cone' ? 0 : 0.5, 0.5, 1, s, 1)
      // Give each end cap its own UV island below the wrapped wall.
      const uv = g.getAttribute('uv')
      for (const [i, group] of g.groups.entries()) {
        const indices = new Set<number>()
        for (let j = group.start; j < group.start + group.count; j++) indices.add(g.index!.getX(j))
        for (const j of indices)
          uv.setXY(
            j,
            i ? (i - 1 + uv.getX(j)) / 2 : uv.getX(j),
            i ? uv.getY(j) * 0.33 : 0.34 + 0.66 * uv.getY(j),
          )
      }
      g.scale(x, y, z)
      break
    }
    case 'capsule': {
      const d = Math.min(x, z, y)
      g = new CapsuleGeometry(0.5, Math.max(0, y / d - 1), Math.max(2, Math.round(s / 4)), s)
      g.scale(x, d, z)
      break
    }
    case 'tube': {
      const outer = new Outline(),
        hole = new Path()
      outer.absarc(0, 0, 0.5, 0, Math.PI * 2, false)
      hole.absarc(0, 0, 0.35, 0, Math.PI * 2, true)
      outer.holes.push(hole)
      g = new ExtrudeGeometry(outer, { depth: 1, curveSegments: Math.ceil(s / 2), bevelEnabled: false })
      const uv = g.getAttribute('uv')
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, uv.getX(i) + 0.5, uv.getY(i) + (i < g.groups[0].count ? 0.5 : 0))
      g.translate(0, 0, -0.5)
        .rotateX(-Math.PI / 2)
        .scale(x, y, z)
      break
    }
    case 'plane':
      g = new PlaneGeometry(x, y)
      break
    case 'disc':
      g = new CircleGeometry(0.5, s).scale(x, y, 1)
      break
    case 'sphere':
      g = new SphereGeometry(0.5, s, Math.max(3, Math.ceil(s / 2))).scale(x, y, z)
      break
  }
  // The sphere and capsule poles have a half-segment UV offset.
  // Bound the atlas coordinates before mapping to a selected UV rectangle.
  if (kind === 'sphere' || kind === 'capsule') {
    const uv = g.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, clamp(uv.getX(i), 0, 1), clamp(uv.getY(i), 0, 1))
  }
  g.clearGroups()
  g.addGroup(0, g.index?.count ?? g.getAttribute('position').count, 4)
  return g
}
export function shapeUV(u: number, v: number, n: Part) {
  const f = n.faces.south
  let a = u,
    b = 1 - v
  if (f) {
    for (let j = 0; j < Math.round((f.rotation ?? 0) / 90) % 4; j++) [a, b] = [b, 1 - a]
    const [l, t, r, d] = f.uv
    return [l + a * (r - l), t + b * (d - t)]
  }
  return [a, b]
}
export function addShape(p: Project, kind: Shape, selected: string) {
  const parent = find(p, selected)
  const id = makePart(p, parent?.lamp ? '' : selected)
  const n = find(p, id)!
  n.name = shapeNames[kind]
  n.primitive = { kind, segments: kind === 'torus' ? 64 : 32 }
  n.size = [...defaultSizes[kind]]
  if (!parent || parent.lamp) n.pos = [0, n.size[1] / 2, 0]
  else if (parent.id === 'player') n.pos = [0, round(32 + n.size[1] / 2), 0]
  else if (parent.kind === 'cube') n.pos[1] += n.size[1] / 2 - 1
  return id
}
export const mannequins = { block: '方块人形', slim: '细臂人形', round: '关节人偶' }
export function mannequin(kind: keyof typeof mannequins): Part[] {
  const root = node(mannequins[kind], null, { figure: true })
  const list = [root]
  const parts = skinParts(kind === 'slim')
  const palette = ['#ffceaa', '#5a93e9', '#ffceaa', '#ffceaa', '#3d5279', '#3d5279']
  let i = 0
  for (const joint of parts.filter((n) => n.parent === 'player')) {
    const base = parts.find((n) => n.parent === joint.id && n.role?.endsWith('-base'))!
    const pivot = node(joint.name, root.id, { pos: [...joint.pos] })
    list.push(pivot)
    const roundBody = kind === 'round'
    if (roundBody && i >= 2) {
      const jointName = i < 4 ? '臂' : '腿'
      const forearm = node(joint.name[0] + (i < 4 ? '肘' : '膝'), pivot.id, {
        pos: [0, base.center[1], 0],
      })
      list.push(forearm)
      for (const top of [true, false]) {
        const color = top && i < 4 ? '#5a93e9' : palette[i]
        list.push(
          node((top ? '上' : '下') + jointName, top ? pivot.id : forearm.id, {
            kind: 'cube',
            primitive: { kind: 'capsule', segments: 24 },
            center: [0, top ? base.center[1] + 3 : -3, 0],
            size: [3.65, 6.45, 3.65],
            color,
          }),
        )
      }
      list.push(
        node('关节', forearm.id, {
          kind: 'cube',
          size: [2.7, 2.7, 2.7],
          primitive: { kind: 'sphere', segments: 20 },
          color: '#455a78',
        }),
      )
    } else {
      list.push(
        node(joint.name + '主体', pivot.id, {
          kind: 'cube',
          size: roundBody && i === 1 ? [8.8, 13, 5.6] : [...base.size],
          center: [...base.center],
          color: palette[i],
          ...(roundBody ? { primitive: { kind: i === 0 ? 'sphere' : 'capsule', segments: 32 } } : {}),
        }),
      )
    }
    i++
  }
  return list
}
export function addMannequin(p: Project, kind: keyof typeof mannequins) {
  const parts = mannequin(kind)
  if (p.parts.length + parts.length > 1024) throw Error('部件过多，请先整理场景')
  const root = parts[0]
  const others = p.parts.filter((n) => !n.parent && !n.lamp && n.setPiece !== 'set')
  if (others.length) {
    let x = 0
    while (others.some((n) => Math.abs(n.pos[0] - x) < 16)) x = x > 0 ? -x : -x + 18
    root.pos[0] = x
  }
  p.parts.push(...parts)
  return root.id
}
