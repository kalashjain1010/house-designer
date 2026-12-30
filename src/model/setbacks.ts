import type { Envelope, Plot, Side } from './types'

const OPPOSITE: Record<Side, Side> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
}

export const CITY_PRESETS: Record<
  string,
  Pick<Plot, 'front' | 'side' | 'rear' | 'coverage' | 'far' | 'maxHeight'>
> = {
  custom: { front: 3, side: 1.5, rear: 2, coverage: 80, far: 1.8, maxHeight: 30 },
  bengaluru: { front: 3.28, side: 2.62, rear: 2.62, coverage: 60, far: 1.75, maxHeight: 11.5 },
  mumbai: { front: 4.5, side: 3, rear: 3, coverage: 50, far: 1.5, maxHeight: 12 },
  delhi: { front: 3, side: 3, rear: 3, coverage: 60, far: 2, maxHeight: 15 },
  hyderabad: { front: 3, side: 2, rear: 2, coverage: 60, far: 1.5, maxHeight: 10 },
  pune: { front: 4.5, side: 2.25, rear: 2.25, coverage: 50, far: 1.1, maxHeight: 10 },
  chennai: { front: 3.5, side: 1.5, rear: 1.5, coverage: 65, far: 1.5, maxHeight: 12 },
}

export function defaultPlot(): Plot {
  return {
    width: 30,
    depth: 50,
    units: 'ft',
    type: 'corner',
    roads: { north: false, south: true, east: true, west: false },
    city: 'custom',
    ...CITY_PRESETS.custom,
    floors: 2,
  }
}

function roadCount(plot: Plot): number {
  return (['north', 'south', 'east', 'west'] as Side[]).filter((s) => plot.roads[s]).length
}

export function setbackOn(plot: Plot, side: Side): number {
  if (plot.roads[side]) return plot.front
  const roads = (['north', 'south', 'east', 'west'] as Side[]).filter((s) => plot.roads[s])
  if (plot.type === 'middle' && roads.length === 1 && OPPOSITE[roads[0]] === side) return plot.rear
  if (roads.some((road) => OPPOSITE[road] === side) && roadCount(plot) === 1) return plot.rear
  return plot.side
}

export function envelope(plot: Plot): Envelope {
  const west = setbackOn(plot, 'west')
  const east = setbackOn(plot, 'east')
  const north = setbackOn(plot, 'north')
  const south = setbackOn(plot, 'south')
  return {
    x: west,
    y: north,
    w: Math.max(0, plot.width - west - east),
    d: Math.max(0, plot.depth - north - south),
  }
}

export function plotArea(plot: Plot): number {
  return plot.width * plot.depth
}

export function envelopeArea(plot: Plot): number {
  const box = envelope(plot)
  return box.w * box.d
}
