import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { FLOOR_COLORS, WALL_COLORS, type Floor, type Project } from '../model/types'
import { pointOnWall, wallLength } from '../model/geometry'
import { useStore } from '../store'

type Mode = 'orbit' | 'walk'

function liteMode() {
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 700
}

export function Viewer3D({ mode }: { mode: Mode }) {
  const host = useRef<HTMLDivElement>(null)
  const project = useStore((s) => s.project)
  const night = useStore((s) => s.night)
  const setNight = useStore((s) => s.setNight)
  const [measure, setMeasure] = useState<string>('')
  const [joy, setJoy] = useState({ x: 0, y: 0 })
  const jump = useRef<{ x: number; z: number } | null>(null)

  useEffect(() => {
    const el = host.current
    if (!el || !project) return
    const lite = liteMode()
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(night ? '#141c22' : '#c9d6df')
    const camera = new THREE.PerspectiveCamera(mode === 'walk' ? 70 : 50, 1, 0.1, 400)
    const renderer = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1.25 : 1.75))
    renderer.shadowMap.enabled = !lite
    el.appendChild(renderer.domElement)

    const hemi = new THREE.HemisphereLight(night ? 0x8aa : 0xffffff, 0x445544, night ? 0.25 : 0.7)
    const sun = new THREE.DirectionalLight(night ? 0x88aacc : 0xfff2d8, night ? 0.2 : 1.05)
    sun.position.set(30, 50, 20)
    sun.castShadow = !lite
    scene.add(hemi, sun)

    const root = new THREE.Group()
    scene.add(root)
    buildPlot(root, project)
    for (const floor of project.floors) buildFloor(root, floor, project, night, lite)
    buildRoof(root, project)

    const target = new THREE.Vector3(project.plot.width / 2, 4, project.plot.depth / 2)
    let yaw = 0.6
    let pitch = 0.45
    let dist = Math.max(project.plot.width, project.plot.depth) * 1.3
    const walk = { x: project.plot.width / 2, z: project.plot.depth - 4, yaw: Math.PI }
    const keys = new Set<string>()
    let dirty = true
    let dragging = false
    let lastX = 0
    let lastY = 0
    const measurePts: THREE.Vector3[] = []
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()

    const resize = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
      dirty = true
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(el)

    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (down) keys.add(e.key.toLowerCase())
      else keys.delete(e.key.toLowerCase())
    }
    const kd = (e: KeyboardEvent) => onKey(e, true)
    const ku = (e: KeyboardEvent) => onKey(e, false)
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)

    const down = (e: PointerEvent) => {
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
      renderer.domElement.setPointerCapture(e.pointerId)
    }
    const move = (e: PointerEvent) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      if (mode === 'orbit') {
        yaw -= dx * 0.005
        pitch = Math.max(0.1, Math.min(1.3, pitch + dy * 0.005))
      } else {
        walk.yaw -= dx * 0.005
      }
      dirty = true
    }
    const up = (e: PointerEvent) => {
      dragging = false
      if (mode !== 'walk' && Math.hypot(e.clientX - lastX, e.clientY - lastY) > 4) return
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(root.children, true)
      const hit = hits[0]
      if (!hit) return
      if (measurePts.length >= 2) measurePts.length = 0
      measurePts.push(hit.point.clone())
      if (measurePts.length === 2) {
        const a = measurePts[0]
        const b = measurePts[1]
        setMeasure(`${a.distanceTo(b).toFixed(2)} ft`)
      }
      dirty = true
    }
    const wheel = (e: WheelEvent) => {
      if (mode !== 'orbit') return
      dist = Math.max(12, Math.min(180, dist + e.deltaY * 0.05))
      dirty = true
    }
    renderer.domElement.addEventListener('pointerdown', down)
    renderer.domElement.addEventListener('pointermove', move)
    renderer.domElement.addEventListener('pointerup', up)
    renderer.domElement.addEventListener('wheel', wheel, { passive: true })

    let frames = 0
    let slow = 0
    let last = performance.now()
    let raf = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      frames++
      if (dt > 0.042) slow++
      if (frames === 40) {
        if (slow > 18) renderer.setPixelRatio(Math.max(0.8, renderer.getPixelRatio() * 0.85))
        frames = 0
        slow = 0
      }
      if (jump.current) {
        walk.x = jump.current.x
        walk.z = jump.current.z
        jump.current = null
        dirty = true
      }
      if (mode === 'walk') {
        const speed = (keys.has('shift') ? 10 : 5.6) * dt
        let mx = joy.x
        let mz = joy.y
        if (keys.has('w') || keys.has('arrowup')) mz -= 1
        if (keys.has('s') || keys.has('arrowdown')) mz += 1
        if (keys.has('a') || keys.has('arrowleft')) mx -= 1
        if (keys.has('d') || keys.has('arrowright')) mx += 1
        if (mx || mz) {
          const len = Math.hypot(mx, mz) || 1
          const fx = Math.sin(walk.yaw)
          const fz = Math.cos(walk.yaw)
          walk.x += ((fx * -mz + fz * mx) / len) * speed * 8
          walk.z += ((fz * -mz - fx * mx) / len) * speed * 8
          walk.x = Math.max(1, Math.min(project.plot.width - 1, walk.x))
          walk.z = Math.max(1, Math.min(project.plot.depth - 1, walk.z))
          dirty = true
        }
      }
      if (!dirty && mode !== 'walk') return
      if (mode === 'orbit') {
        camera.position.set(
          target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
          target.y + Math.sin(pitch) * dist,
          target.z + Math.cos(yaw) * Math.cos(pitch) * dist,
        )
        camera.lookAt(target)
      } else {
        camera.position.set(walk.x, 5.35, walk.z)
        camera.lookAt(walk.x + Math.sin(walk.yaw), 5.2, walk.z + Math.cos(walk.yaw))
        dirty = true
      }
      renderer.render(scene, camera)
      dirty = mode === 'walk'
    }
    raf = requestAnimationFrame(tick)

    const jumpHandler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ x: number; y: number }>).detail
      jump.current = { x: detail.x, z: detail.y }
    }
    window.addEventListener('house-jump', jumpHandler)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      window.removeEventListener('house-jump', jumpHandler)
      renderer.dispose()
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh
        mesh.geometry?.dispose()
        const mat = mesh.material
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
        else mat?.dispose()
      })
      el.removeChild(renderer.domElement)
    }
  }, [project, mode, night, joy.x, joy.y])

  const floor = project?.floors.find((f) => f.id === project.activeFloorId)

  return (
    <div className="viewer">
      <div ref={host} className="canvas3d" />
      <div className="viewtools">
        <button type="button" onClick={() => setNight(!night)}>
          {night ? 'Day' : 'Night'}
        </button>
        {measure ? <span>{measure}</span> : <span>Tap two points to measure</span>}
      </div>
      {floor ? (
        <div className="minimap">
          {floor.rooms.map((room) => (
            <button
              key={room.id}
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('house-jump', { detail: { x: room.cx, y: room.cy } }))}
            >
              {room.name}
            </button>
          ))}
        </div>
      ) : null}
      {mode === 'walk' ? (
        <div
          className="joy"
          onPointerDown={(e) => {
            const box = e.currentTarget.getBoundingClientRect()
            setJoy({
              x: ((e.clientX - box.left) / box.width) * 2 - 1,
              y: ((e.clientY - box.top) / box.height) * 2 - 1,
            })
          }}
          onPointerUp={() => setJoy({ x: 0, y: 0 })}
        />
      ) : null}
    </div>
  )
}

