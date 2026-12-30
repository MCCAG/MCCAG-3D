import { drawSheet } from './sheet.ts'
import { exportSizes, frameRates } from './project.ts'
import type { OutputSettings } from './project.ts'
import { hasMotion } from './cameraMotion.ts'
import { syncScene } from './capture.ts'
import { captureWorkspace, session as s } from './session.ts'
import { $, button, showDialog, esc, notify } from './ui.ts'
import { projectJSON, saveFile, safeName } from './storage.ts'
import { toBB } from './blockbench.ts'
import { blankTexture } from './images.ts'
import type { Studio } from './studio.ts'
import { GIFEncoder, quantize, applyPalette } from './vendor/gifenc.js'

export function saveProject(a: Studio, bb = false) {
  const root = safeName(a.p.name)
  if (bb) {
    const out = toBB(a.p, (color) => blankTexture('色块-' + color.slice(1) + '.png', 1, 1, color))
    saveFile(JSON.stringify(out), root + '.bbmodel')
  } else {
    a.stage.remember(a.p)
    saveFile(projectJSON(a.p, captureWorkspace(a.p)), root + '.mccag3d')
    a.persist()
  }
  notify(
    bb
      ? a.p.clips.some((c) => c.camera?.keys.length)
        ? '已导出方块工程，镜头动画请用 .mccag3d 保存'
        : '已导出 Blockbench 方块工程'
      : '已保存完整工程',
  )
}
export async function saveTexture(a: Studio) {
  const tile = a.stage.model.tiles.get(s.texture)
  if (!tile) throw Error('请先选择纹理')
  saveFile(await png(tile.canvas), safeName(tile.meta.name.replace(/\.png$/i, '')) + '.png')
}
export function png(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('编码图片失败，请降低尺寸'))), 'image/png'),
  )
}
function dimensions(a: Studio) {
  const size = +$<HTMLSelectElement>('exportSize').value
  if ($<HTMLSelectElement>('exportFormat').value === 'sheet')
    return { w: size, h: Math.round(size * 0.4) }
  const frame = a.outputView().camera.frame
  const aspect =
    frame === '自由'
      ? a.lastRatio
      : frame
          .split(':')
          .map(Number)
          .reduce((w, h) => w / h)
  return {
    w: Math.max(1, Math.round(size * Math.min(1, aspect))),
    h: Math.max(1, Math.round(size / Math.max(1, aspect))),
  }
}
function updateExport(a: Studio) {
  const { w, h } = dimensions(a)
  const gif = $<HTMLSelectElement>('exportFormat').value === 'gif'
  $('resolution').textContent = `${w} × ${h} px`
  const sheet = $<HTMLSelectElement>('exportFormat').value === 'sheet'
  $('fpsBox').hidden = !gif
  $('standBox').hidden = !sheet || !a.p.parts.some((n) => n.role === 'player')
  $('ratioLabel').textContent = sheet ? '5:2' : a.outputView().camera.frame
  const fps = +$<HTMLSelectElement>('fps').value
  const frames = Math.max(1, Math.ceil(a.clip.duration * fps))
  $('lengthInfo').textContent = gif
    ? `${a.clip.name} · ${a.clip.duration} 秒 · ${frames} 帧`
    : sheet
      ? '将正面、右侧、背面和左侧等大排在一张图上，方便展示皮肤和配件。'
      : '使用当前镜头和姿势，不包含网格、三分线与编辑手柄。'
}
export function exportDialog(a: Studio) {
  a.stop()
  const animation = s.mode === 'animate'
  const last = animation ? a.clip.output : a.p.output
  const gif = animation && hasMotion(a.clip) && last?.format !== 'png'
  showDialog(
    '导出作品',
    `<div class="exportOptions">
  <div id="outputPreview" class="checker"><canvas id="thumbOut"></canvas></div>
  <div class="exportFields">
   <label>文件格式<select id="exportFormat"><option value="png">${animation ? 'PNG 当前帧' : 'PNG 静态图片'}</option>${animation ? '<option value="gif" ' + (gif ? 'selected' : '') + '>GIF 循环动画</option>' : '<option value="sheet">四面展示图 PNG</option>'}</select></label>
   <label>长边尺寸<select id="exportSize"></select></label>
   <label id="fpsBox" hidden>每秒帧数<select id="fps">${frameRates.map((n) => '<option ' + (n === (last?.fps ?? 12) ? 'selected' : '') + '>' + n + '</option>').join('')}</select></label>
   <label class="row toggle" id="standBox" hidden>使用标准站姿<input id="stand" type="checkbox" ${last?.stand === false ? '' : 'checked'}></label>
   <label class="row toggle">透明背景<input id="alpha" type="checkbox" ${(last?.alpha ?? a.p.world.sky === 'clear') ? 'checked' : ''}></label>
   <div class="row"><strong id="resolution"></strong><span class="dim" id="ratioLabel">${esc(a.outputView().camera.frame)}</span></div>
  </div>
 </div>
 <p class="dim" id="lengthInfo"></p>
 <div class="buttons4 space-top">${button('x:render', '渲染图片', 'ImageDown', 'secondary')}${button('x:bundle', '成套出图', 'Boxes', 'secondary')}${button('x:batch', '批量交付', 'Layers', 'outline')}${button('x:templates', '我的模板', 'Bookmark', 'outline')}</div>
 <div class="exportButtons">${button('download', '下载作品', 'Download', 'primary full')}${button('cancelOutput', '取消导出', 'X', 'outline full', '', 'hidden')}</div>
 <div class="save-options">${button('save', '工程 .mccag3d', 'Save', 'secondary') + button('modelExport', '模型 .mcmodel', 'FileBox', 'secondary') + button('saveBB', '导出 .bbmodel', 'Box', 'outline')}</div>
 <p class="dim">工程会保留场景、动画和工作区。模型可单独分享角色或配件。</p>`,
    true,
  )
  const size = $<HTMLSelectElement>('exportSize'),
    format = $<HTMLSelectElement>('exportFormat')
  if (!animation && last?.format === 'sheet') format.value = 'sheet'
  const adjust = () => {
    const kind = format.value as OutputSettings['format']
    const preferred =
      last?.format === kind ? last.size : kind === 'gif' ? 512 : kind === 'sheet' ? 2048 : 1024
    size.innerHTML = exportSizes[kind]
      .map((v) => `<option value="${v}" ${v === preferred ? 'selected' : ''}>${v} px</option>`)
      .join('')
    updateExport(a)
  }
  const preview = () => {
    const { w, h } = dimensions(a),
      k = 320 / Math.max(w, h)
    const el = $<HTMLCanvasElement>('thumbOut')
    const transparent = $<HTMLInputElement>('alpha').checked
    const project = structuredClone(a.p)
    if (s.mode !== 'photo') delete project.photo
    if (transparent) project.world.sky = 'clear'
    else if (project.world.sky === 'clear') project.world.sky = 'gradient'
    a.gizmo.group.visible = false
    if (format.value === 'sheet')
      drawSheet(a, project, 320, 128, $<HTMLInputElement>('stand').checked, el)
    else {
      const view = a.outputView()
      a.stage.draw(
        { ...project, camera: view.camera },
        w * k,
        h * k,
        false,
        el,
        view.framing,
        a.lightAnchor,
      )
    }
    a.gizmo.configure(a.p)
    a.invalidate()
  }
  format.onchange = () => {
    adjust()
    preview()
  }
  $('stand').onchange = preview
  size.onchange = () => updateExport(a)
  $('fps').onchange = () => updateExport(a)
  $('alpha').onchange = preview
  adjust()
  preview()
}
let cancelled = false
export const cancelOutput = () => (cancelled = true)
export async function download(a: Studio) {
  if (a.exporting) return
  a.stop()
  const { w, h } = dimensions(a),
    gif = $<HTMLSelectElement>('exportFormat').value === 'gif',
    fps = +$<HTMLSelectElement>('fps').value
  const frames = gif ? Math.max(1, Math.ceil(a.clip.duration * fps)) : 1
  const alpha = $<HTMLInputElement>('alpha').checked
  if (gif && !hasMotion(a.clip))
    throw Error('请在镜头或同一部件上添加至少两个关键帧，也可以使用运镜预设')
  if (frames > 360) throw Error('动画超过 360 帧，请降低帧率或缩短片段')
  const max = a.stage.renderer.capabilities.maxTextureSize
  if (Math.max(w, h) > max) throw Error('当前设备不支持这个尺寸，请降低分辨率')
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: gif })!
  const file = safeName(a.p.name),
    p = structuredClone(a.p),
    modal = $<HTMLDialogElement>('modal')
  if (s.mode !== 'photo') delete p.photo
  if (alpha) p.world.sky = 'clear'
  else if (p.world.sky === 'clear') p.world.sky = 'gradient'
  const label = modal.querySelector<HTMLElement>('[data-act=download] span')!
  const cancel = modal.querySelector<HTMLElement>('[data-act=cancelOutput]')!
  cancel.hidden = false
  const fields = modal.querySelectorAll<HTMLInputElement>(
    'input,select,button:not([data-act=cancelOutput])',
  )
  fields.forEach((el) => (el.disabled = true))
  cancelled = false
  a.exporting = true
  a.gizmo.group.visible = false
  const render = (time = s.time) => {
    const view = a.outputView(time)
    a.stage.draw({ ...p, camera: view.camera }, w, h, false, canvas, view.framing, a.lightAnchor)
  }
  try {
    if (!gif) {
      const sheet = $<HTMLSelectElement>('exportFormat').value === 'sheet'
      if (sheet) drawSheet(a, p, w, h, $<HTMLInputElement>('stand').checked, canvas)
      else render()
      saveFile(await png(canvas), file + (sheet ? '-四面展示' : '') + '.png')
    } else {
      const stream = GIFEncoder()
      for (let frame = 0; frame < frames; frame++) {
        if (cancelled) {
          notify('已取消导出')
          return
        }
        const time = (frame / frames) * a.clip.duration
        syncScene(a.stage, p, a.clip, time)
        render(time)
        const data = ctx.getImageData(0, 0, w, h).data
        const palette = quantize(data, alpha ? 255 : 256)
        const indexed = applyPalette(data, palette)
        if (alpha) {
          palette.unshift([0, 0, 0])
          for (let i = 0; i < indexed.length; i++) indexed[i] = data[i * 4 + 3] < 94 ? 0 : indexed[i] + 1
        }
        const unit = (a.clip.duration * 100) / frames
        const delay = Math.max(20, (Math.round((frame + 1) * unit) - Math.round(frame * unit)) * 10)
        stream.writeFrame(indexed, w, h, {
          palette,
          delay,
          repeat: 0,
          transparent: alpha,
          transparentIndex: 0,
          dispose: 2,
        })
        label.textContent = `正在渲染 ${frame + 1} / ${frames}`
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
      stream.finish()
      saveFile(
        new Blob([stream.bytes()], { type: 'image/gif' }),
        file + '-' + safeName(a.clip.name) + '.gif',
      )
    }
    const output: OutputSettings = {
      format: $<HTMLSelectElement>('exportFormat').value as OutputSettings['format'],
      size: +$<HTMLSelectElement>('exportSize').value,
      fps,
      alpha,
      stand: $<HTMLInputElement>('stand').checked,
    }
    if (s.mode === 'animate') a.clip.output = output
    else a.p.output = output
    a.persist()
    modal.close()
    notify(`已导出 ${w} × ${h} ${gif ? 'GIF' : 'PNG'}`)
  } finally {
    fields.forEach((el) => (el.disabled = false))
    cancel.hidden = true
    label.textContent = '下载作品'
    a.exporting = false
    a.syncModel()
    a.gizmo.configure(a.p)
    a.invalidate()
  }
}
