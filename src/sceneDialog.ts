import { blank, camera, node } from './project.ts'
import type { Part, Project } from './project.ts'
import type { Studio } from './studio.ts'
import { session as s } from './session.ts'
import { props, makeProp } from './sceneKit.ts'
import { sets, makeSet, configureSet } from './sets.ts'
import { floorObject, replaceSet, setRoot } from './sceneGraph.ts'
import { checkProject, saveFile, safeName, snapshot } from './storage.ts'
import { modelJSON, modelData } from './mcmodel.ts'
import { capture, canvas, tick } from './capture.ts'
import { autoFrame } from './avatar.ts'
import { find, locked } from './actions.ts'
import { showDialog, button, esc, ib, range, colorField, title, notify, $ } from './ui.ts'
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
    button('x:newLight', '添加灯光', 'Sun') +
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
  const activeInfo = active
    ? '当前布景为「' + esc(active.name) + '」。切换布景会保留独立道具和角色。'
    : '每套布景都能展开编辑，随时可以转到摄影取景。'
  const options = set
    ? '<div class="set-options4">' +
      option('keepCam4', '保留当前机位') +
      option('keepSun4', '保留环境与布光') +
      (active ? option('keepSet4', '保留并隐藏旧布景') : '') +
      '</div>'
    : ''
  const controls = active
    ? button('x:sceneSave:' + active.id, '保存布景', 'Download', 'outline') +
      button('x:pieceEdit:' + active.id, '编辑布景', 'Box', 'secondary')
    : ''
  showDialog(
    '场景库',
    '<div class="set-nav4">' +
      menu +
      '</div><div class="set-grid4 ' +
      (set ? '' : 'props4') +
      '">' +
      tiles +
      '</div><p class="note4">' +
      (set ? activeInfo : '加入后直接拖动道具摆放，按住空格可旋转视角。') +
      '</p>' +
      options +
      '<div class="buttons4 space-top">' +
      controls +
      button('x:arrange', '摆放物体', 'Move', 'outline') +
      button('x:photoScene', '去摄影', 'Camera', 'primary') +
      '</div>',
    true,
  )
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
function choose(n: Part, tool: 'arrange' | 'move' = 'move') {
  s.selected = n.id
  s.extra.clear()
  s.mode = 'model'
  s.tool = tool
}
async function install(a: Studio, p: Project, added: Part[], isSet: boolean, keepCam = false) {
  if (p.parts.filter((n) => n.lamp).length > 8)
    throw Error('场景局部灯超过 8 盏，请先移除旧灯光或替换原布景')
  checkProject(p)
  a.busy = true
  const wasEmpty = !a.p.parts.length
  const photo = s.mode === 'photo'
  modal().close()
  a.begin()
  try {
    await a.stage.load(p, wasEmpty && !isSet)
    a.p = p
    const root = added[0]
    for (const n of added) if (n.kind === 'group') s.collapsed.add(n.id)
    if (isSet) {
      if (photo) {
        s.mode = 'photo'
        s.tool = 'orbit'
        s.tab = 'camera'
      } else {
        choose(root)
        s.tool = 'select'
      }
      if (!keepCam) {
        for (const n of p.parts)
          if (n.role === 'player' || n.role === 'guest_player') floorObject(a.stage, p, n.id)
      }
    } else {
      choose(root, root.lamp ? 'move' : 'arrange')
      if (p.photo?.onlyHead) p.photo.onlyHead = false
    }
    a.finish()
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
export function piecePanel(p: Project, n: Part) {
  const lamp = n.lamp
  const actions =
    button('x:arrange', '摆放物体', 'Move', s.tool === 'arrange' ? 'on' : '') +
    button('x:floor:' + n.id, '贴到地面', 'Grid3X3')
  const set = n.setPiece === 'set'
  const classify =
    n.parent || n.role || n.lamp
      ? ''
      : button('x:classify:' + n.id, set ? '转成普通模型' : '设为场景布景', 'Layers', 'quiet full small')
  const save = set ? button('x:sceneSave:' + n.id, '保存布景', 'Download') : ''
  const piece = button('x:scenes:prop', '添加道具', 'Boxes')
  return (
    '<div class="opt-grid space-top">' +
    (set ? button('x:scenes:set', '切换布景', 'Layers') + save : actions) +
    piece +
    button('x:photoScene', '去摄影', 'Camera') +
    '</div>' +
    classify +
    (lamp
      ? '<div class="space-top">' +
        title('局部灯光', ib('eye:' + n.id, n.hidden ? 'EyeOff' : 'Eye', '切换灯光')) +
        colorField('lamp.color', '光色', lamp.color) +
        range('lamp.power', '亮度', lamp.power, 0, 4000, '', 10) +
        range('lamp.distance', '范围', lamp.distance, 1, 500) +
        '</div>'
      : '') +
    (!n.role && !n.lamp && n.kind === 'cube'
      ? range('n.emission', '自发光', n.emission ?? 0, 0, 250, '%')
      : '') +
    (p.parts.some((t) => t.lamp) ? '' : button('x:newLight', '添加局部灯光', 'Sun', 'quiet full small'))
  )
}
export function lightsPanel(p: Project) {
  const lamps = p.parts.filter((n) => n.lamp)
  const list = lamps
    .map(
      (n) =>
        '<div class="set-lamp4"><i style="background:' +
        esc(n.lamp!.color) +
        '"></i><span>' +
        esc(n.name) +
        '</span>' +
        ib('x:pieceEdit:' + n.id, 'Move', '移动或调整灯光') +
        ib('eye:' + n.id, n.hidden ? 'EyeOff' : 'Eye', '切换灯光') +
        '</div>',
    )
    .join('')
  return (
    '<section>' +
    title('局部灯光', ib('x:newLight', 'Plus', '添加局部灯光')) +
    (list || '<p class="note4">可以在模型旁添加点光源。</p>') +
    '</section>'
  )
}
export async function sceneAction(a: Studio, k: string, arg: string, idx: number) {
  if (k === 'scenes') {
    openSceneLibrary(a, arg || 'set')
    return
  }
  if (k === 'makePiece') {
    const isSet = arg === 'set'
    const parts = isSet ? makeSet(idx) : makeProp(idx)
    const p = snapshot(a.p),
      keepCamera = checked('keepCam4')
    if (isSet) {
      replaceSet(p, parts, checked('keepSet4'))
      configureSet(p, idx, keepCamera, checked('keepSun4'))
    } else {
      const i = p.parts.filter((n) => n.setPiece === 'prop' && !n.lamp).length
      if (p.parts.length)
        parts[0].pos = [(i % 2 ? -1 : 1) * (14 + (i % 3) * 4), 0, Math.floor(i / 2) * 5 + 7]
      p.parts.push(...parts)
    }
    await install(a, p, parts, isSet, keepCamera)
    return
  }
  if (k === 'newLight') {
    const count = a.p.parts.filter((n) => n.lamp).length
    if (count >= 8) throw Error('每个工程最多 8 盏局部灯，请先移除一盏')
    const lamp = node('点光源 ' + (count + 1), null, {
      pos: [a.stage.center.x + 10, a.stage.center.y + 6, a.stage.center.z + 12],
      setPiece: 'prop',
      lamp: { color: '#ffd7a0', power: 680, distance: 48 },
    })
    const p = snapshot(a.p)
    p.parts.push(lamp)
    await install(a, p, [lamp], false)
    return
  }
  if (k === 'photoScene') {
    modal().close()
    s.mode = 'photo'
    s.tool = 'orbit'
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
  const n = find(a.p, arg)
  if (!n) throw Error('请在左侧选择一个布景或道具')
  if (k === 'sceneSave') {
    const data = modelData(a.p, [n.id])
    saveFile(modelJSON(a.p, data, n.name), safeName(n.name) + '.mcmodel')
    return
  }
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
