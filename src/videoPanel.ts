import type { Clip } from './project.ts'
import type { Studio } from './studio.ts'
import { setFrame } from './cameraMotion.ts'
import {
  videoDefaults,
  videoRates,
  videoHeights,
  videoRatios,
  videoSpec,
  resolutionName,
  validVideo,
} from './videoData.ts'
import { validRatio } from './renderData.ts'
import { renderVideo, supportedVideo } from './video.ts'
import { safeName, saveFile } from './storage.ts'
import { capture, syncScene } from './capture.ts'
import { session as s } from './session.ts'
import { $, esc, button, showDialog, notify } from './ui.ts'

function choice(
  key: string,
  title: string,
  items: (number | string)[],
  selected: string | number,
  label: (value: string) => string = String,
) {
  return (
    '<select data-field="video.' +
    key +
    '" title="' +
    title +
    '" aria-label="' +
    title +
    '">' +
    items
      .map(
        (x) =>
          '<option value="' +
          esc(String(x)) +
          '" ' +
          (x === selected ? 'selected' : '') +
          '>' +
          esc(label(String(x))) +
          '</option>',
      )
      .join('') +
    '</select>'
  )
}
export function videoBar(clip: Clip, dialog = false) {
  const v = videoSpec(clip)
  const specs = [
    choice(
      'aspect',
      '画幅',
      videoRatios.includes(v.aspect) ? videoRatios : [v.aspect, ...videoRatios],
      v.aspect,
    ),
    choice('resolution', '清晰度', videoHeights, v.resolution, (n) => resolutionName(+n)),
    choice('fps', '帧率', videoRates, v.fps, (n) => n + ' fps'),
  ]
  if (dialog) {
    specs.push(
      choice('format', '视频格式', ['mp4', 'webm'], v.format, (n) =>
        n === 'mp4' ? 'MP4 · H.264' : 'WebM · VP9',
      ),
      choice('quality', '画质', ['normal', 'high'], v.quality, (n) =>
        n === 'normal' ? '标准' : '高画质',
      ),
    )
    return specs
      .map((html, i) => '<label>' + ['画幅', '清晰度', '帧率', '格式', '画质'][i] + html + '</label>')
      .join('')
  }
  return (
    '<div id="videoSpec5">' +
    specs.join('') +
    button('video', v.width + ' × ' + v.height, 'Clapperboard', 'small', '导出视频') +
    '</div>'
  )
}
export function videoChange(a: Studio, key: string, value: string) {
  if (s.mode !== 'animate') return
  const settings = { ...(a.clip.video ?? videoDefaults()) }
  if (key === 'aspect') {
    if (!validRatio(value) || value === '自由') return
  } else if (key === 'fps' || key === 'resolution') settings[key] = Number(value)
  else if (key === 'format' && (value === 'mp4' || value === 'webm')) settings.format = value
  else if (key === 'quality' && (value === 'normal' || value === 'high')) settings.quality = value
  else return
  if (!validVideo(settings)) return
  a.begin()
  if (key === 'aspect') {
    setFrame(a.cameraTrack, value)
    if (a.freeView) a.freeView.camera.frame = value
  }
  a.clip.video = settings
  a.finish()
  a.layout()
  if ($('videoDialog5')?.isConnected && $<HTMLDialogElement>('modal').open) refreshDialog(a)
}
let seq = 0,
  stopped = false
