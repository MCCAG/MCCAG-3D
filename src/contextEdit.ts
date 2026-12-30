import type { Studio } from './studio.ts'
import type { Part, Key, CameraKey } from './project.ts'
import { clamp, round, transform } from './project.ts'
import { keyframe, locked, samplePart } from './actions.ts'
import { findCameraKey, putCameraKey, sampleCamera } from './cameraMotion.ts'
import { editingCamera, session as s } from './session.ts'
import { command } from './commands.ts'
import { action, more } from './quickMenu.ts'
import type { List } from './quickMenu.ts'
import { $, esc, notify, showDialog } from './ui.ts'

export function namePrompt(
  a: Studio,
  title: string,
  value: string,
  update: (name: string) => void,
  max = 80,
) {
  showDialog(
    title,
    `<form id="nameEdit"><input class="text-field" aria-label="${esc(title)}" maxlength="${max}" value="${esc(value)}">
    <button class="primary full space-top" type="submit">保存</button></form>`,
  )
  const form = $<HTMLFormElement>('nameEdit')
  const input = form.querySelector('input')!
  input.select()
  form.onsubmit = (e) => {
    e.preventDefault()
    const name = input.value.trim()
    if (!name) {
      input.focus()
      return
    }
    $<HTMLDialogElement>('modal').close()
    void a.commit(() => update(name))
  }
}

export function editItems(el: HTMLInputElement | HTMLTextAreaElement): List {
  const numeric = el.type === 'number'
  const from = el.selectionStart ?? 0,
    to = el.selectionEnd ?? el.value.length
  const change = (value: string) => {
    if (!el.isConnected || el.disabled || el.readOnly) return
    el.focus()
    if (numeric) {
      const n = Number(value.trim())
      if (!value.trim() || !Number.isFinite(n)) throw Error('请粘贴有效数值')
      el.value = String(n)
    } else {
      const remaining =
        el.maxLength < 0 ? value.length : Math.max(0, el.maxLength - el.value.length + to - from)
      el.setRangeText(value.slice(0, remaining), from, to, 'end')
    }
    el.dispatchEvent(new Event('input', { bubbles: true }))
    if (el.dataset.field) el.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const select = () => {
    el.focus()
    el.select()
  }
  const copy = async (cut = false) => {
    const text = el.value.slice(from, to) || el.value
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      select()
      throw Error('请按 Ctrl+C 复制所选内容')
    }
    if (cut) change('')
  }
  const paste = async () => {
    let text: string
    try {
      text = await navigator.clipboard.readText()
    } catch {
      el.focus()
      throw Error('请按 Ctrl+V 粘贴')
    }
    change(text)
  }
  return [
    !el.readOnly && !numeric && to > from && action('剪切', 'Unlink', () => copy(true), 'Ctrl+X'),
    action('复制', 'Copy', () => copy(), 'Ctrl+C'),
    !el.readOnly && action('粘贴', 'File', paste, 'Ctrl+V'),
    'line',
    action('全选', 'Scan', select, 'Ctrl+A'),
  ]
}

let copiedKey: Omit<Key, 'time'> | undefined
export function timelineTime(a: Studio, target: HTMLElement, x: number) {
  const exact = target.closest<HTMLElement>('.marker')?.dataset.act?.split(':')[1]
  if (exact) return +exact
  const r = (target.closest('.frames') || document.querySelector('.frames'))!.getBoundingClientRect()
  const track = target.closest<HTMLElement>('[data-track]')?.dataset.track || s.track
  const times =
    track === 'camera'
      ? a.cameraTrack.keys.map((k) => k.time)
      : (a.clip.tracks[target.closest<HTMLElement>('[data-owner]')?.dataset.owner ?? s.selected]?.map(
          (k) => k.time,
        ) ?? [])
  const time = clamp((x - r.left) / Math.max(1, r.width), 0, 1) * a.clip.duration
  const near = times.filter((t) => (Math.abs(time - t) * r.width) / a.clip.duration <= 7)
  return near.sort((u, v) => Math.abs(u - time) - Math.abs(v - time))[0] ?? round(time)
}

