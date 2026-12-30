import { DirectionalLight, PointLight, RectAreaLight, SpotLight } from 'three'
import type { MeshLambertMaterial } from 'three'
import type { Lamp } from './project.ts'

export type LocalLight = PointLight | RectAreaLight | SpotLight | DirectionalLight
export function updateLamp(light: LocalLight, l: Lamp) {
  light.color.set(l.color)
  if (light instanceof RectAreaLight) {
    light.width = l.width ?? 16
    light.height = l.height ?? 12
    light.intensity = l.power / 100
  } else if (light instanceof DirectionalLight) light.intensity = l.power / 100
  else {
    light.distance = l.distance
    light.intensity = l.power
    if (light instanceof SpotLight) {
      light.angle = ((l.angle ?? 30) * Math.PI) / 180
      light.penumbra = (l.softness ?? 35) / 100
    }
  }
}
export function makeLamp(l: Lamp): LocalLight {
  const light =
    l.kind === 'area'
      ? new RectAreaLight()
      : l.kind === 'sun'
        ? new DirectionalLight()
        : l.kind === 'spot'
          ? new SpotLight()
          : new PointLight()
  light.name = '局部灯'
  light.position.set(0, 0, 0)
  updateLamp(light, l)
  if (light instanceof DirectionalLight || light instanceof SpotLight) {
    light.target.position.set(0, 0, -1)
    light.add(light.target)
  }
  return light
}
export function isolatedLamp(light: LocalLight) {
  const copy = light.clone()
  copy.visible = true
  light.getWorldPosition(copy.position)
  light.getWorldQuaternion(copy.quaternion)
  if (copy instanceof DirectionalLight || copy instanceof SpotLight) {
    copy.clear()
    copy.add(copy.target)
  }
  return copy
}

// Diffuse-only rectangular emitter. Project the visible polygon onto the
// unit hemisphere and integrate its oriented boundary. Horizon clipping
// keeps the contribution continuous when a corner crosses the surface.
// No specular lookup textures are needed for the editor's Lambert materials.
const rectangleShader = `
#if NUM_RECT_AREA_LIGHTS > 0
vec3 mcEdge(vec3 a,vec3 b){
 vec3 e=cross(a,b);
 float len=length(e);
 return len<1.e-7 ? vec3(0.) : e * (atan(len,dot(a,b))/len);
}
void mcArea(const in RectAreaLight lamp, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 clearCoat, const in LambertMaterial mat, inout ReflectedLight reflected){
 vec3 d=lamp.position-p;
 vec3 w=lamp.halfWidth, h=lamp.halfHeight;
 if(dot(cross(w,h),d)<=0.)return;
 vec3 q[4];
 q[0]=d-w-h;q[1]=d+w-h;q[2]=d+w+h;q[3]=d-w+h;
 vec3 sum=vec3(0.),enter=vec3(0.),leave=vec3(0.);
 for(int j=0;j<4;j++){
   vec3 a=q[j],b=q[(j+1)%4];
   float da=dot(a,n),db=dot(b,n);
   if(da<=0. && db<=0.)continue;
   if(da<=0.){ a=mix(a,b,da/(da-db));enter=a; }
   if(db<=0.){ b=mix(a,b,da/(da-db));leave=b; }
   sum+=mcEdge(a,b);
 }
 sum+=mcEdge(leave,enter);
 float irradiance=0.5*max(0.,dot(n,sum));
 reflected.directDiffuse+=lamp.color*irradiance*BRDF_Lambert(mat.diffuseColor);
}
#define RE_Direct_RectArea mcArea
#endif
`
export function lightSurface(mat: MeshLambertMaterial) {
  mat.onBeforeCompile = (shader) => {
    const marker = '#include <lights_lambert_pars_fragment>'
    shader.fragmentShader = shader.fragmentShader.replace(marker, marker + '\n' + rectangleShader)
  }
  return mat
}
