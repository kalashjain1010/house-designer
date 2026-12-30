import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { CATALOG } from '../model/catalog'
import { pointOnWall, projectOnWall, snap, wallLength } from '../model/geometry'
import { envelope } from '../model/setbacks'
import { WALL_COLORS } from '../model/types'
import { useStore } from '../store'

export function PlanEditor() {
  const project = useStore((s) => s.project)!
  const tool = useStore((s) => s.tool)
  const catalogId = useStore((s) => s.catalogId)
  const selectedId = useStore((s) => s.selectedId)
  const setSelectedId = useStore((s) => s.setSelectedId)
  const addWall = useStore((s) => s.addWall)
  const addOpening = useStore((s) => s.addOpening)
  const addStair = useStore((s) => s.addStair)
  const addFurniture = useStore((s) => s.addFurniture)
  const moveFurniture = useStore((s) => s.moveFurniture)
  const erase = useStore((s) => s.erase)
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0]
  const box = envelope(project.plot)
  const svg = useRef<SVGSVGElement>(null)
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null)
  const pad = 4
  const vb = `${-pad} ${-pad} ${project.plot.width + pad * 2} ${project.plot.depth + pad * 2}`

  const toWorld = (e: PointerEvent<SVGSVGElement>) => {
    const node = svg.current!
    const pt = node.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const ctm = node.getScreenCTM()
    if (!ctm) return { x: 0, y: 0 }
    const p = pt.matrixTransform(ctm.inverse())
    return { x: snap(p.x), y: snap(p.y) }
  }

  const nearestWall = (x: number, y: number) => {
    let best = floor.walls[0]
    let bestD = Infinity
    for (const wall of floor.walls) {
      const hit = projectOnWall(wall, x, y)
      if (hit.dist < bestD) {
        best = wall
        bestD = hit.dist
      }
    }
    return bestD < 1.5 ? best : null
  }

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    const p = toWorld(e)
    if (tool === 'wall') {
      if (!draft) setDraft(p)
      else {
        if (Math.hypot(p.x - draft.x, p.y - draft.y) >= 1) {
          addWall({ x1: draft.x, y1: draft.y, x2: p.x, y2: p.y, thickness: 0.5, type: 'plaster' })
        }
        setDraft(null)
      }
      return
    }
    if (tool === 'door' || tool === 'window') {
      const wall = nearestWall(p.x, p.y)
      if (!wall) return
      addOpening({
        wallId: wall.id,
        t: projectOnWall(wall, p.x, p.y).t,
        width: tool === 'door' ? 3 : 4,
        kind: tool,
      })
      return
    }
    if (tool === 'stair') {
      addStair({ x: p.x, y: p.y, w: 3.25, d: 8, rot: 0 })
      return
    }
    if (tool === 'furniture') {
      const item = CATALOG.find((c) => c.id === catalogId) ?? CATALOG[0]
      addFurniture({ catalogId: item.id, x: p.x, y: p.y, rot: 0, w: item.w, d: item.d, h: item.h })
      return
    }
    const furn = floor.furniture.find((item) => Math.hypot(item.x - p.x, item.y - p.y) < Math.max(item.w, item.d) / 2)
    if (furn) {
      setSelectedId(furn.id)
      if (tool === 'erase') erase(furn.id)
      return
    }
    const wall = nearestWall(p.x, p.y)
    if (wall) {
      setSelectedId(wall.id)
      if (tool === 'erase') erase(wall.id)
    }
  }

  const rooms = useMemo(() => floor.rooms, [floor.rooms])

  return (
    <svg
      ref={svg}
      className="plan"
      viewBox={vb}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => {
        if (tool !== 'select' || !selectedId) return
        const item = floor.furniture.find((f) => f.id === selectedId)
        if (!item || e.buttons !== 1) return
        const p = toWorld(e)
        moveFurniture(item.id, p.x, p.y)
      }}
    >
      <rect x={0} y={0} width={project.plot.width} height={project.plot.depth} className="plot" />
      {Array.from({ length: Math.floor(project.plot.width / 5) + 1 }, (_, i) => (
        <line key={`vx${i}`} x1={i * 5} y1={0} x2={i * 5} y2={project.plot.depth} className="gridline" />
      ))}
      {Array.from({ length: Math.floor(project.plot.depth / 5) + 1 }, (_, i) => (
        <line key={`hy${i}`} x1={0} y1={i * 5} x2={project.plot.width} y2={i * 5} className="gridline" />
      ))}
      <rect x={box.x} y={box.y} width={box.w} height={box.d} className="envelope" />
      {floor.walls.map((wall) => (
        <line
          key={wall.id}
          x1={wall.x1}
          y1={wall.y1}
          x2={wall.x2}
          y2={wall.y2}
          stroke={selectedId === wall.id ? '#e58a3c' : WALL_COLORS[wall.type]}
          strokeWidth={wall.thickness}
          strokeLinecap="square"
        />
      ))}
      {floor.openings.map((op) => {
        const wall = floor.walls.find((w) => w.id === op.wallId)
        if (!wall) return null
        const p = pointOnWall(wall, op.t)
        const ang = (Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1) * 180) / Math.PI
        return (
          <g key={op.id} transform={`translate(${p.x} ${p.y}) rotate(${ang})`}>
            <line x1={-op.width / 2} y1={0} x2={op.width / 2} y2={0} className={op.kind} />
            {op.kind === 'door' ? <path d={`M ${-op.width / 2} 0 A ${op.width} ${op.width} 0 0 1 ${op.width / 2} 0`} className="door" /> : null}
          </g>
        )
      })}
      {floor.stairs.map((stair) => (
        <rect key={stair.id} x={stair.x} y={stair.y} width={stair.w} height={stair.d} className="stair" />
      ))}
      {floor.furniture.map((item) => {
        const piece = CATALOG.find((entry) => entry.id === item.catalogId)
        return (
          <g key={item.id} transform={`rotate(${item.rot} ${item.x} ${item.y})`}>
            <rect
              x={item.x - item.w / 2}
              y={item.y - item.d / 2}
              width={item.w}
              height={item.d}
              rx={0.25}
              fill={piece?.color ?? '#8a6a45'}
              className={selectedId === item.id ? 'furn on' : 'furn'}
            />
            <text x={item.x} y={item.y + 0.35} className="flabel">
              {piece?.name ?? item.catalogId}
            </text>
          </g>
        )
      })}
      {rooms.map((room) => {
        const above = room.cy - 2.2
        const clash = floor.furniture.some(
          (item) =>
            room.cx > item.x - item.w / 2 - 0.3 &&
            room.cx < item.x + item.w / 2 + 0.3 &&
            above > item.y - item.d / 2 - 0.35 &&
            above < item.y + item.d / 2 + 0.8,
        )
        return (
          <text key={room.id} x={room.cx} y={clash ? room.cy + 2 : above} className="rlabel">
            {room.name} {room.area.toFixed(0)}
          </text>
        )
      })}
      {draft ? <circle cx={draft.x} cy={draft.y} r={0.4} className="draft" /> : null}
      <text x={0.4} y={-1.2} className="axis">
        N
      </text>
      {floor.walls[0] ? (
        <text x={project.plot.width / 2} y={project.plot.depth + 2.4} className="axis">
          {wallLength(floor.walls[0]).toFixed(1)} ft outer
        </text>
      ) : null}
    </svg>
  )
}
