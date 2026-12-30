import { lightsPanel } from './sceneDialog.ts'
import { hideScenery, sceneryIDs, hasSet } from './sceneGraph.ts'
import { avatarPanel, bgPanel, fxPanel, quickPhoto } from './photoPanels.ts'
import { dressPanel } from './wardrobe.ts'
import { Matrix4, Vector3 } from 'three'
import { icon, esc, $, ib, button, range, toggle, segment, title, colorField } from './ui.ts'
import type { Icon } from './ui.ts'
import { editingCamera, session as s } from './session.ts'
import type { Mode, Tool } from './session.ts'
import type { Part, Project } from './project.ts'
import { presets, pose, camera } from './project.ts'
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
    ib('help', 'CircleHelp', '操作指南  ?') +
    ib('theme', s.theme === 'day' ? 'Moon' : 'Sun', '切换日夜主题') +
    button('export', '导出', 'Download', 'primary export')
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
  if (n.role === 'player') return `<span class="bodypart player">${icon('Box', 19)}</span>`
  return `<span class="bodypart" style="color:${n.kind === 'cube' && !Object.keys(n.faces).length ? esc(n.color) : 'var(--dim)'}">${icon(n.kind === 'cube' ? 'Cuboid' : 'Folder', 17)}</span>`
}
export function left(p: Project) {
  const old = $('tree')?.scrollTop || 0
  const sprite = p.textures.find((t) => t.id === 'skin')
  $('objects').style.setProperty('--skin-image', sprite ? 'url(\"' + sprite.src + '\")' : 'none')
  const byParent = new Map<string | null, Part[]>()
  for (const part of p.parts) {
    if (!byParent.has(part.parent)) byParent.set(part.parent, [])
    byParent.get(part.parent)!.push(part)
  }
  function tree(parent: string | null, depth = 0): string {
    return (byParent.get(parent) || [])
      .map((n) => {
        const hasChildren = byParent.has(n.id),
          open = !s.collapsed.has(n.id)
        return `<div class="node ${s.selected === n.id || s.extra.has(n.id) ? 'on' : ''} ${n.hidden ? 'invisible' : ''}" style="--depth:${depth}" data-node="${esc(n.id)}" draggable="true">
    ${hasChildren ? ib('collapse:' + n.id, open ? 'ChevronDown' : 'ChevronRight', open ? '收起' : '展开', 'exp') : '<i class="exp"></i>'}
    <button class="part" data-act="select:${esc(n.id)}" title="${esc(n.name)}">${partBadge(n, p)}<span>${esc(n.name)}</span></button>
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
  const edit = s.mode === 'model' || s.mode === 'animate'
  $('objects').innerHTML = `<section class="models">
  ${title('场景', ib('add', 'Plus', '添加到场景', 'pale'), 'Layers')}
  <div id="tree">${tree(null) || '<p class="dim">导入模型或添加第一个方块</p>'}</div>
  ${edit ? '<div class="row tree-actions">' + ib('newCube', 'Box', '添加方块  N') + (s.extra.size ? ib('group', 'FolderPlus', '组合选中部件  Ctrl+G', 'on') : ib('newGroup', 'FolderPlus', '添加分组')) + ib('duplicate', 'Copy', '复制  Ctrl+D') + ib('mirror', 'FlipHorizontal2', '镜像复制') + ib('remove', 'Trash2', '删除  Del') + '</div>' : ''}
  <div class="import-actions new-scene4">${button('x:scenes', '场景库', 'Layers', 'secondary')}${button('import', '导入模型', 'FileBox', 'secondary')}</div>
 </section>
 <section class="textures">
  ${title('纹理', ib('addTexture', 'Plus', '添加纹理'), 'Image')}
  <div class="tex-scroll">${items || '<p class="dim">还没有纹理</p>'}</div>
  <div class="import-actions">${button('skin', '导入皮肤', 'Upload', 'primary full')}</div>
 </section>`
  $('tree').scrollTop = old
}
const moveTools: [Tool, Icon, string][] = [
  ['select', 'MousePointer2', '选择  V'],
  ['move', 'Move', '移动  W'],
  ['rotate', 'Rotate3D', '旋转  E'],
  ['scale', 'Scaling', '缩放  R'],
  ['pivot', 'Crosshair', '轴心  P'],
]
const paintTools: [Tool, Icon, string][] = [
  ['pen', 'Pencil', '画笔  B'],
  ['rubber', 'Eraser', '橡皮擦  E'],
  ['fill', 'PaintBucket', '填充  G'],
  ['pick', 'Pipette', '取色  I'],
]
const photoTools: [Tool, Icon, string][] = [
  ['orbit', 'Rotate3D', '环绕镜头'],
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
    items.map(([t, i, title]) => ib('tool:' + t, i, title, s.tool === t ? 'on' : '')).join('') +
    (!painting && !editingCamera() && p.parts.some((n) => n.role === 'ra')
      ? ib('x:grab', 'PersonStanding', '拖动手脚摆姿势', s.tool === 'grab' ? 'on' : '')
      : '') +
    (photo ? ib('x:region', 'Focus', '拖框取景', s.tool === 'region' ? 'on' : '') : '') +
    '<i class="line"></i>' +
    ib('fit', 'Scan', '居中适配  F') +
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
  if (photo && p.still)
    $('corner').innerHTML += button(
      'unfreeze',
      p.still.time.toFixed(2) + 's 定格',
      'X',
      'glass',
      '回到基础姿势',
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
export const lenses = [
  { name: '标准', fov: 33, lens: 0, kind: 'perspective', symbol: 'Aperture' },
  { name: '广角', fov: 72, lens: 12, kind: 'perspective', symbol: 'Expand' },
  { name: '鱼眼', fov: 85, lens: 83, kind: 'perspective', symbol: 'CircleDot' },
  { name: '正交', fov: 33, lens: 0, kind: 'ortho', symbol: 'Box' },
] as const
export const palettes = [
  ['晴空', '#a3cfff', '#f6faff'],
  ['樱花', '#ffc8d9', '#fff5ea'],
  ['薄荷', '#99e2d8', '#eff8d8'],
  ['黄昏', '#8a87e6', '#ffc196'],
  ['星夜', '#151a44', '#677bca'],
  ['素白', '#e1e7f2', '#ffffff'],
]
export function photoPanel(p: Project) {
  const c = p.camera,
    w = p.world
  const tabs: [string, string, Icon][] = [
    ['camera', '镜头', 'Camera'],
    ['avatar', '头像', 'UserRound'],
    ['dress', '装扮', 'Crown'],
    ['light', '灯光', 'Sun'],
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
  if (s.tab === 'light')
    return (
      nav +
      `<div class="propScroll">
 <section>${title('布光', reset)}<div class="opt-grid">${['柔和日光', '金色傍晚', '月光', '平光'].map((v, i) => button('light:' + i, v, ['Sun', 'SunDim', 'Moon', 'Contrast'][i] as Icon, 'outline')).join('')}</div></section>
 <section>${title('主光源')}${colorField('w.lightColor', '灯光颜色', w.lightColor)}${range('w.intensity', '光源强度', w.intensity, 0, 250, '%')}${range('w.azimuth', '方向', w.azimuth, -180, 180, '°')}${range('w.altitude', '高度', w.altitude, 0, 90, '°')}</section>
 <section>${title('环境')}${range('w.ambient', '环境亮度', w.ambient, 0, 200, '%')}${colorField('w.ambientColor', '环境光', w.ambientColor ?? '#fffaff')}${colorField('w.groundColor', '地面反光', w.groundColor ?? '#d7e4ff')}${toggle('w.shadow', '投射阴影', w.shadow)}${toggle('w.ground', '地面投影', w.ground !== false)}</section>${lightsPanel(p)}</div>`
    )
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
 <div class="color-options">${palettes.map(([name, a, b], i) => `<button data-act="palette:${i}" title="${name}" class="${a === w.top && b === w.bottom && w.sky !== 'image' && w.sky !== 'clear' ? 'on' : ''}"><i style="background:linear-gradient(${a},${b})"></i>${name}</button>`).join('')}</div>
 ${colorField('w.top', w.sky === 'solid' ? '背景色' : '顶部颜色', w.top)}${w.sky === 'solid' ? '' : colorField('w.bottom', '底部颜色', w.bottom)}
 ${w.sky === 'sky' ? toggle('w.clouds', '像素云朵', w.clouds) : ''}</section>
 ${bgPanel(p)}
 <section>${title('自定义背景')}${button('background', w.background ? '更换背景图片' : '导入背景图片', 'ImagePlus', 'secondary full')}${w.background ? button('removeBg', '移除背景图片', 'Trash2', 'quiet full') : ''}</section>
 <section>${title('编辑辅助')}${toggle('w.grid', '地面网格', w.grid)}${toggle('guides', '三分线', s.guides)}<p class="dim">网格和辅助线不会出现在导出图片里。</p></section>
 </div>`
    )
  return nav + '<div class="propScroll">' + quickPhoto(p) + cameraControls(p, c) + '</div>'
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
  return `<section>${title('镜头预设', animated ? reset : '<div class="inline">' + ib('shotDialog', 'Bookmark', '记住当前机位') + reset + '</div>')}
 ${p.shots?.length ? `<div class="shots">${p.shots.map((shot, i) => '<div>' + button('shot:' + i, shot.name, 'Camera', 'small', shot.name + ' · ' + shot.camera.fov + '°') + (animated ? '' : ib('removeShot:' + i, 'X', '删除机位', 'tiny')) + '</div>').join('')}</div>` : ''}
 <div class="opt-grid lens-options">${lenses.map((item, i) => button('lens:' + i, item.name, item.symbol, i === lensChoice ? 'on' : '')).join('')}</div>
 ${range('c.fov', '视野角度', c.fov, 10, 115, '°', 1, ortho)}
 ${range('c.lens', '镜头畸变', c.lens, -100, 100, '%')}
 </section><section>${title('构图', ib('fit', 'Scan', '适应画面'))}
 ${segment(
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
 )}
 ${!['自由', '1:1', '16:9', '3:4', '9:16'].includes(c.frame) ? '<div class="note4">自定义画幅 ' + esc(c.frame) + '</div>' : ''}
 ${p.parts.some((n) => n.role === 'head') ? '<div class="compose">' + button('compose:full', '全身', 'PersonStanding') + button('compose:half', '半身', 'UserRound') + button('compose:face', '特写', 'Focus') + '</div>' : ''}
 ${!animated && hasSet(p) ? '<div class="opt-grid space-top">' + button('fit', '场景全景', 'Scan') + button('x:arrange', '摆放物体', 'Move') + '</div>' : ''}
 ${range('c.zoom', '画面缩放', c.zoom, 20, 300, '%')}
 ${range('c.roll', '画面倾斜', c.roll, -180, 180, '°')}
 ${toggle('guides', '三分线', s.guides)}
 </section><section>${title('拍摄角度', ib('view', 'View', '快速切换视角'))}
 ${range('c.yaw', '水平旋转', c.yaw, -180, 180, '°')}${range('c.pitch', '俯仰角', c.pitch, -89, 89, '°')}
 ${animated ? panControl('x', c.x) + panControl('y', c.y) : ''}
 </section>`
}
const thumbs: string[] = []
let cache = ''
let materials: string[] = []
export function thumbnails(p: Project, stage: Stage) {
  const tex = p.textures.find((t) => t.id === 'skin')
  if (!tex) {
    cache = ''
    materials = []
    thumbs.length = 0
    return
  }
  const skip = sceneryIDs(p)
  const key =
    JSON.stringify(
      p.parts
        .filter((n) => !skip.has(n.id) && !n.role?.startsWith('guest_'))
        .map((n) => (n.role ? [n.role, n.hidden, n.color] : [n.id, n.hidden, n.color, n.size, n.pos])),
    ) +
    String(p.slim) +
    String(p.relief) +
    JSON.stringify(p.face)
  if (
    cache === key &&
    materials.length === p.textures.length &&
    p.textures.every((t, i) => t.src === materials[i])
  )
    return
  materials = p.textures.map((t) => t.src)
  cache = key
  const sample = structuredClone(p),
    temp = document.createElement('canvas')
  sample.photo = undefined
  hideScenery(sample)
  for (const n of sample.parts) if (n.role === 'guest_player') n.hidden = true
  sample.camera = camera()
  sample.camera.zoom = 105
  sample.world.sky = 'clear'
  sample.world.shadow = false
  const saved = stage.center.clone(),
    span = stage.span,
    y = stage.baseY
  for (let i = 0; i < presets.length; i++) {
    pose(sample, i)
    stage.model.refresh(sample.parts)
    stage.fit()
    stage.draw(sample, 132, 132, false, temp)
    thumbs[i] = temp.toDataURL()
  }
  stage.model.refresh(p.parts)
  stage.center.copy(saved)
  stage.span = span
  stage.baseY = y
}
export function film(p: Project) {
  if (!p.parts.some((n) => n.role === 'head') || !thumbs.length) return ''
  const cards = presets
    .map(
      ({ name }, i) =>
        `<button data-act="pose:${i}" class="pose ${p.pose === name ? 'on' : ''}" title="套用${name}姿势"><i><img draggable="false" src="${thumbs[i]}" alt="">${p.pose === name ? '<b>' + icon('Check', 12) + '</b>' : ''}</i><span>${name}</span></button>`,
    )
    .join('')
  return (
    title('姿势预设', button('pose:1', '恢复站姿', 'RotateCcw', 'small'), 'PersonStanding') +
    '<div class="filmstrip">' +
    cards +
    '</div>'
  )
}