let copiedCamera: Omit<CameraKey, 'time'> | undefined
export function cameraItems(a: Studio): List {
  const time = s.time,
    track = a.cameraTrack
  const current = findCameraKey(track, time)
  const run = (key: string) => () => command(a, key)
  const copy = () => {
    copiedCamera = { ...sampleCamera(track, time), ease: current?.ease ?? 'smooth' }
    notify(current ? '已复制镜头帧' : '已复制当前镜头')
  }
  const paste = () => {
    const camera = copiedCamera
    if (camera) return a.commit(() => putCameraKey(track, time, camera, camera.ease))
  }
  return [
    action(current ? '更新镜头帧' : '插入镜头帧', 'Diamond', run('key'), 'K'),
    action('复制镜头帧', 'Copy', copy),
    { ...action('粘贴镜头帧', 'File', paste), disabled: !copiedCamera },
    current &&
      more(
        '过渡方式',
        'WandSparkles',
        (['smooth', 'linear', 'step'] as const).map((ease, i) => ({
          label: ['平滑', '线性', '跳变'][i],
          active: current.ease === ease,
          run: run('ease:' + ease),
        })),
      ),
    current && { ...action('删除镜头帧', 'Trash2', run('deleteKey'), 'Del'), danger: true },
    track.keys.length === 0 &&
      more('运镜预设', 'WandSparkles', [
        action('推近', 'Search', run('motion:push')),
        action('环绕', 'Rotate3D', run('motion:orbit')),
        action('转一圈', 'RotateCw', run('motion:spin')),
      ]),
    'line',
    action('镜头跟随', 'Focus', run('x:follow')),
    action('循环与变速', 'RotateCw', run('x:loopFix')),
    action('上一镜头帧', 'SkipBack', run('prevKey'), '←'),
    action('下一镜头帧', 'SkipForward', run('nextKey'), '→'),
    action('切到部件动画', 'Boxes', run('track:parts')),
    action('定格到摄影', 'Camera', run('freezeOptions')),
    action('预览动画', 'Play', run('play'), '空格'),
  ]
}
export function animationItems(a: Studio, target: Part | undefined, time: number): List {
  const select = () => {
    if (target && (target.id !== s.selected || editingCamera())) a.select(target.id)
    if (Math.abs(time - s.time) > 0.0001) {
      a.seek(time)
      a.props(true)
    }
  }
  const run = (key: string) => () => {
    select()
    return command(a, key)
  }
  const current = target && a.clip.tracks[target.id]?.find((k) => Math.abs(k.time - time) < 0.0006)
  const editable = target && !locked(a.p, target)
  const copy = () => {
    if (!target) return
    const t = samplePart(target, a.clip, time)
    copiedKey = { ...t, ease: current?.ease ?? 'smooth' }
    notify(current ? '已复制关键帧' : '已复制此刻的部件姿势')
  }
  const paste = async () => {
    if (!copiedKey || !target) return
    const value = copiedKey
    select()
    await a.commit(() => {
      if (!a.clip.tracks[target.id]?.length && time > 0) keyframe(a.clip, target.id, 0, target)
      keyframe(a.clip, target.id, time, transform(value), value.ease)
    })
  }
  return [
    editable && action(current ? '更新关键帧' : '插入关键帧', 'Diamond', run('key'), 'K'),
    target && action(current ? '复制关键帧' : '复制当前姿势', 'Copy', copy),
    editable && { ...action('粘贴关键帧', 'File', paste), disabled: !copiedKey },
    editable &&
      current &&
      more(
        '过渡方式',
        'WandSparkles',
        (['smooth', 'linear', 'step'] as const).map((e, i) => ({
          label: ['平滑', '线性', '跳变'][i],
          active: current.ease === e,
          run: run('ease:' + e),
        })),
      ),
    editable && current && { ...action('删除关键帧', 'Trash2', run('deleteKey'), 'Del'), danger: true },
    'line',
    target && action('镜头跟随此部件', 'Focus', run('x:follow')),
    action('动作组合', 'WandSparkles', run('x:moves')),
    action('上一关键帧', 'SkipBack', run('prevKey'), '←'),
    action('下一关键帧', 'SkipForward', run('nextKey'), '→'),
    action('切到镜头动画', 'Camera', run('track:camera')),
    action('定格到摄影', 'Camera', run('freezeOptions')),
    action('预览动画', 'Play', run('play'), '空格'),
  ]
}

export function colorAt(a: Studio, texture: string | undefined, u: number, v: number, solid?: string) {
  const tile = texture && a.stage.model.tiles.get(texture)
  if (!tile) return solid
  const { width: w, height: h } = tile.canvas
  const data = tile.ctx.getImageData(
    clamp(Math.floor(u * w), 0, w - 1),
    clamp(Math.floor(v * h), 0, h - 1),
    1,
    1,
  ).data
  return data[3]
    ? '#' + [...data.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('')
    : undefined
}
export function paintItems(a: Studio, color?: string, texture = s.texture, target?: Part): List {
  const onPart = (action: string) => () => {
    if (target) s.selected = target.id
    if (color) s.ink = color
    s.texture = texture
    return command(a, action)
  }
  const run = (key: string) => () => command(a, key)
  const use = (fn: () => void) => () => {
    fn()
    a.layout()
  }
  return [
    !!color && {
      label: '吸取此处颜色',
      color,
      run: use(() => {
        s.ink = color
        s.tool = 'pen'
        s.texture = texture
      }),
    },
    action('选择', 'MousePointer2', run('tool:select'), 'V'),
    more(
      '绘制范围',
      'Scan',
      ['当前面', '部件', '整张贴图'].map((label, i) => ({
        label,
        active: s.paintScope === ['face', 'part', 'all'][i],
        run: run('scope:' + ['face', 'part', 'all'][i]),
      })),
    ),
    action('画笔', 'Pencil', run('tool:pen'), 'B'),
    action('橡皮擦', 'Eraser', run('tool:rubber'), 'E'),
    action('填充', 'PaintBucket', run('tool:fill'), 'G'),
    action('局部换色', 'Palette', onPart('x:dye')),
    action('检查接缝', 'Scan', onPart('x:seams')),
    action('前后对比', 'FlipHorizontal2', run('x:compare')),
    more(
      '笔刷大小',
      'Brush',
      [1, 2, 3, 4, 8, 16].map((n) => ({
        label: n + ' 像素',
        active: s.radius === n,
        run: use(() => {
          s.radius = n
          s.tool = s.tool === 'rubber' ? 'rubber' : 'pen'
        }),
      })),
    ),
    'line',
    action(
      s.mirror ? '关闭镜像绘制' : '开启镜像绘制',
      'FlipHorizontal2',
      use(() => {
        s.mirror = !s.mirror
      }),
    ),
    action(s.uvGrid ? '隐藏贴图网格' : '显示贴图网格', 'Grid3X3', run('uvGrid')),
    !!texture &&
      action('导出贴图', 'ImageDown', () => {
        s.texture = texture
        a.layout()
        return command(a, 'saveTexture')
      }),
  ]
}
