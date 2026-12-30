import { drawDock } from './dock.ts'
import { videoChange } from './videoPanel.ts'
import { emittingParts } from './lightPanel.ts'
import { updateLamp } from './lighting.ts'
import { defaultSizes } from './shapes.ts'
import { updateHeld, worn } from './gear.ts'
import { mountRig, rigOf } from './avatar.ts'
import { roles } from './project.ts'
import { editFace, editStyle } from './styleData.ts'
import { defaultTransform, pivot } from './actions.ts'
import { editingCamera, session as s } from './session.ts'
import { clamp, round, zero } from './project.ts'
import type { V3, World, CameraState } from './project.ts'
import type { Studio } from './studio.ts'
import { $, notify } from './ui.ts'
import { drawTimeline } from './timeline.ts'
import { left, tools } from './view.ts'

type Numeric = 'pos' | 'rot' | 'scale' | 'size' | 'center'
export const axes = ['pos', 'rot', 'scale', 'size', 'center'] as const
function setKey<T extends object>(target: T, key: keyof T, value: unknown) {
  if (Object.hasOwn(target, key)) target[key] = value as T[keyof T]
}
export function resetVector(a: Studio, k: Numeric) {
  const n = a.editable,
    t = a.active!
  if (k === 'size') n.size = n.primitive ? [...defaultSizes[n.primitive.kind]] : [4, 4, 4]
  else if (k === 'center') n.center = zero()
  else {
    const defaults = defaultTransform(n)
    if (k === 'pos' && a.p.slim && (n.role === 'ra' || n.role === 'la'))
      defaults.pos[0] = Math.sign(n.pos[0]) * 5.5
    t[k] = defaults[k]
    if (s.mode === 'animate') a.record(n, t)
    else n[k] = t[k]
  }
  a.p.pose = ''
}
export function setField(a: Studio, el: HTMLInputElement | HTMLSelectElement, finish: boolean) {
  const key = el.dataset.field
  if (!key || a.busy || a.exporting) return
  const p = a.p
  const type = el.type
  if (type === 'number' && !finish) return
  if ((type === 'text' || el instanceof HTMLSelectElement) && !finish && !key.startsWith('ph.')) return
  const value = el.value
  if (type === 'number' && (value.trim() === '' || !Number.isFinite(Number(value)))) {
    a.props(true)
    return
  }
  const num =
    el instanceof HTMLInputElement
      ? clamp(Number(value), el.min !== '' ? Number(el.min) : -1e5, el.max !== '' ? Number(el.max) : 1e5)
      : 0
  const fieldValue =
    type === 'checkbox'
      ? (el as HTMLInputElement).checked
      : type === 'number' || type === 'range'
        ? num
        : value
  if ((type === 'range' || type === 'number') && key !== 'time' && key !== 'cameraTime') {
    for (const input of document.querySelectorAll<HTMLInputElement>(`[data-field="${key}"]`)) {
      if (input !== el || finish) input.value = String(num)
      if (input.type === 'range')
        input.style.setProperty(
          '--v',
          ((num - Number(input.min)) / (Number(input.max) - Number(input.min))) * 100 + '%',
        )
    }
  }
  if (type === 'color' && el.nextElementSibling) el.nextElementSibling.textContent = value.toUpperCase()
  if (key.startsWith('video.')) return videoChange(a, key.slice(6), value)
  switch (key) {
    case 'guides':
      s.guides = !!fieldValue
      $('guides').hidden = !s.guides
      return
    case 'snap':
      s.snap = !!fieldValue
      a.gizmo.configure(p)
      if (finish) a.props(true)
      return
    case 'radius':
      s.radius = Math.round(num)
      return
    case 'mirror':
      s.mirror = !!fieldValue
      return
    case 'ink':
      s.ink = value
      if (finish) a.props(true)
      return
    case 'tex':
      s.texture = value
      a.props(true)
      left(p)
      return
    case 'clip':
      a.stop()
      a.freeView = undefined
      s.activeClip = Number(value)
      s.time = 0
      a.layout()
      a.persist()
      return
    case 'time':
    case 'cameraTime': {
      if (s.playing) a.stop(true)
      if (!finish) a.seek(num)
      else {
        el.blur()
        a.jump(
          num,
          key === 'time' ? 'parts' : 'camera',
          el.closest<HTMLElement>('[data-owner]')?.dataset.owner,
        )
      }
      return
    }
    case 'loop':
      s.loop = !!fieldValue
      return
  }
  a.begin()
  const [group, k, axis] = key.split('.')
  let build = false,
    refresh = false
  if (group === 'ph' || group === 'face') {
    const target = group === 'ph' ? editStyle(p) : editFace(p)
    if (Object.hasOwn(target, k)) Reflect.set(target, k, fieldValue)
    if (k === 'onlyHead' || k === 'faceManual') refresh = true
    if (group === 'face') {
      a.stage.model.overlay.clear()
      refresh = true
    }
  } else if (group === 'joint') {
    const n = p.parts.find((t) => t.id === k)
    if (n && !n.locked) {
      const o = rigOf(p),
        id = k as (typeof roles)[number]
      if (axis === 'scale') o[`${id}Scale`] = num
      else if (axis === 'bend' && id !== 'body' && id !== 'head') o[id][3] = num
      else o[id][Number(axis)] = num * [-1, 1, -1][Number(axis)]
      mountRig(p, o)
      p.pose = ''
      delete p.still
    }
  } else if (group === 'c') {
    a.changeCamera((camera) => setKey(camera, k as keyof CameraState, fieldValue))
    if (editingCamera()) refresh = true
    if (k === 'fov' || k === 'lens') {
      document.querySelectorAll('.lens-options .on').forEach((b) => b.classList.remove('on'))
      refresh = true
    }
  } else if (group === 'w') {
    if (['angle', 'rays', 'bgScale', 'bgX', 'bgY', 'ambientColor', 'groundColor', 'ground'].includes(k))
      Reflect.set(p.world, k, fieldValue)
    else setKey(p.world, k as keyof World, fieldValue)
    if (k === 'grid') tools(p, a.viewport.camera, !!a.freeView)
    if (['top', 'bottom'].includes(k) && ['image', 'clear'].includes(p.world.sky))
      p.world.sky = 'gradient'
  } else if (group === 'held') {
    const item = worn(p, k)
    if (item) updateHeld(item, axis, fieldValue as boolean | number)
    left(p)
  } else if (key === 'coat4') {
    for (const n of p.parts)
      if (n.role?.endsWith('-outer') && n.role !== 'head-outer' && !n.role.includes('_'))
        n.hidden = !fieldValue
    left(p)
    refresh = true
  } else if (key === 'relief') {
    p.relief = Boolean(fieldValue)
    a.stage.model.reliefEnabled = p.relief
    build = true
  } else if (key === 'outer') {
    for (const n of p.parts)
      if (n.role?.endsWith('-outer') && !n.role.includes('_')) n.hidden = !fieldValue
    left(p)
    refresh = true
  } else if (key === 'duration') {
    const clip = a.clip
    const min = Math.max(
      0.1,
      clip.camera?.keys.at(-1)?.time ?? 0,
      ...Object.values(clip.tracks).map((t) => t.at(-1)?.time || 0),
    )
    clip.duration = Math.max(min, round(num))
    s.time = Math.min(s.time, clip.duration)
    if (finish && num < min) notify('先移除末尾关键帧，再缩短时长')
    refresh = true
  } else if (key === 'clipName') {
    a.clip.name = value.trim() || '未命名动画'
    refresh = true
  } else {
    const n = a.editable
    if (key === 'partName') {
      n.name = value.trim() || '未命名部件'
      left(p)
      refresh = true
    } else if (group === 'shape' && n.primitive) {
      if (k === 'segments') n.primitive.segments = Math.round(num)
      if (k === 'radius') {
        n.size[0] = n.size[1] = round(2 * num)
        n.size[2] = Math.min(n.size[2], round(0.98 * num))
      }
      if (k === 'tube') n.size[2] = num
      refresh = build = true
    } else if (group === 'lamp' && n.lamp) {
      if (k === 'color') n.lamp.color = value
      else if (
        k === 'power' ||
        k === 'distance' ||
        k === 'width' ||
        k === 'height' ||
        k === 'angle' ||
        k === 'softness'
      )
        n.lamp[k] = num
      const light = a.stage.model.lamps.get(n.id)
      if (light) updateLamp(light, n.lamp)
      if (finish && k === 'color') {
        refresh = true
        left(p)
      }
    } else if (group === 'n') {
      if (k === 'emission' || k === 'tint' || k === 'emissionColor') {
        const parts = emittingParts(p, n)
        for (const target of parts) {
          if (k === 'emission') target.emission = num
          else if (k === 'emissionColor') target.emissionColor = value
          else if (fieldValue) target.emissionColor = target.emissionColor ?? '#ffffff'
          else delete target.emissionColor
        }
        a.stage.model.updateEmission(parts)
        if (finish) left(p)
        refresh = true
      } else if (k === 'inflate' || k === 'color') {
        if (k === 'inflate') n.inflate = num
        else n.color = value
        build = true
      } else if (axes.includes(k as Numeric)) {
        const field = k as Numeric
        const copy = a.active!
        const next = [...copy[field]] as V3
        next[Number(axis)] = round(num)
        if (s.mode === 'animate') {
          copy[field] = next
          a.record(n, copy)
        } else {
          if (s.tool === 'pivot' && field === 'pos') pivot(p, n, next)
          else n[field] = next
          p.pose = ''
          build = k === 'size' || k === 'center' || s.tool === 'pivot'
        }
        refresh = true
      }
    } else if (key === 'faceTexture' || group === 'uv' || key === 'faceVisible') {
      const face = (n.faces[s.face] ??= { uv: [0, 0, n.size[0], n.size[1]] })
      if (key === 'faceTexture') {
        if (n.primitive && value && !face.texture) {
          const tx = p.textures.find((t) => t.id === value)!
          face.uv = [0, 0, tx.w, tx.h]
        }
        face.texture = value || undefined
        if (value) s.texture = value
      } else if (key === 'faceVisible') face.off = !fieldValue
      else face.uv[Number(k)] = num
      build = true
      refresh = true
    }
  }
  if (build) {
    a.stage.model.build(p.parts)
    a.gizmo.configure(p)
  }
  a.syncModel()
  a.invalidate()
  if (finish) {
    a.finish()
    if (refresh) a.props(true)
    if (s.mode === 'animate') drawTimeline(p)
    if (s.mode === 'photo') drawDock(p)
  }
}
