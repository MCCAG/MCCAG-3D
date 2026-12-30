import { capture, tick } from './capture.ts'
import type { Studio } from './studio.ts'
import { clamp, frameRates, skinOf } from './project.ts'
import type { Project } from './project.ts'
import { hasPlayer } from './avatar.ts'
import { snapshot, saveFile, safeName } from './storage.ts'
import { deliveryDefaults, deliverySkies, labels, products } from './deliveryData.ts'
import type { Product, Recipe } from './deliveryData.ts'
import {
  dimensions4,
  neutral,
  motion,
  prepareProduct,
  productBlob,
  outputName,
  uniqueFolder,
  splitPacks,
  zipGroup,
} from './delivery.ts'
import type { FrameOverride, Download } from './delivery.ts'
import { readCharacter, batchCharacter } from './templateData.ts'
import type { Character } from './templateData.ts'
import { saveTemplate, templateFromId } from './templateDialog.ts'
import { entries, filePick } from './localShelf.ts'
import { session as s } from './session.ts'
import { esc, icon, notify, $, showDialog } from './ui.ts'
import { brushRange, localRange } from './pixelDialog.ts'
import { hasMotion } from './cameraMotion.ts'

interface Row {
  name: string
  file?: File
  skin?: Character
  enabled: boolean
  fit: FrameOverride
  error?: string
  retry: Product[]
  status: string
}
const input = (id: string) => $<HTMLInputElement>(id)
const modal = () => $<HTMLDialogElement>('modal')
const label = (type: Product, p: Project) =>
  type === 'avatar' && !hasPlayer(p) ? '模型全景' : labels[type]
const option = (items: string[], active: number) =>
  items
    .map((name, i) => `<option value="${i}" ${i === active ? 'selected' : ''}>${esc(name)}</option>`)
    .join('')
const makeRow = (name: string): Row => ({ name, enabled: true, fit: neutral(), status: '', retry: [] })
const invalid = (e: unknown) => (e instanceof Error ? e.message : '文件无法读取')
const toggle = (id: string, text: string, on: boolean) =>
  `<label><input id="${id}" type="checkbox" ${on ? 'checked' : ''}><span>${text}</span></label>`

