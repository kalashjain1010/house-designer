import { describe, expect, it } from 'vitest'
import { clampFurniture, furnitureHitsWall } from './geometry'
import { checkProject } from './rules'
import { newProject } from './sample'
import { defaultPlot, envelope } from './setbacks'

describe('setbacks', () => {
  it('makes a corner plot envelope smaller than the same middle plot', () => {
    const corner = defaultPlot()
    const middle = {
      ...defaultPlot(),
      type: 'middle' as const,
      roads: { north: false, south: true, east: false, west: false },
    }
    const a = envelope(corner)
    const b = envelope(middle)
    expect(a.w * a.d).toBeLessThan(b.w * b.d)
  })
})

describe('furniture collision', () => {
  it('keeps furniture from sitting inside a wall', () => {
    const project = newProject(defaultPlot())
    const floor = project.floors[0]
    const wall = floor.walls[0]
    const stuck = {
      id: 'f',
      catalogId: 'bed',
      x: (wall.x1 + wall.x2) / 2,
      y: (wall.y1 + wall.y2) / 2,
      rot: 0,
      w: 6.5,
      d: 5,
      h: 2,
    }
    expect(furnitureHitsWall(stuck, wall, floor.openings)).toBe(true)
    const moved = clampFurniture(stuck, floor.walls, floor.openings)
    expect(furnitureHitsWall(moved, wall, floor.openings)).toBe(false)
  })

  it('pushes furniture whose body straddles a wall', () => {
    const wall = { id: 'w', x1: 1.5, y1: 1.5, x2: 27, y2: 1.5, thickness: 0.5, type: 'plaster' as const }
    const stuck = { id: 'f', catalogId: 'bed', x: 14, y: 1.5, rot: 0, w: 6.5, d: 5, h: 2 }
    expect(furnitureHitsWall(stuck, wall, [])).toBe(true)
    const moved = clampFurniture(stuck, [wall], [])
    expect(furnitureHitsWall(moved, wall, [])).toBe(false)
    expect(Math.abs(moved.y - wall.y1)).toBeGreaterThan(2.5)
  })
})

describe('rules', () => {
  it('warns when a wall sits in the setback', () => {
    const project = newProject(defaultPlot())
    project.floors[0].walls[0].x1 = 0
    project.floors[0].walls[0].y1 = 0
    expect(checkProject(project).some((w) => w.text.includes('setback'))).toBe(true)
  })
})
