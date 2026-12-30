import { inventory, rememberItem, categories, itemName } from './inventory.ts'
import { hasSet } from './sceneGraph.ts'
import names from './mccag/names.json' with { type: 'json' }
import { armorSlots, equipment, firstItem, outfits, materials } from './mccag/index.js'
import type { Slot } from './mccag/index.js'
import { changeGear, prepareGear, gearName, clearGear, worn } from './gear.ts'
import type { Hand } from './gear.ts'
import { skinOf } from './project.ts'
import { session as s } from './session.ts'
import { slots } from './styleData.ts'
import { autoFrame } from './avatar.ts'
import type { Studio } from './studio.ts'
import { $, ib, showDialog, range, esc } from './ui.ts'
import type { Project } from './project.ts'
import { button, title, toggle, segment } from './ui.ts'
import { rigOf, hasPlayer } from './avatar.ts'
export function dressPanel(p: Project) {
  const o = rigOf(p)
  const pick = (slot: Slot, base: string) =>
    o[slot] === 'none' ? base : base + ' · ' + gearName(o[slot]).slice(0, 2)
  return `<div class="propScroll">${
    hasPlayer(p)
      ? `<section>${title('套装与装备', button('x:ward:reset', '卸下全部', 'RotateCcw', 'small'))}
    <div class="opt-grid">${button('x:ward:suit', '套装', 'Crown')}${button('x:ward:helmet', pick('helmet', '头饰'), 'UserRound')}
    ${button('x:ward:chestplate', pick('chestplate', '胸甲'), 'Box')}${button('x:ward:leggings', pick('leggings', '护腿'), 'PersonStanding')}
    ${button('x:ward:boots', pick('boots', '靴子'), 'Boxes')}${button('x:ward:armor', '全身盔甲', 'Layers')}</div></section>
    <section>${title('双手持物')}<div class="opt-grid">${button('x:item:ra', '右手', 'Hand')}${button('x:item:la', '左手', 'Hand')}</div></section>
    ${handSettings(p, 'ra')}${handSettings(p, 'la')}
    <section>${title('皮肤外层')}${segment('x:layer', o.layer, [
      ['raised', '立体'],
      ['flat', '贴合'],
      ['off', '关闭'],
    ])}
    ${skinOf(p)?.h === 64 ? button('x:checkArms', '宽臂与细臂对照', 'UserRound', 'secondary full space-top') : ''}
    ${toggle('relief', '像素浮雕', p.relief !== false)}${toggle('coat4', '显示衣服外层', o.coat)}</section>`
      : ''
  }
    <section>${hasPlayer(p) ? button('x:group', '多人合影', 'PersonStanding', 'secondary full') : button('skin', '导入角色皮肤', 'Upload', 'secondary full')}</section><section>${title('我的配件')}<div class="opt-grid">${button('x:pixel', '像素配件', 'ImagePlus')}${button('x:closet', '配件库', 'Crown')}</div></section>
    </div>`
}

function handSettings(p: Project, side: Hand) {
  const n = worn(p, side)
  if (!n) return ''
  const titleText = side === 'ra' ? '右手' : '左手'
  const grip = n.wear?.grip
  return `<section>${title(titleText + ' · ' + itemName(Number(n.wear?.choice)), ib('x:take:' + side + ':none', 'Trash2', '移除手持物'))}
    ${segment('x:grip:' + side, grip ? '1' : '0', [
      ['0', '默认握法'],
      ['1', '切换握法'],
    ])}
    ${toggle('held.' + side + '.visible', '显示物品', !n.hidden)}
    ${range('held.' + side + '.size', '物品大小', n.scale[0] * 100, 25, 200, '%')}
    ${['俯仰', '转向', '倾斜'].map((label, i) => range('held.' + side + '.' + i, label, n.rot[i], -180, 180, '°')).join('')}
    </section>`
}
const gearLabels = ['头饰', '胸甲', '护腿', '靴子']
const pathA = './EquipmentIcons.png',
  pathB = './wardrobe.webp',
  pathC = './Items.png'