function buildPlot(root: THREE.Group, project: Project) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(project.plot.width + 16, project.plot.depth + 16),
    new THREE.MeshLambertMaterial({ color: '#7d9a62' }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.set(project.plot.width / 2, -0.02, project.plot.depth / 2)
  root.add(ground)
  const plot = new THREE.Mesh(
    new THREE.PlaneGeometry(project.plot.width, project.plot.depth),
    new THREE.MeshLambertMaterial({ color: '#cbb892' }),
  )
  plot.rotation.x = -Math.PI / 2
  plot.position.set(project.plot.width / 2, 0, project.plot.depth / 2)
  root.add(plot)
}

function buildFloor(root: THREE.Group, floor: Floor, project: Project, night: boolean, lite: boolean) {
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(project.plot.width, 0.2, project.plot.depth),
    new THREE.MeshLambertMaterial({ color: FLOOR_COLORS[floor.floorFinish] }),
  )
  slab.position.set(project.plot.width / 2, floor.elevation, project.plot.depth / 2)
  root.add(slab)
  for (const wall of floor.walls) {
    const len = wallLength(wall)
    const openings = floor.openings.filter((o) => o.wallId === wall.id).sort((a, b) => a.t - b.t)
    const pieces = splitWall(len, openings)
    const angle = Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1)
    for (const piece of pieces) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(piece.len, piece.h, wall.thickness),
        new THREE.MeshLambertMaterial({
          color: WALL_COLORS[wall.type],
          transparent: wall.type === 'glass',
          opacity: wall.type === 'glass' ? 0.45 : 1,
        }),
      )
      const mid = (piece.a + piece.b) / 2
      const p = pointOnWall(wall, mid / len)
      mesh.position.set(p.x, floor.elevation + piece.y, p.y)
      mesh.rotation.y = -angle
      mesh.castShadow = !lite
      root.add(mesh)
    }
  }
  for (const item of floor.furniture) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(item.w, item.h, item.d),
      new THREE.MeshLambertMaterial({ color: '#8a6a45' }),
    )
    mesh.position.set(item.x, floor.elevation + item.h / 2, item.y)
    mesh.rotation.y = (-item.rot * Math.PI) / 180
    root.add(mesh)
  }
  for (const stair of floor.stairs) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(stair.w, 4, stair.d),
      new THREE.MeshLambertMaterial({ color: '#b9a48a' }),
    )
    mesh.position.set(stair.x + stair.w / 2, floor.elevation + 2, stair.y + stair.d / 2)
    root.add(mesh)
  }
  if (night) {
    const lamp = new THREE.PointLight(0xffd9a0, 0.8, 24)
    lamp.position.set(project.plot.width / 2, floor.elevation + 8, project.plot.depth / 2)
    root.add(lamp)
  }
}

