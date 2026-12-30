import { Box3, Mesh } from 'three'
import { skinParts, uid, round, skinOf, clamp } from './project.ts'
import type { Part, Project } from './project.ts'
import type { Studio } from './studio.ts'
import { imageFile, analyzeSkin } from './images.ts'
import { autoFrame, mountRig, avatarNames, presetRig, hasPlayer } from './avatar.ts'
import { editStyle, getStyle } from './styleData.ts'
import { removeBranch } from './accessory.ts'
import { session as s } from './session.ts'
import { closeShelf, filePick } from './localShelf.ts'
import { button, ib, showDialog, esc, $, notify } from './ui.ts'
import { snapshot, checkProject } from './storage.ts'
export function players(p: Project) {
  return p.parts.filter((n) => n.role === 'player' || n.role === 'guest_player')
}
const layouts = ['并排', '相向', '背靠背', '前后排', '错落']
export function guestPose(p: Project, root: Part, index: number) {
  const prefix = root.id === 'player' ? '' : root.id.slice(0, -6)
  const slim = p.parts.find((n) => n.id === prefix + 'ra-base')?.size[0] === 3
  mountRig(p, presetRig(index), prefix, slim)
}
export async function addGuest(p: Project, file: File) {
  const { src } = await imageFile(file, 'skin')
  const t = await analyzeSkin(src)
  const prefix = 'g' + uid() + '_'
  const name = file.name.replace(/\.png$/i, '').slice(0, 90)
  const parts = skinParts(t.slim, t.old, t.opaqueHat)
  p.textures.push({ id: prefix + 'skin', name: file.name.slice(0, 110), w: 64, h: t.old ? 32 : 64, src })
  for (const n of parts) {
    n.id = prefix + n.id
    if (n.parent) n.parent = prefix + n.parent
    else n.name = name
    n.role = 'guest_' + n.role
    for (const surface of Object.values(n.faces)) surface.texture = prefix + 'skin'
  }
  p.parts.push(...parts)
  guestPose(p, parts[0], players(p).length % 2 ? 6 : 9)
  return parts[0]
}
export function arrange(p: Project, i: number, distance = 19) {
  const people = players(p)
  const f = editStyle(p)
  f.onlyHead = false
  f.layout = i
  delete p.still
  const n = people.length
  for (const [j, person] of people.entries()) {
    const rows = i === 3 ? 2 : 1,
      cols = Math.ceil(n / rows)
    const second = j >= cols,
      slot = j % cols,
      span = second ? n - cols : cols
    const k = slot - (span - 1) / 2,
      direction = Math.sign(k)
    const yaw =
      i === 1
        ? -direction * 40
        : i === 2
          ? direction * 55
          : i === 3
            ? -direction * 10
            : i === 4
              ? direction * 12
              : 0
    person.rot = [0, yaw, 0]
    person.pos = [round(k * distance), 0, second ? -14 : i === 4 && j % 2 ? -7 : 0]
  }
  Object.assign(p.camera, {
    frame: n > 2 && i !== 3 ? '16:9' : '1:1',
    yaw: 0,
    pitch: i === 3 ? 22 : 7,
    roll: 0,
    lens: 0,
    kind: 'ortho',
  })
}
export function alignPeople(a: Studio) {
  a.syncModel()
  for (const n of players(a.p)) {
    const obj = a.stage.model.nodes.get(n.id)
    if (!obj) continue
    const box = new Box3()
    obj.traverseVisible((child) => {
      if (child instanceof Mesh) box.expandByObject(child, true)
    })
    if (!box.isEmpty()) n.pos[1] = round(n.pos[1] - box.min.y)
  }
  a.syncModel()
  autoFrame(a.stage, a.p)
}
async function applyGroup(a: Studio, p: Project) {
  checkProject(p)
  a.busy = true
  a.begin()
  try {
    await a.stage.load(p)
    a.p = p
    s.mode = 'photo'
    s.tab = 'camera'
    s.tool = 'orbit'
    s.extra.clear()
    for (const n of p.parts)
      if (n.role?.startsWith('guest_') && n.kind === 'group') s.collapsed.add(n.id)
    alignPeople(a)
    a.finish()
    a.layout()
  } catch (e) {
    await a.recover(e)
  } finally {
    a.busy = false
  }
}
export async function addGuests(a: Studio, files: File[]) {
  if (!hasPlayer(a.p)) throw Error('请先导入主角皮肤')
  if (players(a.p).length + files.length > 10) throw Error('单个场景最多 10 位合影角色')
  const p = snapshot(a.p)
  for (const file of files) await addGuest(p, file)
  arrange(p, players(p).length > 3 ? 3 : getStyle(p).layout)
  closeShelf()
  await applyGroup(a, p)
  notify('已添加 ' + files.length + ' 位角色，可在「合影」中分别摆姿势')
}
export function groupDialog(a: Studio) {
  if (!hasPlayer(a.p)) throw Error('请先导入主角皮肤')
  const people = players(a.p)
  const lines = people
    .map((n, i) => {
      const texture =
        i === 0 ? skinOf(a.p) : a.p.textures.find((t) => t.id === n.id.slice(0, -6) + 'skin')
      const name = i === 0 ? '主角' : n.name
      return `<div class="person4"><i style="background-image:url('${texture?.src}');background-size:800% ${((texture?.h ?? 64) / 8) * 100}%;background-position:${100 / 7}% ${100 / ((texture?.h ?? 64) / 8 - 1)}%"></i>
    <strong title="${esc(name)}">${esc(name)}</strong>
    <select aria-label="角色姿势" data-pose4="${i}"><option value="-1">保留姿势</option>${avatarNames.map((label, id) => (id < 3 ? '' : '<option value="' + id + '">' + label + '</option>')).join('')}</select>
    <label>转向 <input aria-label="角色转向" data-dir4="${i}" type="number" min="-180" max="180" value="${round(n.rot[1])}">°</label>
    <label>大小 <input aria-label="角色大小" data-size4="${i}" type="number" min="25" max="250" value="${round(n.scale[0] * 100)}">%</label>
    ${i ? ib('x:groupRemove:' + n.id, 'Trash2', '移除角色') : '<span></span>'}</div>`
    })
    .join('')
  showDialog(
    '多人合影',
    `<div class="row"><span class="note4">共 ${people.length} / 10 位 · 每位角色保留独立骨骼和贴图</span>${button('x:guest', '添加皮肤', 'Plus', 'primary')}</div>
    <div class="chips4 space-top" style="--cols:5">${layouts.map((v, i) => button('x:layout:' + i, v, null, i === getStyle(a.p).layout ? 'on' : '')).join('')}</div>
    <div class="people4">${lines}</div>
    <p class="note4">选择排布会重排所有角色。精细位置可在建模中直接调整。</p>
    <div class="buttons4">${button('x:groupFit', '对齐地面并取景', 'Focus', 'secondary')}${button('x:groupApply', '应用角色调整', 'Check', 'primary')}</div>`,
    true,
  )
}
export async function groupAction(a: Studio, k: string, arg: string) {
  if (k === 'group') {
    groupDialog(a)
    return
  }
  if (k === 'guest') {
    filePick(a, '.png', true, (files) => addGuests(a, files))
    return
  }
  const p = snapshot(a.p)
  if (k === 'groupRemove') {
    if (!p.parts.some((n) => n.id === arg && n.role === 'guest_player')) return
    removeBranch(p, arg)
    arrange(p, getStyle(p).layout)
  } else if (k === 'layout') arrange(p, Number(arg))
  else if (k === 'groupApply') {
    const number = (name: string, i: number) =>
      Number($('modal').querySelector<HTMLInputElement>(`[data-${name}4="${i}"]`)!.value)
    for (const [i, person] of players(p).entries()) {
      const id = number('pose', i)
      if (id >= 0) guestPose(p, person, id)
      person.rot[1] = clamp(number('dir', i), -180, 180)
      const scale = clamp(number('size', i), 25, 250) / 100
      person.scale = [scale, scale, scale]
    }
    delete p.still
  }
  editStyle(p).onlyHead = false
  closeShelf()
  await applyGroup(a, p)
}
