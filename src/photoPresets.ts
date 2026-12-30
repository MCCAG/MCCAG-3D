import type { World } from './project.ts'
export const lenses = [
  { name: '标准', fov: 33, lens: 0, kind: 'perspective', symbol: 'Aperture' },
  { name: '广角', fov: 72, lens: 12, kind: 'perspective', symbol: 'Expand' },
  { name: '鱼眼', fov: 85, lens: 83, kind: 'perspective', symbol: 'CircleDot' },
  { name: '正交', fov: 33, lens: 0, kind: 'ortho', symbol: 'Box' },
] as const
export const palettes = [
  ['晴空', '#a3cfff', '#f6faff'],
  ['樱花', '#ffc8d9', '#fff5ea'],
  ['薄荷', '#99e2d8', '#eff8d8'],
  ['黄昏', '#8a87e6', '#ffc196'],
  ['星夜', '#151a44', '#677bca'],
  ['素白', '#e1e7f2', '#ffffff'],
]

export const lights = [
  [108, 100, -37, 50, '#fff6ea'],
  [155, 68, 52, 22, '#ffbe82'],
  [123, 49, -65, 36, '#a4c9ff'],
  [0, 152, 0, 60, '#ffffff'],
] as const
export const lightLabels = ['柔和日光', '金色傍晚', '月光', '平光']
export function applyLight(w: World, index: number) {
  const [intensity, ambient, azimuth, altitude, lightColor] = lights[index]
  Object.assign(w, { lighting: true, intensity, ambient, azimuth, altitude, lightColor })
}
