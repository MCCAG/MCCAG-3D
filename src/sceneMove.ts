import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import type { Studio } from './studio.ts'
import { arrangeRoot, visibleBox } from './sceneGraph.ts'
import { hitTest } from './interaction.ts'
import { locked } from './actions.ts'
import { session as s } from './session.ts'
import { lensPoint } from './stage.ts'
import { round } from './project.ts'
import { updateVectors } from './panels.ts'
import { notify } from './ui.ts'

export function slideObject(a: Studio, e: PointerEvent) {
  const stage = a.stage
  const hit = hitTest(stage, a.p, e)
  const n = hit ? arrangeRoot(a.p, hit.n.id) : undefined
  if (!n || locked(a.p, n) || n.setPiece === 'set') {
    notify('请拖动未锁定的角色、道具或布景中的物体')
    return
  }
  const obj = stage.model.nodes.get(n.id)
  if (!obj?.parent) return
  s.selected = n.id
  s.extra.clear()
  const initial = obj.getWorldPosition(new Vector3())
  const rect = stage.canvas.getBoundingClientRect()
  const normal = new Vector3(0, 1, 0)
  const flat = Math.abs(stage.cam.getWorldDirection(new Vector3()).y) < 0.08
  if (flat) stage.cam.getWorldDirection(normal)
  const box = visibleBox(stage, n.id)
  const plane = new Plane().setFromNormalAndCoplanarPoint(normal, box.getCenter(new Vector3()))
  const ray = new Raycaster()
  const point = (evt: PointerEvent) => {
    const xy = lensPoint(
      ((evt.clientX - rect.left) * 2) / rect.width - 1,
      1 - ((evt.clientY - rect.top) * 2) / rect.height,
      stage.currentLens / 100,
    )
    ray.setFromCamera(new Vector2(xy.x, xy.y), stage.cam)
    return ray.ray.intersectPlane(plane, new Vector3())
  }
  const origin = point(e)
  if (!origin) return
  let moved = false
  a.gizmo.group.visible = false
  return {
    move: (evt: PointerEvent) => {
      const current = point(evt)
      if (!current || current.distanceTo(origin) > stage.span * 10) return
      if (!moved) {
        a.begin()
        moved = true
      }
      const world = current.sub(origin).add(initial)
      if (!flat) world.y = initial.y
      if (!evt.shiftKey && s.snap) {
        world.x = Math.round(world.x * 2) / 2
        world.z = Math.round(world.z * 2) / 2
      }
      const local = obj.parent!.worldToLocal(world)
      n.pos = [round(local.x), round(local.y), round(local.z)]
      a.syncModel()
      updateVectors(n)
      a.invalidate()
    },
    end: (cancel: boolean) => {
      if (moved && cancel) {
        const before = a.history.cancel()
        if (before) a.p = before
      } else if (moved) a.finish()
      a.layout()
    },
  }
}
