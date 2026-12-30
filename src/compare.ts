import { hideScenery } from './sceneGraph.ts'
import { Model } from './mesh.ts'
import { skinOf, clamp } from './project.ts'
import type { Project } from './project.ts'
import { imageFile, applySkin, analyzeSkin } from './images.ts'
import { snapshot, saveFile, safeName } from './storage.ts'
import { capture, canvas, still } from './capture.ts'
import { autoFrame } from './avatar.ts'
import { filePick } from './localShelf.ts'
import { png } from './output.ts'
import { $, showDialog, esc } from './ui.ts'
import type { Studio } from './studio.ts'

export function compareDialog(a: Studio) {
  const source = skinOf(a.p)
  if (!source) throw Error('请先导入玩家皮肤')
  const prior = [...a.history.undo]
    .reverse()
    .find(
      (p) =>
        p.identity.projectId === a.p.identity.projectId && skinOf(p) && skinOf(p)?.src !== source.src,
    )
  let original = prior ? skinOf(prior)! : source
  let version = 0
  const now = snapshot(a.p)
  hideScenery(now)
  now.camera.frame = '1:1'
  now.camera.lens = 0
  now.camera.x = now.camera.y = 0
  if (now.photo) delete now.photo
  now.world.sky = 'gradient'
  now.world.top = '#c9e1ff'
  now.world.bottom = '#f9fcff'
  showDialog(
    '前后对比',
    `<div class="row"><p class="note4">拖动任意一边同步旋转，滚轮同步缩放。</p><button id="oldSkin4" class="secondary">选择旧版 PNG</button></div>
    <div class="compare4"><div><canvas id="before4" width="512" height="512"></canvas><div id="beforeLabel4"></div></div>
    <div><canvas id="after4" width="512" height="512"></canvas><div>当前 · ${esc(source.name)}</div></div></div>
    <div class="buttons4 space-top"><button id="cmpFit4" class="outline">重新居中</button><button id="cmpHead4" class="secondary">显示头部</button><button id="cmpSave4" class="primary">下载对照图</button></div>`,
    true,
  )
  const before = $<HTMLCanvasElement>('before4'),
    after = $<HTMLCanvasElement>('after4')
  const oldModel = new Model()
  let generation = -1
  let other: Project,
    face = false,
    loaded = false,
    queued = false
  const modal = $<HTMLDialogElement>('modal')
  const dispose = () => {
    oldModel.overlay.clear()
    oldModel.build([])
    for (const t of oldModel.tiles.values()) t.texture.dispose()
    oldModel.tiles.clear()
  }
  modal.addEventListener('close', dispose, { once: true })
  const render = () => {
    if (!loaded || queued) return
    queued = true
    void capture(async (stage) => {
      try {
        if (!before.isConnected || !modal.open) return
        if (generation !== stage.model.generation) {
          await stage.load(now)
          generation = stage.model.generation
        }
        if (!before.isConnected || !modal.open) return
        still(stage, now)
        autoFrame(stage, now, face ? 'face' : 'full')
        now.camera.zoom = zoom
        stage.draw(now, 512, 512, false, after)
        const live = stage.model
        stage.scene.remove(live.root)
        stage.scene.add(oldModel.root)
        stage.model = oldModel
        try {
          still(stage, other)
          stage.draw({ ...other, camera: now.camera }, 512, 512, false, before)
        } finally {
          stage.scene.remove(oldModel.root)
          stage.model = live
          stage.scene.add(live.root)
        }
      } finally {
        queued = false
      }
    }).catch((e) => a.recover(e))
  }
  const load = async () => {
    const id = ++version
    loaded = false
    const copy = snapshot(now)
    applySkin(copy, original.src, original.name, await analyzeSkin(original.src))
    if (id !== version || !before.isConnected) return
    if (!(await oldModel.load(copy))) return
    if (id !== version || !before.isConnected || !modal.open) {
      dispose()
      return
    }
    other = copy
    loaded = true
    $('beforeLabel4').textContent = (original === source ? '请选择旧稿 · ' : '旧稿 · ') + original.name
    render()
  }
  let zoom = 100
  $('oldSkin4').onclick = () =>
    filePick(a, '.png', false, async (files) => {
      const { src } = await imageFile(files[0], 'skin')
      original = { ...source, name: files[0].name, src }
      await load()
    })
  $('cmpFit4').onclick = () => {
    zoom = 100
    now.camera.yaw = 22
    now.camera.pitch = 10
    render()
  }
  $('cmpHead4').onclick = () => {
    face = !face
    zoom = 100
    $('cmpHead4').textContent = face ? '显示全身' : '显示头部'
    render()
  }
  $('cmpSave4').onclick = async () => {
    const c = canvas()
    c.width = 1024
    c.height = 554
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(before, 0, 0)
    g.drawImage(after, 512, 0)
    g.font = 'bold 18px "Microsoft YaHei",sans-serif'
    g.fillStyle = '#22395b'
    g.textAlign = 'center'
    g.fillText('旧稿 · ' + original.name, 256, 540, 490)
    g.fillText('当前 · ' + source.name, 768, 540, 490)
    saveFile(await png(c), safeName(a.p.name) + '-对照.png')
  }
  for (const c of [before, after]) {
    c.onpointerdown = (e) => {
      if (e.button !== 0) return
      const { yaw, pitch } = now.camera
      c.setPointerCapture(e.pointerId)
      c.onpointermove = (t) => {
        now.camera.yaw = ((yaw - (t.clientX - e.clientX) * 0.6 + 540) % 360) - 180
        now.camera.pitch = clamp(pitch + (t.clientY - e.clientY) * 0.45, -89, 89)
        render()
      }
      c.onlostpointercapture = () => (c.onpointermove = null)
    }
    c.onwheel = (e) => {
      e.preventDefault()
      zoom = clamp(zoom * Math.exp(-Math.sign(e.deltaY) * 0.09), 35, 250)
      render()
    }
  }
  void load().catch((e) => a.recover(e))
}
