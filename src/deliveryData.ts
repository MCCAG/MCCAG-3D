export const products = ['avatar', 'full', 'sheet', 'gif'] as const
export type Product = (typeof products)[number]
export const labels = { avatar: '社交头像', full: '透明立绘', sheet: '四面展示', gif: '循环动图' }
export const deliverySkies = ['当前布景', '晴空', '星夜', '落樱', '薄荷', '纯白', '透明']
export const motionChoices = ['当前片段', '挥手问好', '环绕展示']
export const sizes = {
  avatar: [512, 1024, 2048],
  full: [1024, 2048, 4096],
  sheet: [1024, 2048, 4096],
  gif: [256, 512, 768],
}
export function deliveryDefaults() {
  return {
    selected: [...products] as Product[],
    sky: 0,
    signature: '',
    draft: false,
    round: false,
    scale: 1,
    animation: 0,
    fps: 12,
    naming: 0,
    tag: '',
    frame: 'auto' as 'auto' | 'photo' | 'head',
    clip: 0,
  }
}
export type Recipe = ReturnType<typeof deliveryDefaults>
export function validRecipe(value: unknown) {
  if (value === undefined) return true
  const r = value as Recipe
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false
  const base = deliveryDefaults()
  if (Object.keys(r).some((k) => !Object.hasOwn(base, k))) return false
  const int = (x: number, m: number) => Number.isInteger(x) && x >= 0 && x <= m
  return (
    Array.isArray(r.selected) &&
    r.selected.length <= 4 &&
    r.selected.length > 0 &&
    new Set(r.selected).size === r.selected.length &&
    r.selected.every((v) => products.includes(v)) &&
    int(r.sky, deliverySkies.length - 1) &&
    typeof r.signature === 'string' &&
    r.signature.length <= 60 &&
    typeof r.draft === 'boolean' &&
    typeof r.round === 'boolean' &&
    int(r.scale, 2) &&
    int(r.animation, 2) &&
    [8, 12, 20, 24].includes(r.fps) &&
    int(r.naming, 2) &&
    typeof r.tag === 'string' &&
    r.tag.length <= 32 &&
    ['auto', 'photo', 'head'].includes(r.frame) &&
    int(r.clip, 4095)
  )
}
