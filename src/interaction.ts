import * as T from 'three'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { faces, round, vec, clamp } from './project.ts'
import type { Part, Project, Side, Transform } from './project.ts'
import { lensPoint } from './stage.ts'
import type { Stage } from './stage.ts'
import { rad } from './mesh.ts'
import { find, locked } from './actions.ts'
import { editingCamera, session as s } from './session.ts'

export interface Hit {
  n: Part
  face: Side
  texture?: string
  u: number
  v: number
}
export function hitTest(
  stage: Stage,
  p: Project,
  e: { clientX: number; clientY: number },
  transparent = false,
): Hit | undefined {
  const r = stage.canvas.getBoundingClientRect()
  const pt = lensPoint(
    ((e.clientX - r.left) / r.width) * 2 - 1,
    1 - ((e.clientY - r.top) / r.height) * 2,
    stage.currentLens / 100,
  )
  const ray = new T.Raycaster()
  ray.setFromCamera(new T.Vector2(pt.x, pt.y), stage.cam)
  const intersects = ray.intersectObjects([...stage.model.cubes.values()], false)
  for (const hit of intersects) {
    const n = find(p, hit.object.userData.id)
    if (!n || !hit.uv || hit.faceIndex == null) continue
    let visible = true
    for (let o: T.Object3D | null = hit.object; o; o = o.parent) if (!o.visible) visible = false
    if (!visible) continue
    const face = n.primitive
      ? 'south'
      : faces[hit.object.userData.jointed ? hit.face!.materialIndex : Math.floor(hit.faceIndex / 2)]
    const f = n.faces[face]
    if (f?.off) continue
    const tile = stage.model.tiles.get(f?.texture || '')
    let u = clamp(hit.uv.x, 0, 0.9999999),
      v = clamp(1 - hit.uv.y, 0, 0.9999999)
    // Portrait expressions temporarily map the entire front face to a cut-out texture.
    if (
      face === 'south' &&
      (n.id === 'head-base' || n.id === 'head-outer') &&
      stage.model.cubes.get(n.id)?.material[4].userData.expression &&
      tile
    ) {
      u = ((n.id === 'head-base' ? 8 : 40) + 8 * u) / 64
      v = (8 + 8 * v) / tile.meta.h
    }
    if (tile && !transparent) {
      const x = Math.floor(tile.canvas.width * u),
        y = Math.floor(tile.canvas.height * v)
      if (tile.ctx.getImageData(x, y, 1, 1).data[3] < 66) continue
    }
    return { n, face, texture: f?.texture, u, v }
  }
}
export class Gizmo {
  stage: Stage
  controls: TransformControls
  group = new T.Group()
  outlines = new T.Group()
  lines = new T.LineBasicMaterial({
    color: 0x1685ff,
    depthTest: false,
    transparent: true,
    opacity: 0.76,
  })
  edge = new T.EdgesGeometry(new T.BoxGeometry())
  constructor(
    stage: Stage,
    start: () => void,
    moving: (t: Transform) => void,
    end: () => void,
    redraw: () => void,
  ) {
    this.stage = stage
    const ctl = (this.controls = new TransformControls(stage.cam, stage.canvas))
    ctl.setSize(0.78)
    ctl.enabled = false
    this.group.add(ctl.getHelper(), this.outlines)
    stage.scene.add(this.group)
    ctl.addEventListener('mouseDown', start)
    ctl.addEventListener('mouseUp', end)
    ctl.addEventListener('change', redraw)
    ctl.addEventListener('objectChange', () => {
      const obj = ctl.object
      if (!obj) return
      moving({
        pos: vec((i) => round(obj.position.getComponent(i))),
        rot: vec((i) => round([obj.rotation.x, obj.rotation.y, obj.rotation.z][i] / rad)),
        scale: vec((i) => Math.max(0.01, round(obj.scale.getComponent(i)))),
      })
    })
  }
  configure(p: Project) {
    const stage = this.stage,
      ctl = this.controls
    const selected = find(p, s.selected)
    const obj = stage.model.nodes.get(s.selected)
    this.outlines.clear()
    const edit =
      s.tool !== 'grab' &&
      s.tool !== 'arrange' &&
      (s.mode === 'model' || (s.mode === 'animate' && !s.playing && !editingCamera()))
    let visible = !!obj
    for (let a: T.Object3D | null | undefined = obj; a; a = a.parent) if (!a.visible) visible = false
    this.group.visible = edit && visible
    if (edit && visible && obj && selected) {
      const outline = (target: T.Object3D) => {
        // A single oriented box keeps dense accessories readable when their group is selected.
        const inv = target.matrixWorld.clone().invert(),
          bounds = new T.Box3(),
          partBox = new T.Box3(),
          relative = new T.Matrix4()
        target.traverseVisible((child) => {
          if (!(child instanceof T.Mesh) || child.userData.decorative) return
          if (!child.geometry.boundingBox) child.geometry.computeBoundingBox()
          relative.multiplyMatrices(inv, child.matrixWorld)
          partBox.copy(child.geometry.boundingBox).applyMatrix4(relative)
          bounds.union(partBox)
        })
        if (bounds.isEmpty()) return
        const center = bounds.getCenter(new T.Vector3()),
          size = bounds.getSize(new T.Vector3()).addScalar(0.012)
        const line = new T.LineSegments(this.edge, this.lines)
        line.userData.target = target
        line.userData.box = new T.Matrix4().makeTranslation(center.x, center.y, center.z).scale(size)
        line.matrixAutoUpdate = false
        line.renderOrder = 5000
        this.outlines.add(line)
      }
      outline(obj)
      for (const id of s.extra) {
        const t = stage.model.nodes.get(id)
        if (t) outline(t)
      }
      if (!s.extra.size && !locked(p, selected) && s.tool !== 'select' && s.tool !== 'grab') {
        ctl.enabled = true
        ctl.setMode(s.tool === 'rotate' ? 'rotate' : s.tool === 'scale' ? 'scale' : 'translate')
        ctl.setRotationSnap(s.snap ? rad * 5 : null)
        ctl.setTranslationSnap(s.snap ? 0.5 : null)
        ctl.setScaleSnap(s.snap ? 0.05 : null)
        ctl.setSpace(s.objectSpace)
        ctl.camera = stage.cam
        ctl.attach(obj)
        this.sync()
        return
      }
    }
    ctl.enabled = false
    ctl.detach()
  }
  sync() {
    if (!this.group.visible) return
    this.controls.camera = this.stage.cam
    this.stage.model.root.updateMatrixWorld(true)
    for (const line of this.outlines.children) {
      const target = line.userData.target as T.Object3D
      line.matrix.multiplyMatrices(target.matrixWorld, line.userData.box)
      line.matrixWorldNeedsUpdate = true
    }
  }
}
