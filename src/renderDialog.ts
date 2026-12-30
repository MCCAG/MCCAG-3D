import { canvas, capture, still, tick } from './capture.ts'
import { session as s } from './session.ts'
import { snapshot, saveFile, safeName } from './storage.ts'
import {
  shotSize,
  renderSize,
  ratioLabel,
  resolutionPresets,
  sampleScale,
  validRender,
} from './renderData.ts'
import type { Layer, RenderSpec } from './renderData.ts'
import { sceneLayer, hasSet } from './sceneGraph.ts'
import { splitPacks, zipGroup } from './delivery.ts'
import type { Download } from './delivery.ts'
import type { Studio } from './studio.ts'
import type { Project, CameraView, Framing } from './project.ts'
import type { Stage } from './stage.ts'
import { $, showDialog, icon, esc, button, notify } from './ui.ts'

const field = (id: string) => $<HTMLInputElement>(id)
const toggle = (id: string, label: string, on: boolean) =>
  '<label><input type="checkbox" id="' + id + '" ' + (on ? 'checked' : '') + '>' + label + '</label>'
const imageBlob = (canvas: HTMLCanvasElement, options: RenderSpec) => {
  const type = 'image/' + options.format
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (blob && blob.type === type) resolve(blob)
        else reject(Error('浏览器不支持此格式，请改为 PNG'))
      },
      type,
      options.quality / 100,
    ),
  )
}
// The high-quality path supersamples only within the GPU and project pixel limits.
function renderTo(
  stage: Stage,
  p: Project,
  o: RenderSpec,
  dest: HTMLCanvasElement,
  preview = false,
  lightSource?: Project,
  anchor?: Framing,
) {
  const scale = preview
    ? Math.min(1, 870 / Math.max(o.width, o.height))
    : sampleScale(o, stage.renderer.capabilities.maxTextureSize)
  const w = Math.round(o.width * scale),
    h = Math.round(o.height * scale)
  const target = scale > 1 ? canvas() : dest
  stage.draw(p, w, h, false, target, p.framing, anchor, lightSource)
  if (target !== dest) {
    dest.width = o.width
    dest.height = o.height
    const g = dest.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(target, 0, 0, o.width, o.height)
    target.width = target.height = 1
  }
  if (o.format === 'jpeg' || o.backdrop === 'white') {
    const g = dest.getContext('2d')!
    g.save()
    g.globalCompositeOperation = 'destination-over'
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, dest.width, dest.height)
    g.restore()
  }
}
function preparePhoto(
  stage: Stage,
  source: Project,
  spec: RenderSpec,
  view: CameraView,
  layer: Layer,
  selected: string,
  fit: boolean,
) {
  const p = snapshot(source)
  p.camera = { ...view.camera, frame: ratioLabel(spec.width, spec.height) }
  p.framing = structuredClone(view.framing)
  if (!spec.effects) delete p.photo
  if (p.photo && (layer === 'part' || layer === 'set')) p.photo.onlyHead = false
  if (spec.backdrop === 'clear') p.world.sky = 'clear'
  if (spec.backdrop === 'white')
    Object.assign(p.world, { sky: 'solid', top: '#ffffff', bottom: '#ffffff' })
  p.world.shadow = spec.shadows
  if (layer === 'subject' || layer === 'part') p.world.ground = false
  sceneLayer(p, layer, selected)
  stage.useFraming(p.framing)
  still(stage, p)
  if (fit) {
    stage.fit()
    Object.assign(p.camera, { x: 0, y: 0, zoom: 100 })
    stage.remember(p)
  }
  return p
}
export function renderDialog(a: Studio) {
  a.stop()
  const fromAnimation = s.mode === 'animate'
  const source = snapshot(a.p)
  const initial = structuredClone(a.outputView())
  if (fromAnimation) source.still = { id: a.clip.id, time: s.time }
  const saved = source.render
  const shots = source.shots ?? []
  const views = [initial, ...shots]
  const main = fromAnimation ? '动画定格 · ' + s.time.toFixed(2) + ' 秒' : '当前镜头'
  const [width, height] = renderSize(initial.camera.frame, a.lastRatio, saved)
  const option = (v: string | number, name: string) =>
    '<option value="' + v + '">' + esc(name) + '</option>'
  const selected = a.current?.lamp ? undefined : a.current
  const lightAnchor = structuredClone(a.lightAnchor)
  showDialog(
    '摄影 · 渲染图片',
    `<div id="render4"><div class="render-left4">
    <div class="render-canvas4 checker"><canvas width="1" height="1" id="renderPreview4"></canvas></div>
    <div class="row render-info4"><span id="renderInfo4"></span><button class="small outline" id="useFrame4">${icon('Scan', 16)}设为当前构图</button></div>
    <div class="render-presets4">${resolutionPresets.map(([label, w, h], i) => '<button data-resolution="' + i + '"><strong>' + label + '</strong><small>' + w + ' × ' + h + '</small></button>').join('')}</div>
    <div class="buttons4 render-links4">${button('x:bundle', '套图与批量', 'Boxes', 'small')}${button('x:poster', '海报排版', 'Image', 'small')}${fromAnimation ? button('video', '导出视频', 'Clapperboard', 'small') : button('moreFormat', '四面图', 'Grid2X2', 'small')}</div>
   ${shots.length ? '<div id="shotPreviews5"></div>' : ''}
  </div>
  <fieldset id="renderSettings4">
    <label>机位<select id="view4">${option(0, main) + shots.map((v, i) => option(i + 1, v.name)).join('')}</select></label>
    <label>渲染范围<select id="layer4">${option('all', '完整画面')}${hasSet(source) ? option('set', '场景空镜') + option('subject', '仅角色与模型') : ''}${selected ? option('part', '仅所选 · ' + selected.name) : ''}</select></label>
    <label>图片尺寸 · 像素<div class="render-size4"><input id="rw4" type="number" value="${width}" min="64" max="4096" aria-label="宽度"><button id="swap4" class="ib" aria-label="交换宽高" title="交换宽高">${icon('RefreshCw', 15)}</button><input id="rh4" type="number" value="${height}" min="64" max="4096" aria-label="高度"></div></label>
    <div class="render-pair4">
      <label>格式<select id="format4">${option('png', 'PNG') + option('jpeg', 'JPEG') + option('webp', 'WebP')}</select></label>
      <label>背景<select id="backdrop4">${option('original', '沿用布景') + option('clear', '透明') + option('white', '纯白')}</select></label>
    </div>
    <div id="lossy4" hidden><div class="row">图像质量<output id="compressionLabel4"></output></div><input id="compression4" type="range" min="30" max="100" value="${saved?.quality ?? 94}"></div>
    <div class="render-checks4">
    ${toggle('effects4', '摄影特效', saved?.effects ?? true)}${toggle('shadow4', '阴影', saved?.shadows ?? source.world.shadow)}
    ${toggle('high4', '精细抗锯齿', saved?.high ?? true)}${toggle('fitImage4', '自动取景', false)}
    </div>
    <div id="lightOption5" hidden>${toggle('keepLights5', '保留场景光', true)}</div>
    <div id="renderNote4" class="note4"></div>
    <button class="primary full" id="renderSave4">${icon('ImageDown')}渲染并下载</button>
    ${shots.length ? '<div class="album5"><select id="albumSize5" aria-label="收藏机位尺寸"><option value="original">各用原画幅</option><option value="same">统一尺寸</option></select><button class="secondary" id="renderAlbum4">导出机位 · ' + shots.length + ' 张</button></div>' : ''}
  </fieldset></div><div id="renderMessage4" role="status"></div><div id="renderFiles4" class="buttons4"></div>`,
    true,
  )
  const modal = $<HTMLDialogElement>('modal')
  const preview = $<HTMLCanvasElement>('renderPreview4')
  const active = () => modal.open && preview.isConnected
  const selectedView = () => views[Number(field('view4').value)] ?? initial
  field('format4').value = saved?.format ?? 'png'
  field('backdrop4').value = saved?.backdrop ?? 'original'
  const read = (): RenderSpec => ({
    width: Number(field('rw4').value),
    height: Number(field('rh4').value),
    format: field('format4').value as RenderSpec['format'],
    quality: Number(field('compression4').value),
    backdrop: field('backdrop4').value as RenderSpec['backdrop'],
    high: field('high4').checked,
    effects: field('effects4').checked,
    shadows: field('shadow4').checked,
  })
  let version = 0,
    running = false,
    delay = 0
  const message = (msg: string) => {
    if (active()) $('renderMessage4').textContent = msg
  }
  const fail = (e: unknown) => message(e instanceof Error ? e.message : '无法完成渲染')
  const getPhoto = (stage: Stage, spec: RenderSpec, view = selectedView()) =>
    preparePhoto(
      stage,
      source,
      spec,
      view,
      field('layer4').value as Layer,
      selected?.id ?? '',
      field('fitImage4').checked,
    )
  const originalSizes = () => $<HTMLSelectElement>('albumSize5')?.value === 'original'
  const shotSpec = (view: CameraView, spec: RenderSpec) =>
    originalSizes() ? { ...spec, ...shotSize(view.camera.frame, a.lastRatio, spec) } : spec
  const lights = () =>
    field('layer4').value === 'all'
      ? undefined
      : field('keepLights5').checked
        ? source
        : { ...source, parts: [] }
  const redraw = () => {
    if (!active() || running) return
    const rev = ++version
    clearTimeout(delay)
    const jpeg = field('format4').value === 'jpeg'
    const transparent = $<HTMLSelectElement>('backdrop4').options[1]
    transparent.disabled = jpeg
    if (jpeg && transparent.selected) field('backdrop4').value = 'white'
    const spec = read()
    $('lightOption5').hidden = field('layer4').value === 'all' || !source.parts.some((n) => n.lamp)
    $('lossy4').hidden = spec.format === 'png'
    $('compressionLabel4').textContent = spec.quality + '%'
    const good = validRender(spec)
    preview.removeAttribute('data-ready')
    for (const id of ['renderSave4', 'useFrame4', 'renderAlbum4']) if ($(id)) field(id).disabled = !good
    for (const [i, [, w, h]] of resolutionPresets.entries())
      modal
        .querySelector('[data-resolution="' + i + '"]')
        ?.classList.toggle('on', w === spec.width && h === spec.height)
    message(good ? '' : '宽度和高度各填 64 至 4096 的整数')
    if (!good) return
    const ratio = ratioLabel(spec.width, spec.height)
    const aa = sampleScale(spec)
    $('renderInfo4').textContent =
      spec.width + ' × ' + spec.height + ' · ' + ratio + ' · ' + spec.format.toUpperCase()
    $('renderNote4').textContent =
      (jpeg ? 'JPEG 会将透明区域填白。' : '') +
      (aa > 1
        ? '渲染时按 ' + Number(aa.toFixed(2)) + ' 倍采样后缩小。'
        : spec.high
          ? '已达到渲染长边上限。'
          : '按原尺寸直接渲染。')
    delay = window.setTimeout(
      () =>
        void capture(async (stage) => {
          if (!active() || rev !== version) return
          await stage.load(source)
          if (!active() || rev !== version) return
          const photo = getPhoto(stage, spec)
          renderTo(stage, photo, spec, preview, true, lights(), lightAnchor)
          preview.dataset.ready = 'true'
          const strip = $('shotPreviews5')
          if (!strip) return
          strip.replaceChildren()
          for (const [i, shot] of shots.entries()) {
            if (!active() || rev !== version) return
            const target = shotSpec(shot, spec),
              tile = document.createElement('button'),
              image = canvas()
            const label = target.width + ' × ' + target.height
            tile.title = shot.name + ' · ' + label
            tile.setAttribute('aria-label', tile.title)
            tile.textContent = label
            tile.prepend(image)
            tile.classList.toggle('on', shot === selectedView())
            tile.onclick = () => {
              field('view4').value = String(i + 1)
              size(target.width, target.height)
            }
            strip.append(tile)
            const thumb = getPhoto(stage, target, shot)
            const scale = Math.min(1, 200 / Math.max(target.width, target.height))
            renderTo(
              stage,
              thumb,
              {
                ...target,
                width: Math.round(target.width * scale),
                height: Math.round(target.height * scale),
              },
              image,
              true,
              lights(),
              lightAnchor,
            )
            await tick()
          }
        }).catch(fail),
      85,
    )
  }
  function size(w: number, h: number) {
    field('rw4').value = String(w)
    field('rh4').value = String(h)
    redraw()
  }
  for (const el of modal.querySelectorAll<HTMLElement>('[data-resolution]'))
    el.onclick = () => {
      const [, w, h] = resolutionPresets[Number(el.dataset.resolution)]
      size(w, h)
    }
  $('swap4').onclick = () => size(read().height, read().width)
  for (const el of $('renderSettings4').querySelectorAll<HTMLInputElement>('input,select'))
    el.oninput = redraw
  $('view4').onchange = () => {
    if (!originalSizes()) return redraw()
    const old = read(),
      spec = validRender(old) ? old : { width, height }
    const next = shotSize(selectedView().camera.frame, a.lastRatio, spec)
    size(next.width, next.height)
  }
  $('layer4').onchange = () => {
    const layer = field('layer4').value
    field('fitImage4').checked = false
    field('backdrop4').value =
      layer === 'subject' || layer === 'part'
        ? field('format4').value === 'jpeg'
          ? 'white'
          : 'clear'
        : 'original'
    redraw()
  }
  $('useFrame4').onclick = () =>
    void capture(async (stage) => {
      if (!active() || running) return
      const spec = read()
      if (!validRender(spec)) return
      const rev = ++version
      await stage.load(source)
      if (!active() || rev !== version) return
      const photo = getPhoto(stage, spec)
      modal.close()
      await a.commit(() => {
        a.p.camera = photo.camera
        a.p.render = spec
        if (photo.still) a.p.still = photo.still
        a.stage.useFraming(photo.framing!)
        a.freeView = undefined
        s.mode = 'photo'
        s.tab = 'camera'
        s.tool = 'select'
      })
      notify('构图已更新。分层仅用于导出。')
    }).catch(fail)
  const exportImages = async (album: boolean) => {
    const spec = read()
    if (!validRender(spec) || running) return
    ++version
    const controls = Array.from(modal.querySelectorAll<HTMLInputElement>('input,select,button'))
    const prev = controls.map((n) => n.disabled)
    const stop = (e: Event) => {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    modal.addEventListener('cancel', stop, true)
    controls.forEach((x) => (x.disabled = true))
    a.exporting = running = true
    const files: Download[] = []
    $('renderFiles4').replaceChildren()
    const chosen = album ? shots : [selectedView()]
    const ext = spec.format === 'jpeg' ? 'jpg' : spec.format
    try {
      await capture(async (stage) => {
        await stage.load(source)
        const output = canvas()
        for (const [i, view] of chosen.entries()) {
          if (!active()) return
          message('正在渲染 ' + (i + 1) + ' / ' + chosen.length)
          await tick()
          const item = album ? shotSpec(view, spec) : spec
          const photo = getPhoto(stage, item, view)
          renderTo(stage, photo, item, output, false, lights(), lightAnchor)
          const blob = await imageBlob(output, item)
          const name = album
            ? String(i + 1).padStart(2, '0') + '-' + safeName(shots[i].name)
            : safeName(source.name)
          files.push({ path: name + '.' + ext, blob })
        }
        output.width = output.height = 1
      })
      if (!files.length || !active()) return
      let multiple = false
      if (!album) saveFile(files[0].blob, files[0].path)
      else {
        const groups = splitPacks(files)
        multiple = groups.length > 1
        for (const [i, group] of groups.entries()) {
          const zip = await zipGroup(group)
          const path = safeName(source.name) + '-机位' + (multiple ? '-' + (i + 1) : '') + '.zip'
          if (i === 0) saveFile(zip, path)
          if (multiple) {
            const again = document.createElement('button')
            again.className = 'secondary'
            again.textContent = '下载分包 ' + (i + 1)
            again.onclick = () => saveFile(zip, path)
            $('renderFiles4').append(again)
          }
        }
      }
      a.p.render = spec
      a.persist()
      if (multiple) message('已下载首个分包，请继续下载剩余分包')
      else {
        modal.close()
        notify(
          album && originalSizes()
            ? '已按原画幅导出 ' + files.length + ' 张图片'
            : '已渲染 ' + files.length + ' 张 ' + spec.width + ' × ' + spec.height + ' 图片',
        )
      }
    } finally {
      a.exporting = running = false
      controls.forEach((el, i) => (el.disabled = prev[i]))
      modal.removeEventListener('cancel', stop, true)
      a.invalidate()
    }
  }
  $('renderSave4').onclick = () => void exportImages(false).catch(fail)
  if ($('renderAlbum4')) $('renderAlbum4').onclick = () => void exportImages(true).catch(fail)
  redraw()
}
