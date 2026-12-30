import { installPickers } from './controls.ts'
import { installGestures } from './gestures.ts'
import { watchShift } from './mountInput.ts'
import { Studio, failure } from './studio.ts'
import { command } from './commands.ts'
import { listenFiles } from './files.ts'
import { smartDrop } from './drop.ts'
import { mapping } from './uv.ts'
import { pointer } from './pointer.ts'
import { timelineInput } from './timelineInput.ts'
import { editingCamera, session as s } from './session.ts'
import { $, notify } from './ui.ts'
import { setField } from './fields.ts'
import { cancelOutput } from './output.ts'
import { installContext } from './context.ts'
import { restoreAccent } from './themes.ts'

window.addEventListener('contextmenu', (e) => e.preventDefault(), { capture: true })
async function main() {
  restoreAccent()
  const a = new Studio()
  installPickers()
  await a.start()
  const act = (key: string, el?: HTMLElement) => {
    void command(a, key, el).catch((e) => a.recover(e))
  }
  const modal = $<HTMLDialogElement>('modal')
  const menu = $('menu')
  document.addEventListener('click', (e) => {
    const target = e.target as Element
    const b = target.closest<HTMLElement>('[data-act]')
    const opened = !menu.hidden
    menu.hidden = true
    if (!b || b.hasAttribute('disabled')) return
    const key = b.dataset.act!
    if (opened && ['files', 'add', 'view'].includes(key) && !menu.contains(b)) return
    if (key.startsWith('select:') && (e.ctrlKey || e.metaKey || e.shiftKey)) {
      a.select(key.slice(7), true, true)
      return
    }
    act(key, b)
  })
  document.addEventListener('submit', (e) => {
    e.preventDefault()
    if ((e.target as HTMLElement).id === 'renameForm') act('confirmName')
    if ((e.target as HTMLElement).id === 'shotForm') act('saveShot')
    if ((e.target as HTMLElement).id === 'modelForm') act('saveModel')
  })
  modal.addEventListener('cancel', (e) => {
    if (a.exporting) {
      e.preventDefault()
      cancelOutput()
    }
  })
  modal.addEventListener('click', (e) => {
    if (e.target !== modal || a.exporting) return
    const b = modal.getBoundingClientRect()
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      modal.close()
  })
  for (const event of ['input', 'change'])
    document.addEventListener(event, (e) => {
      const el = e.target
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement) || !el.dataset.field)
        return
      try {
        setField(a, el, event === 'change')
      } catch (err) {
        void a.recover(err)
      }
    })
  document.addEventListener('keydown', (e) => {
    if (modal.open || a.exporting) return
    if (e.key === 'Escape') {
      if (!menu.hidden) {
        menu.hidden = true
        return
      }
      if (document.body.classList.contains('focus')) act('focus')
      else if (s.extra.size) act('clearMulti')
      else if (s.playing) a.stop()
      return
    }
    if ((e.target as Element).closest('input,select,textarea,[contenteditable]')) {
      if (e.key === 'Enter') (e.target as HTMLElement).blur()
      return
    }
    const key = e.key.toLowerCase()
    if (key === ' ') {
      a.space = true
      if (s.mode === 'paint') {
        e.preventDefault()
        return
      }
    }
    if (e.repeat) return
    const common: Record<string, string> = { '?': 'help', tab: 'focus', f: 'fit', v: 'tool:select' }
    const modify: Record<string, string> = {
      v: 'tool:select',
      w: 'tool:move',
      e: 'tool:rotate',
      r: 'tool:scale',
    }
    const modes: Record<string, Record<string, string>> = {
      model: { ...modify, p: 'tool:pivot', n: 'newCube', delete: 'remove' },
      animate: {
        ...(editingCamera() ? {} : modify),
        k: 'key',
        ' ': 'play',
        delete: 'deleteKey',
        arrowleft: 'prevKey',
        arrowright: 'nextKey',
      },
      photo: {},
      paint: { b: 'tool:pen', e: 'tool:rubber', g: 'tool:fill', i: 'tool:pick' },
    }
    const meta: Record<string, string> = {
      z: e.shiftKey ? 'redo' : 'undo',
      y: 'redo',
      ...(editingCamera() ? {} : { d: 'duplicate' }),
      s: 'save',
      o: 'open',
    }
    if (s.mode === 'model') meta.g = e.shiftKey ? 'ungroup' : 'group'
    const action = e.ctrlKey || e.metaKey ? meta[key] : common[key] || modes[s.mode][key]
    if (action) {
      e.preventDefault()
      act(action)
    }
  })
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') a.space = false
  })
  window.addEventListener('blur', () => (a.space = false))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && a.saving) void a.persistNow()
  })
  window.addEventListener('pagehide', () => {
    if (a.saving) void a.persistNow()
  })
  installGestures(a)
  watchShift()
  listenFiles(a)
  mapping(a)
  timelineInput(a)
  const context = installContext(a)
  pointer(a, (files, mount, shift) => smartDrop(a, files, mount, shift), context)
  $('bottom').addEventListener('preset-change', () => a.layout())
  if (location.hash === '#avatar') act('x:avatar')
  a.stage.canvas.addEventListener('webglcontextrestored', () => {
    a.invalidate()
    notify('已恢复 3D 预览')
  })
}
main().catch(failure)