function splitWall(len: number, openings: { t: number; width: number; kind: string }[]) {
  const cuts = [0, len]
  for (const op of openings) {
    const c = op.t * len
    cuts.push(Math.max(0, c - op.width / 2), Math.min(len, c + op.width / 2))
  }
  cuts.sort((a, b) => a - b)
  const pieces: { a: number; b: number; len: number; h: number; y: number }[] = []
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i]
    const b = cuts[i + 1]
    if (b - a < 0.05) continue
    const mid = (a + b) / 2
    const opening = openings.find((op) => Math.abs(mid - op.t * len) < op.width / 2)
    if (!opening) pieces.push({ a, b, len: b - a, h: 10, y: 5 })
    else if (opening.kind === 'window') {
      pieces.push({ a, b, len: b - a, h: 3, y: 1.5 })
      pieces.push({ a, b, len: b - a, h: 2, y: 9 })
    } else {
      pieces.push({ a, b, len: b - a, h: 3, y: 8.5 })
    }
  }
  return pieces
}

function buildRoof(root: THREE.Group, project: Project) {
  const top = project.floors.reduce((sum, floor) => sum + floor.height, 0)
  const walls = project.floors[0]?.walls ?? []
  if (!walls.length) return
  const xs = walls.flatMap((w) => [w.x1, w.x2])
  const ys = walls.flatMap((w) => [w.y1, w.y2])
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const w = maxX - minX
  const d = maxY - minY
  if (project.roof === 'flat') {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1, 0.3, d + 1), new THREE.MeshLambertMaterial({ color: '#8d6b4a' }))
    roof.position.set((minX + maxX) / 2, top + 0.2, (minY + maxY) / 2)
    root.add(roof)
    return
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 4, 4), new THREE.MeshLambertMaterial({ color: '#8d4a32' }))
  roof.position.set((minX + maxX) / 2, top + 2, (minY + maxY) / 2)
  roof.rotation.y = Math.PI / 4
  root.add(roof)
}
