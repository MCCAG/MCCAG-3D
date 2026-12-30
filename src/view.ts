import { lenses } from './photoPresets.ts'
export { palettes, lenses } from './photoPresets.ts'
import { vector } from './panels.ts'
import { find, locked } from './actions.ts'
import { videoBar } from './videoPanel.ts'
import { lightSources, lightsPanel } from './lightPanel.ts'
import { hasSet } from './sceneGraph.ts'
import { avatarPanel, bgPanel, fxPanel } from './photoPanels.ts'
import { dressPanel } from './wardrobe.ts'
import { Matrix4, Vector3 } from 'three'
import { icon, esc, $, ib, button, range, toggle, segment, title, colorField } from './ui.ts'
import type { Icon } from './ui.ts'
import { editingCamera, session as s } from './session.ts'
import type { Mode, Tool } from './session.ts'
import type { Part, Project } from './project.ts'
import type { Stage } from './stage.ts'

export const modes: [Mode, string, Icon][] = [
  ['model', '建模', 'Box'],
  ['paint', '绘制', 'Paintbrush'],
  ['animate', '动画', 'Clapperboard'],
  ['photo', '摄影', 'Camera'],
]
export function header(p: Project, canUndo: boolean, canRedo: boolean) {
  $('fileMenu').innerHTML = `<span>${esc(p.name)}</span>${icon('ChevronDown', 15)}`
  $('modes').innerHTML = modes
    .map(([mode, label, ico]) =>
      button(
        'mode:' + mode,
        label,
        ico,
        s.mode === mode ? 'on' : '',
        label,
        `aria-pressed="${s.mode === mode}"`,
      ),
    )
    .join('')
  $('actions').innerHTML =
    ib('undo', 'Undo2', '撤销  Ctrl+Z', '', canUndo ? '' : 'disabled') +
    ib('redo', 'Redo2', '重做  Ctrl+Y', '', canRedo ? '' : 'disabled') +
    '<i class="line"></i>' +
    button('x:hub', '创作', 'WandSparkles', 'hub-toggle4', '创作工具') +
    ib('help', 'CircleHelp', '快捷键  ?') +
    ib('theme', s.theme === 'day' ? 'Moon' : 'Sun', '切换日夜主题') +
    button(
      'export',
      s.mode === 'animate' ? '导出视频' : '导出',
      'Download',
      'primary export',
      s.mode === 'animate' ? '导出视频' : '导出图片',
    )
}
function partBadge(n: Part, project: Project) {
  const skin = project.textures.find((t) => t.id === 'skin')
  if (skin && n.role) {
    const coords: Record<string, number[]> = {
      head: [8, 8, 8, 8],
      body: [20, 20, 8, 12],
      ra: [44, 20, project.slim ? 3 : 4, 12],
      la: [36, 52, project.slim ? 3 : 4, 12],
      rl: [4, 20, 4, 12],
      ll: [20, 52, 4, 12],
    }
    const value = coords[n.role]
    if (value) {
      let [x, y, w, h] = value
      if (skin.h === 32 && n.role === 'la') {
        x = 44
        y = 20
      }
      if (skin.h === 32 && n.role === 'll') {
        x = 4
        y = 20
      }
      const k = 20 / h
      return `<span class="bodypart"><b style="width:${w * k}px;height:20px;background-image:var(--skin-image);background-size:${64 * k}px ${skin.h * k}px;background-position:-${x * k}px -${y * k}px"></b></span>`
    }
  }
  if (n.lamp || n.primitive)
    return (
      '<span class="bodypart" style="color:' +
      esc(n.lamp?.color || n.color) +
      '">' +
      icon(n.lamp ? 'Sun' : 'CircleDot', 18) +
      '</span>'
    )
  if (n.role === 'player') return `<span class="bodypart player">${icon('Box', 19)}</span>`
  return `<span class="bodypart" style="color:${n.kind === 'cube' && !Object.keys(n.faces).length ? esc(n.color) : 'var(--dim)'}">${icon(n.kind === 'cube' ? 'Cuboid' : 'Folder', 17)}</span>`
}
export function left(p: Project) {
  const old = $('tree')?.scrollTop || 0
  const lighting = (s.mode === 'animate' || s.mode === 'photo') && s.tab === 'light'
  const byId = new Map(p.parts.map((n) => [n.id, n]))
  if (!lighting && s.treeFilter === 'glow') s.treeFilter = 'all'
  const types = {
    all: '全部',
    player: '人物',
    prop: '道具',
    set: '布景',
    mesh: '形状',
    ...(lighting ? { glow: '发光' } : {}),
  }
  const categories = new Map<string, string>()
  const typeOf = (n: Part): string => {
    const saved = categories.get(n.id)
    if (saved) return saved
    const parent = n.parent && byId.get(n.parent)
    const category =
      n.figure || n.role === 'player' || n.role === 'guest_player'
        ? 'player'
        : n.wear
          ? 'prop'
          : n.setPiece || (parent ? typeOf(parent) : 'prop')
    categories.set(n.id, category)
    return category
  }
  function visibleIDs() {
    const q = s.treeQuery.toLowerCase().trim(),
      type = s.treeFilter
    if (!q && type === 'all') return
    const ids = new Set<string>()
    for (const n of p.parts) {
      if (n.lamp || !n.name.toLowerCase().includes(q)) continue
      if (
        type !== 'all' &&
        !(type === 'mesh' ? n.kind === 'cube' : type === 'glow' ? n.emission : type === typeOf(n))
      )
        continue
      for (let t: Part | undefined = n; t && !ids.has(t.id); t = byId.get(t.parent || '')) ids.add(t.id)
    }
    return ids
  }
  let matches = visibleIDs()
  const sprite = p.textures.find((t) => t.id === 'skin')
  $('objects').style.setProperty('--skin-image', sprite ? 'url(\"' + sprite.src + '\")' : 'none')
  const byParent = new Map<string | null, Part[]>()
  for (const part of p.parts) {
    if (part.lamp) continue
    if (!byParent.has(part.parent)) byParent.set(part.parent, [])
    byParent.get(part.parent)!.push(part)
  }
  function tree(parent: string | null, depth = 0): string {
    return (byParent.get(parent) || [])
      .filter((n) => !matches || matches.has(n.id))
      .map((n) => {
        const hasChildren = byParent.get(n.id)?.some((child) => !matches || matches.has(child.id)),
          open = matches || !s.collapsed.has(n.id)
        return `<div class="node ${(!lighting || !s.sceneLight) && (s.selected === n.id || s.extra.has(n.id)) ? 'on' : ''} ${n.hidden ? 'invisible' : ''}" style="--depth:${depth}" data-node="${esc(n.id)}" draggable="${s.mode === 'model'}">
    ${hasChildren && !matches ? ib('collapse:' + n.id, open ? 'ChevronDown' : 'ChevronRight', open ? '收起' : '展开', 'exp') : '<i class="exp"></i>'}
    <button class="part" data-act="select:${esc(n.id)}" title="${esc(n.name)}">${partBadge(n, p)}<span>${esc(n.name)}</span></button>${lighting && n.emission ? '<small class="glow5">' + icon('SunDim', 14) + '</small>' : ''}
    ${ib('lock:' + n.id, n.locked ? 'Lock' : 'LockOpen', n.locked ? '解锁' : '锁定', 'lock ' + (n.locked ? 'fixed' : ''))}
    ${ib('eye:' + n.id, n.hidden ? 'EyeOff' : 'Eye', n.hidden ? '显示' : '隐藏', 'eye')}
   </div>${hasChildren && open ? tree(n.id, depth + 1) : ''}`
      })
      .join('')
  }
  const items = p.textures
    .map(
      (t) =>
        `<button class="tex ${s.texture === t.id ? 'on' : ''}" data-act="texture:${esc(t.id)}" title="${esc(t.name)}"><i class="checker"><img alt="" src="${esc(t.src)}"></i><span>${esc(t.name)}<small>${t.w} × ${t.h}</small></span>${s.texture === t.id ? icon('CircleCheck', 16) : ''}</button>`,
    )
    .join('')
  const edit = s.mode === 'model'
  const treeBody = () =>
    tree(null) || (matches ? '<p class="dim">没有匹配的模型</p>' : '<p class="dim">暂无模型</p>')
  const treeHead = `<div class="treeFind5"><input id="treeSearch5" type="search" class="text-field" aria-label="搜索模型" placeholder="搜索模型" value="${esc(s.treeQuery)}" maxlength="80">
    <select id="treeType5" aria-label="按类型筛选">${Object.entries(types)
      .map(
        ([key, name]) =>
          '<option value="' +
          key +
          '" ' +
          (s.treeFilter === key ? 'selected' : '') +
          '>' +
          name +
          '</option>',
      )
      .join('')}</select></div>`
  const heading = lighting
    ? title('模型', '<small>选择对象调自发光</small>', 'Box')
    : title('场景', button('add', '添加模型', 'Plus', 'pale small'), 'Layers')
  $('objects').innerHTML = `${lighting ? lightSources(p) : ''}<section class="models">
  ${heading}${treeHead}
  <div id="tree">${treeBody()}</div>
  ${
    lighting
      ? ''
      : `
  ${edit ? '<div class="row tree-actions">' + ib('newCube', 'Box', '添加方块  N') + (s.extra.size ? ib('group', 'FolderPlus', '组合选中部件  Ctrl+G', 'on') : ib('newGroup', 'FolderPlus', '添加分组')) + ib('duplicate', 'Copy', '复制  Ctrl+D') + ib('mirror', 'FlipHorizontal2', '镜像复制') + ib('remove', 'Trash2', '删除  Del') + '</div>' : ''}
  <div class="import-actions new-scene4">${button('x:scenes', '场景库', 'Layers', 'secondary')}${button('import', '导入模型', 'FileBox', 'secondary')}</div>
 </section>
 <section class="textures">
  ${title('贴图', ib('addTexture', 'Plus', '添加贴图'), 'Image')}
  <div class="tex-scroll">${items || '<p class="dim">还没有贴图</p>'}</div>
  <div class="import-actions">${button('skin', '导入皮肤', 'Upload', 'primary full')}</div>
 `
  }
 </section>`
  const redraw = () => {
    matches = visibleIDs()
    $('tree').innerHTML = treeBody()
  }
  const search = $<HTMLInputElement>('treeSearch5'),
    filter = $<HTMLSelectElement>('treeType5')
  search.oninput = () => {
    s.treeQuery = search.value
    redraw()
  }
  filter.onchange = () => {
    s.treeFilter = filter.value
    redraw()
  }
  $('tree').scrollTop = old
  if (lighting) $('objects').querySelector('.chosen5')?.scrollIntoView({ block: 'nearest' })
}
const moveTools: [Tool, Icon, string][] = [
  ['select', 'MousePointer2', '选择  V'],
  ['move', 'Move', '移动  W'],
  ['rotate', 'Rotate3D', '旋转  E'],
  ['scale', 'Scaling', '缩放  R'],
  ['pivot', 'Crosshair', '轴心  P'],
]
const paintTools: [Tool, Icon, string][] = [
  ['select', 'MousePointer2', '选择  V'],
  ['pen', 'Pencil', '画笔  B'],
  ['rubber', 'Eraser', '橡皮擦  E'],
  ['fill', 'PaintBucket', '填充  G'],
  ['pick', 'Pipette', '取色  I'],
]
const photoTools: [Tool, Icon, string][] = [
  ['select', 'MousePointer2', '选择  V'],
  ['pan', 'Hand', '平移画面'],
  ['zoom', 'Search', '拖动缩放'],
]
export function tools(p: Project, viewCamera = p.camera, free = false) {
  const photo = s.mode === 'photo',
    painting = s.mode === 'paint'
  const lensMode = photo || editingCamera()
  const items = lensMode
    ? photoTools
    : painting
      ? paintTools
      : moveTools.slice(0, s.mode === 'model' ? 5 : 4)
  $('tools').innerHTML =
    items
      .map(([t, i, title]) =>
        painting
          ? button(
              'tool:' + t,
              title.split(' ')[0],
              i,
              'paintTool5 ' + (s.tool === t ? 'on' : ''),
              title,
            )
          : ib('tool:' + t, i, title, s.tool === t ? 'on' : ''),
      )
      .join('') +
    (!painting && !editingCamera() && p.parts.some((n) => n.role === 'ra')
      ? ib('x:grab', 'PersonStanding', '拖动手脚摆姿势', s.tool === 'grab' ? 'on' : '')
      : '') +
    (photo ? ib('x:region', 'Focus', '拖框取景', s.tool === 'region' ? 'on' : '') : '') +
    '<i class="line"></i>' +
    ib('fit', 'Scan', '查看全景  F') +
    ib('grid', 'Grid3X3', '地面网格', p.world.grid ? 'checked' : '') +
    ib('focus', 'Maximize', '专注模式  Tab', document.body.classList.contains('focus') ? 'on' : '')
  $('corner').innerHTML = button(
    'view',
    viewCamera.kind === 'ortho' ? '正交视图' : '透视视图',
    'Box',
    'glass',
    '切换视角',
  ).replace('</button>', icon('ChevronDown', 13) + '</button>')
  if (free && s.mode === 'animate')
    $('corner').innerHTML += button(
      'returnCamera',
      '回到镜头',
      'Camera',
      'glass',
      '退出部件编辑的临时视角',
    )
  const inspecting = s.mode === 'model' || s.mode === 'paint'
  const lit = p.world.lighting !== false
  $('previewOptions5').innerHTML = inspecting
    ? ib('useView5', 'Camera', '用此视角拍摄', 'glass')
    : button(
        'lighting5',
        '灯光 ' + (lit ? '开' : '关'),
        lit ? 'Sun' : 'SunDim',
        'glass ' + (lit ? 'enabled5' : ''),
        '场景灯光 · 动画与摄影共用',
        'aria-pressed="' + lit + '"',
      )
  const gesture =
    s.tool === 'arrange'
      ? '拖动摆放 · Esc 结束'
      : s.tool === 'grab'
        ? '拖动手脚摆姿势'
        : s.tool === 'region'
          ? '拖出取景框'
          : lensMode
            ? s.tool === 'pan'
              ? '左键平移'
              : s.tool === 'zoom'
                ? '左键缩放'
                : '左键旋转'
            : painting
              ? '左键绘制'
              : '点击选择'
  $('hints').innerHTML =
    `<span>${icon('Mouse', 14)}${gesture}</span>${painting ? '<span>中键旋转</span>' : ''}<span>右键平移</span><span>滚轮缩放</span>`
  if (s.tool === 'select')
    $('hints').innerHTML = '<span>单击选择</span><span>左键 / 中键旋转</span><span>右键平移</span>'
  else if (painting)
    $('hints').innerHTML = '<span>Alt 取色</span><span>中键旋转</span><span>右键平移</span>'
  if (s.mode === 'animate') $('hints').innerHTML = videoBar(p.clips[s.activeClip])
  if (photo && p.still)
    $('corner').innerHTML += button(
      'unfreeze',
      p.still.time.toFixed(2) + 's 定格',
      'X',
      'glass',
      p.still.returnTo ? '恢复摄影机位与姿势' : '回到基础姿势',
    )
  $('guides').hidden = !s.guides || !lensMode
}
export function axis(stage: Stage) {
  const m = new Matrix4().makeRotationFromQuaternion(stage.cam.quaternion.clone().invert())
  const colors = ['#f16e83', '#51bd92', '#508fea']
  const points = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((v, i) => ({
    v: v.applyMatrix4(m),
    i,
  }))
  let lines = '',
    nodes = ''
  for (const { v, i } of points.sort((a, b) => a.v.z - b.v.z)) {
    const x = 35 + v.x * 24,
      y = 35 - v.y * 24
    lines += `<path d="M35 35L${x} ${y}" stroke="${colors[i]}" stroke-width="2.5"/>`
    nodes += `<g data-act="axis:${i}" role="button" aria-label="${'XYZ'[i]} 轴视图"><circle cx="${x}" cy="${y}" r="9.5" fill="${colors[i]}"/><text x="${x}" y="${y + 3.7}" text-anchor="middle" fill="white" font-size="10.5" font-weight="700">${'XYZ'[i]}</text></g>`
  }
  $('cube').innerHTML = `<svg viewBox="0 0 70 70" width="70" height="70">${lines}${nodes}</svg>`
}
export function photoPanel(p: Project) {
  const c = p.camera,
    w = p.world
  const tabs: [string, string, Icon][] = [
    ['camera', '镜头', 'Camera'],
    ['avatar', '头像', 'UserRound'],
    ['dress', '装扮', 'Crown'],
    ['light', '打光', 'Sun'],
    ['bg', '背景', 'Image'],
    ['fx', '特效', 'WandSparkles'],
  ]
  const nav =
    '<div class="tabs photo-tabs">' +
    tabs.map(([k, label]) => button('tab:' + k, label, null, s.tab === k ? 'on' : '')).join('') +
    '</div>'
  const reset = ib('resetTab', 'RotateCcw', '重置当前设置')
  if (s.tab === 'avatar') return nav + avatarPanel(p)
  if (s.tab === 'fx') return nav + fxPanel(p)
  if (s.tab === 'dress') return nav + dressPanel(p)
  if (s.tab === 'light') return nav + lightsPanel(p)
  if (s.tab === 'bg')
    return (
      nav +
      `<div class="propScroll">
 <section>${title('画面背景', reset)}${segment('sky', w.sky, [
   ['sky', '晴空'],
   ['gradient', '渐变'],
   ['solid', '纯色'],
   ['clear', '透明'],
 ])}

 ${colorField('w.top', w.sky === 'solid' ? '背景色' : '顶部颜色', w.top)}${w.sky === 'solid' ? '' : colorField('w.bottom', '底部颜色', w.bottom)}
 ${w.sky === 'sky' ? toggle('w.clouds', '像素云朵', w.clouds) : ''}</section>
 ${bgPanel(p)}
 <section>${title('自定义背景')}${button('background', w.background ? '更换背景图片' : '导入背景图片', 'ImagePlus', 'secondary full')}${w.background ? button('removeBg', '移除背景图片', 'Trash2', 'quiet full') : ''}</section>
 <section>${title('编辑辅助')}${toggle('w.grid', '地面网格', w.grid)}${toggle('guides', '三分线', s.guides)}<p class="dim">网格和辅助线不会出现在导出图片里。</p></section>
 </div>`
    )
  const n = find(p, s.selected)
  const selected =
    n && !n.lamp
      ? `<section>${title(n.name, button('x:pieceEdit:' + n.id, '编辑模型', 'Box', 'small'))}
    <fieldset ${locked(p, n) ? 'disabled' : ''}>${vector('pos', '位置', n.pos)}${vector('rot', '旋转', n.rot, -3600, 3600, 1)}</fieldset></section>`
      : ''
  return nav + '<div class="propScroll">' + cameraControls(p, c) + selected + '</div>'
}
function panControl(key: 'x' | 'y', value: number) {
  const limit = Math.max(100, Math.ceil(Math.abs(value) / 100) * 100)
  return range('c.' + key, key === 'x' ? '水平平移' : '垂直平移', value, -limit, limit, '%', 0.25)
}
export function cameraControls(p: Project, c: Project['camera'], animated = false) {
  const ortho = c.kind === 'ortho'
  const reset = ib('resetTab', 'RotateCcw', animated ? '重置这一帧的镜头' : '重置当前设置')
  const lensChoice = lenses.findIndex(
    (v) => v.kind === c.kind && (ortho || (v.fov === c.fov && v.lens === c.lens)),
  )
  return `<section>${title(animated ? '镜头预设' : '机位', animated ? reset : '<div class="inline">' + button('x:burst', '挑角度', 'Camera', 'small') + ib('shotDialog', 'Bookmark', '保存机位') + reset + '</div>')}
 ${p.shots?.length ? `<div class="shots">${p.shots.map((shot, i) => '<div>' + button('shot:' + i, shot.name, 'Camera', 'small', shot.name + ' · ' + shot.camera.fov + '°') + (animated ? '' : ib('removeShot:' + i, 'X', '删除机位', 'tiny')) + '</div>').join('')}</div>` : ''}
 ${animated ? '<div class="opt-grid lens-options">' + lenses.map((item, i) => button('lens:' + i, item.name, item.symbol, i === lensChoice ? 'on' : '')).join('') + '</div>' : button('dock:angle', '镜头 · ' + (lenses[lensChoice]?.name || '自定义'), 'Aperture', 'outline full small')}
 ${range('c.fov', '视野角度', c.fov, 10, 115, '°', 1, ortho)}
 ${range('c.lens', '镜头畸变', c.lens, -100, 100, '%')}
 </section><section>${title('构图', button('fit', '查看全景', 'Scan', 'small'))}
 ${
   animated
     ? ''
     : segment(
         'frame',
         c.frame,
         [
           ['自由', '自由'],
           ['1:1', '1:1'],
           ['3:4', '3:4'],
           ['16:9', '16:9'],
           ['9:16', '9:16'],
         ],
         'ratios',
       )
 }
 ${!animated && !['自由', '1:1', '16:9', '3:4', '9:16'].includes(c.frame) ? '<div class="note4">自定义画幅 ' + esc(c.frame) + '</div>' : ''}
 ${p.parts.some((n) => n.role === 'head') ? '<div class="compose">' + button('compose:full', '全身', 'PersonStanding') + button('compose:half', '半身', 'UserRound') + button('compose:face', '特写', 'Focus') + '</div>' : ''}
 ${!animated && hasSet(p) ? button('x:arrange', '摆放物体', 'Move', 'outline full space-top') : ''}
 ${range('c.zoom', '画面缩放', c.zoom, 20, 300, '%')}
 ${range('c.roll', '画面倾斜', c.roll, -180, 180, '°')}
 ${toggle('guides', '三分线', s.guides)}
 </section><section>${title('拍摄角度', ib('view', 'View', '快速切换视角'))}
 ${range('c.yaw', '水平旋转', c.yaw, -180, 180, '°')}${range('c.pitch', '俯仰角', c.pitch, -89, 89, '°')}
 ${animated ? panControl('x', c.x) + panControl('y', c.y) : ''}
 </section>`
}
