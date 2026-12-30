import * as T from 'three'
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js'
import {faces,round,vec,clamp} from './project.ts'
import type {Part,Project,Side,Transform} from './project.ts'
import {lensPoint} from './stage.ts'
import type {Stage} from './stage.ts'
import {rad} from './mesh.ts'
import {find,locked} from './actions.ts'
import {session as s} from './session.ts'

export interface Hit{n:Part;face:Side;texture?:string;u:number;v:number}
export function hitTest(stage:Stage,p:Project,e:{clientX:number;clientY:number},transparent=false):Hit|undefined{
 const r=stage.canvas.getBoundingClientRect()
 const pt=lensPoint((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2,s.mode==='photo'?p.camera.lens/100:0)
 const ray=new T.Raycaster()
 ray.setFromCamera(new T.Vector2(pt.x,pt.y),stage.cam)
 const intersects=ray.intersectObjects([...stage.model.cubes.values()],false)
 for(const hit of intersects){
  const n=find(p,hit.object.userData.id)
  if(!n||!hit.uv||hit.faceIndex==null)continue
  let visible=true
  for(let o:T.Object3D|null=hit.object;o;o=o.parent)if(!o.visible)visible=false
  if(!visible)continue
  const face=faces[Math.floor(hit.faceIndex/2)]
  const f=n.faces[face]
  if(f?.off)continue
  const tile=stage.model.tiles.get(f?.texture||'')
  const u=clamp(hit.uv.x,0,.9999999),v=clamp(1-hit.uv.y,0,.9999999)
  if(tile&&!transparent){
   const x=Math.floor(tile.canvas.width*u),y=Math.floor(tile.canvas.height*v)
   if(tile.ctx.getImageData(x,y,1,1).data[3]<66)continue
  }
  return {n,face,texture:f?.texture,u,v}
 }
}
export class Gizmo{
 stage:Stage
 controls:TransformControls
 group=new T.Group()
 outlines=new T.Group()
 lines=new T.LineBasicMaterial({color:0x1685ff,depthTest:false,transparent:true,opacity:.76})
 edge=new T.EdgesGeometry(new T.BoxGeometry())
 constructor(stage:Stage,start:()=>void,moving:(t:Transform)=>void,end:()=>void,redraw:()=>void){
  this.stage=stage
  const ctl=this.controls=new TransformControls(stage.cam,stage.canvas)
  ctl.setSize(.78);ctl.enabled=false
  this.group.add(ctl.getHelper(),this.outlines)
  stage.scene.add(this.group)
  ctl.addEventListener('mouseDown',start)
  ctl.addEventListener('mouseUp',end)
  ctl.addEventListener('change',redraw)
  ctl.addEventListener('objectChange',()=>{
   const obj=ctl.object
   if(!obj)return
   moving({
    pos:vec(i=>round(obj.position.getComponent(i))),
    rot:vec(i=>round([obj.rotation.x,obj.rotation.y,obj.rotation.z][i]/rad)),
    scale:vec(i=>Math.max(.01,round(obj.scale.getComponent(i))))
   })
  })
 }
 configure(p:Project){
  const stage=this.stage,ctl=this.controls
  const selected=find(p,s.selected)
  const obj=stage.model.nodes.get(s.selected)
  this.outlines.clear()
  const edit=s.mode==='model'||s.mode==='animate'&&!s.playing
  let visible=!!obj
  for(let a:T.Object3D|null|undefined=obj;a;a=a.parent)if(!a.visible)visible=false
  this.group.visible=edit&&visible
  if(edit&&visible&&obj&&selected){
   obj.traverseVisible(child=>{
    if(!(child instanceof T.Mesh))return
    const line=new T.LineSegments(this.edge,this.lines)
    line.userData.mesh=child;line.matrixAutoUpdate=false;line.renderOrder=5000
    this.outlines.add(line)
   })
   if(!locked(p,selected)&&s.tool!=='select'){
    ctl.enabled=true
    ctl.setMode(s.tool==='rotate'?'rotate':s.tool==='scale'?'scale':'translate')
    ctl.setRotationSnap(s.snap?rad*5:null);ctl.setTranslationSnap(s.snap?.5:null);ctl.setScaleSnap(s.snap?.05:null)
    ctl.setSpace(s.objectSpace);ctl.camera=stage.cam;ctl.attach(obj)
    this.sync()
    return
   }
  }
  ctl.enabled=false;ctl.detach()
 }
 sync(){
  if(!this.group.visible)return
  this.controls.camera=this.stage.cam
  this.stage.model.root.updateMatrixWorld(true)
  for(const line of this.outlines.children){
   const mesh=line.userData.mesh as T.Mesh<T.BoxGeometry>
   const {width,height,depth}=mesh.geometry.parameters
   line.matrix.copy(mesh.matrixWorld).scale(new T.Vector3(width+.01,height+.01,depth+.01));line.matrixWorldNeedsUpdate=true
  }
 }
}
