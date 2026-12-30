export type RasterFormat = 'png' | 'jpeg' | 'webp'
export type Layer = 'all' | 'subject' | 'set' | 'part'
export interface RenderSpec {
  width: number
  height: number
  format: RasterFormat
  quality: number
  backdrop: 'original' | 'clear' | 'white'
  high: boolean
  effects: boolean
  shadows: boolean
}
export const resolutionPresets = [
  ['高清横图', 1920, 1080],
  ['竖屏壁纸', 1080, 1920],
  ['方形作品', 2048, 2048],
  ['竖版海报', 1536, 2048],
  ['横版封面', 1600, 900],
  ['横幅', 2400, 800],
  ['4K 壁纸', 3840, 2160],
  ['头像', 1024, 1024],
] as const
export function validRatio(frame: string) {
  if (frame === '自由') return true
  if (typeof frame !== 'string' || !/^\d{1,4}:\d{1,4}$/.test(frame)) return false
  const [a, b] = frame.split(':').map(Number)
  return a > 0 && b > 0 && a <= 4096 && b <= 4096 && a / b >= 1 / 64 && a / b <= 64
}
export function ratioLabel(width: number, height: number) {
  let a = width,
    b = height
  while (b) {
    const t = b
    b = a % b
    a = t
  }
  return width / a + ':' + height / a
}
export function frameSize(ratio: number, long = 1920): [number, number] {
  const size = Math.max(long, Math.ceil(64 * Math.max(ratio, 1 / ratio)))
  return [Math.round(size * Math.min(ratio, 1)), Math.round(size / Math.max(ratio, 1))]
}
// Compare the saved pixels against the original camera ratio, before rounding
// a default 1920 px preview. Arbitrary crop sizes need not divide 1920 evenly.
export function renderSize(
  frame: string,
  aspect: number,
  saved?: Pick<RenderSpec, 'width' | 'height'>,
): [number, number] {
  const [u, v] = frame === '自由' ? [aspect, 1] : frame.split(':').map(Number)
  const ratio = Math.max(1 / 64, Math.min(64, u / v))
  if (saved) {
    const { width, height } = saved
    if (width * v === height * u) return [width, height]
    if (frame === '自由') {
      const [w, h] = frameSize(ratio, Math.max(width, height))
      if (w === width && h === height) return [width, height]
    }
  }
  return frameSize(ratio)
}
export function validRender(o: RenderSpec | undefined) {
  if (o === undefined) return true
  if (!o || typeof o !== 'object' || Array.isArray(o) || Object.keys(o).length !== 8) return false
  return (
    [o.width, o.height].every((n) => Number.isInteger(n) && n >= 64 && n <= 4096) &&
    Number.isInteger(o.quality) &&
    o.quality >= 30 &&
    o.quality <= 100 &&
    ['png', 'jpeg', 'webp'].includes(o.format) &&
    ['original', 'clear', 'white'].includes(o.backdrop) &&
    [o.high, o.effects, o.shadows].every((x) => typeof x === 'boolean')
  )
}
export function sampleScale(o: RenderSpec, limit = 4096) {
  const max = Math.min(limit, 4096)
  const side = Math.max(o.width, o.height)
  if (side > max) throw Error('当前设备最大支持 ' + max + ' 像素，请调低尺寸')
  return o.high ? Math.min(2, max / side) : 1
}

export function shotSize(frame: string, aspect: number, chosen: Pick<RenderSpec, 'width' | 'height'>) {
  const [a, b] = frame === '自由' ? [aspect, 1] : frame.split(':').map(Number)
  const [w, h] = frameSize(Math.max(1 / 64, Math.min(64, a / b)), Math.max(chosen.width, chosen.height))
  return { width: w, height: h }
}
export function savedFrame(frame: string, w: number, h: number) {
  if (frame !== '自由') return frame
  if (w < 1 || h < 1) return '1:1'
  const label = ratioLabel(Math.round(w), Math.round(h))
  return validRatio(label) ? label : ratioLabel(...frameSize(w / h, 4096))
}
