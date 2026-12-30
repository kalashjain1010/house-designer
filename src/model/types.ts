export type Units = 'ft' | 'm'
export type PlotType = 'corner' | 'middle' | 'end'
export type Side = 'north' | 'south' | 'east' | 'west'
export type WallType = 'brick' | 'plaster' | 'concrete' | 'glass' | 'cladding'
export type FloorFinish = 'tile' | 'oak' | 'marble' | 'terrazzo'
export type RoofType = 'flat' | 'pitched'
export type OpeningKind = 'door' | 'window'
export type Tool = 'select' | 'wall' | 'door' | 'window' | 'stair' | 'furniture' | 'erase'
export type ViewMode = 'plan' | 'orbit' | 'walk'

export type RoadSides = Record<Side, boolean>

export type Plot = {
  width: number
  depth: number
  units: Units
  type: PlotType
  roads: RoadSides
  city: string
  front: number
  side: number
  rear: number
  coverage: number
  far: number
  maxHeight: number
  floors: number
}

export type Wall = {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  thickness: number
  type: WallType
}

export type Opening = {
  id: string
  wallId: string
  t: number
  width: number
  kind: OpeningKind
}

export type Stair = {
  id: string
  x: number
  y: number
  w: number
  d: number
  rot: number
}

export type Furniture = {
  id: string
  catalogId: string
  x: number
  y: number
  rot: number
  w: number
  d: number
  h: number
}

export type Room = {
  id: string
  name: string
  cx: number
  cy: number
  area: number
  paint: string
}

export type Floor = {
  id: string
  name: string
  elevation: number
  height: number
  walls: Wall[]
  openings: Opening[]
  stairs: Stair[]
  furniture: Furniture[]
  rooms: Room[]
  floorFinish: FloorFinish
}

export type Project = {
  id: string
  name: string
  plot: Plot
  roof: RoofType
  floors: Floor[]
  activeFloorId: string
  updatedAt: number
}

export type Envelope = {
  x: number
  y: number
  w: number
  d: number
}

export type Warning = {
  id: string
  text: string
}

export const WALL_COLORS: Record<WallType, string> = {
  brick: '#a8432a',
  plaster: '#efe7d8',
  concrete: '#9aa3a8',
  glass: '#9ec9d6',
  cladding: '#8a5a32',
}

export const FLOOR_COLORS: Record<FloorFinish, string> = {
  tile: '#d9d3c5',
  oak: '#c4a574',
  marble: '#eceae4',
  terrazzo: '#cfc6b8',
}
