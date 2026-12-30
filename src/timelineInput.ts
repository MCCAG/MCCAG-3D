import { find, keyTimes, locked } from './actions.ts'
import { nearTime } from './cameraMotion.ts'
import { clamp, round } from './project.ts'
import { session as s } from './session.ts'
import type { Studio } from './studio.ts'
import { $, notify } from './ui.ts'

function editTime(a: Studio) {
  a.stop()
  const label = $('timecode')
  const input = document.createElement('input')
  input.type = 'number'
  input.className = 'time-input'
  input.setAttribute('aria-label', '定位到秒')
  input.min = '0'
  input.max = String(a.clip.duration)
  input.step = '0.001'
  input.value = String(s.time)
  label.hidden = true
  label.after(input)
  input.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      input.value = ''
      input.blur()
    }
  }
  input.onblur = () => {
    if (!input.isConnected) return
    const time = input.valueAsNumber
    input.remove()
    label.hidden = false
    if (Number.isFinite(time)) a.jump(time)
  }
  input.focus()
  input.select()
}

// Keep the document unchanged until release. A drag is one undo step, and
// cancelling or dropping on an existing key cannot destroy that key.
export function timelineInput(a: Studio) {
  const bottom = $('bottom')
  const setHeight = (height: number) =>
    bottom.style.setProperty('--th5', clamp(height, 154, innerHeight * 0.64) + 'px')
  bottom.addEventListener('dblclick', (e) => {
    if ((e.target as Element).closest('#timeResize5')) bottom.style.removeProperty('--th5')
  })
  bottom.addEventListener('keydown', (e) => {
    if (!(e.target as Element).closest('#timeResize5') || !['ArrowUp', 'ArrowDown'].includes(e.key))
      return
    e.preventDefault()
    e.stopPropagation()
    setHeight(bottom.offsetHeight + (e.key === 'ArrowUp' ? 26 : -26))
  })
  bottom.addEventListener('click', (e) => {
    if (!a.busy && !a.exporting && (e.target as Element).closest('#timecode')) editTime(a)
  })
  bottom.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || a.busy || a.exporting || s.mode !== 'animate') return
    const grip = (e.target as Element).closest<HTMLElement>('#timeResize5')
    if (grip) {
      e.preventDefault()
      const initial = bottom.offsetHeight
      grip.setPointerCapture(e.pointerId)
      grip.onpointermove = (ev) => setHeight(initial + e.clientY - ev.clientY)
      grip.onlostpointercapture = () => {
        grip.onpointermove = null
      }
      return
    }
    const marker = (e.target as Element).closest<HTMLElement>('.marker')
    if (!marker) return
    const camera = marker.classList.contains('camera-marker')
    const id = marker.closest<HTMLElement>('[data-owner]')?.dataset.owner ?? s.selected
    const target = find(a.p, id)
    if (!camera && (!target || locked(a.p, target))) return
    const clip = a.clip,
      keys = camera ? a.cameraTrack.keys : clip.tracks[id]
    const start = Number(marker.dataset.act?.split(':')[1])
    const key = keys?.find((k) => nearTime(k.time, start))
    if (!key) return
    e.preventDefault()
    a.stop(true)
    const width = marker.parentElement!.getBoundingClientRect().width
    const snap = [
      0,
      clip.duration,
      ...(camera ? keyTimes(clip) : (clip.camera?.keys.map((k) => k.time) ?? [])),
    ]
    let moved = false,
      time = start
    const show = (t: number) => {
      marker.style.left = (t / clip.duration) * 100 + '%'
      $('timecode').textContent = t.toFixed(2) + 's'
    }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      const delta = ev.clientX - e.clientX
      if (!moved && Math.abs(delta) < 4) return
      moved = true
      marker.classList.add('retiming')
      time = clamp(round(start + (delta / width) * clip.duration), 0, clip.duration)
      if (!ev.shiftKey) {
        let distance = (5 * clip.duration) / width
        const before = time
        for (const t of snap) {
          const diff = Math.abs(t - before)
          if (diff < distance) {
            time = t
            distance = diff
          }
        }
      }
      show(time)
    }
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      marker.removeEventListener('pointermove', move)
      marker.removeEventListener('pointerup', end)
      marker.removeEventListener('lostpointercapture', end)
      if (!moved || !marker.isConnected) return
      marker.classList.remove('retiming')
      show(start)
      $('timecode').textContent = s.time.toFixed(2) + 's'
      if (ev.type !== 'pointerup' || clip !== a.clip) return
      const skip = (click: MouseEvent) => click.stopPropagation()
      marker.addEventListener('click', skip, { once: true })
      setTimeout(() => marker.removeEventListener('click', skip), 0)
      if (keys.some((k) => k !== key && nearTime(k.time, time))) {
        notify('这里已有关键帧，请拖到其他位置')
        return
      }
      a.jump(time, camera ? 'camera' : 'parts', id)
      void a.commit(() => {
        key.time = time
        keys.sort((a, b) => a.time - b.time)
      })
    }
    marker.setPointerCapture(e.pointerId)
    marker.addEventListener('pointermove', move)
    marker.addEventListener('pointerup', end)
    marker.addEventListener('lostpointercapture', end)
  })
}
