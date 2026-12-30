import type { Furniture, Opening, Wall } from './types'

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay)
}

export function snap(value: number, step = 0.5): number {
  return Math.round(value / step) * step
}

export function wallLength(wall: Wall): number {
  return dist(wall.x1, wall.y1, wall.x2, wall.y2)
}

export function pointOnWall(wall: Wall, t: number): { x: number; y: number } {
  return {
    x: wall.x1 + (wall.x2 - wall.x1) * t,
    y: wall.y1 + (wall.y2 - wall.y1) * t,
  }
}

export function projectOnWall(wall: Wall, x: number, y: number): { t: number; dist: number } {
  const dx = wall.x2 - wall.x1
  const dy = wall.y2 - wall.y1
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((x - wall.x1) * dx + (y - wall.y1) * dy) / len2))
  const p = pointOnWall(wall, t)
  return { t, dist: dist(x, y, p.x, p.y) }
}

export function furnitureHitsWall(item: Furniture, wall: Wall, openings: Opening[]): boolean {
  const pad = wall.thickness / 2 + 0.05
  const corners = furnitureCorners(item)
  for (let i = 0; i < 4; i++) {
    const a = corners[i]
    const b = corners[(i + 1) % 4]
    if (segmentNearWall(a.x, a.y, b.x, b.y, wall, pad, openings)) return true
  }
  if (corners.some((c) => projectOnWall(wall, c.x, c.y).dist < pad && !inOpening(wall, c.x, c.y, openings))) return true
  // Edge-only tests miss a wall that cuts through the piece.
  for (let i = 0; i <= 8; i++) {
    const p = pointOnWall(wall, i / 8)
    if (pointInFurniture(item, p.x, p.y, pad) && !inOpening(wall, p.x, p.y, openings)) return true
  }
  return false
}

function pointInFurniture(item: Furniture, x: number, y: number, pad: number): boolean {
  const rad = (-item.rot * Math.PI) / 180
  const dx = x - item.x
  const dy = y - item.y
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad)
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad)
  return Math.abs(lx) <= item.w / 2 + pad && Math.abs(ly) <= item.d / 2 + pad
}

export function furnitureCorners(item: Furniture): { x: number; y: number }[] {
  const hw = item.w / 2
  const hd = item.d / 2
  const rad = (item.rot * Math.PI) / 180
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([x, y]) => ({ x: item.x + x * c - y * s, y: item.y + x * s + y * c }))
}

function inOpening(wall: Wall, x: number, y: number, openings: Opening[]): boolean {
  const { t } = projectOnWall(wall, x, y)
  const len = wallLength(wall) || 1
  return openings
    .filter((o) => o.wallId === wall.id && o.kind === 'door')
    .some((o) => Math.abs(t - o.t) * len < o.width / 2)
}

function segmentNearWall(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  wall: Wall,
  pad: number,
  openings: Opening[],
): boolean {
  for (let i = 0; i <= 6; i++) {
    const t = i / 6
    const x = x1 + (x2 - x1) * t
    const y = y1 + (y2 - y1) * t
    if (projectOnWall(wall, x, y).dist < pad && !inOpening(wall, x, y, openings)) return true
  }
  return false
}

export function clampFurniture(item: Furniture, walls: Wall[], openings: Opening[]): Furniture {
  const next = { ...item }
  for (let n = 0; n < 40; n++) {
    const hit = walls.find((wall) => furnitureHitsWall(next, wall, openings))
    if (!hit) break
    const dx = hit.x2 - hit.x1
    const dy = hit.y2 - hit.y1
    const len = Math.hypot(dx, dy) || 1
    let nx = -dy / len
    let ny = dx / len
    const mid = pointOnWall(hit, 0.5)
    if ((next.x - mid.x) * nx + (next.y - mid.y) * ny < 0) {
      nx = -nx
      ny = -ny
    }
    next.x += nx * 0.25
    next.y += ny * 0.25
  }
  return next
}
