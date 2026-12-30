import type {Side} from './project.ts'
export type Mode='model'|'paint'|'animate'|'photo'
export type Tool='select'|'move'|'rotate'|'scale'|'pivot'|'orbit'|'pan'|'zoom'|'pen'|'rubber'|'fill'|'pick'
export const session={
 mode:'photo' as Mode,tool:'orbit' as Tool,tab:'camera',selected:'player',texture:'skin',
 face:'south' as Side,collapsed:new Set(['head','body','ra','la','rl','ll']),
 ink:'#5596f8',radius:1,mirror:false,uvGrid:true,uvZoom:1,
 guides:false,activeClip:0,time:0,playing:false,loop:true,autoKey:true,
 snap:true,theme:'day',page:0,objectSpace:'local' as 'local'|'world'
}
export type Session=typeof session
