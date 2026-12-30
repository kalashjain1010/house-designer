import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { PlanEditor } from './components/PlanEditor'
import { PlotWizard } from './components/PlotWizard'

import { CATALOG } from './model/catalog'
import { checkProject } from './model/rules'
import { ruleSuggestion } from './model/suggest'
import type { FloorFinish, Project, RoofType, WallType } from './model/types'
import { listProjects } from './storage'
import { useStore } from './store'

const Viewer3D = lazy(() => import('./components/Viewer3D').then((mod) => ({ default: mod.Viewer3D })))

export default function App() {
  const project = useStore((s) => s.project)
  const load = useStore((s) => s.load)
  useEffect(() => {
    if (project || sessionStorage.getItem('hd-new')) return
    void listProjects().then((all) => {
      if (all[0]) load(all[0])
    })
  }, [project, load])
  if (!project) return <PlotWizard />
  return <Studio project={project} />
}

function Studio({ project }: { project: Project }) {
  const tool = useStore((s) => s.tool)
  const view = useStore((s) => s.view)
  const catalogId = useStore((s) => s.catalogId)
  const selectedId = useStore((s) => s.selectedId)
  const setTool = useStore((s) => s.setTool)
  const setView = useStore((s) => s.setView)
  const setCatalogId = useStore((s) => s.setCatalogId)
  const setActiveFloor = useStore((s) => s.setActiveFloor)
  const setFinish = useStore((s) => s.setFinish)
  const setRoof = useStore((s) => s.setRoof)
  const setWallType = useStore((s) => s.setWallType)
  const rotateFurniture = useStore((s) => s.rotateFurniture)
  const renameRoom = useStore((s) => s.renameRoom)
  const paintRoom = useStore((s) => s.paintRoom)
  const undo = useStore((s) => s.undo)
  const redo = useStore((s) => s.redo)
  const applyProject = useStore((s) => s.applyProject)
  const close = useStore((s) => s.close)
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0]
  const warnings = useMemo(() => checkProject(project), [project])
  const [note, setNote] = useState('')
  const [proposal, setProposal] = useState<Project | null>(null)
  const selectedWall = floor.walls.find((w) => w.id === selectedId)

  const ask = async () => {
    setNote('Asking…')
    try {
      const res = await fetch('/api/suggest', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ project }),
      })
      const data = (await res.json()) as { note: string; project?: Project }
      const fallback = ruleSuggestion(project)
      setNote(data.note || fallback.note)
      setProposal(data.project ?? fallback.project)
    } catch {
      const fallback = ruleSuggestion(project)
      setNote(fallback.note)
      setProposal(fallback.project)
    }
  }

  return (
    <div className="studio">
      <header>
        <strong>House designer</strong>
        <div className="row">
          {(['plan', 'orbit', 'walk'] as const).map((mode) => (
            <button key={mode} type="button" className={view === mode ? 'on' : ''} onClick={() => setView(mode)}>
              {mode}
            </button>
          ))}
          <button type="button" onClick={undo}>
            Undo
          </button>
          <button type="button" onClick={redo}>
            Redo
          </button>
          <button
            type="button"
            onClick={() => {
              sessionStorage.setItem('hd-new', '1')
              close()
            }}
          >
            New
          </button>
          <button
            type="button"
            onClick={() => {
              const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' })
              const a = document.createElement('a')
              a.href = URL.createObjectURL(blob)
              a.download = 'house.json'
              a.click()
            }}
          >
            Export
          </button>
          <label className="file">
            Import
            <input
              type="file"
              accept="application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                applyProject(JSON.parse(await file.text()) as Project)
              }}
            />
          </label>
        </div>
      </header>
      <aside>
        <p className="muted">Tools</p>
        {(['select', 'wall', 'door', 'window', 'stair', 'furniture', 'erase'] as const).map((name) => (
          <button key={name} type="button" className={tool === name ? 'on' : ''} onClick={() => setTool(name)}>
            {name}
          </button>
        ))}
        <p className="muted">Floors</p>
        {project.floors.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === floor.id ? 'on' : ''}
            onClick={() => setActiveFloor(item.id)}
          >
            {item.name}
          </button>
        ))}
        <label>
          Floor finish
          <select value={floor.floorFinish} onChange={(e) => setFinish(e.target.value as FloorFinish)}>
            <option value="tile">Tile</option>
            <option value="oak">Oak</option>
            <option value="marble">Marble</option>
            <option value="terrazzo">Terrazzo</option>
          </select>
        </label>
        <label>
          Roof
          <select value={project.roof} onChange={(e) => setRoof(e.target.value as RoofType)}>
            <option value="flat">Flat</option>
            <option value="pitched">Pitched</option>
          </select>
        </label>
        {selectedWall ? (
          <label>
            Wall type
            <select value={selectedWall.type} onChange={(e) => setWallType(selectedWall.id, e.target.value as WallType)}>
              <option value="brick">Brick</option>
              <option value="plaster">Plaster</option>
              <option value="concrete">Concrete</option>
              <option value="glass">Glass</option>
              <option value="cladding">Cladding</option>
            </select>
          </label>
        ) : null}
        <p className="muted">Furniture</p>
        {CATALOG.map((item) => (
          <button
            key={item.id}
            type="button"
            className={catalogId === item.id && tool === 'furniture' ? 'on' : ''}
            onClick={() => setCatalogId(item.id)}
          >
            {item.name}
          </button>
        ))}
        {selectedId && floor.furniture.some((f) => f.id === selectedId) ? (
          <button type="button" onClick={() => rotateFurniture(selectedId)}>
            Rotate 15°
          </button>
        ) : null}
        <p className="muted">Rooms</p>
        {floor.rooms.map((room) => (
          <label key={room.id}>
            {room.area.toFixed(0)} sq ft
            <input value={room.name} onChange={(e) => renameRoom(room.id, e.target.value)} />
            <input type="color" value={room.paint} onChange={(e) => paintRoom(room.id, e.target.value)} />
          </label>
        ))}
      </aside>
      <section className="stage">
        {view === 'plan' ? (
          <PlanEditor />
        ) : (
          <Suspense fallback={<p className="muted">Loading 3D…</p>}>
            <Viewer3D mode={view} />
          </Suspense>
        )}
      </section>
      <aside className="help">
        <h2>Rules</h2>
        {warnings.length ? warnings.map((w) => <p key={w.id}>{w.text}</p>) : <p>No rule warnings.</p>}
        <h2>Design help</h2>
        <button type="button" className="primary" onClick={() => void ask()}>
          Suggest a layout
        </button>
        {note ? <p>{note}</p> : null}
        {proposal ? (
          <div className="row">
            <button
              type="button"
              className="primary"
              onClick={() => {
                applyProject(proposal)
                setProposal(null)
              }}
            >
              Accept
            </button>
            <button type="button" onClick={() => setProposal(null)}>
              Reject
            </button>
          </div>
        ) : null}
        <p className="muted">Not a permit drawing. Check local bylaws with a licensed professional.</p>
      </aside>
    </div>
  )
}
