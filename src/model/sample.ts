import { nid } from './ids.ts'
import { envelope } from './setbacks.ts'
import type { Floor, Plot, Project, Wall } from './types'

function wall(x1: number, y1: number, x2: number, y2: number): Wall {
  return { id: nid('wall'), x1, y1, x2, y2, thickness: 0.5, type: 'plaster' }
}

export function starterFloor(plot: Plot, name: string, elevation: number): Floor {
  const box = envelope(plot)
  const x = box.x
  const y = box.y
  const w = box.w
  const d = box.d
  const mx = x + w * 0.55
  const my = y + d * 0.48
  const walls = [
    wall(x, y, x + w, y),
    wall(x + w, y, x + w, y + d),
    wall(x + w, y + d, x, y + d),
    wall(x, y + d, x, y),
    wall(mx, y, mx, y + d),
    wall(x, my, mx, my),
  ]
  const south = walls[2]
  const inner = walls[4]
  return {
    id: nid('floor'),
    name,
    elevation,
    height: 10,
    walls,
    openings: [
      { id: nid('op'), wallId: south.id, t: 0.25, width: 3, kind: 'door' },
      { id: nid('op'), wallId: inner.id, t: 0.3, width: 3, kind: 'door' },
      { id: nid('op'), wallId: walls[0].id, t: 0.3, width: 4, kind: 'window' },
      { id: nid('op'), wallId: walls[1].id, t: 0.55, width: 4, kind: 'window' },
    ],
    stairs: [{ id: nid('stair'), x: x + 1, y: y + d - 8, w: 3.25, d: 8, rot: 0 }],
    furniture: [],
    rooms: [],
    floorFinish: 'tile',
  }
}

export function newProject(plot: Plot): Project {
  const floors: Floor[] = []
  for (let i = 0; i < plot.floors; i++) {
    floors.push(starterFloor(plot, i === 0 ? 'Ground floor' : `Floor ${i}`, i * 10))
  }
  return {
    id: nid('proj'),
    name: 'My house',
    plot,
    roof: 'flat',
    floors,
    activeFloorId: floors[0].id,
    updatedAt: Date.now(),
  }
}
