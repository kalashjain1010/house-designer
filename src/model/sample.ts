import { nid } from './ids.ts'
import { envelope } from './setbacks.ts'
import type { Floor, Furniture, Opening, Plot, Project, Stair, Wall } from './types'

function wall(x1: number, y1: number, x2: number, y2: number, type: Wall['type'] = 'plaster'): Wall {
  return { id: nid('wall'), x1, y1, x2, y2, thickness: 0.6, type }
}

function door(wallId: string, t: number, width = 3): Opening {
  return { id: nid('op'), wallId, t, width, kind: 'door' }
}

function windowOn(wallId: string, t: number, width = 4.5): Opening {
  return { id: nid('op'), wallId, t, width, kind: 'window' }
}

function piece(catalogId: string, x: number, y: number, w: number, d: number, h: number, rot = 0): Furniture {
  return { id: nid('furn'), catalogId, x, y, rot, w, d, h }
}

export function starterFloor(plot: Plot, name: string, elevation: number): Floor {
  const box = envelope(plot)
  const x = box.x
  const y = box.y
  const w = Math.max(16, box.w)
  const d = Math.max(22, box.d)
  const mid = x + w * 0.5
  const beds = y + d * 0.34
  const live = y + d * 0.66
  const bathX = x + w * 0.72
  const walls = [
    wall(x, y, x + w, y, 'cladding'),
    wall(x + w, y, x + w, y + d, 'plaster'),
    wall(x + w, y + d, x, y + d, 'plaster'),
    wall(x, y + d, x, y, 'plaster'),
    wall(x, beds, x + w, beds),
    wall(mid, y, mid, beds),
    wall(x, live, x + w, live),
    wall(mid, live, mid, y + d),
    wall(bathX, beds, bathX, live),
  ]
  const openings: Opening[] = [
    door(walls[2].id, 0.72, 3.2),
    windowOn(walls[0].id, 0.25),
    windowOn(walls[0].id, 0.75),
    windowOn(walls[1].id, 0.18, 4),
    windowOn(walls[1].id, 0.82, 4),
    windowOn(walls[3].id, 0.2, 4),
    windowOn(walls[3].id, 0.82, 5),
    door(walls[4].id, 0.25),
    door(walls[4].id, 0.75),
    door(walls[6].id, 0.28),
    door(walls[6].id, 0.82, 2.6),
    door(walls[7].id, 0.45),
  ]
  const stairs: Stair[] = [{ id: nid('stair'), x: x + 1.1, y: beds + 0.6, w: 3.2, d: Math.min(8, live - beds - 1.2), rot: 0 }]
  const furniture: Furniture[] = [
    piece('bed', x + w * 0.25, y + (beds - y) * 0.62, 6.5, 5, 2),
    piece('wardrobe', x + 2.2, y + 2.4, 4, 2, 7),
    piece('bed', mid + (x + w - mid) * 0.5, y + (beds - y) * 0.62, 6.5, 5, 2),
    piece('wardrobe', x + w - 2.2, y + 2.4, 4, 2, 7),
    piece('wc', bathX + (x + w - bathX) * 0.5, beds + (live - beds) * 0.5, 1.5, 2.2, 2.4),
    piece('sofa', x + w * 0.26, y + d - 3.2, 7, 3, 2.6),
    piece('dining', x + w * 0.26, live + 4.2, 5, 3, 2.5),
    piece('counter', mid + (x + w - mid) * 0.5, y + d - 2.4, 6, 2, 3),
  ]
  return {
    id: nid('floor'),
    name,
    elevation,
    height: 10,
    walls,
    openings,
    stairs,
    furniture,
    rooms: [],
    floorFinish: elevation === 0 ? 'oak' : 'tile',
  }
}

export function newProject(plot: Plot): Project {
  const floors: Floor[] = []
  for (let i = 0; i < plot.floors; i++) {
    floors.push(starterFloor(plot, i === 0 ? 'Ground floor' : `Floor ${i}`, i * 10))
  }
  return {
    id: nid('proj'),
    name: 'Courtyard 2BHK',
    plot,
    roof: 'flat',
    floors,
    activeFloorId: floors[0].id,
    updatedAt: Date.now(),
  }
}

export function isBareStarter(project: Project): boolean {
  return project.floors.every((floor) => floor.rooms.every((room) => room.name.startsWith('Room ')))
}
