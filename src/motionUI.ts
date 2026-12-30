import type { Studio } from './studio.ts'
import type { Clip, Project } from './project.ts'
import { uid, round } from './project.ts'
import { sampleCamera, copyView } from './cameraMotion.ts'
import { snapshot, checkProject } from './storage.ts'
import { session as s } from './session.ts'
import { showDialog, esc, notify, $ } from './ui.ts'
import { closeShelf } from './localShelf.ts'
import { capture, syncScene } from './capture.ts'
import { players } from './groupPhoto.ts'
import { mix, motions, follow, openEnds, closeLoop, stretch } from './mixing.ts'
import { localRange, brushRange } from './pixelDialog.ts'

const input = (k: string) => $<HTMLInputElement>(k)
function animatePreview(
  a: Studio,
  p: Project,
  target: HTMLCanvasElement,
  clip: Clip,
  active: () => boolean,
) {
  void capture(async (stage) => {
    if (!active()) return
    await stage.load(p)
    let elapsed = 0,
      previous = performance.now()
    const [x, y] = (clip.camera?.base.camera.frame ?? p.camera.frame).split(':').map(Number)
    const aspect = x / y || 1
    const camera = clip.camera
    while (active()) {
      const time = (elapsed / 1000) % clip.duration
      const now = performance.now()
      if (document.hidden || (target.dataset.paused === 'true' && target.dataset.done === 'true')) {
        previous = now
        await new Promise((res) => setTimeout(res, 110))
        continue
      }
      elapsed += now - previous
      previous = now
      syncScene(stage, p, clip, time)
      const view = camera ? sampleCamera(camera, time) : { camera: p.camera, framing: p.framing! }
      stage.draw(
        { ...p, camera: view.camera, photo: undefined },
        350 * Math.min(1, aspect),
        350 / Math.max(1, aspect),
        false,
        target,
        view.framing,
        camera?.base.framing,
      )
      target.dataset.done = 'true'
      await new Promise((r) => setTimeout(r, 90))
    }
  }).catch((e) => a.recover(e))
}
export function motionDialog(a: Studio, key: string) {
  const p = snapshot(a.p)
  const original = p.clips[s.activeClip]
  const people = players(p)
  const camera = key === 'follow',
    loop = key === 'loopFix'
  if (!loop && !camera && !people.length) throw Error('动作组合需要标准玩家骨骼')
  if (!p.parts.length) throw Error('请先导入模型')
  const current = p.parts.some((n) => n.id === s.selected) ? s.selected : p.parts[0].id
  const base = copyView(original.camera?.base ?? { camera: p.camera, framing: a.stage.framing() })
  const issues = openEnds(original)
  const labels = issues.map((k) => (k === '@camera' ? '镜头' : p.parts.find((n) => n.id === k)?.name))
  const wrap = (id: string, label: string, checked = false) =>
    `<label class="row toggle">${label}<input id="${id}" type="checkbox" ${checked ? 'checked' : ''}></label>`
  const length = localRange(
    'length',
    '片段时长',
    round(original.duration),
    0.1,
    Math.max(10, original.duration),
    0.1,
    ' 秒',
  )
  const options = camera
    ? `<label class="field4">跟随目标<select id="trackTarget4">${p.parts.map((n) => `<option value="${n.id}" ${n.id === current ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
   ${localRange('smoothing', '平滑程度', 36, 0, 100, 1, '%')}
   <label class="field4">每秒生成<select id="freq4">${[2, 4, 6, 12].map((n) => '<option value="' + n + '" ' + (n === 4 ? 'selected' : '') + '>' + n + ' 个镜头帧</option>').join('')}</select></label>
   ${wrap('recenter4', '让目标居中')}${original.camera?.keys.length ? wrap('overlay4', '叠加原有运镜', true) : ''}
   <p class="note4">默认保留起始构图偏移。生成后可以直接拖动时间线上的镜头帧。</p>`
    : loop
      ? `<p class="note4">${issues.length ? '首尾不同的轨道 · ' + esc(labels.join('、')) : '当前动作和镜头的首尾姿势一致。'}</p>
    ${length}${issues.length ? wrap('repair4', '追加首帧，平滑衔接', true) + localRange('blend', '衔接时长', 0.3, 0.05, 2, 0.05, ' 秒') : ''}
    <p class="note4">调整时长会等比例移动所有关键帧，包括镜头。</p>`
      : `${people.length > 1 ? '<label class="field4">角色<select id="actor4">' + people.map((t) => '<option value="' + t.id + '">' + esc(t.name) + '</option>').join('') + '</select></label>' : ''}
    <div class="motion-grid4">${motions.map((m, i) => `<label><input type="checkbox" data-move="${i}" ${i < 2 ? 'checked' : ''}>${m.name}</label>`).join('')}</div>
    ${length}${wrap('overwrite4', '冲突时使用后选动作')}
    <p class="note4">只写入所选动作涉及的部件。已有关键帧默认保留。</p>`
  showDialog(
    camera ? '镜头跟随' : loop ? '循环与变速' : '动作组合',
    `<div class="studio-split4 motion-panel4"><div><canvas id="movePreview4" class="mini-stage4 template-img4"></canvas><div class="row space-top"><p id="moveInfo4" class="note4"></p><button class="small secondary" id="pauseMove4">暂停预览</button></div></div>
    <div id="moveForm4">${options}${wrap('duplicateClip4', '保存为新片段', !loop)}</div></div>
    <div class="buttons4 space-top"><button class="outline" data-act="close">取消</button><button id="makeMove4" class="primary">${camera ? '生成镜头帧' : loop ? '应用调整' : '应用组合'}</button></div>`,
    true,
  )
  const target = $<HTMLCanvasElement>('movePreview4')
  $('pauseMove4').onclick = () => {
    const pause = target.dataset.paused !== 'true'
    target.dataset.paused = String(pause)
    $('pauseMove4').textContent = pause ? '继续播放' : '暂停预览'
  }
  const order = [0, 1]
  let version = 0
  let clip: Clip
  const slider = (key: string) =>
    Number($('moveForm4').querySelector<HTMLInputElement>('[data-tweak="' + key + '"]')?.value)
  const update = () => {
    const id = ++version
    clip = structuredClone(original)
    const active = () => target.isConnected && $<HTMLDialogElement>('modal').open && id === version
    const info = $('moveInfo4')
    input('makeMove4').disabled = false
    if (camera) {
      const track = follow(
        p,
        clip,
        input('trackTarget4').value,
        base,
        slider('smoothing'),
        input('recenter4').checked,
        input('overlay4')?.checked ?? false,
        Number(input('freq4').value),
      )
      const noMotion = track.keys.every((k) =>
        k.framing.center.every((v, i) => v === track.keys[0].framing.center[i]),
      )
      info.textContent =
        track.keys.length +
        ' 个镜头帧 · ' +
        (noMotion ? '目标位置不变，可以选择正在移动的部件。' : '预览跟随结果，原摄影机位保持不变。')
    } else {
      stretch(clip, slider('length'))
      if (loop) {
        if (input('repair4')?.checked) closeLoop(clip, slider('blend'))
        info.textContent =
          '调整后 ' +
          round(clip.duration) +
          ' 秒 · ' +
          (openEnds(clip).length ? '首尾仍有差异' : '首尾一致')
      } else {
        const actor = input('actor4')?.value ?? 'player'
        const summary = mix(
          p,
          clip,
          order,
          actor === 'player' ? '' : actor.slice(0, -6),
          input('overwrite4').checked,
        )
        clip = summary.clip
        const { touched, conflicts, skipped } = summary
        info.textContent =
          (touched.length ? '写入 · ' + touched.join('、') : '没有可写入的部件') +
          (conflicts.length
            ? '。冲突 · ' +
              conflicts.join('、') +
              (input('overwrite4').checked ? '（用后选动作）' : '（保留先前动作）')
            : '') +
          (skipped.length ? '。已跳过 · ' + skipped.join('、') : '')
        input('makeMove4').disabled = !touched.length
      }
    }
    target.dataset.done = 'false'
    animatePreview(a, p, target, clip, active)
  }
  $('moveForm4').oninput = (e) => {
    const el = e.target as HTMLInputElement
    if (el.dataset.move) {
      const k = Number(el.dataset.move),
        index = order.indexOf(k)
      if (index >= 0) order.splice(index, 1)
      if (el.checked) order.push(k)
    }
    if (el.dataset.tweak) brushRange(el)
    if (el.id !== 'duplicateClip4') update()
  }
  $('makeMove4').onclick = async () => {
    const duplicate = input('duplicateClip4').checked
    version++
    if (duplicate) {
      clip.id = uid()
      clip.name = camera
        ? '跟随 · ' + (p.parts.find((n) => n.id === input('trackTarget4').value)?.name ?? '目标')
        : loop
          ? '循环 · ' + clip.name
          : order.map((i) => motions[i].name).join('＋')
      clip.name = clip.name.slice(0, 70)
    }
    try {
      const next = snapshot(a.p)
      if (duplicate) next.clips.push(clip)
      else next.clips[s.activeClip] = clip
      checkProject(next)
      closeShelf()
      await a.commit(() => {
        a.p.clips = next.clips
        s.mode = 'animate'
        s.track = camera ? 'camera' : 'parts'
        if (duplicate) s.activeClip = next.clips.length - 1
        s.time = 0
        s.tool = camera ? 'orbit' : 'rotate'
        s.loop = true
        a.freeView = undefined
      })
      notify(camera ? '已写入独立镜头关键帧' : '动画片段已更新')
    } catch (e) {
      void a.recover(e)
    }
  }
  update()
}
