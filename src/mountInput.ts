import { Vector3 } from 'three'
import type { Studio } from './studio.ts'
import { anchors, available, wearAt } from './accessory.ts'
import { mounts } from './styleData.ts'
import { session as s } from './session.ts'
import { limbType, jointAngle } from './joints.ts'
import { find, reparent } from './actions.ts'
import { lensPoint } from './stage.ts'
import { $, notify } from './ui.ts'
import { hitTest } from './interaction.ts'

function points(a: Studio) {
  const canvas = a.stage.canvas,
    r = canvas.getBoundingClientRect()
  const pts = []
  for (const [i, anchor] of anchors.entries()) {
    if (!anchor.parent || !available(a.p, i)) continue
    const group = a.stage.model.nodes.get(anchor.parent)
    const node = find(a.p, anchor.parent)
    if (
      !group ||
      !group.visible ||
      !node ||
      (a.p.photo?.onlyHead && s.mode === 'photo' && anchor.parent !== 'head')
    )
      continue
    const v = new Vector3(...anchor.pos)
    if (limbType(node) === 'arm' && (i === 3 || i === 4)) {
      v.y += 4
      v.applyAxisAngle(new Vector3(1, 0, 0), jointAngle(node))
      v.y -= 4
    }
    const point = group.localToWorld(v)
    const proj = point.clone().project(a.stage.cam)
    let x = proj.x,
      y = proj.y
    for (let n = 0; n < 6 && a.stage.currentLens; n++) {
      const pos = lensPoint(x, y, a.stage.currentLens / 100)
      x += (proj.x - pos.x) * 0.55
      y += (proj.y - pos.y) * 0.55
    }
    if (Math.abs(x) > 1 || Math.abs(y) > 1 || proj.z > 1 || proj.z < -1) continue
    pts.push({ i, point, x: r.left + ((x + 1) * r.width) / 2, y: r.top + ((1 - y) * r.height) / 2 })
  }
  return pts
}
export function clearPins() {
  $('pins4')?.remove()
}
function mark(pts: ReturnType<typeof points>, active: number) {
  const box = $('pins4') ?? document.createElement('div')
  box.id = 'pins4'
  const visible = pts.filter((pt) => [0, 2, 3, 4].includes(pt.i) || pt.i === active)
  box.innerHTML = visible
    .map(
      ({ x, y, i }) =>
        `<i class="${i === active ? 'on' : ''}" style="left:${x}px;top:${y}px">${mounts[i]}</i>`,
    )
    .join('')
  if (!box.isConnected) document.body.appendChild(box)
}
export function dropMount(a: Studio, e: DragEvent, visible = false) {
  if (e.shiftKey || s.mode === 'paint' || $<HTMLDialogElement>('modal').open) {
    clearPins()
    return
  }
  const pts = points(a)
  const distance = (t: (typeof pts)[number]) => Math.hypot(e.clientX - t.x, e.clientY - t.y)
  let closest = pts.filter((t) => distance(t) < 50).sort((x, y) => distance(x) - distance(y))[0]?.i as
    number | undefined
  if (closest === undefined && e.target === a.stage.canvas) {
    const n = hitTest(a.stage, a.p, e)?.n
    const i = anchors.findIndex((t) => t.parent && t.parent === n?.parent)
    if (i !== -1) closest = i
  }
  if (visible) mark(pts, closest ?? -1)
  return closest
}
let snap: number | undefined,
  skip = false
export function watchShift() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Shift') {
      skip = true
      clearPins()
      snap = undefined
    }
  })
  document.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') skip = false
  })
  window.addEventListener('blur', () => {
    skip = false
    clearPins()
  })
}
export function nearMount(a: Studio) {
  const n = a.current
  if (
    skip ||
    !s.snap ||
    s.mode !== 'model' ||
    s.tool !== 'move' ||
    n?.kind !== 'group' ||
    n.role ||
    n.setPiece ||
    !a.gizmo.controls.dragging
  )
    return
  const obj = a.stage.model.nodes.get(n.id)
  if (!obj) return
  const current = obj.getWorldPosition(new Vector3())
  const pts = points(a)
  const dist = (t: (typeof pts)[number]) => t.point.distanceTo(current)
  const hit = pts.filter((t) => t.i !== n.mount && dist(t) < 2.4).sort((x, y) => dist(x) - dist(y))[0]
  snap = hit?.i
  mark(pts, snap ?? -1)
}
export function finishSnap(a: Studio) {
  clearPins()
  const choice = snap
  snap = undefined
  if (choice === undefined || skip || !a.current) return false
  const n = a.current
  try {
    reparent(a.p, n.id, anchors[choice].parent)
    wearAt(n, choice, false)
    a.stage.model.build(a.p.parts)
    notify('已对齐到' + mounts[choice])
    return true
  } catch (e) {
    notify(e instanceof Error ? e.message : '无法吸附', true)
    return false
  }
}
