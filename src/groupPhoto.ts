import { skinParts, uid, round, skinOf, clamp, descendants } from './project.ts'
import type { Project } from './project.ts'
import type { Studio } from './studio.ts'
import { imageFile, analyzeSkin } from './images.ts'
import { autoFrame, avatarNames, hasPlayer } from './avatar.ts'
import { editStyle } from './styleData.ts'
import { removeBranch } from './accessory.ts'
import { session as s } from './session.ts'
import { closeShelf, filePick } from './localShelf.ts'
import { button, ib, showDialog, esc, $, notify } from './ui.ts'
import { snapshot, checkProject } from './storage.ts'
import { locked } from './actions.ts'
import { capture, still } from './capture.ts'
import { floorObject } from './sceneGraph.ts'
import { renderSize } from './renderData.ts'
import { arrange, freeSlot, guestPose, layouts, players } from './people.ts'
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
  parts[0].pos = freeSlot(players(p))
  p.parts.push(...parts)
  guestPose(p, parts[0], players(p).length % 2 ? 6 : 9)
  return parts[0]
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
    s.tool = 'select'
    s.extra.clear()
    for (const n of p.parts)
      if (n.role?.startsWith('guest_') && n.kind === 'group') s.collapsed.add(n.id)
    a.finish()
    a.layout()
  } catch (e) {
    await a.recover(e)
  } finally {
    a.busy = false
  }
}

