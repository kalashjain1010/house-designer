import { envelope, envelopeArea, plotArea } from './setbacks'
import type { Floor, Plot, Project, Wall, Warning } from './types'

function wallOutside(wall: Wall, plot: Plot): boolean {
  const box = envelope(plot)
  const pts = [
    [wall.x1, wall.y1],
    [wall.x2, wall.y2],
  ]
  return pts.some(([x, y]) => x < box.x - 0.05 || y < box.y - 0.05 || x > box.x + box.w + 0.05 || y > box.y + box.d + 0.05)
}

function footprint(floor: Floor): number {
  if (!floor.walls.length) return 0
  const xs = floor.walls.flatMap((w) => [w.x1, w.x2])
  const ys = floor.walls.flatMap((w) => [w.y1, w.y2])
  return Math.max(0, Math.max(...xs) - Math.min(...xs)) * Math.max(0, Math.max(...ys) - Math.min(...ys))
}

export function checkProject(project: Project): Warning[] {
  const warnings: Warning[] = []
  const { plot } = project
  const ground = project.floors[0]
  const cover = ground ? (footprint(ground) / plotArea(plot)) * 100 : 0
  if (cover > plot.coverage + 0.5) {
    warnings.push({
      id: 'coverage',
      text: `Ground coverage is ${cover.toFixed(0)}%, over the ${plot.coverage}% limit.`,
    })
  }
  const built = project.floors.reduce((sum, floor) => sum + footprint(floor), 0)
  const far = built / plotArea(plot)
  if (far > plot.far + 0.02) {
    warnings.push({
      id: 'far',
      text: `FAR is ${far.toFixed(2)}, over the ${plot.far} limit.`,
    })
  }
  const height = project.floors.reduce((sum, floor) => sum + floor.height, 0)
  if (height > plot.maxHeight + 0.1) {
    warnings.push({
      id: 'height',
      text: `Building height is ${height.toFixed(1)} ft, over the ${plot.maxHeight} ft limit.`,
    })
  }
  if (envelopeArea(plot) < 80) {
    warnings.push({ id: 'tiny', text: 'Buildable area is under 80 sq ft after setbacks.' })
  }
  for (const floor of project.floors) {
    if (floor.walls.some((wall) => wallOutside(wall, plot))) {
      warnings.push({ id: `setback-${floor.id}`, text: `${floor.name}: a wall sits in the setback.` })
    }
    if (floor.walls.length && !floor.openings.some((o) => o.kind === 'door')) {
      warnings.push({ id: `door-${floor.id}`, text: `${floor.name}: add at least one door.` })
    }
    for (const room of floor.rooms) {
      if (room.area < 40) {
        warnings.push({
          id: `room-${room.id}`,
          text: `${floor.name}: ${room.name} is ${room.area.toFixed(0)} sq ft, under 40.`,
        })
      }
    }
  }
  return warnings
}