export function gearPicker(a: Studio, slot: string) {
  const o = rigOf(a.p)
  const options =
    slot === 'suit' ? ['none', ...outfits] : slot === 'armor' ? materials : armorSlots[slot as Slot]
  const name = slot === 'suit' ? '套装' : slot === 'armor' ? '全身盔甲' : gearLabels[slots.indexOf(slot)]
  const row = ['suit', 'armor'].includes(slot) ? 0 : slots.indexOf(slot) + 1
  const current = slot === 'suit' || slot === 'armor' ? o.chestplate : o[slot as Slot]
  const tiles = options.map((value) => {
    const idx = equipment.indexOf(value)
    const special = idx >= 23,
      col = special ? idx - 23 : idx
    const style =
      'background-image:var(' +
      (special ? '--tailored' : '--gear') +
      ');background-size:' +
      (special ? 12 : 23) * 100 +
      '% 500%;background-position:' +
      (col * 100) / (special ? 11 : 22) +
      '% ' +
      row * 25 +
      '%'
    return `<button data-act="x:equip:${slot}:${value}" class="${value === current ? 'on' : ''}" aria-pressed="${value === current}">${idx === 0 ? '<i class="empty-icon4">×</i>' : '<i style="' + style + '"></i>'}<span>${slot === 'suit' && value !== 'none' ? names.outfitNames[outfits.indexOf(value)] : gearName(value)}</span></button>`
  })
  showDialog('选择' + name, '<div class="gear4">' + tiles.join('') + '</div>', true)
  const grid = $('modal').querySelector<HTMLElement>('.gear4')!
  grid.style.setProperty('--gear', 'url("' + pathA + '")')
  grid.style.setProperty('--tailored', 'url("' + pathB + '")')
}
function itemPicker(a: Studio, hand: Hand, start?: number) {
  const n = worn(a.p, hand)
  const current = Number(n?.wear?.choice)
  const per = 60
  let category = '全部'
  let page = Math.max(0, Math.floor(((start ?? (current || firstItem)) - firstItem) / per))
  showDialog(
    (hand === 'ra' ? '右手' : '左手') + '持物',
    `<div class="row"><input class="text-field" id="itemSearch4" type="search" placeholder="找物品，比如钻石剑、花盆、药水" aria-label="搜索物品"><span id="itemCount4" class="note4"></span>${button('x:take:' + hand + ':none', '空手', 'Hand', 'secondary')}</div>
    <div class="categories4">${categories.map((v) => '<button class="small" data-cat4="' + v + '">' + v + '</button>').join('')}</div>
    <div class="gear4 items4" id="items4"></div><div class="pages4" id="pages4"></div>`,
    true,
  )
  const list = $('items4'),
    query = $<HTMLInputElement>('itemSearch4')
  list.style.setProperty('--items', 'url("' + pathC + '")')
  const tabs = [...$('modal').querySelectorAll<HTMLButtonElement>('[data-cat4]')]
  const draw = () => {
    const ids = inventory(category, query.value)
    page = Math.min(page, Math.max(0, Math.ceil(ids.length / per) - 1))
    const first = page * per,
      stop = Math.min(first + per, ids.length)
    $('itemCount4').textContent = ids.length ? first + 1 + ' – ' + stop + ' / ' + ids.length + ' 件' : ''
    for (const t of tabs) t.classList.toggle('on', t.dataset.cat4 === category)
    list.innerHTML =
      ids
        .slice(first, stop)
        .map((i) => {
          const r = i - firstItem,
            label = esc(itemName(i))
          return `<button data-act="x:take:${hand}:${i}" title="${label}" aria-label="${label}" class="${current === i ? 'on' : ''}"><i style="background-image:var(--items);background-size:2600% 2600%;background-position:${(r % 26) * 4}% ${Math.floor(r / 26) * 4}%"></i></button>`
        })
        .join('') ||
      '<p class="note4">' +
        (category === '最近' && !query.value
          ? '你选过的物品会出现在这里。'
          : '没有匹配的物品，试试其他名称或类别。') +
        '</p>'
    const all = category === '全部' && !query.value
    $('pages4').innerHTML =
      ids.length <= per
        ? ''
        : Array.from({ length: Math.ceil(ids.length / per) }, (_, j) =>
            all
              ? button(
                  'x:item:' + hand + ':' + (firstItem + j * per),
                  String(j + 1),
                  null,
                  j === page ? 'on' : '',
                )
              : '<button data-page4="' +
                j +
                '" class="' +
                (page === j ? 'on' : '') +
                '">' +
                (j + 1) +
                '</button>',
          ).join('')
    for (const el of $('pages4').querySelectorAll<HTMLButtonElement>('[data-page4]'))
      el.onclick = () => {
        page = Number(el.dataset.page4)
        draw()
      }
  }
  query.oninput = () => {
    page = 0
    draw()
  }
  for (const el of tabs)
    el.onclick = () => {
      category = el.dataset.cat4!
      page = 0
      query.value = ''
      draw()
    }
  draw()
}
export async function wardrobe(a: Studio, key: string, arg: string, value: string) {
  const o = rigOf(a.p),
    p = a.p
  const hand = arg as Hand
  if (key === 'ward' && arg !== 'reset') {
    gearPicker(a, arg)
    return
  }
  if (key === 'item') {
    itemPicker(a, hand, value ? Number(value) : undefined)
    return
  }
  let change: string[] = []
  if (key === 'equip') {
    if (arg === 'suit' || arg === 'armor') change = slots.slice(0, 4)
    else change = [arg]
    for (const slot of change) o[slot as Slot] = value
  } else if (key === 'take' || key === 'grip') {
    if (key === 'take') {
      o[`${hand}Item`] = value === 'none' ? 'none' : Number(value)
      o[`${hand}Visible`] = true
    } else o[`${hand}Grip`] = value === '1'
    change = [hand]
  }
  await prepareGear(o)
  $<HTMLDialogElement>('modal').close()
  const pane = $('properties').querySelector('.propScroll')?.scrollTop ?? 0
  await a.commit(() => {
    if (key === 'ward') clearGear(p)
    else changeGear(p, o, change)
    for (const n of p.parts) if (n.wear) s.collapsed.add(n.id)
  }, 'load')
  if (key === 'take' && value !== 'none') rememberItem(Number(value))
  if (
    !hasSet(p) &&
    (change.includes('helmet') || change.includes('ra') || change.includes('la') || key === 'ward')
  ) {
    a.syncModel()
    autoFrame(a.stage, p, p.photo?.onlyHead ? 'face' : (p.photo?.preset ?? 0) >= 21 ? 'half' : 'full')
    a.stage.remember(p)
    a.persist()
    a.invalidate()
  }
  const scroll = $('properties').querySelector('.propScroll')
  if (scroll) scroll.scrollTop = pane
}
