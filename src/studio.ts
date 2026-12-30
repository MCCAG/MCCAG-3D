import { PaintGuide } from './paintGuide.ts'
import { drawDock } from './dock.ts'
import { tabs4 } from './photoPanels.ts'
import { roles } from './project.ts'
import { attachFaceEdit } from './faceLayer.ts'
import { nearMount, finishSnap } from './mountInput.ts'
import { queueThumbs } from './capture.ts'
import { updateBends } from './joints.ts'
import { find, keyframe, locked, pivot, samplePart } from './actions.ts'
import { Stage } from './stage.ts'
import { example, round, clamp } from './project.ts'
import type { Project, Transform, Part, CameraView, CameraState } from './project.ts'
import { captureWorkspace, restoreWorkspace, session as s, editingCamera } from './session.ts'
import type { Track } from './session.ts'
import { setFrame, copyView, ensureCamera, putCameraKey, sampleCamera } from './cameraMotion.ts'
import { animationPanel } from './cameraPanel.ts'
import { History, checkProject, forkDraft, getDraft, putDraft, readProject } from './storage.ts'
import { $, notify, button, esc, ib } from './ui.ts'
import { header, left, tools, axis, photoPanel } from './view.ts'
import { drawTimeline, updatePlayhead } from './timeline.ts'
import { modelPanel, paintPanel, selection, updateVectors } from './panels.ts'
import { Gizmo } from './interaction.ts'
import { drawAtlas, Brush } from './paint.ts'
import { drawMap } from './uv.ts'
import { place } from './mesh.ts'
declare const __SKIN__: string
export const defaultSkin = __SKIN__

