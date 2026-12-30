import { $, esc, icon, watchPopupViewport } from './ui.ts'
import type { Icon } from './ui.ts'

export type MenuAction = () => unknown
export interface Item {
  label: string
  run?: MenuAction
  symbol?: Icon
  keys?: string
  children?: List
  active?: boolean
  color?: string
  disabled?: boolean
  danger?: boolean
}
export type List = (Item | false | null | undefined | 'line')[]
export const action = (label: string, symbol: Icon, run: MenuAction, keys?: string): Item => ({
  label,
  symbol,
  run,
  keys,
})
export const more = (label: string, symbol: Icon, children: List): Item => ({ label, symbol, children })
export function installMenu(report: (e: unknown) => unknown) {
  const menu = document.createElement('div')
  menu.id = 'quickMenu'
  menu.className = 'quick panel'
  menu.setAttribute('role', 'menu')
  menu.hidden = true
  menu.tabIndex = -1
  const modal = $<HTMLDialogElement>('modal')
  let restore: HTMLElement | undefined
  let hoverTimer = 0
  function close(focus = false) {
    if (menu.hidden) return
    clearTimeout(hoverTimer)
    menu.hidden = true
    menu.replaceChildren()
    menu.remove()
    if (focus && restore?.isConnected) restore.focus({ preventScroll: true })
    restore = undefined
  }
  const buttons = (root: HTMLElement) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>(':scope > .quick-row > button:not(:disabled)'))
  const hideSub = (root: HTMLElement, except?: Element) => {
    for (const child of root.querySelectorAll<HTMLElement>(
      ':scope > .quick-row > .flyout:not([hidden])',
    )) {
      if (child.parentElement === except) continue
      child.hidden = true
      child.previousElementSibling?.setAttribute('aria-expanded', 'false')
    }
  }
  function contents(root: HTMLElement, items: List) {
    let separator = false,
      count = 0
    for (const item of items) {
      if (!item) continue
      if (item === 'line') {
        separator = !!count
        continue
      }
      if (separator) root.append(document.createElement('hr'))
      separator = false
      count++
      const row = document.createElement('div')
      row.className = 'quick-row'
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.tabIndex = -1
      btn.disabled = !!item.disabled
      btn.setAttribute('role', item.active === undefined ? 'menuitem' : 'menuitemradio')
      btn.setAttribute('aria-label', item.label)
      if (item.active !== undefined) btn.setAttribute('aria-checked', String(item.active))
      if (item.danger) btn.className = 'danger'
      const lead = item.color ? '<i class="dot"></i>' : item.symbol ? icon(item.symbol, 16) : ''
      btn.innerHTML =
        lead +
        '<span>' +
        esc(item.label) +
        '</span>' +
        (item.children
          ? icon('ChevronRight', 14)
          : item.active
            ? icon('Check', 16)
            : item.keys
              ? '<kbd>' + esc(item.keys) + '</kbd>'
              : '')
      if (item.color) btn.style.setProperty('--dot', item.color)
      row.append(btn)
      root.append(row)
      let fly: HTMLDivElement | undefined
      function expand(focus = false) {
        clearTimeout(hoverTimer)
        hideSub(root, row)
        if (!fly || btn.disabled) return
        btn.setAttribute('aria-expanded', 'true')
        fly.hidden = false
        fly.style.top = '-6px'
        fly.classList.remove('leftwards')
        const r = fly.getBoundingClientRect()
        if (r.right > innerWidth - 7) fly.classList.add('leftwards')
        const top = Math.max(7, Math.min(r.top, innerHeight - r.height - 7))
        fly.style.top = top - r.top - 6 + 'px'
        if (focus) buttons(fly)[0]?.focus({ preventScroll: true })
      }
      if (item.children) {
        btn.setAttribute('aria-haspopup', 'menu')
        btn.setAttribute('aria-expanded', 'false')
        fly = document.createElement('div')
        fly.className = 'quick panel flyout'
        fly.setAttribute('role', 'menu')
        fly.setAttribute('aria-label', item.label)
        fly.hidden = true
        contents(fly, item.children)
        row.append(fly)
      }
      row.onpointerenter = () => {
        clearTimeout(hoverTimer)
        // Allow diagonal travel into a submenu without activating its neighbour.
        if (root.querySelector(':scope > .quick-row > .flyout:not([hidden])')) {
          hoverTimer = window.setTimeout(() => {
            if (row.matches(':hover')) expand()
          }, 165)
        } else expand()
      }
      btn.onfocus = () => hideSub(root, row)
      btn.onclick = (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (fly) {
          expand(true)
          return
        }
        close()
        try {
          void Promise.resolve(item.run?.()).catch(report)
        } catch (error) {
          report(error)
        }
      }
    }
  }
  menu.onpointerdown = (e) => e.stopPropagation()
  menu.onclick = (e) => e.stopPropagation()
  menu.onkeydown = (e) => {
    e.stopPropagation()
    clearTimeout(hoverTimer)
    const target = e.target as HTMLElement
    const root = target.closest<HTMLElement>('.quick') ?? menu
    const enabled = buttons(root)
    const index = enabled.indexOf(target as HTMLButtonElement)
    if (e.key === 'Escape' || e.key === 'ArrowLeft') {
      e.preventDefault()
      if (root === menu) close(true)
      else {
        const parent = root.previousElementSibling as HTMLButtonElement
        root.hidden = true
        parent.setAttribute('aria-expanded', 'false')
        parent.focus({ preventScroll: true })
      }
    } else if (e.key === 'ArrowRight' && target.hasAttribute('aria-haspopup')) {
      e.preventDefault()
      target.click()
    } else if (['ArrowUp', 'ArrowDown', 'Home', 'End', 'Tab'].includes(e.key)) {
      e.preventDefault()
      const back = e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)
      const next =
        e.key === 'Home'
          ? 0
          : e.key === 'End' || (back && index < 0)
            ? enabled.length - 1
            : (index + (back ? -1 : 1) + enabled.length) % enabled.length
      enabled[next]?.focus({ preventScroll: true })
    }
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!menu.hidden && !menu.contains(e.target as Node)) close()
    },
    true,
  )
  const rememberViewport = watchPopupViewport(close)
  window.addEventListener('blur', () => close())
  document.addEventListener('wheel', () => close(), { passive: true })
  modal.addEventListener('close', () => close())
  return (title: string, items: List, x: number, y: number) => {
    close()
    $('menu').hidden = true
    restore = document.activeElement as HTMLElement
    menu.setAttribute('aria-label', title)
    const caption = document.createElement('div')
    caption.className = 'quick-title'
    caption.textContent = title
    menu.append(caption)
    contents(menu, items)
    ;(modal.open ? modal : document.body).append(menu)
    menu.hidden = false
    rememberViewport()
    menu.style.left = Math.max(7, Math.min(x + 2, innerWidth - menu.offsetWidth - 8)) + 'px'
    menu.style.top = Math.max(7, Math.min(y + 2, innerHeight - menu.offsetHeight - 8)) + 'px'
    menu.focus({ preventScroll: true })
  }
}
