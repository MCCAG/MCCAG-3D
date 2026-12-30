import { faceAt } from './paintBounds.ts'
import { clearPins, dropMount } from './mountInput.ts'
import { clamp, round } from './project.ts'
import type { CameraState } from './project.ts'
import { find, locked, reparent } from './actions.ts'
import { editingCamera, session as s } from './session.ts'
import { $, notify } from './ui.ts'
import { hitTest } from './interaction.ts'
import { drawAtlas, unwrap } from './paint.ts'
import type { Studio } from './studio.ts'
import { left } from './view.ts'
interface Drag {
  id: number
  x: number
  y: number
  camera: CameraState
  moved: boolean
  right: boolean
  left: boolean
  op: 'rotate' | 'pan' | 'zoom' | 'paint' | 'atlas'
  alt: boolean
}
export function pointer(
  a: Studio,
  importFiles: (files: File[], mount?: number, shift?: boolean) => Promise<void>,
  context: (e: PointerEvent) => void,
) {
  const scene = a.stage.canvas
  let drag: Drag | undefined,
    dragItem = '',
    wheelTimer = 0
  const finishWheel = () => {
    if (wheelTimer) {
      clearTimeout(wheelTimer)
      wheelTimer = 0
      a.finishCamera()
    }
  }
  const adjustCamera = (fn: (camera: CameraState) => void) => {
    try {
      a.changeCamera(fn)
      a.updateCameraFields()
      a.invalidate()
      return true
    } catch (error) {
      drag = undefined
      wheelTimer = 0
      scene.classList.remove('dragging')
      void a.recover(error)
      return false
    }
  }
  const stroke = (e: PointerEvent, atlas = false) => {
    try {
      const stage = a.stage
      if (atlas) {
        const el = $('textureCanvas')
        if (!el) return
        const r = el.getBoundingClientRect(),
          tile = stage.model.tiles.get(s.texture)
        if (!tile) return
        const u = (e.clientX - r.left) / r.width,
          v = (e.clientY - r.top) / r.height
        if (u < 0 || u >= 1 || v < 0 || v >= 1) {
          a.brush.last = undefined
          return
        }
        a.brush.apply(a.p, tile, u, v, e.altKey)
      } else {
        const hit = hitTest(stage, a.p, e, e.shiftKey)
        if (!hit || locked(a.p, hit.n)) {
          a.brush.last = undefined
          return
        }
        const first = a.brush.start
        if (
          first &&
          s.paintScope !== 'all' &&
          (first.id !== hit.n.id || (s.paintScope === 'face' && first.side !== hit.face))
        ) {
          a.brush.last = undefined
          return
        }
        s.selected = hit.n.id
        s.face = hit.face
        if (!hit.texture) {
          if (e.altKey || s.tool === 'pick') {
            s.ink = hit.n.color
            return
          }
          const id = unwrap(a.p, hit.n)
          const pos = { clientX: e.clientX, clientY: e.clientY }
          a.busy = true
          void stage.model
            .load(a.p)
            .then(() => {
              const target = hitTest(stage, a.p, pos)
              const tile = stage.model.tiles.get(id)
              if (target && tile) a.brush.apply(a.p, tile, target.u, target.v, false, target.face)
              if (!drag) {
                a.brush.finish(a.p)
                a.finish()
                a.layout()
              }
              a.invalidate()
            })
            .catch((err) => a.recover(err))
            .finally(() => (a.busy = false))
          return
        }
        if (hit.texture !== s.texture) {
          s.texture = hit.texture
          a.props(true)
        }
        const tile = stage.model.tiles.get(hit.texture)
        if (!tile) return
        a.brush.apply(a.p, tile, hit.u, hit.v, e.altKey, hit.face)
      }
      drawAtlas(a.p, stage)
      a.invalidate()
    } catch (e) {
      notify(e instanceof Error ? e.message : '绘制失败', true)
    }
  }
  function down(e: PointerEvent) {
    if (!e.isPrimary || drag || a.exporting || a.busy) return
    const atlas = (e.target as HTMLElement).id === 'textureCanvas'
    if (!atlas && e.target !== scene) return
    if (atlas && e.button !== 0) return
    finishWheel()
    if (a.gizmo.controls.dragging) return
    e.preventDefault()
    if (atlas && s.tool === 'select') {
      const tile = a.stage.model.tiles.get(s.texture)
      if (!tile) return
      const r = $('textureCanvas').getBoundingClientRect()
      const w = tile.canvas.width,
        h = tile.canvas.height
      const match = faceAt(
        a.p,
        tile.meta,
        w,
        h,
        Math.floor(((e.clientX - r.left) * w) / r.width),
        Math.floor(((e.clientY - r.top) * h) / r.height),
        s.selected,
      )
      if (match) {
        s.face = match.side
        a.select(match.n.id)
      }
      return
    }
    const op: Drag['op'] = atlas
      ? 'atlas'
      : e.button === 1
        ? 'rotate'
        : e.button === 2
          ? 'pan'
          : s.tool === 'pan'
            ? 'pan'
            : s.tool === 'zoom'
              ? 'zoom'
              : s.mode === 'paint' && !a.space && s.tool !== 'select'
                ? 'paint'
                : 'rotate'
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      camera: { ...a.viewport.camera },
      op,
      moved: false,
      right: e.button === 2,
      left: e.button === 0,
      alt: e.altKey,
    }
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    if (a.guide.line.visible) {
      a.guide.clear()
      a.invalidate()
    }
    if (op === 'atlas' || op === 'paint') {
      a.begin()
      stroke(e, atlas)
    } else scene.classList.add('dragging')
  }
  let hover = 0
  const clearHover = () => {
    cancelAnimationFrame(hover)
    if (s.mode !== 'paint' || drag) return
    a.guide.clear()
    drawAtlas(a.p, a.stage)
    a.invalidate()
  }
  scene.addEventListener('pointerleave', clearHover)
  scene.addEventListener('pointermove', (e) => {
    if (s.mode !== 'paint' || drag || a.busy || a.exporting) return
    cancelAnimationFrame(hover)
    hover = requestAnimationFrame(() => {
      if (s.mode !== 'paint' || drag || a.busy || a.exporting) return
      const hit = hitTest(a.stage, a.p, e, e.shiftKey)
      if (!hit || locked(a.p, hit.n)) {
        if (a.guide.line.visible) clearHover()
        return
      }
      const previous = a.guide.key
      a.guide.show(a.stage, hit.n, hit.face)
      if (previous !== a.guide.key || hit.n.primitive) {
        drawAtlas(a.p, a.stage, hit.n.id, hit.face)
        a.invalidate()
      }
    })
  })
  document.addEventListener('pointerdown', down)
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || a.exporting || a.busy) return
    if (drag.op === 'paint' || drag.op === 'atlas') {
      stroke(e, drag.op === 'atlas')
      return
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < 3) return
    if (!drag.moved) a.begin()
    drag.moved = true
    const b = drag.camera
    const c = { ...b }
    const filming = s.mode === 'photo' || s.mode === 'animate'
    const r = scene.getBoundingClientRect()
    if (drag.op === 'pan') {
      const scale =
        (((134 * 100) / b.zoom / Math.min(r.width, r.height)) *
          (1 +
            (b.kind === 'perspective' ? Math.max(0, b.fov - 42) * 0.0034 : 0) +
            (s.mode === 'photo' || editingCamera() ? Math.max(0, b.lens) * 0.0011 : 0))) /
        (filming ? 1 : s.mode === 'paint' ? 0.94 : 0.87)
      c.x = round(clamp(b.x + dx * scale, -2000, 2000))
      c.y = round(clamp(b.y + dy * scale, -2000, 2000))
    } else if (drag.op === 'zoom') c.zoom = clamp(Math.round(b.zoom * Math.exp(-dy * 0.01)), 20, 300)
    else {
      c.yaw = round(((((b.yaw - (dx * 230) / r.width + 180) % 360) + 360) % 360) - 180)
      c.pitch = round(clamp(b.pitch + (dy * 180) / r.height, -89, 89))
    }
    adjustCamera((camera) => Object.assign(camera, c))
  })
  function end(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return
    const last = drag
    drag = undefined
    scene.classList.remove('dragging')
    if (last.op === 'atlas' || last.op === 'paint') {
      if (a.busy) return
      const skin = a.brush.edited.has(a.stage.model.tiles.get('skin')!)
      a.brush.finish(a.p)
      a.finish()
      if (skin && a.p.relief !== false) a.stage.model.build(a.p.parts)
      a.props(true)
      left(a.p)
      a.invalidate()
    } else if (last.moved) a.finishCamera()
    else if (
      e.type === 'pointerup' &&
      last.right &&
      Math.hypot(e.clientX - last.x, e.clientY - last.y) < 3
    )
      context(e)
    else if (e.type === 'pointerup' && last.left && last.op === 'rotate') {
      const hit = hitTest(a.stage, a.p, e)
      if (hit) {
        s.face = hit.face
        let id = s.mode !== 'paint' && !last.alt && hit.n.role && hit.n.parent ? hit.n.parent : hit.n.id
        if (!last.alt && s.tab === 'light' && (s.mode === 'photo' || s.mode === 'animate')) {
          for (let n: typeof hit.n | undefined = hit.n; n; n = find(a.p, n.parent)) {
            if (n.figure || n.role === 'player' || n.role === 'guest_player') {
              id = n.id
              break
            }
          }
        }
        a.select(id, false, e.ctrlKey || e.metaKey || e.shiftKey)
      }
    }
  }
  document.addEventListener('pointerup', end)
  document.addEventListener('pointercancel', end)
  scene.addEventListener('dblclick', (e) => {
    if (
      e.button !== 0 ||
      s.mode === 'paint' ||
      s.tab === 'light' ||
      editingCamera() ||
      a.gizmo.controls.dragging
    )
      return
    const hit = hitTest(a.stage, a.p, e)
    if (hit) {
      s.face = hit.face
      if (s.mode === 'photo') {
        s.mode = 'model'
        s.tool = 'move'
      }
      a.select(hit.n.id, true)
    }
  })
  scene.addEventListener('contextmenu', (e) => e.preventDefault())
  scene.addEventListener('auxclick', (e) => {
    if (e.button === 1) e.preventDefault()
  })
  scene.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (a.busy || a.exporting || drag) return
      if (!wheelTimer) a.begin()
      clearTimeout(wheelTimer)
      if (
        adjustCamera((c) => {
          c.zoom = clamp(Math.round(c.zoom * Math.exp(-Math.sign(e.deltaY) * 0.074)), 20, 300)
        })
      )
        wheelTimer = window.setTimeout(finishWheel, 210)
    },
    { passive: false },
  )
  document.addEventListener('dragstart', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-node]')
    if (!el) return
    dragItem = el.dataset.node!
    e.dataTransfer?.setData('text/plain', dragItem)
  })
  document.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types.includes('Files')) {
      e.preventDefault()
      $('drop').hidden = $<HTMLDialogElement>('modal').open
      dropMount(a, e, true)
      return
    }
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-node],#tree')
    if (t && dragItem) {
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
      t.classList.add('drop')
    }
  })
  function clearDrag() {
    clearPins()
    $('drop').hidden = true
    document.querySelectorAll('.drop').forEach((el) => el.classList.remove('drop'))
  }
  document.addEventListener('dragleave', (e) => {
    ;(e.target as HTMLElement).closest('.drop')?.classList.remove('drop')
    if (!e.relatedTarget) clearDrag()
  })
  document.addEventListener('dragend', () => {
    dragItem = ''
    clearDrag()
  })
  document.addEventListener('drop', (e) => {
    e.preventDefault()
    clearDrag()
    if (a.busy || a.exporting) return
    const files = Array.from(e.dataTransfer?.files || [])
    if (files.length) {
      void importFiles(files, dropMount(a, e), e.shiftKey).catch((err) => a.recover(err))
      return
    }
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-node],#tree')
    if (!dragItem || !t) return
    const parent = t.dataset.node || null,
      id = dragItem
    dragItem = ''
    if (id !== parent)
      void a.commit(() => {
        reparent(a.p, id, parent)
        if (parent) s.collapsed.delete(parent)
      }, 'build')
  })
}
