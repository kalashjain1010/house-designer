import { create } from 'zustand'
import { CATALOG } from './model/catalog'
import { clampFurniture, snap } from './model/geometry'
import { nid } from './model/ids'
import { detectRooms, nameRooms } from './model/rooms'
import { isBareStarter, newProject } from './model/sample'
import { defaultPlot } from './model/setbacks'
import type { Floor, Furniture, Opening, Plot, Project, Stair, Tool, ViewMode, Wall } from './model/types'
import { saveProject } from './storage'

type State = {
  project: Project | null
  tool: Tool
  view: ViewMode
  night: boolean
  catalogId: string
  selectedId: string | null
  past: Project[]
  future: Project[]
  start: (plot: Plot) => void
  load: (project: Project) => void
  close: () => void
  setTool: (tool: Tool) => void
  setView: (view: ViewMode) => void
  setNight: (night: boolean) => void
  setCatalogId: (id: string) => void
  setSelectedId: (id: string | null) => void
  setActiveFloor: (id: string) => void
  renameRoom: (id: string, name: string) => void
  paintRoom: (id: string, paint: string) => void
  setFinish: (finish: Floor['floorFinish']) => void
  setWallType: (id: string, type: Wall['type']) => void
  setRoof: (roof: Project['roof']) => void
  addWall: (wall: Omit<Wall, 'id'>) => void
  moveWall: (id: string, dx: number, dy: number) => void
  addOpening: (opening: Omit<Opening, 'id'>) => void
  addStair: (stair: Omit<Stair, 'id'>) => void
  addFurniture: (item: Omit<Furniture, 'id'>) => void
  moveFurniture: (id: string, x: number, y: number) => void
  rotateFurniture: (id: string) => void
  erase: (id: string) => void
  applyProject: (project: Project) => void
  undo: () => void
  redo: () => void
}

function clone<T>(value: T): T {
  return structuredClone(value)
}

function withRooms(project: Project): Project {
  return {
    ...project,
    updatedAt: Date.now(),
    floors: project.floors.map((floor) => {
      const rooms = detectRooms(floor, project.plot)
      return { ...floor, rooms: nameRooms({ ...floor, rooms }) }
    }),
  }
}

function commit(get: () => State, set: (partial: Partial<State>) => void, next: Project) {
  const current = get().project
  const cooked = withRooms(next)
  set({
    project: cooked,
    past: current ? [...get().past.slice(-40), clone(current)] : get().past,
    future: [],
  })
  void saveProject(cooked)
}

function activeFloor(project: Project): Floor {
  return project.floors.find((floor) => floor.id === project.activeFloorId) ?? project.floors[0]
}

function patchFloor(project: Project, patch: (floor: Floor) => Floor): Project {
  return {
    ...project,
    floors: project.floors.map((floor) => (floor.id === project.activeFloorId ? patch(floor) : floor)),
  }
}

