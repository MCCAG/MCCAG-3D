import type { V3 } from '../project.ts'
import type { FaceSettings } from '../styleData.ts'
export const equipment: string[],
  outfits: string[],
  materials: string[],
  expressions: string[],
  patterns: string[]
export const armorSlots: Record<'helmet' | 'chestplate' | 'leggings' | 'boots', string[]>
export const firstItem: number, lastItem: number
export type Limb = 'la' | 'ra' | 'll' | 'rl'
export type Slot = keyof typeof armorSlots
export type Rig = FaceSettings &
  Record<Limb, [number, number, number, number]> &
  Record<'head' | 'model' | 'body', V3> &
  Record<Slot, string> &
  Record<`${'la' | 'ra'}Item`, number | 'none'> &
  Record<`${'la' | 'ra'}${'Visible' | 'Grip'}`, boolean> &
  Record<`${'la' | 'ra'}Item${'X' | 'Y' | 'Z' | 'Scale'}`, number> &
  Record<`${'head' | 'body' | Limb}Scale`, number> & {
    view: number
    onlyHead: boolean
    portrait: boolean
    scale: number
    dx: number
    dy: number
    arms: string
    layer: string
    coat: boolean
    voxelLayer: boolean
    connectedJoints: boolean
    light: number
    ambient: number
    ambientColor: string
    lightColor: string
    floorColor: string
    sun: number
    elevation: number
    floor: boolean
    shadows: boolean
    quality: number
    outlineWidth: number
    outlineColor: string
    bgStyle: string
    shape: string
    pattern: string
    colors: string[]
    count: number
    vignette: number
    angle: number
    bgScale: number
  }
export function defaults(model: 'rig'): Rig
export function setView(options: Rig, index: number): Rig
export function readPose(text: string): Rig
export function writePose(options: Rig): string
export function patternTile(kind: string, phase?: number): HTMLCanvasElement
export interface Front {
  base: HTMLCanvasElement
  outer: HTMLCanvasElement | null
  flat: HTMLCanvasElement
}
export function withExpression(front: Front, params: FaceSettings): Front
export function setArmor(image: HTMLImageElement): void
export function armorLayers(
  id: string,
  options: Record<Slot, string>,
): ({ faces: Record<string, HTMLCanvasElement>; inflate: number } | undefined)[]
export function setItems(image: HTMLImageElement): void
export function itemTile(id: number): HTMLCanvasElement | null
export function headwear(
  name: string,
): { texture: HTMLCanvasElement; size: V3; offset: V3; angles: V3 }[]
export function heldItem(
  id: number,
  side: number,
  alternate: boolean,
  width: number,
): null | { image: HTMLCanvasElement; origin: V3; position: (point: V3) => V3 }
export function faceBox(o: FaceSettings): { x: number; y: number; w: number; h: number }
export function shiftFace(o: FaceSettings, x: number, y: number): void
