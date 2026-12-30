import { piecePanel } from './sceneDialog.ts'
import { find, keyTimes, locked, samplePart } from './actions.ts'
import { faces, round, zero } from './project.ts'
import type { Part, Project, V3 } from './project.ts'
import { session as s } from './session.ts'
import { button, colorField, esc, ib, icon, range, segment, title, toggle } from './ui.ts'

export function selection(p: Project) {
  const n = find(p, s.selected)
  if (!n || s.mode !== 'animate') return n
  return { ...n, ...samplePart(n, p.clips[s.activeClip], s.time) }
}
function vector(key: string, label: string, value: V3, min = -4096, max = 4096, step = 0.25) {
  const inputs = value.map(
    (v, i) =>
      `<label class="xyz"><b class="axis-${i}">${'XYZ'[i]}</b><input type="number" aria-label="${label} ${'XYZ'[i]}" step="${step}" min="${min}" max="${max}" data-field="n.${key}.${i}" value="${round(v)}"></label>`,
  )
  return `<div class="vector"><div class="row"><span>${label}</span>${ib('zero:' + key, 'RotateCcw', '重置' + label, 'tiny')}</div><div class="vector-fields">${inputs.join('')}</div></div>`
}
export const colors = [
  '#f9fcff',
  '#d9e5f7',
  '#7896bf',
  '#344760',
  '#22202e',
  '#ffd7cd',
  '#f98693',
  '#c72458',
  '#ffce71',
  '#9e6547',
  '#5db780',
  '#8de5cc',
  '#85d9fe',
  '#4d8def',
  '#7357df',
  '#d099ec',
]
const names = ['右', '左', '上', '下', '前', '后']
function facePanel(part: Part, p: Project) {
  const f = part.faces[s.face] || { uv: [0, 0, 1, 1] }
  const select = segment(
    'face',
    s.face,
    faces.map((face, i) => [face, names[i]]),
  )
  const options = p.textures
    .map(
      (t) =>
        `<option value="${esc(t.id)}" ${f.texture === t.id ? 'selected' : ''}>${esc(t.name)}</option>`,
    )
    .join('')
  const inputs = f.uv.map(
    (v, i) =>
      `<label class="xyz"><b>${['U1', 'V1', 'U2', 'V2'][i]}</b><input data-field="uv.${i}" type="number" step="1" min="-4096" max="4096" value="${v}"></label>`,
  )
  return `<section>${title('面与贴图', ib('turnUV', 'RotateCw', '将当前面贴图旋转 90°'))}
 ${select}
 <label class="stack">当前面<select data-field="faceTexture"><option value="">纯色</option>${options}</select></label>
 ${f.texture ? '<div class="map-wrapper checker"><canvas id="uvMap" aria-label="UV 范围"></canvas></div><p class="dim">拖动蓝框移动贴图，拖动两角调整范围。</p><div class="face-grid">' + inputs.join('') + '</div>' : ''}
 ${toggle('faceVisible', '显示这个面', !f.off)}
 <div class="row group-actions">${button('unwrap', '自动展开', 'Grid2X2', 'secondary') + button('paintFace', '绘制贴图', 'Brush', 'outline')}</div></section>`
}
export function modelPanel(p: Project) {
  const n = selection(p)
  if (!n)
    return `<section class="empty">${icon('Box', 35)}<h2>选择一个部件</h2><p>点击画面中的模型，或在左边选择分组和方块。</p>${button('x:scenes', '搭建场景', 'Layers', 'primary full')}${button('newCube', '添加方块', 'Plus', 'secondary full')}</section>`
  if (s.extra.size && s.mode === 'model') {
    return `<div class="propScroll"><section>${title('已选择 ' + (s.extra.size + 1) + ' 个部件', ib('clearMulti', 'X', '结束多选'), 'Layers')}
   ${button('group', '组合选中部件', 'FolderPlus', 'primary full')}
   <div class="row group-actions">${button('duplicate', '复制', 'Copy', 'outline')}${button('mirror', '镜像', 'FlipHorizontal2', 'outline')}</div>
   ${button('remove', '删除所选', 'Trash2', 'quiet full')}
   <p class="dim">组合后，移动或旋转分组就能一起调整这些部件。按住 Ctrl 继续选择，Esc 结束多选。</p>
  </section></div>`
  }
  const frozen = locked(p, n)
  const animation = s.mode === 'animate'
  const heading = title(
    n.kind === 'cube' ? '方块属性' : '分组属性',
    ib('isolate', 'Focus', '聚焦这个部件'),
    n.kind === 'cube' ? 'Box' : 'Folder',
  )
  const fields =
    vector('pos', '位置', n.pos) +
    vector('rot', '旋转角度', n.rot, -3600, 3600, 1) +
    vector('scale', '缩放', n.scale, 0.01, 100, 0.05)
  const skin = p.textures.find((t) => t.id === 'skin')
  const skinControls =
    !animation && skin
      ? `<section>${title('玩家皮肤')}
 ${segment('arms', p.slim ? 'slim' : 'wide', [
   ['wide', '宽臂'],
   ['slim', '细臂'],
 ])}
 ${toggle(
   'outer',
   '显示皮肤外层',
   p.parts.some((n) => n.role?.endsWith('-outer') && !n.hidden),
 )}
 ${toggle('relief', '外层立体', p.relief !== false)}
 ${button('skinReset', '恢复示例皮肤', 'RotateCcw', 'quiet full')}</section>`
      : ''
  const fieldsCube =
    !animation && n.kind === 'cube'
      ? `<section>${title('方块尺寸')}
 ${vector('size', '长宽高', n.size, 0, 4096, 1)}
 ${vector('center', '中心偏移', n.center)}
 ${range('n.inflate', '膨胀', n.inflate, -1, 2, '', 0.05)}${colorField('n.color', '无纹理面颜色', n.color)}</section>${facePanel(n, p)}`
      : ''
  const animationFields = animation ? keyControls(p) : ''
  const entry = animation
    ? '<div class="opt-grid space-top">' +
      button('x:moves', '动作组合', 'WandSparkles') +
      button('x:follow', '镜头跟随', 'Focus') +
      button('x:grab', '拖动摆姿', 'PersonStanding', s.tool === 'grab' ? 'on' : '') +
      button('x:loopFix', '循环变速', 'RotateCw') +
      '</div>'
    : '<div class="opt-grid space-top">' +
      button('x:pixel', '像素配件', 'ImagePlus') +
      button('x:closet', '配件库', 'Crown') +
      '</div>' +
      (!n.role && !n.setPiece
        ? button('x:collect', '收藏这个配件', 'Bookmark', 'secondary full space-top')
        : '')
  return `<div class="propScroll"><section>${heading}
 <div class="name-line"><input class="text-field" aria-label="部件名称" value="${esc(n.name)}" maxlength="80" data-field="partName" ${frozen ? 'disabled' : ''}>${ib('lock:' + n.id, n.locked ? 'Lock' : 'LockOpen', n.locked ? '解锁' : '锁定')}</div>
 ${frozen ? '<p class="dim">已锁定，请先解锁部件或上级分组。</p>' : ''}
 <fieldset ${frozen ? 'disabled' : ''}>${fields}</fieldset>${animation ? '' : piecePanel(p, n)}${n.setPiece && !animation ? '' : entry}
 </section>${animationFields}${fieldsCube}
 ${!animation && n.kind === 'group' && !n.role ? '<section>' + button('ungroup', '解散分组', 'Unlink', 'outline full') + '</section>' : ''}
 <section>${title('操作设置')}
 ${segment('space', s.objectSpace, [
   ['local', '局部坐标'],
   ['world', '世界坐标'],
 ])}
 ${toggle('snap', '吸附步长', s.snap)}
 <p class="dim">${s.tool === 'pivot' ? '拖动轴心不会改变模型外观。' : s.snap ? '半格吸附，旋转步长 5°。靠近挂点自动对齐，Shift 暂停挂点吸附。' : '拖动轴线连续调整，或在数值框中输入精确值。'}</p>
 </section>${skinControls}</div>`
}
function keyControls(p: Project) {
  const clip = p.clips[s.activeClip],
    current = clip.tracks[s.selected]?.find((k) => Math.abs(k.time - s.time) < 0.0006)
  return `<section>${title('关键帧', ib('deleteKey', 'Trash2', '删除当前关键帧', '', current ? '' : 'disabled'))}
 ${button('key', current ? '更新关键帧' : '添加关键帧', 'Diamond', 'primary full')}
 ${
   current
     ? '<div class="stack">过渡方式' +
       segment('ease', current.ease, [
         ['smooth', '平滑'],
         ['linear', '线性'],
         ['step', '跳变'],
       ]) +
       '</div>'
     : ''
 }
 <p class="dim">移动时间线后调整部件，会自动在当前位置记录姿势。</p>
 </section>${clipControls(p)}`
}
export function clipControls(p: Project) {
  const clip = p.clips[s.activeClip]
  return `<section>${title('动画片段', ib('removeClip', 'Trash2', '删除动画片段'))}
 <label class="stack">名称<input class="text-field" maxlength="70" value="${esc(clip.name)}" data-field="clipName"></label>${range('duration', '时长', clip.duration, 0.1, Math.max(15, clip.duration), '秒', 0.1)}
 ${toggle('loop', '循环播放', s.loop)}${p.parts.some((n) => n.role === 'ra') && s.track === 'parts' ? button('wave', '生成挥手动画', 'WandSparkles', 'secondary full space-top') : ''}</section>`
}
export function timeline(p: Project) {
  const clip = p.clips[s.activeClip]
  const opts = p.clips
    .map(
      (c, i) => `<option value="${i}" ${s.activeClip === i ? 'selected' : ''}>${esc(c.name)}</option>`,
    )
    .join('')
  const keys = keyTimes(clip)
  const marks = keys
    .map((t) => {
      const active = clip.tracks[s.selected]?.some((k) => k.time === t)
      return `<button class="marker ${active ? 'active' : ''}" data-act="time:${t}" style="left:${(100 * t) / clip.duration}%" title="${t} 秒${active ? '，拖动调整时间' : ''}" aria-label="跳到 ${t} 秒"></button>`
    })
    .join('')
  const cameraMarks = (clip.camera?.keys ?? [])
    .map(
      ({ time: t }) =>
        `<button class="marker camera-marker" data-act="cameraTime:${t}" style="left:${(100 * t) / clip.duration}%" title="镜头 · ${t} 秒，拖动调整时间" aria-label="跳到镜头 ${t} 秒"></button>`,
    )
    .join('')
  const lane = (camera: boolean) => {
    const track = camera ? 'camera' : 'parts',
      label = camera ? '镜头' : '部件',
      field = camera ? 'cameraTime' : 'time'
    return `<div class="lane ${s.track === track ? 'current' : ''}" data-track="${track}">
      ${button('track:' + track, label, camera ? 'Camera' : 'Boxes', 'lane-label', '编辑' + label + '动画')}
      <div class="frames">${camera ? cameraMarks : marks}
        <input aria-label="${camera ? '镜头进度' : '播放进度'}" type="range" min="0" max="${clip.duration}" step=".001" id="${field}" data-field="${field}" value="${s.time}">
      </div>
    </div>`
  }
  const ruler = Array.from(
    { length: 6 },
    (_, i) => `<span>${round((clip.duration * i) / 5)}s</span>`,
  ).join('')
  return `<div class="row playback"><div class="inline"><select aria-label="切换动作" data-field="clip">${opts}</select>${ib('addClip', 'Plus', '添加动画片段')}</div>
 <div class="inline">${ib('prevKey', 'SkipBack', '上一帧')}${ib('play', s.playing ? 'Pause' : 'Play', s.playing ? '暂停' : '播放  空格', 'primary')}${ib('nextKey', 'SkipForward', '下一帧')}</div>
 <div class="inline"><button id="timecode" title="输入时间定位" aria-label="输入时间定位">${s.time.toFixed(2)}s</button>${ib('key', 'Diamond', (s.track === 'camera' ? '记录镜头帧' : '记录部件帧') + '  K', 'pale')}${ib('freeze', 'Camera', '用当前姿势定格拍摄')}</div></div>
 <div class="timeline"><div class="row ruler">${ruler}</div>
 <div class="lanes">${lane(false)}${lane(true)}<i id="needle" style="left:${(s.time / clip.duration) * 100}%"></i></div></div>`
}
export function paintPanel(p: Project) {
  const active = p.textures.find((t) => t.id === s.texture)
  const palette = colors
    .map(
      (c) =>
        `<button title="${c}" data-act="ink:${c}" style="background:${c}" class="${s.ink === c ? 'on' : ''}"></button>`,
    )
    .join('')
  const options = p.textures
    .map(
      (t) =>
        `<option value="${esc(t.id)}" ${t.id === s.texture ? 'selected' : ''}>${esc(t.name)}</option>`,
    )
    .join('')
  return `<div class="propScroll"><section>${title('像素画笔', ib('addTexture', 'Plus', '新建或导入贴图'), 'Paintbrush')}
 ${colorField('ink', '当前颜色', s.ink)}<div class="swatches">${palette}</div>
 ${range('radius', '笔刷大小', s.radius, 1, 16, 'px')}${toggle('mirror', '左右镜像绘制', s.mirror)}
 <div class="opt-grid space-top">${button('x:dye', '局部换色', 'Palette')}${button('x:seams', '检查接缝', 'Scan')}</div>
 </section><section>${title('纹理画布', ib('saveTexture', 'Download', '导出所选 PNG 贴图'))}
 ${active ? `<select class="full" aria-label="选择贴图" data-field="tex">${options}</select><div class="atlas checker"><canvas id="textureCanvas" width="512" height="512"></canvas></div><div class="row">${button('replaceTexture', '替换贴图', 'ImagePlus', 'small')}${button('uvGrid', s.uvGrid ? '隐藏网格' : '显示网格', 'Grid3X3', 'small')}</div>` : '<p class="dim">在方块上绘制会自动创建贴图。</p>'}
 </section><section>${title('绘制提示')}<p class="dim">直接在模型或纹理上画。按住 Alt 取色，按住中键或空格拖动旋转，右键拖动平移。蓝框是当前面的 UV 范围。</p></section></div>`
}
export function paintBar() {
  return `<div class="paintbar">${title('绘制工具', '', 'Palette')}<div class="inline">${button('tool:pen', '画笔', 'Pencil', s.tool === 'pen' ? 'on' : '')}${button('tool:rubber', '橡皮', 'Eraser', s.tool === 'rubber' ? 'on' : '')}${button('tool:fill', '填充', 'PaintBucket', s.tool === 'fill' ? 'on' : '')}${button('tool:pick', '取色', 'Pipette', s.tool === 'pick' ? 'on' : '')}</div></div>`
}
export function updateVectors(n?: Part) {
  if (!n) return
  for (const attr of ['pos', 'rot', 'scale', 'center', 'size'] as const) {
    const val = n[attr] || zero()
    for (let i = 0; i < 3; i++) {
      const input = document.querySelector<HTMLInputElement>(`[data-field="n.${attr}.${i}"]`)
      if (input && input !== document.activeElement) input.value = String(round(val[i]))
    }
  }
}
