import { isolatedLamp } from './lighting.ts'
import * as T from 'three'
import { Model, rad, imageOf } from './mesh.ts'
import type { CameraState, Framing, Project, World } from './project.ts'
import { finishFrame, hasFinish } from './frameArt.ts'
import { backdrop } from './backdrop.ts'

export const fitSpan = (size: T.Vector3) => Math.max(1, size.x, size.y, size.z, 0.84 * size.length())
function poolShadow() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 127)
  gradient.addColorStop(0, 'rgba(48,80,143,0.42)')
  gradient.addColorStop(0.5, 'rgba(64,115,170,0.16)')
  gradient.addColorStop(1, 'rgba(100,142,201,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 256)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.renderOrder = -1
  return mesh
}
function makeGrid() {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { size: { value: 32 }, anchor: { value: new T.Vector2() } },
    vertexShader: `varying vec3 vW; void main(){vec4 wp=modelMatrix*vec4(position,1.);vW=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: `varying vec3 vW;uniform float size;uniform vec2 anchor;
 void main(){vec2 st=(vW.xz-anchor)/size;vec2 q=st*7.;
 vec2 line=abs(fract(q-.5)-.5)/max(fwidth(q),vec2(0.0001));
 float a=(1.-min(min(line.x,line.y),1.))*(1.-smoothstep(.22,1.85,length(st)));
 gl_FragColor=vec4(.30,.54,.84,a*.36);
 #include <colorspace_fragment>
 }`,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(), mat)
  mesh.rotation.x = -Math.PI / 2
  mesh.renderOrder = -2
  return mesh
}
export function lensPoint(x: number, y: number, k: number) {
  const r = x * x + y * y
  const f = k > 0 ? (1 + k * 0.34 * r) / (1 + k * 0.31) : 1 + k * 0.096 * (r - 0.85)
  return { x: x * f, y: y * f }
}
export class Stage {
  canvas: HTMLCanvasElement
  renderer: T.WebGLRenderer
  model = new Model()
  scene = new T.Scene()
  isolatedLights = new T.Group()
  lights = new T.HemisphereLight(0xfffaff, 0xd7e4ff, 2)
  sun = new T.DirectionalLight(0xfff6ea, 2)
  edge = new T.DirectionalLight(0xfff4fb, 1.2)
  perspective = new T.PerspectiveCamera()
  ortho = new T.OrthographicCamera()
  cam: T.PerspectiveCamera | T.OrthographicCamera = this.perspective
  grid = makeGrid()
  shadow = poolShadow()
  center = new T.Vector3(0, 16, 0)
  span = 34
  baseY = 0
  lastBG = ''
  bg?: HTMLCanvasElement
  image?: HTMLImageElement
  scratch = document.createElement('canvas')
  back = document.createElement('canvas')
  backShown?: HTMLCanvasElement
  buffer = new T.WebGLRenderTarget(2, 2, { samples: 4 })
  quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { source: { value: this.buffer.texture }, power: { value: 0 }, overscan: { value: 1 } },
      vertexShader: `varying vec2 tc;void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `uniform sampler2D source;uniform float power;uniform float overscan;varying vec2 tc;
  void main(){vec2 p=tc*2.-1.;float r=dot(p,p);float k=power;
   float f=k>0.?(1.+k*.34*r)/(1.+k*.31):1.+k*.096*(r-.85);
   vec2 coord=p*f*.5/overscan+.5;
   if(any(greaterThan(abs(coord-.5),vec2(.5)))){gl_FragColor=vec4(0.);return;}
   vec4 tex=texture2D(source,coord);
   gl_FragColor=vec4(tex.rgb/max(tex.a,.0001),tex.a);
   #include <colorspace_fragment>
   gl_FragColor.rgb*=tex.a;
  }`,
      depthTest: false,
      depthWrite: false,
    }),
  )
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.back.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
    canvas.before(this.back)
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.buffer.texture.colorSpace = T.SRGBColorSpace
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.bias = -0.0003
    this.sun.shadow.normalBias = 0.035
    this.sun.shadow.radius = 1.7
    this.edge.position.set(12, 14, -22)
    this.scene.add(
      this.model.root,
      this.isolatedLights,
      this.lights,
      this.sun,
      this.sun.target,
      this.edge,
      this.grid,
      this.shadow,
    )
  }
  async load(p: Project, refit = false) {
    const done = await this.model.load(p)
    if (!done) return
    if (p.world.background && this.image?.src !== p.world.background)
      this.image = await imageOf(p.world.background)
    if (!refit && p.framing) {
      this.center.set(...p.framing.center)
      this.span = p.framing.span
      this.baseY = p.framing.floor
    } else this.fit()
    this.remember(p)
  }
  remember(p: Project) {
    p.framing = this.framing()
  }
  framing(): Framing {
    return { center: this.center.toArray(), span: this.span, floor: this.baseY }
  }
  useFraming(frame: Framing) {
    this.center.set(...frame.center)
    this.span = frame.span
    this.baseY = frame.floor
  }
  bounds() {
    const bounds = new T.Box3()
    this.model.root.updateMatrixWorld(true)
    this.model.root.traverseVisible((obj) => {
      if (obj instanceof T.Mesh) bounds.expandByObject(obj, true)
    })
    if (bounds.isEmpty()) bounds.setFromCenterAndSize(new T.Vector3(0, 16, 0), new T.Vector3(16, 32, 16))
    return bounds
  }
  fit() {
    const bounds = this.bounds(),
      size = bounds.getSize(new T.Vector3())
    bounds.getCenter(this.center)
    this.span = fitSpan(size)
    this.baseY = bounds.min.y
  }
  currentLens = 0
  lens(c: CameraState, width: number, height: number, framing?: Framing) {
    const aspect = width / height
    this.currentLens = c.lens
    const span = framing?.span ?? this.span
    const center = framing ? new T.Vector3(...framing.center) : this.center
    const padding =
      (c.kind === 'perspective' ? Math.max(0, c.fov - 42) * 0.0034 : 0) + Math.max(0, c.lens) * 0.0011
    const visible = (span * 1.34 * (1 + padding) * 100) / c.zoom / Math.min(1, aspect)
    const dist = c.kind === 'perspective' ? (visible * 0.5) / Math.tan((c.fov * rad) / 2) : span * 15
    this.cam = c.kind === 'perspective' ? this.perspective : this.ortho
    this.perspective.aspect = aspect
    this.perspective.fov = c.fov
    Object.assign(this.ortho, {
      left: (-visible * aspect) / 2,
      right: (visible * aspect) / 2,
      top: visible / 2,
      bottom: -visible / 2,
    })
    const cam = this.cam
    cam.near = Math.max(0.002, span / 2000)
    cam.far = dist + span * 80
    cam.updateProjectionMatrix()
    cam.position.setFromSphericalCoords(dist, Math.PI * 0.5 - c.pitch * rad, c.yaw * rad).add(center)
    cam.lookAt(center)
    cam.rotateZ(c.roll * rad)
    cam.translateX((-c.x * span) / 100)
    cam.translateY((c.y * span) / 100)
    cam.updateMatrixWorld()
  }
  illuminate(w: World, helpers = true, anchor?: Framing, source?: Project) {
    // Lights and shadows stay fixed over a take, even if its camera moves.
    const size = anchor?.span ?? this.span
    const center = anchor ? new T.Vector3(...anchor.center) : this.center
    const { x, z } = center
    const floor = anchor?.floor ?? this.baseY
    this.grid.visible = helpers && w.grid
    this.grid.scale.setScalar(size * 5)
    this.grid.position.set(x, floor - 0.08, z)
    this.grid.material.uniforms.size.value = size
    this.grid.material.uniforms.anchor.value.set(x, z)
    const lit = w.lighting !== false
    this.shadow.visible = lit && w.shadow && w.ground !== false
    this.sun.visible = this.edge.visible = lit
    for (const [mat, power] of this.model.emissive) mat.emissiveIntensity = lit ? power : 0
    this.isolatedLights.clear()
    const original =
      lit && source && this.model.lamps.size ? new Map(source.parts.map((n) => [n.id, n])) : undefined
    for (const [id, light] of this.model.lamps) {
      light.visible = lit
      if (!original) continue
      let n = original.get(id),
        visible = !!n
      while (n && visible) {
        visible = !n.hidden
        n = n.parent ? original.get(n.parent) : undefined
      }
      light.visible = false
      if (visible) {
        const copy = isolatedLamp(light)
        copy.visible = true
        light.getWorldPosition(copy.position)
        this.isolatedLights.add(copy)
      }
    }
    if (!lit) {
      // A uniform white hemisphere cancels Lambert's 1/pi factor, showing the
      // original texels without directional shading, tint, glow or shadows.
      this.lights.color.set(0xffffff)
      this.lights.groundColor.set(0xffffff)
      this.lights.intensity = Math.PI
      this.sun.castShadow = false
      return
    }
    this.lights.color.set(w.ambientColor ?? '#fffaff')
    this.lights.groundColor.set(w.groundColor ?? '#d7e4ff')
    this.shadow.material.color.set(w.groundColor ?? '#ffffff')
    this.shadow.position.set(x, floor - 0.04, z)
    this.shadow.scale.set(size * 0.83, size * 0.56, 1)
    this.lights.intensity = w.ambient * 0.021
    this.sun.intensity = w.intensity * 0.0175
    this.sun.color.set(w.lightColor)
    this.edge.intensity = w.intensity * 0.0085
    this.sun.target.position.copy(center)
    this.sun.position
      .setFromSphericalCoords(size * 2, Math.PI * 0.5 - rad * w.altitude, w.azimuth * rad)
      .add(center)
    const sc = this.sun.shadow.camera
    Object.assign(sc, {
      left: -size * 0.85,
      right: size * 0.85,
      top: size * 0.85,
      bottom: -size * 0.85,
      near: 0.02,
      far: size * 4,
    })
    sc.updateProjectionMatrix()
    this.sun.castShadow = w.shadow
  }
  draw(
    p: Project,
    w: number,
    h: number,
    helpers = true,
    dest = this.canvas,
    framing?: Framing,
    anchor?: Framing,
    lightSource?: Project,
  ) {
    const width = Math.max(1, Math.round(w)),
      height = Math.max(1, Math.round(h))
    const offscreen = dest !== this.canvas
    if (offscreen && (dest.width !== width || dest.height !== height)) {
      dest.width = width
      dest.height = height
    }
    const sky = p.world
    const key = [
      width,
      height,
      sky.top,
      sky.bottom,
      sky.clouds,
      sky.sky,
      sky.angle,
      sky.bgScale,
      sky.bgX,
      sky.bgY,
      sky.scenery,
      sky.rays,
    ].join(':')
    if (key !== this.lastBG || !this.bg || (sky.sky === 'image' && this.image !== this.lastPhoto)) {
      this.bg = backdrop(width, height, sky, this.image)
      this.lastBG = key
      this.lastPhoto = this.image
    }
    this.lens(p.camera, width, height, framing)
    this.model.expression(p.face)
    this.illuminate(sky, helpers && !hasFinish(p.photo), anchor, lightSource)
    const r = this.renderer
    if (r.domElement.width !== width || r.domElement.height !== height) r.setSize(width, height, false)
    if (p.camera.lens !== 0) {
      // Distortion samples beyond the original frame at the corners. Render that margin
      // with the same camera center instead of clipping sleeves or stretching edge pixels.
      const power = p.camera.lens / 100
      const margin = Math.max(1, lensPoint(1, 1, power).x) + 0.002
      const resolution = Math.min(
        margin,
        r.capabilities.maxTextureSize / Math.max(width, height),
        4096 / Math.max(width, height),
      )
      const bw = Math.ceil(width * resolution),
        bh = Math.ceil(height * resolution)
      const samples = bw * bh > 4100000 ? 0 : 4
      if (samples !== this.buffer.samples) {
        this.buffer.dispose()
        this.buffer.samples = samples
      }
      this.buffer.setSize(bw, bh)
      this.cam.projectionMatrix.elements[0] /= margin
      this.cam.projectionMatrix.elements[5] /= margin
      this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert()
      try {
        r.setRenderTarget(this.buffer)
        r.render(this.scene, this.cam)
      } finally {
        r.setRenderTarget(null)
        this.cam.updateProjectionMatrix()
      }
      this.quad.material.uniforms.power.value = power
      this.quad.material.uniforms.overscan.value = margin
      r.render(this.quad, this.quadCam)
    } else r.render(this.scene, this.cam)
    const finish = p.photo
    if (!offscreen) this.canvas.style.opacity = hasFinish(finish) ? '0' : ''
    if (hasFinish(finish)) {
      const surface = offscreen ? dest : this.back
      if (surface.width !== width || surface.height !== height) {
        surface.width = width
        surface.height = height
      }
      finishFrame(surface, this.bg, r.domElement, finish, this.scratch)
      if (!offscreen) this.backShown = undefined
    } else if (offscreen) {
      const ctx = dest.getContext('2d')!
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(this.bg, 0, 0)
      ctx.drawImage(r.domElement, 0, 0)
    } else if (this.backShown !== this.bg) {
      this.backShown = this.bg
      this.back.width = width
      this.back.height = height
      this.back.getContext('2d')!.drawImage(this.bg, 0, 0)
    }
  }
  private lastPhoto?: HTMLImageElement
}