async function addFiles(p: Project, files: File[]) {
  if (players(p).length + files.length > 10) throw Error('单个场景最多 10 位合影角色')
  const next = snapshot(p)
  for (const file of files) await addGuest(next, file)
  checkProject(next)
  return next
}
export async function addGuests(a: Studio, files: File[]) {
  if (!hasPlayer(a.p)) throw Error('请先导入主角皮肤')
  const p = await addFiles(a.p, files)
  closeShelf()
  await applyGroup(a, p)
  notify('已添加 ' + files.length + ' 位角色。可在合影中调整队形。')
}
function peopleList(p: Project) {
  return players(p)
    .map((n, i) => {
      const texture = i === 0 ? skinOf(p) : p.textures.find((t) => t.id === n.id.slice(0, -6) + 'skin')
      const name = i === 0 ? '主角' : n.name
      const fixed = locked(p, n)
      const disabled = fixed ? 'disabled' : ''
      return `<div class="person4"><i style="background-image:url('${texture?.src}');background-size:800% ${((texture?.h ?? 64) / 8) * 100}%;background-position:${100 / 7}% ${100 / ((texture?.h ?? 64) / 8 - 1)}%"></i>
   <strong title="${esc(name)}">${esc(name)}</strong>
   <select ${disabled} aria-label="角色姿势" data-pose4="${i}"><option value="-1">${fixed ? '已锁定' : '保留姿势'}</option>${avatarNames.map((label, id) => (id < 3 ? '' : '<option value="' + id + '">' + label + '</option>')).join('')}</select>
   <label>转向 <input ${disabled} aria-label="角色转向" data-dir4="${i}" type="number" min="-180" max="180" value="${round(n.rot[1])}">°</label>
   <label>大小 <input ${disabled} aria-label="角色大小" data-size4="${i}" type="number" min="25" max="250" value="${round(n.scale[0] * 100)}">%</label>
   ${fixed ? ib('', 'Lock', '已锁定', '', 'disabled') : i ? ib('x:groupRemove:' + n.id, 'Trash2', '移除角色') : '<span></span>'}</div>`
    })
    .join('')
}
type Handler = (key: string, arg: string) => Promise<void>
const dialogs = new WeakMap<HTMLElement, Handler>()
export function groupDialog(a: Studio) {
  if (!hasPlayer(a.p)) throw Error('请先导入主角皮肤')
  let base = snapshot(a.p)
  showDialog(
    '多人合影',
    `<div class="groupEdit5">
  <div class="groupView5 checker"><canvas id="groupView5" width="1" height="1"></canvas></div>
  <div><div class="row"><b>队形</b><span id="groupCount5" class="dim"></span></div>
    <div class="chips4" style="--cols:3">${['保留站位', ...layouts].map((name, i) => button('x:layout:' + (i - 1), name, null, i === 0 ? 'on' : '')).join('')}</div>
    <label class="row" id="groupSpace5">间距<input type="range" min="12" max="44" value="19" id="spacing5" disabled><output>19</output></label>
    <label><input type="checkbox" id="groupFit5"> 贴地并自动取景</label>
    <p class="dim" id="groupHint5" role="status"></p></div>
 </div>
 <div id="people5" class="people4"></div>
 <div class="buttons4">${button('x:guest', '添加皮肤', 'Plus', 'secondary')}${button('close', '取消', null, 'outline')}${button('x:groupApply', '应用合影', 'Check', 'primary', '应用合影', 'id="groupApply5" disabled')}</div>`,
    true,
  )
  const target = $<HTMLCanvasElement>('groupView5')
  const active = () => target.isConnected && $<HTMLDialogElement>('modal').open
  const poses = new Map<string, number>(),
    yaw = new Map<string, number>(),
    scale = new Map<string, number>()
  let layout = -1,
    rev = 0,
    timer = 0,
    prepared: Project | undefined
  const apply = $<HTMLButtonElement>('groupApply5'),
    spacing = $<HTMLInputElement>('spacing5'),
    fit = $<HTMLInputElement>('groupFit5')
  function renderList() {
    $('people5').innerHTML = peopleList(base)
    $('groupCount5').textContent = players(base).length + ' / 10 位'
    for (const [i, n] of players(base).entries()) {
      const pose = $('people5').querySelector<HTMLSelectElement>('[data-pose4="' + i + '"]')!
      const dir = $('people5').querySelector<HTMLInputElement>('[data-dir4="' + i + '"]')!
      const size = $('people5').querySelector<HTMLInputElement>('[data-size4="' + i + '"]')!
      pose.value = String(poses.get(n.id) ?? -1)
      dir.value = String(yaw.get(n.id) ?? n.rot[1])
      size.value = String(scale.get(n.id) ?? round(n.scale[0] * 100))
      pose.onchange = () => {
        poses.set(n.id, +pose.value)
        preview()
      }
      dir.oninput = () => {
        if (dir.value) yaw.set(n.id, clamp(+dir.value, -180, 180))
        else yaw.delete(n.id)
        preview()
      }
      size.oninput = () => {
        if (size.value) scale.set(n.id, clamp(+size.value, 25, 250))
        else scale.delete(n.id)
        preview()
      }
    }
    preview()
  }
  function preview() {
    const generation = ++rev
    clearTimeout(timer)
    prepared = undefined
    apply.disabled = true
    const p = snapshot(base)
    const people = players(p)
    const distance = Number(spacing.value)
    $('groupSpace5').querySelector('output')!.textContent = String(distance)
    if (layout >= 0) arrange(p, layout, distance)
    for (const [i, n] of people.entries()) {
      if (locked(p, n)) continue
      const pose = poses.get(n.id) ?? -1
      if (pose >= 0) guestPose(p, n, pose)
      if (yaw.has(n.id)) n.rot[1] = yaw.get(n.id)!
      else
        $('people5').querySelector<HTMLInputElement>('[data-dir4="' + i + '"]')!.value = String(n.rot[1])
      const size = scale.get(n.id)
      if (size !== undefined) n.scale = [size / 100, size / 100, size / 100]
    }
    if ([...poses.values()].some((v) => v >= 0) || yaw.size || scale.size || layout >= 0 || fit.checked)
      delete p.still
    if (people.length > 1 || fit.checked) editStyle(p).onlyHead = false
    timer = window.setTimeout(
      () =>
        void capture(async (stage) => {
          if (!active() || rev !== generation) return
          await stage.load(p)
          if (!active() || rev !== generation) return
          still(stage, p)
          if (fit.checked) {
            for (const n of people) floorObject(stage, p, n.id)
            still(stage, p)
            autoFrame(stage, p)
          }
          const [w, h] = renderSize(p.camera.frame, a.lastRatio)
          const k = 800 / Math.max(w, h)
          stage.draw(p, w * k, h * k, false, target, p.framing)
          prepared = p
          apply.disabled = false
          $('groupHint5').textContent = people.some((n) => locked(p, n))
            ? '已跳过锁定角色'
            : fit.checked
              ? '将按预览更新机位'
              : '保留当前机位'
        }).catch((e) => {
          if (active() && rev === generation) $('groupHint5').textContent = e.message
        }),
      75,
    )
  }
  fit.onchange = preview
  spacing.oninput = preview
  dialogs.set(target, async (k, arg) => {
    if (k === 'guest')
      filePick(a, '.png', true, async (files) => {
        const p = await addFiles(base, files)
        if (!active()) return
        base = p
        renderList()
      })
    if (k === 'layout') {
      layout = Number(arg)
      for (const b of $('modal').querySelectorAll<HTMLElement>('[data-act^="x:layout:"]'))
        b.classList.toggle('on', b.dataset.act === 'x:layout:' + arg)
      spacing.disabled = layout < 0
      preview()
    }
    if (k === 'groupRemove') {
      const person = players(base).find((n) => n.id === arg && n.role === 'guest_player')
      if (!person) return
      const branch = descendants(base.parts, arg)
      if (locked(base, person) || base.parts.some((n) => branch.has(n.id) && n.locked))
        throw Error('请先解锁角色和部件')
      removeBranch(base, arg)
      poses.delete(arg)
      yaw.delete(arg)
      scale.delete(arg)
      renderList()
    }
    if (k === 'groupApply' && prepared) {
      closeShelf()
      await applyGroup(a, prepared)
    }
  })
  renderList()
}
export async function groupAction(a: Studio, k: string, arg: string) {
  if (k === 'group') return groupDialog(a)
  const handler = dialogs.get($('groupView5'))
  if (handler) return handler(k, arg)
  if (k === 'guest') filePick(a, '.png', true, (files) => addGuests(a, files))
}
