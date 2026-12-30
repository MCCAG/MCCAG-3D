import type { Clip } from './project.ts'

export const videoRates = [12, 24, 25, 30, 50, 60]
export const videoHeights = [720, 1080, 1440, 2160]
export const videoRatios = ['16:9', '9:16', '1:1', '4:3', '3:4', '4:5', '21:9']
export interface VideoSettings {
  resolution: number
  fps: number
  format: 'mp4' | 'webm'
  quality: 'normal' | 'high'
}
export function validVideo(v: VideoSettings) {
  return (
    !!v &&
    videoHeights.includes(v.resolution) &&
    videoRates.includes(v.fps) &&
    ['normal', 'high'].includes(v.quality) &&
    ['mp4', 'webm'].includes(v.format)
  )
}
export const videoDefaults = (): VideoSettings => ({
  resolution: 1080,
  fps: 30,
  format: 'mp4',
  quality: 'normal',
})
export const resolutionName = (n: number) => (n === 2160 ? '4K' : n + 'p')
export function videoSize(aspect: string, height: number): [number, number] {
  const [x, y] = aspect === '自由' ? [16, 9] : aspect.split(':').map(Number)
  const scale = Math.min(height / Math.min(x, y), Math.round((height * 16) / 9) / Math.max(x, y))
  return [Math.max(2, Math.round((x * scale) / 2) * 2), Math.max(2, Math.round((y * scale) / 2) * 2)]
}
export function videoSpec(clip: Clip) {
  const ratio = clip.camera?.base.camera.frame
  const aspect = ratio && ratio !== '自由' ? ratio : '16:9'
  const settings = clip.video ?? videoDefaults()
  const { resolution, quality, fps } = settings
  const [width, height] = videoSize(aspect, resolution)
  const count = Math.max(1, Math.ceil(clip.duration * fps - 1e-7))
  const bitrate = Math.max(600000, Math.round(width * height * fps * (quality === 'high' ? 0.27 : 0.15)))
  return { ...settings, count, aspect, width, height, bitrate }
}
