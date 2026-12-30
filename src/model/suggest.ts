import { CATALOG } from './catalog.ts'
import { envelope } from './setbacks.ts'
import { newProject } from './sample.ts'
import type { Project } from './types'

export function ruleSuggestion(project: Project): { note: string; project: Project } {
  const next = newProject(project.plot)
  next.id = project.id
  next.name = project.name
  const box = envelope(project.plot)
  const floor = next.floors[0]
  const bed = CATALOG.find((item) => item.id === 'bed')!
  const sofa = CATALOG.find((item) => item.id === 'sofa')!
  floor.furniture = [
    {
      id: 'furn_bed',
      catalogId: 'bed',
      x: box.x + box.w * 0.78,
      y: box.y + box.d * 0.28,
      rot: 0,
      w: bed.w,
      d: bed.d,
      h: bed.h,
    },
    {
      id: 'furn_sofa',
      catalogId: 'sofa',
      x: box.x + box.w * 0.28,
      y: box.y + box.d * 0.72,
      rot: 0,
      w: sofa.w,
      d: sofa.d,
      h: sofa.h,
    },
  ]
  return {
    note: 'Rule layout: keep the house inside the setback box, put living south, bedroom north-east, and leave a 3 ft door path.',
    project: next,
  }
}
