import { blank, camera } from './project.ts'
import type { Part, Project } from './project.ts'
import type { Studio } from './studio.ts'
import { session as s } from './session.ts'
import { props, makeProp } from './sceneKit.ts'
import { sets, makeSet, configureSet } from './sets.ts'
import { floorObject, replaceSet, setRoot } from './sceneGraph.ts'
import { checkProject, snapshot } from './storage.ts'
import { saveSceneDialog, sceneRoots } from './sceneSave.ts'
import { renderSize } from './renderData.ts'
import { capture, canvas, tick, still } from './capture.ts'
import { autoFrame } from './avatar.ts'
import { find, locked } from './actions.ts'
import { showDialog, button, esc, notify, $ } from './ui.ts'
import { editStyle } from './styleData.ts'

const galleryCache = new Map<string, string>()
const modal = () => $<HTMLDialogElement>('modal')
const checked = (id: string) => !!$<HTMLInputElement>(id)?.checked
const option = (id: string, text: string) =>
  '<label><input type="checkbox" id="' + id + '">' + text + '</label>'
export function openSceneLibrary(a: Studio, kind = 'set') {
  const active = setRoot(a.p)
  const set = kind === 'set',
    items = set ? sets : props
  const menu =
    button('x:scenes:set', '场景预设', 'Layers', set ? 'on' : '') +
    button('x:scenes:prop', '添加道具', 'Boxes', !set ? 'on' : '') +
    button('import', '导入模型', 'FolderOpen')
  const tiles = items
    .map(
      (item, i) =>
        '<button data-act="x:makePiece:' +
        kind +
        ':' +
        i +
        '"><i><img alt="" data-piece="' +
        i +
        '" draggable="false"></i><strong>' +
        item.name +
        '</strong>' +
        (set ? '<small>' + sets[i].description + '</small>' : '') +
        '</button>',
    )
    .join('')
  const options = set
    ? '<div class="set-options4">' +
      option('keepCam4', '保留当前机位') +
      option('keepSun4', '保留环境与布光') +
      (active ? option('keepSet4', '保留并隐藏旧布景') : '') +
      '</div>'
    : ''
  const current = active
    ? `<div class="row"><strong>${esc(active.name)}</strong>${button('x:pieceEdit:' + active.id, '编辑', 'Box', 'small')}</div>`
    : ''
  const controls = sceneRoots(a.p).length
    ? button('x:sceneSave:' + (active?.id || ''), '保存场景', 'Download', 'outline')
    : ''
  const go = s.mode === 'photo' ? '' : button('x:photoScene', '去摄影', 'Camera', 'outline')
  const preview = set
    ? `<div class="scenePreview5">
    <div class="checker"><canvas id="setCanvas5" width="1" height="1"></canvas></div>
    <h2 id="setName5">当前画面</h2>${options}
    <p class="dim" id="setStatus5" role="status">选择左侧场景预览</p>
    ${button('x:applySet', '应用场景', 'Check', 'primary full', '应用场景', 'id="applySet5" disabled')}
    </div>`
    : ''
  showDialog(
    '场景库',
    `<div class="set-nav4">${menu}</div>
    <div class="${set ? 'sceneBrowse5' : ''}"><div class="set-grid4 ${set ? '' : 'props4'}">${tiles}</div>${preview}</div>
    <div class="sceneFooter5">${current}${controls}${button('x:arrange', '摆放物体', 'Move', 'outline')}${go}</div>`,
    true,
  )
  if (set) {
    const update = () => void previewScene(a, Number($('setCanvas5').dataset.index ?? -1))
    $('modal')
      .querySelectorAll<HTMLInputElement>('.set-options4 input')
      .forEach((el) => (el.onchange = update))
    update()
  }
  const images = Array.from(modal().querySelectorAll<HTMLImageElement>('[data-piece]'))
  const queue = images.filter((img) => {
    const url = galleryCache.get(kind + img.dataset.piece)
    if (url) img.src = url
    return !url
  })
  if (!queue.length) return
  void capture(async (stage) => {
    const dest = canvas()
    for (const img of queue) {
      if (!img.isConnected || !modal().open) return
      const idx = Number(img.dataset.piece)
      const p = blank()
      p.parts = set ? makeSet(idx) : makeProp(idx)
      if (set) configureSet(p, idx)
      else {
        p.camera = { ...camera(), frame: '1:1', kind: 'ortho', pitch: 21 }
        Object.assign(p.world, { sky: 'gradient', top: '#deebff', bottom: '#f2f6ff', grid: false })
      }
      await stage.load(p)
      if (!set) autoFrame(stage, p, 'full', 0.8)
      stage.draw(p, set ? 416 : 208, set ? 234 : 208, false, dest)
      const url = dest.toDataURL()
      img.src = url
      galleryCache.set(kind + idx, url)
      await tick()
    }
  }).catch((e) => {
    if (images[0]?.isConnected) void a.recover(e)
  })
}
type Candidate = { p: Project; parts: Part[] }
const candidates = new WeakMap<HTMLElement, Candidate>()
async function previewScene(a: Studio, index: number) {
  const target = $<HTMLCanvasElement>('setCanvas5')
  if (!target) return
  const apply = $<HTMLButtonElement>('applySet5')
  apply.disabled = true
  candidates.delete(target)
  const revision = String(Number(target.dataset.revision || 0) + 1)
  target.dataset.index = String(index)
  target.dataset.revision = revision
  const current = () => target.isConnected && modal().open && target.dataset.revision === revision
  $('setName5').textContent = sets[index]?.name ?? '当前画面'
  for (const el of modal().querySelectorAll<HTMLElement>('[data-piece]'))
    el.closest('button')!.classList.toggle('selected5', el.dataset.piece === String(index))
  $('setStatus5').textContent = '正在预览…'
  try {
    const p = snapshot(a.p),
      parts = index >= 0 ? makeSet(index) : [],
      keep = checked('keepCam4')
    if (index >= 0) {
      replaceSet(p, parts, checked('keepSet4'))
      configureSet(p, index, keep, checked('keepSun4'))
    }
    checkProject(p)
    await capture(async (stage) => {
      if (!current()) return
      await stage.load(p)
      if (!current()) return
      if (index >= 0 && !keep) {
        for (const n of p.parts)
          if (n.role === 'player' || n.role === 'guest_player') floorObject(stage, p, n.id)
      }
      still(stage, p)
      const [w, h] = renderSize(p.camera.frame, a.lastRatio)
      const scale = 760 / Math.max(w, h)
      stage.draw(p, w * scale, h * scale, false, target, p.framing)
      if (index >= 0) {
        candidates.set(target, { p, parts })
        apply.disabled = false
      }
      $('setStatus5').textContent =
        index < 0
          ? '选择左侧场景预览'
          : setRoot(a.p) && !checked('keepSet4')
            ? '替换当前布景，保留独立道具和人物。'
            : '保留原有道具和人物。'
    })
  } catch (e) {
    if (current()) $('setStatus5').textContent = e instanceof Error ? e.message : '预览失败'
  }
}
function choose(n: Part, tool: 'arrange' | 'move' = 'move') {
  s.treeFilter = 'all'
  s.treeQuery = ''
  s.selected = n.id
  s.extra.clear()
  s.mode = 'model'
  s.tool = tool
}
async function install(a: Studio, p: Project, added: Part[], isSet: boolean) {
  if (p.parts.filter((n) => n.lamp).length > 8)
    throw Error('场景局部灯超过 8 盏，请先移除旧灯光或替换原布景')
  checkProject(p)
  a.busy = true
  const wasEmpty = !a.p.parts.length
  const photo = s.mode === 'photo' || s.mode === 'animate'
  modal().close()
  a.begin()
  try {
    await a.stage.load(p, wasEmpty && !isSet)
    a.p = p
    const root = added[0]
    for (const n of added) if (n.kind === 'group') s.collapsed.add(n.id)
    if (isSet) {
      if (photo) {
        s.tool = 'select'
        s.tab = 'camera'
      } else {
        choose(root)
        s.tool = 'select'
      }
    } else {
      choose(root, root.lamp ? 'move' : 'arrange')
      if (p.photo?.onlyHead) p.photo.onlyHead = false
    }
    a.finish()
    if (isSet && !photo) a.fitEditor()
    a.layout()
    $('tree').querySelector('.node.on')?.scrollIntoView({ block: 'nearest' })
    notify(
      isSet
        ? '已搭好「' + root.name + '」'
        : root.lamp
          ? '选中灯光可调整位置和亮度'
          : '直接拖动道具摆放，按 Esc 结束',
    )
  } catch (e) {
    await a.recover(e)
  } finally {
    a.busy = false
  }
}
export function piecePanel(_p: Project, n: Part) {
  const actions =
    button('x:arrange', '摆放物体', 'Move', s.tool === 'arrange' ? 'on' : '') +
    button('x:floor:' + n.id, '贴到地面', 'Grid3X3')
  const set = n.setPiece === 'set'
  const classify =
    n.parent || n.role || n.lamp
      ? ''
      : button('x:classify:' + n.id, set ? '转成普通模型' : '设为布景', 'Layers', 'quiet full small')
  const save = set ? button('x:sceneSave:' + n.id, '保存场景', 'Download') : ''
  const piece = button('x:scenes:prop', '添加道具', 'Boxes')
  return (
    '<div class="opt-grid space-top">' +
    (set ? button('x:scenes:set', '切换布景', 'Layers') + save : actions) +
    piece +
    button('x:photoScene', '去摄影', 'Camera') +
    '</div>' +
    classify
  )
}
export async function sceneAction(a: Studio, k: string, arg: string, idx: number) {
  if (k === 'scenes') {
    openSceneLibrary(a, arg || 'set')
    return
  }
  if (k === 'applySet') {
    const input = candidates.get($('setCanvas5'))
    if (input) await install(a, input.p, input.parts, true)
    return
  }
  if (k === 'makePiece') {
    if (arg === 'set') return previewScene(a, idx)
    const parts = makeProp(idx),
      p = snapshot(a.p)
    const i = p.parts.filter((n) => n.setPiece === 'prop' && !n.lamp).length
    if (p.parts.length)
      parts[0].pos = [(i % 2 ? -1 : 1) * (14 + (i % 3) * 4), 0, Math.floor(i / 2) * 5 + 7]
    p.parts.push(...parts)
    await install(a, p, parts, false)
    return
  }
  if (k === 'photoScene') {
    modal().close()
    s.mode = 'photo'
    s.tool = 'select'
    s.tab = 'camera'
    a.layout()
    return
  }
  if (k === 'arrange') {
    modal().close()
    s.mode = 'model'
    s.tool = s.tool === 'arrange' ? 'select' : 'arrange'
    a.layout()
    if (s.tool === 'arrange') notify('拖动角色或道具摆放，按住 Shift 可临时关闭吸附')
    return
  }
  if (k === 'sceneSave') return saveSceneDialog(a.p, arg)
  const n = find(a.p, arg)
  if (!n) throw Error('请先选择一个布景或道具')
  if (k === 'pieceEdit') {
    modal().close()
    choose(n)
    let parent = n.parent
    while (parent) {
      s.collapsed.delete(parent)
      parent = find(a.p, parent)?.parent ?? null
    }
    a.layout()
    $('tree').querySelector('.node.on')?.scrollIntoView({ block: 'nearest' })
    return
  }
  if (locked(a.p, n)) throw Error('请先解锁这个部件')
  if (k === 'classify') {
    await a.commit(() => {
      if (n.setPiece === 'set') delete n.setPiece
      else if (!n.parent && !n.role) {
        n.setPiece = 'set'
        editStyle(a.p).onlyHead = false
      }
    })
  }
  if (k === 'floor') {
    await a.commit(() => {
      if (!floorObject(a.stage, a.p, n.id)) throw Error('请先显示要贴到地面的模型')
    })
  }
}
