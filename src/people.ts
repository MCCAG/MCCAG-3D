import { round } from './project.ts'
import type { Part, Project } from './project.ts'
import { locked } from './actions.ts'
import { editStyle } from './styleData.ts'
import { mountRig, presetRig } from './avatar.ts'
export function players(p: Project) {
  return p.parts.filter((n) => n.role === 'player' || n.role === 'guest_player')
}
export const layouts = ['并排', '相向', '背靠背', '前后排', '错落']
export function guestPose(p: Project, root: Part, index: number) {
  if (locked(p, root)) return
  const dir = [...root.rot] as Part['rot']
  const prefix = root.id === 'player' ? '' : root.id.slice(0, -6)
  const slim = p.parts.find((n) => n.id === prefix + 'ra-base')?.size[0] === 3
  mountRig(p, presetRig(index), prefix, slim)
  root.rot = dir
}

export function freeSlot(people: Part[]): Part['pos'] {
  const origin = people.find((n) => n.role === 'player')?.pos ?? [0, 0, 0]
  let x = origin[0]
  for (let i = 1; i <= 80; i++) {
    x = origin[0] + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 19
    if (
      people.every(
        (n) => Math.abs(n.pos[2] - origin[2]) > 14 || Math.abs(n.pos[0] - x) > 8 * (1 + n.scale[0]),
      )
    )
      break
  }
  return [round(x), origin[1], origin[2]]
}
export function arrange(p: Project, i: number, distance = 19) {
  const people = players(p)
  const f = editStyle(p)
  f.onlyHead = false
  f.layout = i
  delete p.still
  const n = people.length
  const fixed = people.find((n) => locked(p, n))
  const shift = fixed
    ? fixed.pos[0] -
      ((people.indexOf(fixed) % Math.ceil(n / (i === 3 ? 2 : 1))) -
        (Math.ceil(n / (i === 3 ? 2 : 1)) - 1) / 2) *
        distance
    : 0
  for (const [j, person] of people.entries()) {
    if (locked(p, person)) continue
    const rows = i === 3 ? 2 : 1,
      cols = Math.ceil(n / rows)
    const second = j >= cols,
      slot = j % cols,
      span = second ? n - cols : cols
    const k = slot - (span - 1) / 2,
      direction = Math.sign(k)
    const yaw =
      i === 1
        ? -direction * 40
        : i === 2
          ? direction * 55
          : i === 3
            ? -direction * 10
            : i === 4
              ? direction * 12
              : 0
    person.rot = [0, yaw, 0]
    person.pos = [round(k * distance + shift), 0, second ? -14 : i === 4 && j % 2 ? -7 : 0]
  }
}