export const useStore = create<State>((set, get) => ({
  project: null,
  tool: 'wall',
  view: 'plan',
  night: false,
  catalogId: CATALOG[0].id,
  selectedId: null,
  past: [],
  future: [],
  start: (plot) => {
    const project = withRooms(newProject(plot))
    set({ project, past: [], future: [], view: 'orbit', tool: 'select' })
    void saveProject(project)
  },
  load: (project) => {
    const next = isBareStarter(project) ? { ...newProject(project.plot), id: project.id } : project
    set({ project: withRooms(next), past: [], future: [], view: 'orbit', tool: 'select' })
  },
  close: () => set({ project: null, past: [], future: [], selectedId: null }),
  setTool: (tool) => set({ tool }),
  setView: (view) => set({ view }),
  setNight: (night) => set({ night }),
  setCatalogId: (catalogId) => set({ catalogId, tool: 'furniture' }),
  setSelectedId: (selectedId) => set({ selectedId }),
  setActiveFloor: (activeFloorId) => {
    const project = get().project
    if (!project) return
    set({ project: { ...project, activeFloorId } })
  },
  renameRoom: (id, name) => {
    const project = get().project
    if (!project) return
    commit(get, set, patchFloor(project, (floor) => ({
      ...floor,
      rooms: floor.rooms.map((room) => (room.id === id ? { ...room, name } : room)),
    })))
  },
  paintRoom: (id, paint) => {
    const project = get().project
    if (!project) return
    commit(get, set, patchFloor(project, (floor) => ({
      ...floor,
      rooms: floor.rooms.map((room) => (room.id === id ? { ...room, paint } : room)),
    })))
  },
  setFinish: (floorFinish) => {
    const project = get().project
    if (!project) return
    commit(get, set, patchFloor(project, (floor) => ({ ...floor, floorFinish })))
  },
  setWallType: (id, type) => {
    const project = get().project
    if (!project) return
    commit(get, set, patchFloor(project, (floor) => ({
      ...floor,
      walls: floor.walls.map((wall) => (wall.id === id ? { ...wall, type } : wall)),
    })))
  },
  setRoof: (roof) => {
    const project = get().project
    if (!project) return
    commit(get, set, { ...project, roof })
  },
  addWall: (wall) => {
    const project = get().project
    if (!project) return
    commit(get, set, patchFloor(project, (floor) => ({
      ...floor,
      walls: [...floor.walls, { ...wall, id: nid('wall') }],
    })))
  },
  moveWall: (id, dx, dy) => {
    const project = get().project
    if (!project) return
    commit(get, set, patchFloor(project, (floor) => ({
      ...floor,
      walls: floor.walls.map((wall) =>
        wall.id === id
          ? { ...wall, x1: snap(wall.x1 + dx), y1: snap(wall.y1 + dy), x2: snap(wall.x2 + dx), y2: snap(wall.y2 + dy) }
          : wall,
      ),
    })))
  },
  addOpening: (opening) => {
    const project = get().project
    if (!project) return
    commit(get, set, patchFloor(project, (floor) => ({
      ...floor,
      openings: [...floor.openings, { ...opening, id: nid('op') }],
    })))
  },
  addStair: (stair) => {
    const project = get().project
    if (!project) return
    commit(get, set, patchFloor(project, (floor) => ({
      ...floor,
      stairs: [...floor.stairs, { ...stair, id: nid('stair') }],
    })))
  },
  addFurniture: (item) => {
    const project = get().project
    if (!project) return
    const floor = activeFloor(project)
    const placed = clampFurniture({ ...item, id: nid('furn') }, floor.walls, floor.openings)
    commit(get, set, patchFloor(project, (f) => ({ ...f, furniture: [...f.furniture, placed] })))
  },
  moveFurniture: (id, x, y) => {
    const project = get().project
    if (!project) return
    const floor = activeFloor(project)
    commit(get, set, patchFloor(project, (f) => ({
      ...f,
      furniture: f.furniture.map((item) =>
        item.id === id ? clampFurniture({ ...item, x, y }, floor.walls, floor.openings) : item,
      ),
    })))
  },
  rotateFurniture: (id) => {
    const project = get().project
    if (!project) return
    const floor = activeFloor(project)
    commit(get, set, patchFloor(project, (f) => ({
      ...f,
      furniture: f.furniture.map((item) =>
        item.id === id ? clampFurniture({ ...item, rot: (item.rot + 15) % 360 }, floor.walls, floor.openings) : item,
      ),
    })))
  },
  erase: (id) => {
    const project = get().project
    if (!project) return
    commit(get, set, patchFloor(project, (floor) => ({
      ...floor,
      walls: floor.walls.filter((wall) => wall.id !== id),
      openings: floor.openings.filter((item) => item.id !== id && item.wallId !== id),
      stairs: floor.stairs.filter((item) => item.id !== id),
      furniture: floor.furniture.filter((item) => item.id !== id),
    })))
  },
  applyProject: (project) => commit(get, set, project),
  undo: () => {
    const { past, project, future } = get()
    const prev = past.at(-1)
    if (!prev || !project) return
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future] })
    void saveProject(prev)
  },
  redo: () => {
    const { past, project, future } = get()
    const next = future[0]
    if (!next || !project) return
    set({ project: next, future: future.slice(1), past: [...past, project] })
    void saveProject(next)
  },
}))

export { defaultPlot }
