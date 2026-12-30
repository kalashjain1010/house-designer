import { nid } from './ids'
import type { Floor, Plot, Room, Wall } from './types'

const STEP = 0.5

export function detectRooms(floor: Floor, plot: Plot): Room[] {
  const cols = Math.ceil(plot.width / STEP)
  const rows = Math.ceil(plot.depth / STEP)
  const blocked = new Uint8Array(cols * rows)
  for (const wall of floor.walls) paintWall(blocked, cols, rows, wall)
  const seen = new Uint8Array(cols * rows)
  const rooms: Room[] = []

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      if (blocked[i] || seen[i]) continue
      const cells: number[] = []
      const stack = [i]
      seen[i] = 1
      let edge = false
      while (stack.length) {
        const cur = stack.pop()!
        cells.push(cur)
        const cx = cur % cols
        const cy = Math.floor(cur / cols)
        if (cx === 0 || cy === 0 || cx === cols - 1 || cy === rows - 1) edge = true
        for (const [nx, ny] of [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ]) {
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
          const ni = ny * cols + nx
          if (blocked[ni] || seen[ni]) continue
          seen[ni] = 1
          stack.push(ni)
        }
      }
      if (edge || cells.length < 8) continue
      let sx = 0
      let sy = 0
      for (const cell of cells) {
        sx += (cell % cols) * STEP + STEP / 2
        sy += Math.floor(cell / cols) * STEP + STEP / 2
      }
      const cx = sx / cells.length
      const cy = sy / cells.length
      const prev = floor.rooms.find((room) => Math.hypot(room.cx - cx, room.cy - cy) < 4)
      rooms.push({
        id: prev?.id ?? nid('room'),
        name: prev?.name ?? `Room ${rooms.length + 1}`,
        cx,
        cy,
        area: cells.length * STEP * STEP,
        paint: prev?.paint ?? '#f4efe6',
      })
    }
  }
  return rooms
}

const ROOM_NAMES: Record<string, string> = {
  sofa: 'Living',
  counter: 'Kitchen',
  wc: 'Bath',
  bed: 'Bedroom',
  dining: 'Dining',
}

export function nameRooms(floor: Floor): Room[] {
  const used = new Map<string, number>()
  return floor.rooms.map((room) => {
    if (!room.name.startsWith('Room ')) return room
    const rank = ['sofa', 'counter', 'wc', 'bed', 'dining']
    let best: { name: string; rank: number; dist: number } | null = null
    for (const item of floor.furniture) {
      const label = ROOM_NAMES[item.catalogId]
      if (!label) continue
      const dist = Math.hypot(item.x - room.cx, item.y - room.cy)
      const itemRank = rank.indexOf(item.catalogId)
      if (dist < 10 && (!best || itemRank < best.rank || (itemRank === best.rank && dist < best.dist))) {
        best = { name: label, rank: itemRank, dist }
      }
    }
    if (!best) return { ...room, name: room.area > 70 ? 'Hall' : room.name }
    const n = (used.get(best.name) ?? 0) + 1
    used.set(best.name, n)
    return { ...room, name: n > 1 || best.name === 'Bedroom' ? `${best.name} ${n}` : best.name }
  })
}

function paintWall(blocked: Uint8Array, cols: number, rows: number, wall: Wall) {
  const len = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1)
  const steps = Math.max(1, Math.ceil(len / (STEP / 2)))
  const rad = Math.max(1, Math.ceil(wall.thickness / STEP))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = wall.x1 + (wall.x2 - wall.x1) * t
    const y = wall.y1 + (wall.y2 - wall.y1) * t
    const gx = Math.floor(x / STEP)
    const gy = Math.floor(y / STEP)
    for (let oy = -rad; oy <= rad; oy++) {
      for (let ox = -rad; ox <= rad; ox++) {
        const nx = gx + ox
        const ny = gy + oy
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
        blocked[ny * cols + nx] = 1
      }
    }
  }
}