export function cancelVideo() {
  stopped = true
}
function refreshDialog(a: Studio) {
  const run = ++seq
  const v = videoSpec(a.clip)
  const el = $('videoStatus5'),
    start = $<HTMLButtonElement>('videoGo5')
  start.disabled = true
  $('videoSummary5').textContent =
    v.width + ' × ' + v.height + ' · ' + v.count + ' 帧 · ' + a.clip.duration + ' 秒'
  el.textContent = '正在检查编码支持…'
  const preview = $<HTMLCanvasElement>('videoPreview5')
  const p = structuredClone(a.p),
    clip = p.clips[s.activeClip],
    time = s.time,
    view = a.outputView()
  delete p.photo
  const white = p.world.sky === 'clear'
  if (white) {
    p.world.sky = 'solid'
    p.world.top = '#ffffff'
  }
  void capture(async (stage) => {
    if (!preview.isConnected || run !== seq) return
    await stage.load(p)
    if (!preview.isConnected || run !== seq) return
    syncScene(stage, p, clip, time)
    const k = 640 / Math.max(v.width, v.height)
    stage.draw(
      { ...p, camera: view.camera },
      v.width * k,
      v.height * k,
      false,
      preview,
      view.framing,
      clip.camera!.base.framing,
    )
  }).catch(() => {
    if (run === seq) preview.hidden = true
  })
  void supportedVideo(v).then(async (config) => {
    if (run !== seq) return
    if (config) {
      start.disabled = false
      el.textContent = '无声视频' + (white ? ' · 透明区域使用白底' : '') + ' · 在此设备上逐帧渲染'
    } else {
      const other = v.format === 'mp4' ? 'webm' : 'mp4'
      const alt = await supportedVideo({ ...v, format: other })
      if (run === seq)
        el.textContent = alt
          ? '当前设备不支持所选格式，请改用 ' + other.toUpperCase()
          : '当前浏览器不支持此设置。请降低清晰度、切换浏览器或导出 GIF。'
    }
  })
}
export function videoDialog(a: Studio) {
  a.stop()
  showDialog(
    '导出视频',
    `<div id="videoDialog5"><div class="moviePreview5"><div><canvas id="videoPreview5" width="1" height="1"></canvas></div><strong id="videoSummary5"></strong><span>${esc(a.clip.name)}</span></div><fieldset id="videoSettings5">${videoBar(a.clip, true)}</fieldset></div>
 <p id="videoStatus5" role="status" class="dim"></p>
 <progress id="movieBar5" hidden></progress>
 <div class="row movieActions5">${button('x:render', '当前帧图片', 'Image', 'outline')}${button('moreFormat', 'GIF 动图', 'RefreshCw', 'outline')}${button('videoGo', '渲染视频', 'Clapperboard', 'primary', '渲染并下载视频', 'id="videoGo5" disabled')}${button('cancelOutput', '取消渲染', 'X', 'outline', '', 'id="movieCancel5" hidden')}</div>`,
    true,
  )
  refreshDialog(a)
}
export async function downloadVideo(a: Studio) {
  const modal = $<HTMLDialogElement>('modal')
  if (a.exporting || s.mode !== 'animate' || !modal.open || !$('videoDialog5')) return
  const spec = videoSpec(a.clip)
  const progress = $<HTMLProgressElement>('movieBar5'),
    status = $('videoStatus5'),
    cancel = $('movieCancel5')
  const controls = modal.querySelectorAll<HTMLInputElement>('button:not(#movieCancel5),fieldset')
  controls.forEach((c) => (c.disabled = true))
  progress.hidden = cancel.hidden = false
  progress.max = spec.count
  progress.value = 0
  a.exporting = true
  stopped = false
  try {
    status.textContent = '准备渲染…'
    const movie = await renderVideo(
      a.p,
      s.activeClip,
      (i) => {
        progress.value = i
        status.textContent =
          i === spec.count ? '正在封装视频…' : '正在渲染 ' + i + ' / ' + spec.count + ' 帧'
      },
      () => stopped,
    )
    if (!movie || stopped) {
      status.textContent = '已取消渲染'
      return
    }
    saveFile(
      movie,
      safeName(a.p.name + '-' + a.clip.name) + '-' + spec.width + 'x' + spec.height + '.' + spec.format,
    )
    modal.close()
    notify(
      '已导出 ' +
        spec.width +
        ' × ' +
        spec.height +
        ' · ' +
        spec.fps +
        ' fps ' +
        spec.format.toUpperCase(),
    )
  } catch (e) {
    status.textContent = e instanceof Error ? e.message : '导出失败，请更换视频格式'
  } finally {
    a.exporting = false
    controls.forEach((c) => (c.disabled = false))
    progress.hidden = cancel.hidden = true
    a.invalidate()
  }
}
