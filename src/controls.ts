import { watchPopupViewport } from './ui.ts'

// Keep the select as the real form field. One delegated picker also covers
// controls created later in dialogs, without replacing their change handlers.
export function installPickers() {
  let open: HTMLSelectElement | undefined
  let popup: HTMLDivElement | undefined
  let cursor = -1,
    query = '',
    stamp = 0
  function close() {
    if (open) {
      open.removeAttribute('aria-controls')
      open.removeAttribute('aria-activedescendant')
      open.removeAttribute('aria-expanded')
    }
    popup?.remove()
    open = popup = undefined
    cursor = -1
    query = ''
  }
  function highlight(index: number) {
    if (!popup || !open) return
    const el = popup.children[index] as HTMLElement | undefined
    if (!el || open.options[index].disabled) return
    popup.children[cursor]?.classList.remove('current5')
    cursor = index
    el.classList.add('current5')
    open.setAttribute('aria-activedescendant', el.id)
    if (el.offsetTop < popup.scrollTop + 4) popup.scrollTop = el.offsetTop - 4
    if (el.offsetTop + el.offsetHeight > popup.scrollTop + popup.clientHeight - 4)
      popup.scrollTop = el.offsetTop + el.offsetHeight - popup.clientHeight + 4
  }
  function choose(index: number) {
    if (!open || !open.options[index] || open.options[index].disabled) return
    const field = open
    close()
    field.focus({ preventScroll: true })
    if (field.selectedIndex === index) return
    field.selectedIndex = index
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.dispatchEvent(new Event('change', { bubbles: true }))
  }
  function show(field: HTMLSelectElement) {
    close()
    if (field.matches(':disabled') || !field.options.length) return
    field.focus({ preventScroll: true })
    if (!field.isConnected) return
    open = field
    const box = (popup = document.createElement('div'))
    box.id = 'picker5'
    box.setAttribute('role', 'listbox')
    box.setAttribute('aria-label', field.getAttribute('aria-label') || field.title || '选择选项')
    field.setAttribute('aria-expanded', 'true')
    field.setAttribute('aria-controls', box.id)
    for (const [i, option] of [...field.options].entries()) {
      const row = document.createElement('div')
      row.textContent = option.label
      row.title = option.label.trim()
      row.id = 'opt5-' + i
      row.setAttribute('role', 'option')
      row.setAttribute('aria-selected', String(option.selected))
      row.setAttribute('aria-disabled', String(option.disabled))
      row.hidden = option.hidden
      row.onclick = (e) => {
        e.stopPropagation()
        choose(i)
      }
      box.append(row)
    }
    rememberViewport()
    const rect = field.getBoundingClientRect()
    const root = field.closest('dialog') || document.body
    root.append(box)
    const above = rect.top - 12,
      below = innerHeight - rect.bottom - 12
    box.style.minWidth = Math.max(112, rect.width) + 'px'
    box.style.maxHeight = Math.min(310, Math.max(above, below)) + 'px'
    box.style.left = Math.max(5, Math.min(innerWidth - box.offsetWidth - 6, rect.left)) + 'px'
    box.style.top =
      (below >= box.offsetHeight || above < below ? rect.bottom + 5 : rect.top - box.offsetHeight - 5) +
      'px'
    highlight(field.selectedIndex)
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || !(e.target instanceof Element)) return
      const field = e.target.closest('select')
      if (popup?.contains(e.target)) return
      if (!field) {
        close()
        return
      }
      e.preventDefault()
      if (field === open) close()
      else show(field)
    },
    true,
  )
  document.addEventListener(
    'mousedown',
    (e) => {
      if (
        e.button === 0 &&
        e.target instanceof Element &&
        (e.target.closest('select') || popup?.contains(e.target))
      )
        e.preventDefault()
    },
    true,
  )
  document.addEventListener(
    'click',
    (e) => {
      if (e.target instanceof HTMLSelectElement) {
        e.preventDefault()
        if (e.detail === 0) show(e.target)
      }
    },
    true,
  )
  document.addEventListener(
    'keydown',
    (e) => {
      if (!(e.target instanceof HTMLSelectElement)) return
      if (e.key === 'Tab') {
        close()
        return
      }
      if (e.key === 'Escape' && !open) return
      const text = e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey
      if (
        !text &&
        ![
          'Enter',
          'Escape',
          'F4',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'PageUp',
          'PageDown',
          'Home',
          'End',
        ].includes(e.key)
      )
        return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.key === 'Escape' || (e.key === 'F4' && open)) {
        close()
        return
      }
      if ((e.key === 'Enter' || e.key === ' ') && open) {
        choose(cursor)
        return
      }
      if (!open) show(e.target)
      if (!open) return
      const options = [...open.options]
      if (text && e.key !== ' ') {
        query = (e.timeStamp - stamp > 800 ? '' : query) + e.key.toLowerCase()
        stamp = e.timeStamp
        highlight(
          options.findIndex(
            (o) => !o.disabled && !o.hidden && o.label.trim().toLowerCase().startsWith(query),
          ),
        )
        return
      }
      if (['Enter', ' ', 'F4'].includes(e.key)) return
      const prev = ['ArrowUp', 'ArrowLeft', 'PageUp', 'End'].includes(e.key)
      const step = prev ? -1 : 1
      let i =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? options.length - 1
            : Math.max(
                0,
                Math.min(options.length - 1, cursor + step * (e.key.startsWith('Page') ? 7 : 1)),
              )
      while (options[i] && (options[i].disabled || options[i].hidden)) i += step
      highlight(i)
    },
    true,
  )
  document.addEventListener(
    'focusout',
    (e) => {
      if (e.target === open) close()
    },
    true,
  )
  document.addEventListener(
    'scroll',
    (e) => {
      if (open && e.target !== popup) close()
    },
    true,
  )
  document.addEventListener('contextmenu', close, true)
  document.addEventListener('close', close, true)
  const rememberViewport = watchPopupViewport(close)
  window.addEventListener('blur', close)
}
