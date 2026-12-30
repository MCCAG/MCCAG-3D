import { BoxGeometry, Vector3 } from 'three'
import type { BufferGeometry, Mesh, Group } from 'three'
import type { Part, V3 } from './project.ts'

// Split only the skinned limbs. The extra vertices follow the same UV planes as a flat box.
export function articulated(box: BoxGeometry, size: V3) {
  const mesh = new BoxGeometry(...size, 1, 12, 1)
  const src = box.getAttribute('uv'),
    uv = mesh.getAttribute('uv')
  let at = 0
  for (let i = 0; i < 6; i++) {
    const rows = i === 2 || i === 3 ? 1 : 12
    for (let j = 0; j <= rows; j++)
      for (let k = 0; k < 2; k++) {
        const p = i * 4 + k,
          t = j / rows
        uv.setXY(
          at++,
          src.getX(p) * (1 - t) + src.getX(p + 2) * t,
          src.getY(p) * (1 - t) + src.getY(p + 2) * t,
        )
      }
  }
  return mesh
}
const toRad = Math.PI / 180
export function limbType(p?: Part) {
  const name = p?.role?.split('_').at(-1)
  return name === 'ra' || name === 'la' ? 'arm' : name === 'rl' || name === 'll' ? 'leg' : ''
}
export function jointAngle(n: Part) {
  return (n.bend ?? 0) * toRad * (limbType(n) === 'arm' ? -1 : 1)
}
function fold(geometry: BufferGeometry, angle: number, y: number) {
  const target = geometry.getAttribute('position')
  const rest: Float32Array = (geometry.userData.rest ??= target.array.slice())
  // Rotate around the center of the elbow/knee with a narrow continuous join.
  for (let i = 0; i < target.count; i++) {
    const dy = rest[3 * i + 1] - y,
      z = rest[3 * i + 2]
    const a = Math.max(0, Math.min(1, 0.5 - dy * 0.5)) * angle
    target.setXYZ(
      i,
      rest[3 * i],
      dy * Math.cos(a) - z * Math.sin(a) + y,
      dy * Math.sin(a) + z * Math.cos(a),
    )
  }
  target.needsUpdate = true
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
}
export function updateBends(parts: Part[], cubes: Map<string, Mesh>, nodes: Map<string, Group>) {
  const joints = new Map(parts.filter((n) => limbType(n)).map((n) => [n.id, n]))
  for (const n of parts) {
    const joint = joints.get(n.parent ?? '')
    if (!joint) continue
    const a = jointAngle(joint)
    const y = limbType(joint) === 'arm' ? -4 : -6
    const mesh = cubes.get(n.id)
    if (mesh?.userData.jointed) {
      if ((mesh.userData.angle ?? 0) === a) continue
      mesh.userData.angle = a
      fold(mesh.geometry, a, y - n.center[1])
      for (const child of mesh.children)
        if ('geometry' in child && child.userData.decorative)
          fold(child.geometry as BufferGeometry, a, y - n.center[1])
    } else if (a && (n.mount === 3 || n.mount === 4 || n.wear?.slot === 'ra' || n.wear?.slot === 'la')) {
      const target = nodes.get(n.id)
      if (!target) continue
      target.position.y -= y
      target.position.applyAxisAngle(new Vector3(1, 0, 0), a)
      target.position.y += y
      target.rotateOnWorldAxis(new Vector3(1, 0, 0), a)
    }
  }
}