export function openBundle(a: Studio, gif = false) {
  const p = snapshot(a.p)
  p.framing = a.stage.framing()
  const app = new Bundle(a, p, false)
  if (gif) app.r.selected = ['gif']
  app.open()
}
export async function openBatch(a: Studio, files: File[] = [], template?: Project) {
  const p = snapshot(template ?? a.p)
  if (!hasPlayer(p)) throw Error('批量换肤需要标准玩家模型')
  const app = new Bundle(a, p, true)
  if (!p.delivery) app.r.selected = ['avatar', 'full', 'sheet']
  app.open()
  if (files.length) await app.add(files)
}
export class Bundle {
  a: Studio
  base: Project
  batch: boolean
  rows: Row[] = []
  r: Recipe
  generation = 0
  running = false
  cancel = false
  delay = 0
  large = 0
  wrapper!: HTMLElement
  private single: Row[]
  private multiple: Row[] = []
  private templateId = ''
  private original: Project
  private listeners = new AbortController()
  private keepGroup = false
  private keepText = false
  private advanced = false
  private reviewed = 0
  constructor(a: Studio, p: Project, batch: boolean) {
    this.a = a
    this.original = this.base = p
    this.batch = batch
    this.r = structuredClone(p.delivery ?? deliveryDefaults())
    if (!batch || !p.delivery) this.r.clip = Math.min(s.activeClip, p.clips.length - 1)
    if (!p.clips[this.r.clip]) this.r.clip = 0
    if (!hasMotion(p.clips[this.r.clip]) && this.r.animation === 0)
      this.r.animation = hasPlayer(p) ? 1 : 2
    if (!hasPlayer(p) && this.r.animation === 1) this.r.animation = 2
    this.single = [
      makeRow(
        skinOf(p)?.name && skinOf(p)!.name !== '示例皮肤.png'
          ? skinOf(p)!.name.replace(/\.png$/i, '')
          : p.name,
      ),
    ]
    this.rows = batch ? this.multiple : this.single
  }
  active() {
    return this.wrapper?.isConnected && modal().open
  }
  project(row: Row) {
    return row.skin
      ? batchCharacter(this.base, row.skin, this.keepGroup, this.keepText)
      : snapshot(this.base)
  }
  open() {
    this.generation++
    this.large++
    this.listeners.abort()
    this.listeners = new AbortController()
    clearTimeout(this.delay)
    const { r, base: p, batch } = this
    const clipOptions = p.clips
      .map((clip, i) =>
        hasMotion(clip)
          ? `<option value="clip-${i}" ${r.animation === 0 && i === r.clip ? 'selected' : ''}>片段 · ${esc(clip.name)}</option>`
          : '',
      )
      .join('')
    const group = p.parts.some((n) => n.role === 'guest_player' || n.figure)
    const text = !!(p.photo?.caption || p.photo?.subtitle || p.photo?.banner)
    const controls = `<div class="pack-top4">
      <div class="client5"><strong>给谁导出</strong>${hasPlayer(p) ? `<div class="segment"><button id="single5" class="${batch ? '' : 'on'}">当前角色</button><button id="startBatch4" class="${batch ? 'on' : ''}">多张皮肤</button></div>` : '当前模型'}</div>
      <div class="buttons4">${batch ? '<select id="base4" aria-label="切换模板"><option value="">' + esc(this.original.name) + '</option></select>' : ''}
      ${hasPlayer(p) ? '<button class="small secondary" id="saveBase4">' + icon('Bookmark', 15) + '存为模板</button>' : ''}</div></div>
      <div class="what5"><strong>导出什么</strong>${batch && group ? toggle('keepGroup5', '保留合影', this.keepGroup) : ''}${batch && text ? toggle('keepText5', '保留文字', this.keepText) : ''}</div>`
    showDialog(
      '套图与批量出图',
      `<div id="pack4">
      <fieldset id="choose4">${controls}
      ${
        batch
          ? `<div id="batchDrop4"><button id="more4" class="secondary">${icon('ImagePlus')}添加皮肤 PNG</button><span>或将多张皮肤拖到这里</span></div>
        <div class="batch-check4">${products.map((t) => toggle('select-' + t, label(t, p), r.selected.includes(t))).join('')}</div><div id="batchPreview5" hidden><canvas id="checkImage5" class="checker"></canvas><div><strong id="checkName5"></strong><p id="checkHint5" class="dim"></p></div></div><div id="rows4"></div>`
          : `<div class="product-grid4">${products
              .map(
                (t) => `<div class="product4" data-type4="${t}">
          <button class="preview4 checker" data-large="${t}" title="放大${label(t, p)}"><canvas id="sample-${t}" width="232" height="232"></canvas><i>${icon(t === 'gif' ? 'Play' : 'Maximize', 15)}</i></button>
          <div class="card-name4">${toggle('select-' + t, label(t, p), r.selected.includes(t))}<small id="dim-${t}"></small></div>
        </div>`,
              )
              .join('')}</div>`
      }
      <div class="settings4">
        <label>背景<select id="sky4">${option(deliverySkies, r.sky)}</select></label>
        <label>署名<input type="text" class="text-field" id="sign4" maxlength="60" value="${esc(r.signature)}" placeholder="选填工作室名称"></label>
        <label>用途<select id="quality4"><option value="0" ${!r.draft ? 'selected' : ''}>成图</option><option value="1" ${r.draft ? 'selected' : ''}>低清水印预览</option></select></label>
        <label>动图内容<select id="motion4">${clipOptions}${hasPlayer(p) ? '<option value="1" ' + (r.animation === 1 ? 'selected' : '') + '>挥手问好</option>' : ''}<option value="2" ${r.animation === 2 ? 'selected' : ''}>环绕展示</option></select></label>
      </div>
      <div class="pack-select4">${toggle('circle4', '圆形头像', r.round)}<button id="all4">全选</button><button id="still4">只选静图</button><button id="advanced4">更多设置 ${icon('ChevronDown', 15)}</button></div>
      <div class="settings4 advanced4" ${this.advanced ? '' : 'hidden'}>
        <label>头像构图<select id="portrait4">${option(hasPlayer(p) ? ['智能特写', '沿用摄影', '只留头部'] : ['智能全景', '沿用摄影'], ['auto', 'photo', 'head'].indexOf(r.frame))}</select></label>
        <label>规格<select id="scale4">${option(['轻量', '标准', '高清'], r.scale)}</select></label>
        <label>帧率<select id="fps4">${frameRates.map((v) => '<option value="' + v + '" ' + (v === r.fps ? 'selected' : '') + '>' + v + ' 帧 / 秒</option>').join('')}</select></label>
        <label>文件命名<select id="naming4">${option(['名称－类型', '类型－名称', '仅类型'], r.naming)}</select></label>
        <label>文件前缀<input class="text-field" maxlength="32" id="tag4" value="${esc(r.tag)}" placeholder="选填"></label>
      </div>
      <div class="note4" id="packInfo4"></div>
      </fieldset>
      <div id="packProgress4" hidden><progress id="bar4" max="100" value="0"></progress><div class="row"><span id="prog4"></span><button id="stop4" class="outline">取消并保留已完成项</button></div></div>
      <div id="packError4" role="status"></div><div id="packLinks4" class="buttons4"></div>
      <div class="row pack-footer4"><span id="summary4"></span><div class="buttons4"><button class="outline" id="retry4" hidden>重试失败项</button><button class="primary" id="go4">${icon('Download')}下载</button></div></div>
      <div id="detail4" hidden></div></div>`,
      true,
    )
    this.wrapper = $('pack4')
    this.bind()
    this.redraw()
  }
  bind() {
    const r = this.r
    const run = (fn: () => Promise<void>) => void fn().catch((e) => this.error(invalid(e)))
    $('go4').onclick = () => run(() => this.export(false))
    $('retry4').onclick = () => run(() => this.export(true))
    $('stop4').onclick = () => {
      this.cancel = true
    }
    const escape = (e: Event) => {
      if (!this.active()) {
        modal().removeEventListener('cancel', escape, true)
        return
      }
      if (this.running || !$('detail4').hidden) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (this.running) this.cancel = true
        else this.hideDetail()
      }
    }
    modal().addEventListener('cancel', escape, { capture: true, signal: this.listeners.signal })
    modal().addEventListener(
      'close',
      () => {
        this.generation++
        this.large++
        this.cancel = true
        modal().removeEventListener('cancel', escape, true)
      },
      { once: true, signal: this.listeners.signal },
    )
    const switchClient = (batch: boolean) => {
      if (this.running || this.batch === batch) return
      this.batch = batch
      this.rows = batch ? this.multiple : this.single
      this.open()
    }
    if ($('startBatch4')) {
      $('startBatch4').onclick = () => switchClient(true)
      $('single5').onclick = () => switchClient(false)
    }
    if ($('keepGroup5'))
      $('keepGroup5').onchange = () => {
        this.keepGroup = input('keepGroup5').checked
        this.redraw()
      }
    if ($('keepText5'))
      $('keepText5').onchange = () => {
        this.keepText = input('keepText5').checked
        this.redraw()
      }
    if ($('saveBase4')) $('saveBase4').onclick = () => saveTemplate(this.a, this.base, this.r)
    $('all4').onclick = () => {
      r.selected = [...products]
      this.checks()
    }
    $('still4').onclick = () => {
      r.selected = ['avatar', 'full', 'sheet']
      this.checks()
    }
    $('advanced4').onclick = () => {
      const pane = this.wrapper.querySelector<HTMLElement>('.advanced4')!
      pane.hidden = !pane.hidden
      this.advanced = !pane.hidden
      if (!pane.hidden) $('go4').scrollIntoView({ block: 'nearest' })
    }
    for (const type of products) {
      input('select-' + type).onchange = () => {
        r.selected = products.filter((t) => input('select-' + t).checked)
        this.checks()
      }
      const expand = this.wrapper.querySelector<HTMLButtonElement>('[data-large="' + type + '"]')
      if (expand) expand.onclick = () => run(() => this.detail(0, type))
    }
    const apply = () => {
      r.sky = Number(input('sky4').value)
      r.round = input('circle4').checked
      r.signature = input('sign4').value
      r.draft = input('quality4').value === '1'
      r.tag = input('tag4').value
      r.scale = Number(input('scale4').value)
      r.fps = Number(input('fps4').value)
      r.naming = Number(input('naming4').value)
      r.frame = (['auto', 'photo', 'head'] as const)[Number(input('portrait4').value)]
      const choice = input('motion4').value
      if (choice.startsWith('clip-')) {
        r.animation = 0
        r.clip = Number(choice.slice(5))
      } else r.animation = Number(choice)
      this.redraw()
    }
    for (const id of [
      'sky4',
      'circle4',
      'quality4',
      'motion4',
      'fps4',
      'scale4',
      'naming4',
      'portrait4',
    ])
      $(id).onchange = apply
    for (const id of ['sign4', 'tag4']) $(id).oninput = apply
    if (this.batch) {
      $('more4').onclick = () => filePick(this.a, '.png', true, (files) => this.add(files))
      const drop = $('batchDrop4')
      drop.ondragover = (e) => {
        e.preventDefault()
        e.stopPropagation()
        drop.classList.add('drag4')
      }
      drop.ondragleave = () => drop.classList.remove('drag4')
      drop.ondrop = (e) => {
        e.preventDefault()
        e.stopPropagation()
        drop.classList.remove('drag4')
        run(() => this.add(Array.from(e.dataTransfer?.files ?? [])))
      }
      run(async () => {
        const list = await entries('templates')
        if (!this.active()) return
        const select = $<HTMLSelectElement>('base4')
        for (const e of list) select.add(new Option(e.title, e.id))
        select.value = this.templateId
        select.onchange = () =>
          run(async () => {
            const id = select.value
            const p = id ? await templateFromId(id) : this.original
            if (!this.active() || !select.isConnected || select.value !== id) return
            this.templateId = id
            this.base = p
            this.keepGroup = this.keepText = false
            if (!p.clips[r.clip]) r.clip = 0
            if (r.animation === 0 && !hasMotion(p.clips[r.clip])) r.animation = 1
            this.open()
          })
      })
    }
  }
  checks() {
    for (const type of products) {
      const selected = this.r.selected.includes(type)
      input('select-' + type).checked = selected
      this.wrapper.querySelector('[data-type4="' + type + '"]')?.classList.toggle('inactive4', !selected)
    }
    if (this.batch) this.redraw()
    else this.summary()
  }
  summary() {
    const count = this.rows.filter((t) => t.enabled && (!this.batch || t.skin)).length
    const num = count * this.r.selected.length
    const fails = this.rows.filter((t) => t.error).length
    $('summary4').textContent =
      (this.batch ? count + ' 位 · ' : '') +
      num +
      ' 个文件' +
      (this.batch || num > 1 ? ' · ZIP' : '') +
      (fails ? ' · ' + fails + ' 项异常' : '')
    $('retry4').hidden = !fails
    input('go4').disabled = !num || this.running || (this.batch && this.reviewed !== this.generation)
    $('go4').innerHTML = icon('Download') + '下载 ' + num + ' 项'
    if ($('saveBase4')) input('saveBase4').disabled = !this.r.selected.length || !hasPlayer(this.base)
    input('scale4').disabled = this.r.draft
    const r = this.r
    const text = r.draft ? '看稿会在所有成品上叠加水印。' : '正式透明立绘不含背景、阴影和署名。'
    $('packInfo4').textContent =
      text +
      ' ' +
      (r.selected.includes('gif') ? motion(this.base, r).clip.name + ' · ' + r.fps + ' 帧 / 秒。' : '') +
      ' 不含原皮肤和工程。'
    for (const t of products) {
      const info =
        dimensions4(this.base, r, t, 0, this.a.lastRatio).join(' × ') +
        ' ' +
        (t === 'gif' ? 'GIF' : 'PNG')
      if (this.batch) input('select-' + t).parentElement!.title = info
      else $('dim-' + t).textContent = info
    }
  }
  error(message: string) {
    if (this.active()) $('packError4').textContent = message
  }
  redraw() {
    if (this.running || !this.active()) return
    const version = ++this.generation
    if (this.batch) {
      this.list()
      $('batchPreview5').hidden = true
    } else
      for (const t of products)
        this.wrapper
          .querySelector('[data-type4="' + t + '"]')!
          .classList.toggle('inactive4', !this.r.selected.includes(t))
    this.summary()
    clearTimeout(this.delay)
    this.delay = window.setTimeout(
      () => void this.preview(version).catch((e) => this.error(invalid(e))),
      100,
    )
  }
  async preview(version: number) {
    const first = this.rows.find((row) => row.skin && row.enabled)
    for (const [i, row] of this.rows.entries()) {
      if (!this.active() || version !== this.generation) return
      if (this.batch && !row.skin) continue
      const p = this.project(row)
      await capture(async (stage) => {
        if (!this.active() || version !== this.generation) return
        await stage.load(p)
        for (const type of this.batch ? this.r.selected : products) {
          if (!this.active() || version !== this.generation) return
          const c = $<HTMLCanvasElement>(this.batch ? 'r-' + i + '-' + type : 'sample-' + type)
          if (!c) continue
          const [w, h] = dimensions4(p, this.r, type, this.batch ? 104 : 342, this.a.lastRatio)
          const sample = prepareProduct(stage, p, this.r, type, row.fit)
          sample.draw(c, w, h)
          c.dataset.done = 'true'
          if (this.batch && first === row && this.r.selected[0] === type) {
            const [w, h] = dimensions4(p, this.r, type, 360, this.a.lastRatio)
            sample.draw($('checkImage5'), w, h)
            $('checkName5').textContent = '检查图 · ' + row.name + ' · ' + label(type, p)
            $('checkHint5').textContent = [
              this.base.parts.some((n) => n.role === 'guest_player' || n.figure)
                ? this.keepGroup
                  ? '已保留合影'
                  : '已排除其他人物'
                : '',
              this.base.photo?.caption || this.base.photo?.subtitle || this.base.photo?.banner
                ? this.keepText
                  ? '已保留文字'
                  : '已移除原文字'
                : '',
              '点击下方缩略图放大',
            ]
              .filter(Boolean)
              .join(' · ')
            $('batchPreview5').hidden = false
            this.reviewed = version
            this.summary()
          }
          await tick()
        }
      })
    }
  }
  async add(files: File[]) {
    if (this.running || !this.active()) return
    if (this.rows.length + files.length > 50) throw Error('单批最多 50 张皮肤，请分批添加')
    const names = new Set(this.multiple.map((t) => t.name.toLowerCase()))
    for (const file of files) {
      const row = makeRow(uniqueFolder(file.name.replace(/\.png$/i, ''), names))
      row.file = file
      try {
        row.skin = await readCharacter(file)
      } catch (e) {
        row.error = invalid(e)
        row.enabled = false
      }
      this.multiple.push(row)
      if (!this.active()) return
    }
    this.redraw()
  }
  list() {
    const host = $('rows4'),
      scroll = host.scrollTop
    host.innerHTML = this.rows
      .map(
        (row, i) => `<div class="batch-row4 ${row.error ? 'failed4' : ''}">
      <input type="checkbox" class="enable4" aria-label="选择 ${esc(row.name)}" ${row.enabled ? 'checked' : ''} ${row.skin ? '' : 'disabled'}>
      <div class="who4"><b title="${esc(row.name)}">${esc(row.name)}</b><small>${esc(row.error || row.status || '等待导出')}</small></div>
      <div class="samples4">${row.skin ? this.r.selected.map((t) => `<button class="checker" data-bigger="${t}" title="${label(t, this.base)}"><canvas id="r-${i}-${t}" width="100" height="100"></canvas></button>`).join('') : ''}</div>
      ${row.skin ? `<button class="small outline arms4" ${row.skin.old ? 'disabled' : ''}>${row.skin.old ? '旧版' : row.skin.slim ? '细臂' : '宽臂'}</button><button class="small secondary fit4">取景</button>` : '<button class="replace4 secondary small">换一张</button>'}
      <button class="small ib remove4" title="移除">${icon('X', 16)}</button>
    </div>`,
      )
      .join('')
    host.scrollTop = scroll
    for (const [i, div] of [...host.querySelectorAll<HTMLElement>('.batch-row4')].entries()) {
      const row = this.rows[i]
      div.querySelector<HTMLInputElement>('.enable4')!.onchange = (e) => {
        row.enabled = (e.target as HTMLInputElement).checked
        this.redraw()
      }
      div.querySelector<HTMLElement>('.remove4')!.onclick = () => {
        this.rows.splice(i, 1)
        this.redraw()
      }
      for (const el of div.querySelectorAll<HTMLButtonElement>('[data-bigger]'))
        el.onclick = () =>
          void this.detail(i, el.dataset.bigger as Product).catch((e) => this.error(invalid(e)))
      if (!row.skin) {
        div.querySelector<HTMLElement>('.replace4')!.onclick = () =>
          filePick(this.a, '.png', false, async (files) => {
            row.skin = await readCharacter(files[0])
            row.file = files[0]
            row.enabled = true
            row.error = undefined
            row.name = uniqueFolder(
              files[0].name.replace(/\.png$/i, ''),
              new Set(this.rows.filter((t) => t !== row).map((t) => t.name.toLowerCase())),
            )
            this.redraw()
          })
      } else {
        div.querySelector<HTMLElement>('.fit4')!.onclick = () => this.adjust(i)
        div.querySelector<HTMLElement>('.arms4')!.onclick = () => void this.arms(i)
      }
    }
  }
  detailBox(title: string, html: string) {
    this.generation++
    const pane = $('detail4')
    pane.hidden = false
    $('choose4').hidden = true
    this.wrapper.querySelector<HTMLElement>('.pack-footer4')!.hidden = true
    pane.innerHTML =
      '<div class="row"><strong>' +
      esc(title) +
      '</strong><button class="secondary" id="back4">返回套图</button></div>' +
      html
    $('back4').onclick = () => this.hideDetail()
    return ++this.large
  }
  hideDetail() {
    this.large++
    $('detail4').hidden = true
    $('detail4').innerHTML = ''
    $('choose4').hidden = false
    this.wrapper.querySelector<HTMLElement>('.pack-footer4')!.hidden = false
    this.redraw()
  }
  async detail(i: number, type: Product) {
    const row = this.rows[i],
      p = this.project(row)
    const id = this.detailBox(
      row.name + ' · ' + label(type, p),
      `<div class="large4 checker"><canvas id="zoom4"></canvas></div>
    <div class="buttons4">${type !== 'sheet' && type !== 'gif' ? '<button id="pinShot4" class="secondary">存为机位</button>' : ''}
    ${type === 'gif' ? '<button id="pause4" class="outline">暂停预览</button>' : ''}
    <button id="only4" class="primary">只选这一项</button></div>`,
    )
    $('only4').onclick = () => {
      this.r.selected = [type]
      this.hideDetail()
      this.checks()
    }
    const c = $<HTMLCanvasElement>('zoom4')
    await capture(async (stage) => {
      if (!this.active() || this.large !== id) return
      await stage.load(p)
      const sample = prepareProduct(stage, p, this.r, type, row.fit)
      const [w, h] = dimensions4(p, this.r, type, type === 'gif' ? 360 : 800, this.a.lastRatio)
      const current = () => this.active() && this.large === id && c.isConnected
      if (!current()) return
      sample.draw(c, w, h)
      const pin = $('pinShot4')
      if (pin)
        pin.onclick = async () => {
          const shots = this.a.p.shots ?? []
          if (shots.length >= 12) {
            this.error('最多保存 12 个机位，请先清理')
            return
          }
          await this.a.commit(() => {
            ;(this.a.p.shots ??= []).push({
              name: label(type, p) + ' ' + (shots.length + 1),
              camera: { ...sample.p.camera },
              framing: structuredClone(sample.p.framing!),
            })
          })
          pin.textContent = '已存为机位'
          pin.setAttribute('disabled', '')
        }
      if (type !== 'gif') return
      let time = 0,
        paused = false
      $('pause4').onclick = () => {
        paused = !paused
        $('pause4').textContent = paused ? '继续播放' : '暂停预览'
      }
      while (current()) {
        if (!paused) {
          time = (time + 1 / this.r.fps) % sample.duration
          sample.draw(c, w, h, time)
        }
        await new Promise((res) => setTimeout(res, 1000 / this.r.fps))
      }
    })
  }
  async arms(i: number) {
    const row = this.rows[i]
    const id = this.detailBox(
      '选择手臂类型 · ' + row.name,
      '<div class="compare4">' +
        ['宽臂', '细臂']
          .map(
            (name, j) =>
              '<div><canvas id="arm-' +
              j +
              '"></canvas><button class="secondary full" id="chooseArm-' +
              j +
              '">使用' +
              name +
              '</button></div>',
          )
          .join('') +
        '</div>',
    )
    for (let j = 0; j < 2; j++) {
      if (!this.active() || id !== this.large) return
      $('chooseArm-' + j).onclick = () => {
        row.skin!.slim = !!j
        this.hideDetail()
      }
      const p = batchCharacter(this.base, { ...row.skin!, slim: !!j }, this.keepGroup, this.keepText)
      await capture(async (stage) => {
        await stage.load(p)
        if (id !== this.large || !this.active()) return
        prepareProduct(stage, p, this.r, 'full').draw($('arm-' + j), 480, 480)
      })
    }
  }
  adjust(i: number) {
    const row = this.rows[i],
      p = this.project(row),
      fit = { ...row.fit }
    const id = this.detailBox(
      '单独取景 · ' + row.name,
      `<div class="studio-split4 space-top">
      <canvas id="focus4" class="mini-stage4 checker"></canvas><div>
      ${localRange('adjust', '缩放', fit.adjust, 40, 170, 1, '%')}${localRange('x', '水平', fit.x, -40, 40)}${localRange('y', '垂直', fit.y, -40, 40)}
      <p class="note4">只调整这位角色的头像、立绘和动图。四面图保持统一比例。</p>
      <div class="buttons4"><button class="outline" id="undoFit4">重置</button><button class="primary" id="saveFit4">应用</button></div>
      </div></div>`,
    )
    const redraw = () =>
      void capture(async (stage) => {
        if (!this.active() || this.large !== id) return
        await stage.load(p)
        if (this.large === id)
          prepareProduct(
            stage,
            p,
            this.r,
            this.r.selected.includes('avatar') ? 'avatar' : 'full',
            fit,
          ).draw($('focus4'), 440, 440)
      })
    for (const el of $('detail4').querySelectorAll<HTMLInputElement>('[data-tweak]'))
      el.oninput = () => {
        fit[el.dataset.tweak as keyof FrameOverride] = brushRange(el)
        redraw()
      }
    $('undoFit4').onclick = () => {
      row.fit = neutral()
      this.adjust(i)
    }
    $('saveFit4').onclick = () => {
      row.fit = fit
      this.hideDetail()
    }
    redraw()
  }
  async export(retry: boolean) {
    if (this.running || !this.active()) return
    const r = structuredClone(this.r)
    if (!r.selected.length) return
    this.generation++
    this.error('')
    $('packLinks4').innerHTML = ''
    const files: Download[] = []
    this.cancel = false
    this.running = this.a.exporting = true
    input('choose4').disabled = true
    input('go4').disabled = input('retry4').disabled = true
    const close = modal().querySelector<HTMLButtonElement>('[data-act=close]')!
    close.disabled = true
    $('packProgress4').hidden = false
    $('prog4').textContent = '准备渲染…'
    const bar = $<HTMLProgressElement>('bar4')
    bar.value = 0
    const work: { row: Row; type: Product }[] = []
    try {
      for (const row of this.rows) {
        if (retry && row.error && !row.skin && row.file) {
          try {
            row.skin = await readCharacter(row.file)
            row.enabled = true
            row.retry = [...r.selected]
          } catch (e) {
            row.error = invalid(e)
            continue
          }
        }
        if (!row.enabled || (retry && !row.error)) continue
        for (const type of retry ? row.retry : r.selected)
          if (r.selected.includes(type)) work.push({ row, type })
        row.retry = []
        row.error = undefined
        row.status = ''
      }
      // Finish stills first. Cancelling an expensive animation leaves earlier outputs available.
      work.sort((a, b) => Number(a.type === 'gif') - Number(b.type === 'gif'))
      let last: Row | undefined, p: Project
      await capture(async (stage) => {
        for (const [j, task] of work.entries()) {
          if (this.cancel) break
          const { row, type } = task
          try {
            if (row !== last) {
              p = this.project(row)
              await stage.load(p)
              last = row
            }
            const progress = (n: number, m: number) => {
              bar.value = clamp(((j + n / m) * 100) / work.length, 0, 100)
              $('prog4').textContent =
                j +
                1 +
                ' / ' +
                work.length +
                ' · ' +
                row.name +
                ' · ' +
                label(type, p) +
                (m > 1 ? ' ' + n + '/' + m : '')
            }
            progress(0, 1)
            await tick()
            if (this.cancel) break
            const blob = await productBlob(
              stage,
              p!,
              r,
              type,
              row.fit,
              { stop: () => this.cancel, progress },
              this.a.lastRatio,
            )
            if (!blob) break
            files.push({
              path: (this.batch ? row.name + '/' : '') + outputName(row.name, type, r, hasPlayer(p!)),
              blob,
            })
            row.status = '已生成'
          } catch (e) {
            row.error = invalid(e)
            row.retry.push(type)
            last = undefined
          }
          await tick()
        }
      })
      if (files.length) await this.deliver(files)
      if (!this.cancel && files.length && this.base.identity.projectId === this.a.p.identity.projectId)
        this.a.p.delivery = r
      if (!this.cancel && files.length) this.a.persist()
      const errors = this.rows.filter((t) => t.error)
      this.error(
        (this.cancel ? '已取消。' : '') +
          '已完成 ' +
          files.length +
          ' 个文件。' +
          (errors.length ? ' ' + errors.length + ' 个角色有异常，可重试。' + errors[0].error : ''),
      )
      if (
        !this.cancel &&
        !errors.length &&
        files.length &&
        !this.batch &&
        $('packLinks4').childElementCount <= 1
      ) {
        modal().close()
        notify('已导出 ' + files.length + ' 个文件')
      }
    } finally {
      this.running = this.a.exporting = false
      input('choose4').disabled = false
      close.disabled = false
      input('retry4').disabled = false
      $('packProgress4').hidden = true
      if (this.active()) this.redraw()
      this.a.invalidate()
    }
  }
  async deliver(files: Download[]) {
    if (files.length === 1 && !this.batch) {
      saveFile(files[0].blob, files[0].path)
      return
    }
    const groups = splitPacks(files)
    for (const [i, group] of groups.entries()) {
      $('prog4').textContent = '正在打包 ' + (i + 1) + ' / ' + groups.length
      const zip = await zipGroup(group)
      const name =
        safeName(this.base.name) +
        (this.batch ? '-批量出图' : '-套图') +
        (groups.length > 1 ? '-' + (i + 1) : '') +
        '.zip'
      if (i === 0) saveFile(zip, name)
      const again = document.createElement('button')
      again.className = 'secondary'
      again.textContent =
        groups.length === 1 ? '重新下载 ZIP' : (i === 0 ? '重新下载' : '下载') + '分包 ' + (i + 1)
      again.onclick = () => saveFile(zip, name)
      $('packLinks4').append(again)
    }
  }
}