export class Studio {
  p: Project = example(defaultSkin)
  history = new History()
  brush = new Brush()
  guide = new PaintGuide()
  stage: Stage
  gizmo: Gizmo
  pending = 0
  saving = 0
  failedSave = false
  playHandle = 0
  exporting = false
  busy = false
  space = false
  lastRatio = 1
  constructor() {
    this.stage = new Stage($<HTMLCanvasElement>('scene'))
    this.stage.scene.add(this.guide.line)
    this.gizmo = new Gizmo(
      this.stage,
      () => this.begin(),
      (t) => this.handle(t),
      () => this.finishHandle(),
      () => this.invalidate(),
    )
    // Thumbnail renders also update the scene graph. Release the old transform
    // target before replacing its nodes, even when the controls are hidden.
    this.stage.model.beforeRebuild = () => {
      this.guide.clear()
      this.gizmo.controls.detach()
      this.gizmo.outlines.clear()
      this.gizmo.group.visible = false
    }
  }
  get clip() {
    return this.p.clips[s.activeClip]
  }
  // Editing a joint can temporarily orbit away from a keyed shot. This view is
  // never baked into playback, an export or the photography workspace.
  freeView?: CameraView
  private observers: Partial<Record<'model' | 'paint', CameraView>> = {}
  resetObservers() {
    this.observers = {}
    s.treeQuery = ''
    s.treeFilter = 'all'
    s.dock = 'pose'
    s.sceneLight = true
    tabs4.bank = -1
  }
  fitEditor() {
    if (s.mode !== 'paint' && s.mode !== 'model') return
    this.changeCamera((c) => {
      this.stage.fit()
      c.x = c.y = 0
      c.zoom = 100
    })
    this.invalidate()
  }
  get cameraTrack() {
    const track = this.clip.camera ?? ensureCamera(this.clip, this.p.camera, this.stage.framing())
    if (track.base.camera.frame === '自由') setFrame(track, '16:9')
    return track
  }
  outputView(time = s.time): CameraView {
    return s.mode === 'animate'
      ? sampleCamera(this.cameraTrack, time)
      : { camera: this.p.camera, framing: this.stage.framing() }
  }
  get lightAnchor() {
    return s.mode === 'animate' ? this.cameraTrack.base.framing : undefined
  }
  get viewport(): CameraView {
    if (s.mode === 'model' || s.mode === 'paint') {
      const view = (this.observers[s.mode] ??= copyView(this.outputView()))
      view.camera.frame = '自由'
      view.camera.lens = 0
      return view
    }
    if (s.mode === 'animate' && !editingCamera() && !s.playing && this.freeView) return this.freeView
    return this.outputView()
  }
  changeCamera(fn: (camera: CameraState) => void) {
    if (s.mode === 'model' || s.mode === 'paint') {
      const view = this.viewport,
        original = this.stage.framing()
      try {
        this.stage.useFraming(view.framing)
        fn(view.camera)
        view.framing = this.stage.framing()
      } finally {
        this.stage.useFraming(original)
      }
      return
    }
    if (s.mode !== 'animate') {
      fn(this.p.camera)
      return
    }
    const track = this.cameraTrack
    const view = copyView(this.viewport)
    const original = this.stage.framing()
    // Fit and composition commands work in stage coordinates. Temporarily use
    // the clip's framing while keeping the still camera and scene lights fixed.
    try {
      this.stage.useFraming(view.framing)
      fn(view.camera)
      view.framing = this.stage.framing()
    } finally {
      this.stage.useFraming(original)
    }
    view.camera.frame = track.base.camera.frame
    if (editingCamera()) putCameraKey(track, s.time, view)
    else if (track.keys.length) this.freeView = view
    else track.base = view
  }
  jump(time: number, track: Track = s.track, owner?: string) {
    this.stop()
    const target = track === 'parts' && owner ? find(this.p, owner) : undefined
    if (target && (target.id !== s.selected || (target.lamp && (s.tab !== 'light' || s.sceneLight)))) {
      s.selected = target.id
      this.seek(time)
      this.switchTrack('parts', !!target.lamp)
      return
    }
    this.seek(time)
    if (s.track !== track) this.switchTrack(track)
    else {
      this.props(true)
      tools(this.p, this.viewport.camera)
      this.persist()
    }
  }
  switchTrack(track: Track, lamp = false) {
    this.stop()
    this.freeView = undefined
    s.track = track
    s.tab = lamp ? 'light' : 'camera'
    if (lamp) s.sceneLight = false
    s.tool = 'select'
    this.layout()
    this.persist()
  }
  finishCamera() {
    this.finish()
    if (s.mode === 'animate') {
      if (editingCamera()) this.props(true)
      drawTimeline(this.p)
      tools(this.p, this.viewport.camera, !!this.freeView)
      this.gizmo.configure(this.p)
      this.invalidate()
    }
  }
  get current() {
    return find(this.p, s.selected)
  }
  get active() {
    return selection(this.p)
  }
  get editable() {
    const n = this.current
    if (!n) throw Error('请先选择一个部件')
    if (locked(this.p, n)) throw Error('请先解锁选中的部件和上级分组')
    return n
  }
  async start() {
    const hour = new Date().getHours()
    s.theme = hour >= 7 && hour < 20 ? 'day' : 'night'
    try {
      const choice = localStorage.getItem('mccagTheme')
      if (choice === 'night' || choice === 'day') s.theme = choice
    } catch {}
    document.documentElement.dataset.theme = s.theme
    let draft: Project | undefined
    let workspace: unknown
    try {
      const data = await getDraft()
      if (data) {
        const restored = readProject(data)
        draft = restored.project
        workspace = restored.workspace
      }
    } catch {}
    if (draft) {
      this.p = draft
      this.resetSelection()
      restoreWorkspace(this.p, workspace)
    }
    try {
      await this.stage.load(this.p)
    } catch (e) {
      if (!draft) throw e
      this.p = example(defaultSkin)
      this.resetSelection()
      s.mode = 'photo'
      s.tool = 'select'
      await this.stage.load(this.p)
      notify('无法读取旧草稿，已载入示例', true)
    }
    this.layout()
    new ResizeObserver(() => this.invalidate()).observe($('viewport'))
    this.draw()
    document.body.dataset.ready = 'true'
    if (draft && this.p === draft) notify('已恢复本地草稿 · ' + this.p.name)
  }
  resetSelection() {
    this.resetObservers()
    this.freeView = undefined
    s.track = 'parts'
    s.sceneLight = false
    s.treeFilter = 'all'
    s.treeQuery = ''
    s.extra.clear()
    s.selected = this.p.parts.find((n) => !n.parent)?.id || ''
    s.texture = this.p.textures[0]?.id || ''
    s.activeClip = 0
    s.time = 0
    s.playing = false
    s.collapsed = new Set(
      this.p.parts.filter((n) => n.kind === 'group' && (n.parent || n.setPiece)).map((n) => n.id),
    )
  }
  begin() {
    if (s.playing) this.stop()
    this.history.begin(this.p)
  }
  finish() {
    this.stage.remember(this.p)
    const before = this.history.before
    const w = this.p.world
    if (
      before &&
      before.identity.projectId === this.p.identity.projectId &&
      (w.sky !== before.world.sky ||
        w.top !== before.world.top ||
        w.bottom !== before.world.bottom ||
        w.background !== before.world.background)
    ) {
      if (this.p.output) this.p.output.alpha = w.sky === 'clear'
      for (const clip of this.p.clips) if (clip.output) clip.output.alpha = w.sky === 'clear'
    }
    if (!this.history.commit(this.p)) return false
    this.persist()
    header(this.p, !!this.history.undo.length, !!this.history.redo.length)
    return true
  }
  persist() {
    clearTimeout(this.saving)
    this.saving = window.setTimeout(() => void this.persistNow(), 420)
  }
  async persistNow() {
    clearTimeout(this.saving)
    this.saving = 0
    try {
      await putDraft(this.p, captureWorkspace(this.p))
      this.failedSave = false
    } catch {
      if (!this.failedSave) {
        notify('浏览器无法保存草稿，请用 Ctrl+S 下载工程', true)
        this.failedSave = true
      }
    }
  }
  async recover(e: unknown) {
    const undo = this.history.cancel()
    if (undo) {
      this.p = undo
      await this.stage.load(undo)
    }
    this.layout()
    const text = e instanceof Error ? e.message : '操作未完成'
    if ($<HTMLDialogElement>('modal').open) {
      const el = document.querySelector('.modal-body')
      if (el) {
        let err = $('dialogError')
        if (!err) {
          err = document.createElement('p')
          err.id = 'dialogError'
          el.appendChild(err)
        }
        err.textContent = text
      }
    } else notify(text, true)
  }
  async commit(fn: () => void, kind: 'simple' | 'build' | 'load' | 'fit' = 'simple') {
    this.begin()
    try {
      fn()
      if (kind === 'fit' || kind === 'load') {
        checkProject(this.p)
        if (kind === 'fit') await this.stage.load(this.p, true)
        else await this.stage.model.load(this.p)
      } else if (kind === 'build') this.stage.model.build(this.p.parts)
      this.finish()
      this.layout()
    } catch (e) {
      await this.recover(e)
      if (this.busy) throw e
    }
  }
  async replace(next: Project, mode: 'photo' | 'model' = 'model', workspace?: unknown) {
    this.stop()
    this.begin()
    try {
      checkProject(next)
      if (this.saving || this.failedSave) await this.persistNow()
      await this.stage.load(next)
      forkDraft(next)
      this.p = next
      this.resetSelection()
      s.mode = mode
      s.tool = 'select'
      s.tab = 'camera'
      restoreWorkspace(next, workspace)
      this.finish()
      this.layout()
    } catch (e) {
      await this.recover(e)
      if (this.busy) throw e
    }
  }
  async undo(back = true) {
    this.stop()
    this.freeView = undefined
    const next = this.history.travel(this.p, back)
    if (!next) return
    if (this.p.identity.projectId !== next.identity.projectId) {
      if (this.saving) await this.persistNow()
      this.resetObservers()
    }
    this.p = next
    await this.stage.load(next)
    this.persist()
    this.layout()
  }
  syncModel() {
    const { model } = this.stage
    const still = s.mode === 'photo' ? this.p.still : undefined
    const clip = s.mode === 'animate' ? this.clip : this.p.clips.find((t) => t.id === still?.id)
    if (clip) {
      for (const n of this.p.parts) {
        const obj = model.nodes.get(n.id)
        if (obj) {
          place(obj, samplePart(n, clip, still?.time ?? s.time))
          obj.visible = !n.hidden
        }
      }
      updateBends(this.p.parts, model.cubes, model.nodes)
      model.root.updateMatrixWorld(true)
    } else model.refresh(this.p.parts)
    if (s.mode === 'photo' && this.p.photo?.onlyHead) model.headOnly(this.p.parts)
  }
  layout() {
    this.guide.clear()
    if (s.activeClip >= this.p.clips.length) s.activeClip = 0
    s.time = clamp(s.time, 0, this.clip.duration)
    if (!this.current || (this.current.lamp && (s.mode === 'model' || s.mode === 'paint')))
      s.selected = this.p.parts.find((n) => !n.lamp)?.id || ''
    if (this.current?.primitive) s.face = 'south'
    if (s.mode !== 'model') s.extra.clear()
    for (const id of s.extra) if (!find(this.p, id) || id === s.selected) s.extra.delete(id)
    if (!this.p.textures.some((t) => t.id === s.texture)) s.texture = this.p.textures[0]?.id || ''
    this.syncModel()
    header(this.p, !!this.history.undo.length, !!this.history.redo.length)
    left(this.p)
    tools(this.p, this.viewport.camera, !!this.freeView)
    this.props(editingCamera() && !!$('properties').querySelector('[data-act="track:camera"].on'))
    if (s.mode === 'photo') {
      this.gizmo.group.visible = false
      drawDock(this.p)
    } else if (s.mode === 'animate') drawTimeline(this.p)
    else $('bottom').replaceChildren()
    this.gizmo.configure(this.p)
    this.stage.canvas.style.cursor =
      (s.mode === 'paint' && s.tool !== 'select') || s.tool === 'region'
        ? 'crosshair'
        : s.tool === 'grab' || s.tool === 'arrange'
          ? 'grab'
          : s.tool === 'zoom'
            ? 'zoom-in'
            : s.tool === 'orbit' || s.tool === 'pan'
              ? 'grab'
              : 'default'
    this.invalidate()
  }
  props(keep = false) {
    const scroll = $('properties').querySelector('.propScroll')?.scrollTop || 0
    $('properties').innerHTML =
      s.mode === 'photo'
        ? photoPanel(this.p)
        : s.mode === 'animate'
          ? animationPanel(this.p, this.outputView())
          : s.mode === 'paint'
            ? paintPanel(this.p)
            : modelPanel(this.p)
    const target = $('properties').querySelector('.propScroll')
    if (keep && target) target.scrollTop = scroll
    if (s.mode === 'photo') {
      queueThumbs(this.p, $('properties'))
      attachFaceEdit(this)
    }
    if (s.mode === 'paint') drawAtlas(this.p, this.stage)
    if (s.mode === 'model') drawMap(this)
  }
  invalidate() {
    if (this.pending || this.exporting) return
    this.pending = requestAnimationFrame(() => {
      this.pending = 0
      if (!this.exporting) this.draw()
    })
  }
  draw() {
    const stage = this.stage,
      frame = $('frame'),
      viewport = $('viewport')
    let w = viewport.clientWidth,
      h = viewport.clientHeight
    if (!w || !h) return
    const view = this.viewport
    const camera = view.camera
    const animate = s.mode === 'animate'
    if (camera.frame !== '自由' && (s.mode === 'photo' || animate)) {
      const [a, b] = camera.frame.split(':').map(Number)
      w = Math.min(w, (h * a) / b)
      h = (w * b) / a
    }
    this.lastRatio = w / h
    frame.style.width = w + 'px'
    frame.style.height = h + 'px'
    const quality = s.mode === 'photo' ? (this.p.photo?.quality ?? 1) : 1
    const ratio = Math.min(
      (window.devicePixelRatio || 1) * [0.65, 1, 1.6][quality],
      2,
      (quality === 0 ? 900 : 2048) / Math.max(w, h),
    )
    const preview = animate
      ? {
          ...this.p,
          photo: undefined,
          camera: editingCamera() || s.playing ? camera : { ...camera, lens: 0 },
        }
      : s.mode === 'photo'
        ? this.p
        : {
            ...this.p,
            photo: undefined,
            world: { ...this.p.world, lighting: false },
            face: s.mode === 'paint' ? undefined : this.p.face,
            camera: { ...camera, lens: 0, zoom: camera.zoom * (s.mode === 'paint' ? 0.94 : 0.87) },
          }
    const framing = s.mode !== 'photo' ? view.framing : undefined
    stage.lens(preview.camera, w, h, framing)
    this.gizmo.sync()
    stage.draw(preview, w * ratio, h * ratio, true, stage.canvas, framing, this.lightAnchor)
    axis(stage)
  }
  updateCameraFields() {
    const current = this.viewport.camera
    for (const key of ['yaw', 'pitch', 'zoom', 'fov', 'lens', 'roll', 'x', 'y'] as const) {
      const v = current[key]
      for (const el of document.querySelectorAll<HTMLInputElement>(`input[data-field="c.${key}"]`)) {
        if (el !== document.activeElement || el.type !== 'number') el.value = String(round(v))
        el.style.setProperty(
          '--v',
          ((v - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100 + '%',
        )
      }
    }
  }
  select(id: string, _fromLeft = false, extend = false) {
    const n = find(this.p, id)
    if (!n) return
    if (editingCamera() && s.tab !== 'light') {
      s.track = 'parts'
      s.tool = 'select'
    }
    if (extend && s.mode === 'model' && s.selected) {
      if (s.extra.has(id)) s.extra.delete(id)
      else if (id !== s.selected) s.extra.add(id)
      else if (s.extra.size) {
        s.selected = [...s.extra][0]
        s.extra.delete(s.selected)
      }
      this.layout()
      return
    }
    s.extra.clear()
    s.selected = n.id
    if (s.mode === 'photo' && s.tab === 'avatar' && n.role) {
      const joint = roles.find((id) => n.role === id || n.role?.startsWith(id + '-'))
      if (joint) {
        tabs4.joint = joint
        tabs4.section = 'joint'
      }
    }
    if (n.lamp && (s.mode === 'photo' || s.mode === 'animate')) {
      s.tab = 'light'
      s.dock = 'light'
      s.tool = 'select'
      s.track = 'parts'
    }
    if (s.tab === 'light') s.sceneLight = false
    let a = n.parent
    while (a) {
      s.collapsed.delete(a)
      a = find(this.p, a)?.parent || null
    }
    if (n.primitive) s.face = 'south'
    if (n.kind === 'cube' && n.faces[s.face]?.texture) s.texture = n.faces[s.face]!.texture!
    if (!_fromLeft && !n.lamp && (s.treeQuery || s.treeFilter !== 'all')) {
      s.treeQuery = ''
      s.treeFilter = 'all'
    }
    this.layout()
    $('tree').querySelector('.node.on')?.scrollIntoView({ block: 'nearest' })
    this.persist()
  }
  handle(t: Transform) {
    const n = this.current
    if (!n || locked(this.p, n)) return
    if (s.mode === 'animate') this.record(n, t)
    else if (s.tool === 'pivot') {
      pivot(this.p, n, t.pos)
      const mesh = this.stage.model.cubes.get(n.id)
      if (mesh) mesh.position.set(...n.center)
    } else Object.assign(n, t)
    if (s.mode === 'model') {
      this.p.pose = ''
      delete this.p.still
    }
    this.syncModel()
    nearMount(this)
    updateVectors(this.active)
    this.invalidate()
  }
  finishHandle() {
    if (finishSnap(this)) {
      this.finish()
      this.layout()
      return
    }
    this.gizmo.configure(this.p)
    this.finish()
    this.props(true)
    if (s.mode === 'animate') drawTimeline(this.p)
    else if (s.mode === 'photo') drawDock(this.p)
    this.invalidate()
  }
  record(n: Part, t: Transform) {
    if (!this.clip.tracks[n.id]?.length && s.time > 0) keyframe(this.clip, n.id, 0, n)
    keyframe(this.clip, n.id, s.time, t)
  }
  seek(time: number) {
    const wasFree = !!this.freeView
    this.freeView = undefined
    s.time = clamp(round(time), 0, this.clip.duration)
    if (wasFree) tools(this.p, this.viewport.camera)
    this.syncModel()
    this.invalidate()
    if ($('timecode')) {
      $('timecode').textContent = s.time.toFixed(2) + 's'
      updatePlayhead(s.time / this.clip.duration)
    }
    if (editingCamera()) this.updateCameraFields()
    else if (!s.playing) updateVectors(this.active)
  }
  stop(keepSlider = false) {
    if (!s.playing) return
    s.playing = false
    cancelAnimationFrame(this.playHandle)
    if (s.mode === 'animate') {
      this.props(true)
      tools(this.p, this.viewport.camera)
      if (keepSlider) {
        const play = $('bottom').querySelector('[data-act="play"]')
        if (play) play.outerHTML = ib('play', 'Play', '播放  空格', 'primary')
      } else drawTimeline(this.p)
      this.gizmo.configure(this.p)
      this.invalidate()
    }
  }
  play() {
    if (s.playing) {
      this.stop()
      return
    }
    this.freeView = undefined
    if (s.time >= this.clip.duration) s.time = 0
    const initial = performance.now() - s.time * 1000
    s.playing = true
    this.layout()
    const tick = (time: number) => {
      if (!s.playing) return
      let elapsed = Math.max(0, (time - initial) / 1000)
      if (elapsed >= this.clip.duration && !s.loop) {
        this.seek(this.clip.duration)
        this.stop()
        return
      }
      this.seek(elapsed % this.clip.duration)
      this.playHandle = requestAnimationFrame(tick)
    }
    this.playHandle = requestAnimationFrame(tick)
  }
}
export function failure(error: unknown) {
  document.body.innerHTML =
    '<main class="empty"><h2>3D 工作区未能启动</h2><p>请使用支持 WebGL 2 的桌面浏览器，并启用图形加速。</p><p>' +
    esc(error instanceof Error ? error.message : '') +
    '</p>' +
    button('reload', '重新加载', 'RefreshCw', 'primary') +
    '</main>'
  document.querySelector('button')?.addEventListener('click', () => location.reload())
}
