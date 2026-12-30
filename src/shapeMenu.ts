import { showDialog, button, esc } from './ui.ts'
import { shapeNames } from './project.ts'
import type { Part } from './project.ts'
import { mannequins } from './shapes.ts'

const paths = {
  cube: '<path d="M32 4L57 17V46L32 60 7 46V17Z" fill="#6da1ed"/><path d="M32 31V60L57 46V17Z" fill="#4280d6"/><path d="M32 4L57 17 32 31 7 17Z" fill="#bbdcff"/>',
  sphere: '<circle cx="32" cy="32" r="27" fill="url(#globe5)"/>',
  cylinder:
    '<path d="M9 14V49A23 10 0 0 0 55 49V14" fill="url(#pipe5)"/><ellipse cx="32" cy="14" rx="23" ry="10" fill="#b6d9ff"/>',
  cone: '<path d="M6 48A26 11 0 0 0 58 48L32 4Z" fill="url(#pipe5)"/>',
  torus:
    '<g transform="rotate(-28 32 32)"><ellipse cx="32" cy="32" rx="23" ry="16" fill="none" stroke="url(#pipe5)" stroke-width="13"/><ellipse cx="32" cy="30" rx="23" ry="16" fill="none" stroke="#c3e0ff" opacity=".55" stroke-width="3"/></g>',
  disc: '<ellipse cx="32" cy="32" rx="29" ry="19" transform="rotate(-26 32 32)" fill="#88b8fa" stroke="#5c96e5" stroke-width="2"/>',
  plane:
    '<path d="M4 27L38 9 61 34 26 54Z" fill="#9ac6ff"/><path d="M15 40L49 22M20 19L44 44" fill="none" stroke="#6fa5ed" stroke-width="1.6"/>',
  capsule:
    '<rect x="16" y="2" width="32" height="60" rx="16" transform="rotate(29 32 32)" fill="url(#pipe5)"/>',
  tube: '<path d="M9 14V49A23 10 0 0 0 55 49V14" fill="url(#pipe5)"/><ellipse cx="32" cy="14" rx="23" ry="10" fill="#bbddff"/><ellipse cx="32" cy="14" rx="17" ry="6.5" fill="#4676bd"/>',
}
function card(key: string, name: string, path: string) {
  return `<button type="button" data-act="${key}" class="shape5"><svg aria-hidden="true" viewBox="0 0 64 64">${path}</svg>${name}</button>`
}
function human(key: string) {
  const r = key === 'round' ? 8 : 1,
    arm = key === 'slim' ? 7 : 9
  return `<rect x="21" y="2" width="22" height="18" rx="${r}" fill="#ffc99c"/>
 <rect x="22" y="21" width="20" height="21" rx="${r}" fill="#75abfa"/>
 <g fill="#fac395"><rect x="${21 - arm}" y="21" width="${arm}" height="22" rx="${r}"/><rect x="43" y="21" width="${arm}" height="22" rx="${r}"/></g>
 <g fill="#5076ac"><rect x="22" y="43" width="9.6" height="20" rx="${r}"/><rect x="32.5" y="43" width="9.6" height="20" rx="${r}"/></g>`
}
export function shapeMenu(n?: Part, player = false) {
  const target = n && !n.lamp ? n : undefined
  const options = Object.entries({ cube: '方块', ...shapeNames })
    .map(([k, label]) => card('shape:' + k, label, paths[k as keyof typeof paths]))
    .join('')
  const people = Object.entries(mannequins)
    .map(([k, label]) => card('human:' + k, label, human(k)))
    .join('')
  showDialog(
    '添加模型',
    `<svg style="position:absolute" width="0" height="0" aria-hidden="true"><defs>
 <radialGradient id="globe5" cx=".3" cy=".22" r=".8"><stop stop-color="#d5eaff"/><stop offset=".53" stop-color="#92c2fa"/><stop offset="1" stop-color="#4989e0"/></radialGradient>
 <linearGradient id="pipe5"><stop stop-color="#70a7e8"/><stop offset=".28" stop-color="#b8dbff"/><stop offset="1" stop-color="#3f81df"/></linearGradient>
 </defs></svg>
 <div class="shapeMenu5"><div class="row"><h2>基础形状</h2>${target ? `<label class="shapePlace5">添加到<select id="parent5"><option value="root">场景</option><option value="selected">${esc(target.name)}${target.kind === 'group' ? ' 内' : ' 旁'}</option></select></label>` : ''}</div>
 <div class="shapes5">${options}</div>
 <h2>人形</h2><div class="people5">${people}</div>
 <div class="row">${button('newGroup', '新建分组', 'FolderPlus', 'outline')}${player ? button('x:group', '添加合影角色', 'PersonStanding', 'outline') : ''}${button('skin', '导入皮肤', 'Upload', 'outline')}${button('import', '导入模型', 'FileBox', 'outline')}</div></div>`,
    true,
  )
}
