import { Vector3, Euler, Quaternion } from 'three'
import { descendants, lampNames, node, round, vec } from './project.ts'
import type { Part, LightKind, Project, V3 } from './project.ts'
import { find, duplicate, locked, removeNode } from './actions.ts'
import { session as s } from './session.ts'
import { keyControls, selection, vector } from './panels.ts'
import { button, ib, range, colorField, title, esc, toggle } from './ui.ts'
import type { Studio } from './studio.ts'

export function emittingParts(p: Project, n: Part) {
  const ids = descendants(p.parts, n.id)
  return p.parts.filter((t) => ids.has(t.id) && t.kind === 'cube' && !locked(p, t))
}
function emissionControl(p: Project, n: Part) {
  const parts = emittingParts(p, n)
  const levels = new Set(parts.map((t) => t.emission || 0))
  const base = parts[0]
  const mixed = levels.size > 1
  return `<section class="emission5">${title(n.name, ib('lock:' + n.id, n.locked ? 'Lock' : 'LockOpen', n.locked ? '解锁' : '锁定'), 'Box')}
 <p class="dim">${parts.length > 1 ? '调节组内 ' + parts.length + ' 个未锁定部件' : n.kind === 'group' ? '模型分组' : '所选部件'}</p></section>
 <section>${title('自发光', ib('x:emissionReset:' + n.id, 'RotateCcw', '重置自发光', '', parts.length ? '' : 'disabled'), 'SunDim')}
 ${
   base
     ? range('n.emission', mixed ? '亮度 · 混合' : '亮度', base.emission ?? 0, 0, 250, '%') +
       toggle('n.tint', '自定义光色', !!base.emissionColor) +
       (base.emissionColor ? colorField('n.emissionColor', '光色', base.emissionColor) : '')
     : '<p class="dim">没有可编辑的部件</p>'
 }
 </section>`
}
function lampControls(p: Project) {
  const n = selection(p),
    l = n?.lamp
  if (!l || !n) return ''
  const k = l.kind ?? 'point',
    fixed = locked(p, n)
  return `<div class="lampEdit5">
   <div class="name-line"><input class="text-field" aria-label="灯光名称" maxlength="70" data-field="partName" value="${esc(n.name)}" ${fixed ? 'disabled' : ''}>
   ${ib('lock:' + n.id, n.locked ? 'Lock' : 'LockOpen', n.locked ? '解锁' : '锁定')}${ib('x:lampCopy:' + n.id, 'Copy', '复制灯光', '', fixed ? 'disabled' : '')}${ib('x:lampDelete:' + n.id, 'Trash2', '删除灯光', '', fixed ? 'disabled' : '')}</div>
   <fieldset ${fixed ? 'disabled' : ''}>
   ${colorField('lamp.color', '光色', l.color)}
   ${range('lamp.power', '强度', l.power, 0, k === 'sun' ? Math.max(500, l.power) : 4000, '', k === 'sun' ? 1 : 5)}
   ${k === 'point' || k === 'spot' ? range('lamp.distance', '范围', l.distance, 1, 500) : ''}
   ${k === 'area' ? range('lamp.width', '面宽', l.width ?? 16, 0.1, Math.max(l.width ?? 16, 96), '', 0.1) + range('lamp.height', '面高', l.height ?? 12, 0.1, Math.max(l.height ?? 12, 96), '', 0.1) : ''}
   ${k === 'spot' ? range('lamp.angle', '光束半角', l.angle ?? 30, 1, 89, '°') + range('lamp.softness', '边缘柔和度', l.softness ?? 35, 0, 100, '%') : ''}
   ${k !== 'sun' ? vector('pos', '位置', n.pos) : ''}
   ${k !== 'point' ? vector('rot', '方向', n.rot, -3600, 3600, 1) + button('x:lampAim:' + n.id, '对准画面中心', 'Focus', 'quiet full small') : ''}
   </fieldset>
 </div>`
}
export function lightSources(p: Project) {
  const active = s.sceneLight ? undefined : find(p, s.selected),
    lights = p.parts.filter((n) => n.lamp)
  const names = lights.map((n) => n.name)
  const list = lights
    .map(
      (n, i) =>
        `<div data-light-id="${esc(n.id)}" class="lampRow5 ${n === active ? 'chosen5' : ''}" style="--lamp-color:${esc(n.lamp!.color)}">${button('x:lampSelect:' + n.id, names.indexOf(n.name) !== names.lastIndexOf(n.name) ? n.name + ' ' + names.slice(0, i + 1).filter((v) => v === n.name).length : n.name, null, '', lampNames[n.lamp!.kind ?? 'point'] + ' · ' + n.name, 'aria-pressed="' + (n === active) + '"')}${ib('x:lampEye:' + n.id, n.hidden ? 'EyeOff' : 'Eye', n.hidden ? '打开灯光' : '关闭灯光', '', locked(p, n) ? 'disabled' : '')}</div>`,
    )
    .join('')
  const tools = Object.entries(lampNames)
    .map(([k, label]) =>
      button(
        'x:newLight:' + k,
        label,
        k === 'point' ? 'CircleDot' : k === 'area' ? 'Grid2X2' : k === 'spot' ? 'Aperture' : 'Sun',
        'outline small',
        '添加' + label,
        lights.length >= 8 ? 'disabled' : '',
      ),
    )
    .join('')
  return `<section class="lightList5">
 ${title('打光', '<small>' + lights.length + ' / 8 盏</small>', 'Sun')}
 ${button('ambient', '场景光', 'SunDim', 'full ' + (s.sceneLight || !active ? 'on' : 'outline'), '调整主光、环境光和阴影')}
 <div class="lightTitle5">添加光源</div>
 <div class="opt-grid">${tools}</div>
 ${list ? '<div class="lamps5">' + list + '</div>' : ''}</section>`
}
export function lightsPanel(p: Project) {
  const w = p.world,
    active = s.sceneLight ? undefined : find(p, s.selected)
  const environment = `<section>${title('场景光', ib('resetTab', 'RotateCcw', '重置场景光'), 'Sun')}
 ${s.mode === 'animate' ? '<div class="opt-grid">' + ['柔和日光', '金色傍晚', '月光', '平光'].map((v, i) => button('light:' + i, v, null, 'outline small')).join('') + '</div>' : ''}
 ${colorField('w.lightColor', '主光颜色', w.lightColor)}${range('w.intensity', '主光强度', w.intensity, 0, 250, '%')}${range('w.azimuth', '方向', w.azimuth, -180, 180, '°')}${range('w.altitude', '高度', w.altitude, 0, 90, '°')}
 </section><section>${title('环境')}${range('w.ambient', '环境亮度', w.ambient, 0, 200, '%')}${colorField('w.ambientColor', '环境光', w.ambientColor ?? '#fffaff')}${colorField('w.groundColor', '地面反光', w.groundColor ?? '#d7e4ff')}${toggle('w.shadow', '主光阴影', w.shadow)}${toggle('w.ground', '地面投影', w.ground !== false)}</section>`
  const content = !active
    ? environment
    : active.lamp
      ? '<section>' +
        title(
          lampNames[active.lamp.kind ?? 'point'],
          ib(
            'x:lampEye:' + active.id,
            active.hidden ? 'EyeOff' : 'Eye',
            active.hidden ? '打开灯光' : '关闭灯光',
            '',
            locked(p, active) ? 'disabled' : '',
          ),
          'Sun',
        ) +
        lampControls(p) +
        '</section>' +
        (s.mode === 'animate' && !locked(p, active) ? keyControls(p, true) : '')
      : emissionControl(p, active)
  return (
    '<div class="propScroll lights5">' +
    (w.lighting === false ? button('lighting5', '启用场景灯光', 'Sun', 'primary full space-top') : '') +
    content +
    '</div>'
  )
}
function aim(at: Vector3, from: V3) {
  const q = new Quaternion().setFromUnitVectors(
    new Vector3(0, 0, -1),
    at
      .clone()
      .sub(new Vector3(...from))
      .normalize(),
  )
  const rot = new Euler().setFromQuaternion(q, 'ZYX')
  return vec((i) => round(((rot.toArray()[i] as number) * 180) / Math.PI))
}
export async function lightAction(a: Studio, key: string, id: string) {
  if (s.mode !== 'photo' && s.mode !== 'animate') return
  const p = a.p
  s.tab = 'light'
  if (key === 'lampSelect') {
    s.sceneLight = false
    a.select(id)
    return
  }
  if (key === 'emissionReset') {
    const root = find(p, id)
    if (!root) return
    await a.commit(() => {
      for (const n of emittingParts(p, root)) {
        delete n.emissionColor
        delete n.emission
      }
    }, 'build')
    return
  }
  const center = new Vector3(...a.outputView().framing.center)
  await a.commit(
    () => {
      if (key === 'newLight') {
        const k = (Object.hasOwn(lampNames, id) ? id : 'point') as LightKind
        const lights = p.parts.filter((n) => n.lamp)
        if (lights.length >= 8) throw Error('每个工程最多 8 盏独立光源')
        const pos: V3 = [center.x + (lights.length % 2 ? -10 : 10), center.y + 8, center.z + 16]
        const lamp = node(lampNames[k] + ' ' + (lights.length + 1), null, {
          pos,
          rot: k === 'point' ? [0, 0, 0] : aim(center, pos),
          lamp: {
            kind: k,
            color: '#ffe4bb',
            power: k === 'sun' ? 125 : k === 'area' ? 440 : 700,
            distance: 60,
          },
        })
        p.parts.push(lamp)
        s.sceneLight = false
        s.selected = lamp.id
        p.world.lighting = true
        return
      }
      const n = find(p, id)
      if (!n?.lamp || locked(p, n)) throw Error('请先解锁灯光')
      if (key === 'lampEye') n.hidden = !n.hidden
      if (key === 'lampDelete') {
        s.selected = removeNode(p, n.id)
        s.sceneLight = true
      }
      if (key === 'lampCopy') {
        if (p.parts.filter((n) => n.lamp).length >= 8) throw Error('每个工程最多 8 盏独立光源')
        s.sceneLight = false
        s.selected = duplicate(p, n.id)
        find(p, s.selected)!.pos[0] += 4
      }
      if (key === 'lampAim') {
        const parent = a.stage.model.nodes.get(n.id)?.parent
        const t = a.active!
        t.rot = aim(parent ? parent.worldToLocal(center) : center, t.pos)
        if (s.mode === 'animate') a.record(n, t)
        else n.rot = t.rot
      }
    },
    key === 'lampAim' || key === 'lampEye' ? 'simple' : 'load',
  )
}
