import { canvas, capture, syncScene, tick } from './capture.ts'
import { sampleCamera } from './cameraMotion.ts'
import { snapshot } from './storage.ts'
import { mp4, webm } from './movie.ts'
import type { Packet } from './movie.ts'
import type { Project } from './project.ts'
import { videoSpec } from './videoData.ts'

export async function supportedVideo(v: ReturnType<typeof videoSpec>) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return
  const { width, height, fps, bitrate, format } = v
  const level = width * height > 2073600 ? (fps > 30 ? '34' : '33') : '2a'
  const codecs =
    format === 'mp4'
      ? ['avc1.4200' + level, 'avc1.4d00' + level, 'avc1.6400' + level]
      : ['vp09.00.' + (width * height > 2073600 ? (fps > 30 ? '51' : '50') : '41') + '.08']
  for (const codec of codecs) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      framerate: fps,
      bitrate,
      latencyMode: 'realtime',
      ...(format === 'mp4' ? { avc: { format: 'avc' } } : {}),
    }
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return config
    } catch {}
  }
}

export async function renderVideo(
  project: Project,
  clipIndex: number,
  progress: (step: number) => void,
  stop: () => boolean,
) {
  const p = snapshot(project),
    clip = p.clips[clipIndex],
    camera = clip.camera!
  delete p.photo
  delete p.still
  if (p.world.sky === 'clear') {
    p.world.sky = 'solid'
    p.world.top = '#ffffff'
  }
  const settings = videoSpec(clip)
  const { width, height, fps, count, format } = settings
  const config = await supportedVideo(settings)
  if (!config) throw Error('浏览器不支持该编码，请更换格式或降低分辨率')
  return capture(async (stage) => {
    if (stop()) return
    if (stage.renderer.capabilities.maxTextureSize < Math.max(width, height))
      throw Error('设备不支持这个尺寸，请降低清晰度')
    await stage.load(p)
    const target = canvas(),
      packets: Packet[] = []
    let avcC: Uint8Array<ArrayBuffer> | undefined
    let failure: Error | undefined
    let bytes = 0
    const encoder = new VideoEncoder({
      error: () => {
        failure = Error('视频编码器不可用，请切换格式或降低清晰度')
      },
      output(chunk, meta) {
        if (failure || stop()) return
        bytes += chunk.byteLength
        if (bytes > 512 * 1024 * 1024) {
          failure = Error('视频超过 512 MB，请分段或降低清晰度')
          return
        }
        const description = meta?.decoderConfig?.description
        if (description && format === 'mp4') {
          const src = ArrayBuffer.isView(description)
            ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength)
            : new Uint8Array(description)
          if (avcC && (avcC.length !== src.length || avcC.some((b, i) => b !== src[i]))) {
            failure = Error('视频编码参数发生变化，请尝试 WebM')
            return
          }
          avcC = src.slice()
        }
        const data = new Uint8Array(chunk.byteLength)
        chunk.copyTo(data)
        packets.push({ data, key: chunk.type === 'key', timestamp: chunk.timestamp })
      },
    })
    try {
      encoder.configure(config)
      for (let i = 0; i < count; i++) {
        if (stop()) return
        if (failure) throw failure
        const t = i / fps
        syncScene(stage, p, clip, t)
        const view = sampleCamera(camera, t)
        stage.draw(
          { ...p, camera: view.camera },
          width,
          height,
          false,
          target,
          view.framing,
          camera.base.framing,
        )
        const timestamp = Math.round(t * 1e6)
        const frame = new VideoFrame(target, {
          timestamp,
          duration: Math.round(((i + 1) * 1e6) / fps) - timestamp,
          alpha: 'discard',
        })
        try {
          encoder.encode(frame, { keyFrame: i % (2 * fps) === 0 })
        } finally {
          frame.close()
        }
        progress(i + 1)
        await tick()
        while (encoder.encodeQueueSize > 3 && !failure && !stop())
          await new Promise((r) => setTimeout(r, 12))
      }
      if (stop()) return
      if (failure) throw failure
      await encoder.flush()
      if (stop()) return
      if (failure) throw failure
      if (packets.length !== count) throw Error('视频编码掉帧，请降低清晰度或切换格式')
      const movie = { width, height, fps, packets }
      return format === 'mp4' ? mp4(movie, avcC ?? new Uint8Array()) : webm(movie)
    } catch (e) {
      if (stop()) return
      throw (
        failure ??
        (e instanceof DOMException ? Error('无法编码这段视频，请尝试其他格式或降低清晰度') : e)
      )
    } finally {
      if (encoder.state !== 'closed') encoder.close()
      target.width = target.height = 1
    }
  })
}
