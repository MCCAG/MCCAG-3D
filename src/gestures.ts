import { slideObject } from './sceneMove.ts'
import { Euler, Quaternion, Raycaster, Vector2, Vector3 } from 'three'
import type { Studio } from './studio.ts'
import { hitTest } from './interaction.ts'
import { find, locked } from './actions.ts'
import { clamp, round, transform, vec } from './project.ts'
import { session as s } from './session.ts'
import { limbType } from './joints.ts'
import { lensPoint } from './stage.ts'
import { $, notify } from './ui.ts'

function cropBox(a: Studio, e: PointerEvent) {
  const rect = a.stage.canvas.getBoundingClientRect()
  const box = document.createElement('div')
  box.className = 'cropBox4'
  $('frame').appendChild(box)
  const x = e.clientX - rect.left,
    y = e.clientY - rect.top
  let width = 0,
    height = 0,
    left = x,
    top = y
  const move = (evt: PointerEvent) => {
    const dx = evt.clientX - e.clientX,
      dy = evt.clientY - e.clientY
    const r = Math.min(
      1,
      Math.max(Math.abs(dx) / rect.width, Math.abs(dy) / rect.height),
      dx >= 0 ? 1 - x / rect.width : x / rect.width,
      dy >= 0 ? 1 - y / rect.height : y / rect.height,
    )
    width = r * rect.width
    height = r * rect.height
    left = x - (dx < 0 ? width : 0)
    top = y - (dy < 0 ? height : 0)
    Object.assign(box.style, {
      width: width + 'px',
      height: height + 'px',
      left: left + 'px',
      top: top + 'px',
    })
  }
  return {
    move,
    end: (cancel: boolean) => {
      box.remove()
      s.tool = 'orbit'
      if (width > 18 && !cancel) {
        const c = a.p.camera
        const x = (2 * (left + width / 2)) / rect.width - 1,
          y = (2 * (top + height / 2)) / rect.height - 1
        const pt = lensPoint(x, y, c.lens / 100)
        const unit =
          ((67 * 100) / c.zoom / Math.min(rect.width, rect.height)) *
          (1 +
            (c.kind === 'perspective' ? Math.max(0, c.fov - 42) * 0.0034 : 0) +
            Math.max(0, c.lens) * 0.0011)
        a.begin()
        c.x = round(clamp(c.x - pt.x * rect.width * unit, -2000, 2000))
        c.y = round(clamp(c.y - pt.y * rect.height * unit, -2000, 2000))
        c.zoom = round(clamp((c.zoom * rect.width) / width, 20, 300))
        a.finish()
      }
      a.layout()
    },
  }
}
function dragLimb(a: Studio, e: PointerEvent) {
  const stage = a.stage
  const hit = hitTest(stage, a.p, e)
  let n = hit?.n
  while (n && !limbType(n)) n = find(a.p, n.parent)
  if (!n || locked(a.p, n)) return
  const obj = stage.model.nodes.get(n.id)
  if (!obj?.parent) return
  s.extra.clear()
  s.selected = n.id
  const state = transform(a.active!)
  const original = obj.quaternion.clone()
  const parent = obj.parent.matrixWorld.clone().invert()
  const pivot = obj.position.clone()
  const start = new Vector3(0, -1, 0).applyQuaternion(original)
  const radius = Math.max(0.1, (limbType(n) === 'arm' ? 9 : 11) * obj.scale.y)
  const rect = stage.canvas.getBoundingClientRect()
  const ray = new Raycaster()
  let moved = false
  const pos = (x: number, y: number) => {
    const pt = lensPoint(
      ((x - rect.left) * 2) / rect.width - 1,
      1 - ((y - rect.top) * 2) / rect.height,
      stage.currentLens / 100,
    )
    ray.setFromCamera(new Vector2(pt.x, pt.y), stage.cam)
    ray.ray.applyMatrix4(parent)
    const target = ray.ray.closestPointToPoint(pivot, new Vector3()).sub(pivot)
    const d = Math.sqrt(Math.max(0, radius * radius - target.lengthSq()))
    if (!d) return target.normalize()
    const first = target.clone().addScaledVector(ray.ray.direction, d)
    const last = target.clone().addScaledVector(ray.ray.direction, -d)
    return (first.dot(start) > last.dot(start) ? first : last).normalize()
  }
  const initial = pos(e.clientX, e.clientY)
  return {
    move: (evt: PointerEvent) => {
      if (!moved && Math.hypot(evt.clientX - e.clientX, evt.clientY - e.clientY) < 2) return
      if (!moved) {
        a.begin()
        if (s.mode !== 'animate') {
          delete a.p.still
          a.p.pose = ''
        }
        moved = true
      }
      const endpoint = pos(evt.clientX, evt.clientY)
      const q = new Quaternion().setFromUnitVectors(initial, endpoint).multiply(original)
      const angle = new Euler().setFromQuaternion(q, 'ZYX')
      a.handle({ ...state, rot: vec((i) => round(([angle.x, angle.y, angle.z][i] * 180) / Math.PI)) })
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
export function installGestures(a: Studio) {
  const scene = a.stage.canvas
  let current: undefined | { move: (e: PointerEvent) => void; end: (cancel: boolean) => void }
  let pointer = -1
  const end = (cancel: boolean) => {
    if (!current) return
    const op = current
    current = undefined
    pointer = -1
    op.end(cancel)
  }
  scene.addEventListener(
    'pointerdown',
    (e) => {
      if (a.busy || a.exporting || a.space || e.button !== 0 || !e.isPrimary) return
      if (s.tool !== 'region' && s.tool !== 'grab' && s.tool !== 'arrange') return
      e.stopImmediatePropagation()
      e.preventDefault()
      current =
        s.tool === 'region' ? cropBox(a, e) : s.tool === 'arrange' ? slideObject(a, e) : dragLimb(a, e)
      if (!current) {
        if (s.tool === 'arrange') return
        notify('点住手臂或腿部拖动，按住空格可转动视角')
        return
      }
      pointer = e.pointerId
      scene.setPointerCapture(pointer)
    },
    true,
  )
  scene.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId === pointer) current?.move(e)
    },
    true,
  )
  scene.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId === pointer) end(false)
    },
    true,
  )
  scene.addEventListener('lostpointercapture', (e) => {
    if (e.pointerId === pointer) end(true)
  })
  document.addEventListener('keydown', (e) => {
    if (
      e.key !== 'Escape' ||
      $<HTMLDialogElement>('modal').open ||
      !['grab', 'region', 'arrange'].includes(s.tool)
    )
      return
    end(true)
    s.tool = s.mode === 'photo' ? 'orbit' : s.mode === 'animate' ? 'rotate' : 'select'
    a.layout()
  })
}
