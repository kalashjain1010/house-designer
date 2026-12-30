import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { CATALOG } from '../model/catalog'
import { FLOOR_COLORS, WALL_COLORS, type Floor, type Furniture, type Project } from '../model/types'
import { pointOnWall, projectOnWall, wallLength } from '../model/geometry'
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
  const [measure, setMeasure] = useState('')
  const [measuring, setMeasuring] = useState(false)
  const [cutaway, setCutaway] = useState(true)
  const [joy, setJoy] = useState({ x: 0, y: 0 })
  const jump = useRef<{ x: number; z: number } | null>(null)
  const measuringRef = useRef(false)
  useEffect(() => {
    measuringRef.current = measuring
  }, [measuring])

  useEffect(() => {
    const el = host.current
    if (!el || !project) return
    const lite = liteMode()
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(mode === 'walk' ? 68 : 48, 1, 0.1, 1400)
    const renderer = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: 'high-performance', preserveDrawingBuffer: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1.4 : 1.8))
    renderer.shadowMap.enabled = !lite
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = night ? 0.98 : 1.05
    renderer.outputColorSpace = THREE.SRGBColorSpace
    el.appendChild(renderer.domElement)

    scene.background = new THREE.Color(night ? '#0b1220' : '#c5d7e6')
    scene.add(skyMesh(night))
    scene.fog = new THREE.Fog(night ? '#0b1220' : '#d5e2ee', 140, 320)
    const hemi = new THREE.HemisphereLight(night ? 0x9bb4d0 : 0xfff6ea, night ? 0x1a2230 : 0xb7aa98, night ? 0.72 : 1.05)
    const sun = new THREE.DirectionalLight(night ? 0x8aa4c8 : 0xfff1d2, night ? 0.38 : 1.35)
    sun.position.set(28, 46, 18)
    sun.castShadow = !lite
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.left = -40
    sun.shadow.camera.right = 40
    sun.shadow.camera.top = 40
    sun.shadow.camera.bottom = -40
    scene.add(hemi, sun)

    const root = new THREE.Group()
    scene.add(root)
    const floor = project.floors.find((item) => item.id === project.activeFloorId) ?? project.floors[0]
    buildPlot(root, project)
    for (const item of project.floors) {
      if (mode === 'walk' && item.id !== floor.id) continue
      buildFloor(root, item, project, night, lite, mode === 'orbit' && cutaway)
    }
    if (mode === 'orbit' && !cutaway) buildRoof(root, project)
    if (mode === 'orbit') addLabels(root, floor)

    const house = houseBounds(floor)
    const target = new THREE.Vector3((house.minX + house.maxX) / 2, 3.2, (house.minY + house.maxY) / 2)
    let yaw = 0.72
    let pitch = 0.92
    const span = Math.max(house.maxX - house.minX, house.maxY - house.minY)
    let dist = span * 1.62
    let userZoomed = false
    const startRoom = floor.rooms.find((room) => room.name.startsWith('Living')) ?? floor.rooms.find((room) => room.name === 'Hall') ?? floor.rooms[0]
    const walk = entryPose(floor, startRoom?.cx ?? project.plot.width / 2, startRoom?.cy ?? project.plot.depth / 2)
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
      camera.fov = mode === 'walk' ? (camera.aspect < 0.85 ? 84 : 68) : 48
      camera.updateProjectionMatrix()
      if (mode === 'orbit' && !userZoomed) {
        const fit = camera.aspect < 1 ? Math.min(2.4, 1 / Math.max(camera.aspect, 0.45)) : 1
        dist = span * 1.62 * fit
      }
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
        pitch = Math.max(0.12, Math.min(1.25, pitch + dy * 0.005))
      } else {
        walk.yaw -= dx * 0.005
      }
      dirty = true
    }
    const up = (e: PointerEvent) => {
      dragging = false
      if (!measuringRef.current) return
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hit = raycaster.intersectObjects(root.children, true)[0]
      if (!hit) return
      if (measurePts.length >= 2) measurePts.length = 0
      measurePts.push(hit.point.clone())
      if (measurePts.length === 2) setMeasure(`${measurePts[0].distanceTo(measurePts[1]).toFixed(1)} ft`)
      dirty = true
    }
    const wheel = (e: WheelEvent) => {
      if (mode !== 'orbit') return
      userZoomed = true
      dist = Math.max(14, Math.min(160, dist + e.deltaY * 0.05))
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
        const next = entryPose(floor, jump.current.x, jump.current.z)
        walk.x = next.x
        walk.z = next.z
        walk.yaw = next.yaw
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
          const nx = walk.x + ((fx * -mz + fz * mx) / len) * speed * 8
          const nz = walk.z + ((fz * -mz - fx * mx) / len) * speed * 8
          if (!blocked(nx, walk.z, floor)) walk.x = nx
          if (!blocked(walk.x, nz, floor)) walk.z = nz
          walk.x = Math.max(0.8, Math.min(project.plot.width - 0.8, walk.x))
          walk.z = Math.max(0.8, Math.min(project.plot.depth - 0.8, walk.z))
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
        const eye = floor.elevation + 5.35
        camera.position.set(walk.x, eye, walk.z)
        camera.lookAt(walk.x + Math.sin(walk.yaw) * 4, eye - 1.7, walk.z + Math.cos(walk.yaw) * 4)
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
  }, [project, mode, night, joy.x, joy.y, cutaway])

  const floor = project?.floors.find((f) => f.id === project.activeFloorId)

  return (
    <div className="viewer">
      <div ref={host} className="canvas3d" />
      <div className="hud">
        {project?.floors.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === floor?.id ? 'on' : ''}
            onClick={() => useStore.getState().setActiveFloor(item.id)}
          >
            {item.name}
          </button>
        ))}
        <button type="button" onClick={() => setNight(!night)}>
          {night ? 'Day' : 'Night'}
        </button>
        {mode === 'orbit' ? (
          <button type="button" className={cutaway ? 'on' : ''} onClick={() => setCutaway(!cutaway)}>
            {cutaway ? 'Show roof' : 'See rooms'}
          </button>
        ) : null}
        <button type="button" className={measuring ? 'on' : ''} onClick={() => setMeasuring(!measuring)}>
          Measure
        </button>
        {measure ? <span className="chip">{measure}</span> : measuring ? <span className="chip">Tap two points</span> : null}
      </div>
      {floor ? (
        <div className="places">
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
      {mode === 'walk' ? <p className="walkhint">Drag to look. WASD or arrows to walk.</p> : null}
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

function skyMesh(night: boolean) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uNight: { value: night ? 1 : 0 },
        uSun: { value: new THREE.Vector3(0.42, 0.74, 0.32).normalize() },
      },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; uniform float uNight; uniform vec3 uSun;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fb(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*n(p); p = p*2.03+17.0; a *= 0.5; } return s; }
        void main(){
          vec3 d = normalize(vD);
          float y = max(d.y, 0.0);
          vec3 c;
          if (uNight < 0.5) {
            c = mix(vec3(0.74, 0.82, 0.90), vec3(0.16, 0.34, 0.62), pow(y, 0.52));
            float s = max(dot(d, uSun), 0.0);
            c += vec3(1.0, 0.84, 0.58) * (pow(s, 16.0) * 0.18 + pow(s, 700.0) * 8.0);
            vec2 q = d.xz / (d.y + 0.18) * 1.1;
            float k = smoothstep(0.52, 0.82, fb(q + 3.0)) * smoothstep(0.02, 0.24, d.y);
            c = mix(c, vec3(1.05, 1.03, 0.98), k * 0.65);
          } else {
            c = mix(vec3(0.03, 0.04, 0.08), vec3(0.005, 0.01, 0.03), pow(y, 0.5));
            vec2 g = floor(d.xz / (d.y + 0.35) * 140.0);
            c += step(0.997, h(g)) * smoothstep(0.05, 0.4, d.y) * vec3(0.4);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  )
  mesh.frustumCulled = false
  return mesh
}

function mat(color: string, roughness = 0.72, metalness = 0.02) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function buildPlot(root: THREE.Group, project: Project) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(project.plot.width + 28, project.plot.depth + 28), mat('#6f8b55', 0.95))
  ground.rotation.x = -Math.PI / 2
  ground.position.set(project.plot.width / 2, -0.04, project.plot.depth / 2)
  ground.receiveShadow = true
  root.add(ground)
  const plot = new THREE.Mesh(new THREE.PlaneGeometry(project.plot.width, project.plot.depth), mat('#cbb892', 0.9))
  plot.rotation.x = -Math.PI / 2
  plot.position.set(project.plot.width / 2, 0, project.plot.depth / 2)
  plot.receiveShadow = true
  root.add(plot)
}

function buildFloor(root: THREE.Group, floor: Floor, project: Project, night: boolean, lite: boolean, openTop: boolean) {
  const xs = floor.walls.flatMap((w) => [w.x1, w.x2])
  const ys = floor.walls.flatMap((w) => [w.y1, w.y2])
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const slab = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX + 0.4, 0.28, maxY - minY + 0.4), surface(floor.floorFinish))
  slab.position.set((minX + maxX) / 2, floor.elevation + 0.05, (minY + maxY) / 2)
  slab.receiveShadow = true
  root.add(slab)
  if (!openTop) {
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX + 0.8, 0.22, maxY - minY + 0.8), mat('#f3eee6', 0.9))
    ceil.position.set((minX + maxX) / 2, floor.elevation + floor.height + 0.08, (minY + maxY) / 2)
    root.add(ceil)
  }
  for (const wall of floor.walls) {
    const len = wallLength(wall)
    const openings = floor.openings.filter((o) => o.wallId === wall.id).sort((a, b) => a.t - b.t)
    const pieces = splitWall(len, openings)
    const angle = Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1)
    for (const piece of pieces) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(piece.len, piece.h, wall.thickness), mat(WALL_COLORS[wall.type], wall.type === 'glass' ? 0.1 : 0.78))
      const mid = (piece.a + piece.b) / 2
      const p = pointOnWall(wall, mid / len)
      mesh.position.set(p.x, floor.elevation + piece.y, p.y)
      mesh.rotation.y = -angle
      mesh.castShadow = !lite
      mesh.receiveShadow = true
      root.add(mesh)
    }
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(len, 0.28, wall.thickness + 0.06), mat('#efe6d4', 0.7))
    const mid = pointOnWall(wall, 0.5)
    skirt.position.set(mid.x, floor.elevation + 0.28, mid.y)
    skirt.rotation.y = -angle
    root.add(skirt)
    for (const op of openings) {
      const p = pointOnWall(wall, op.t)
      if (op.kind === 'window') {
        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(op.width - 0.28, 3.4, 0.06),
          new THREE.MeshStandardMaterial({ color: '#7eb6d0', transparent: true, opacity: 0.62, roughness: 0.05, metalness: 0.15 }),
        )
        glass.position.set(p.x, floor.elevation + 5.1, p.y)
        glass.rotation.y = -angle
        root.add(glass)
      } else {
        for (const side of [-1, 1]) {
          const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 7, wall.thickness + 0.08), mat('#8a5a32', 0.58))
          const jp = pointOnWall(wall, op.t + (side * op.width) / 2 / Math.max(len, 0.1))
          jamb.position.set(jp.x, floor.elevation + 3.5, jp.y)
          jamb.rotation.y = -angle
          root.add(jamb)
        }
      }
    }
  }
  for (const item of floor.furniture) {
    if (item.catalogId === 'sofa' || item.catalogId === 'bed' || item.catalogId === 'dining') {
      const rug = new THREE.Mesh(new THREE.BoxGeometry(item.w + 1.6, 0.04, item.d + 1.8), mat(item.catalogId === 'bed' ? '#d7c4a3' : '#7d8b78', 0.9))
      rug.position.set(item.x, floor.elevation + 0.22, item.y)
      rug.rotation.y = (-item.rot * Math.PI) / 180
      root.add(rug)
    }
    root.add(furnitureMesh(item, floor.elevation, lite))
  }
  for (const stair of floor.stairs) {
    for (let i = 0; i < 10; i++) {
      const rise = 0.85
      const step = new THREE.Mesh(new THREE.BoxGeometry(stair.w, rise, stair.d / 10), mat('#c4b39a', 0.6))
      step.position.set(stair.x + stair.w / 2, floor.elevation + rise / 2 + i * rise, stair.y + (i + 0.5) * (stair.d / 10))
      step.castShadow = !lite
      root.add(step)
    }
  }
  if (night) {
    for (const room of floor.rooms) {
      const lamp = new THREE.PointLight(0xffd7a1, 2.6, 24)
      lamp.position.set(room.cx, floor.elevation + 8.2, room.cy)
      root.add(lamp)
    }
  }
  void project
}

function furnitureMesh(item: Furniture, elevation: number, lite: boolean) {
  const group = new THREE.Group()
  const color = CATALOG.find((c) => c.id === item.catalogId)?.color ?? '#8a6a45'
  const add = (w: number, h: number, d: number, y: number, c: string, z = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, 0.62))
    mesh.position.set(0, y, z)
    mesh.castShadow = !lite
    group.add(mesh)
  }
  if (item.catalogId === 'bed') {
    add(item.w, 0.42, item.d, 0.38, '#7a5234')
    add(item.w - 0.25, 0.32, item.d - 0.35, 0.78, '#f3eee4')
    add(item.w, 1.35, 0.16, 1.2, '#5c3d28', -item.d / 2 + 0.08)
    add(1.5, 0.22, 0.7, 1.05, '#fffaf2', -item.d / 2 + 0.7)
  } else if (item.catalogId === 'sofa') {
    add(item.w, 0.55, item.d, 0.5, color)
    add(item.w, 1.05, 0.32, 1.15, color, -item.d / 2 + 0.18)
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, item.d), mat(color, 0.62))
      arm.position.set(side * (item.w / 2 - 0.14), 0.85, 0)
      group.add(arm)
    }
    add(item.w * 0.42, 0.22, item.d * 0.62, 0.9, '#d7c4a8', 0.15)
  } else if (item.catalogId === 'dining') {
    add(item.w, 0.1, item.d, item.h - 0.08, color)
    for (const [lx, lz] of [
      [-item.w / 2 + 0.2, -item.d / 2 + 0.2],
      [item.w / 2 - 0.2, -item.d / 2 + 0.2],
      [-item.w / 2 + 0.2, item.d / 2 - 0.2],
      [item.w / 2 - 0.2, item.d / 2 - 0.2],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, item.h - 0.16, 0.12), mat('#5c4030', 0.6))
      leg.position.set(lx, (item.h - 0.16) / 2, lz)
      group.add(leg)
    }
  } else if (item.catalogId === 'counter') {
    add(item.w, item.h - 0.12, item.d, (item.h - 0.12) / 2, '#cfc6b6')
    add(item.w + 0.1, 0.12, item.d + 0.08, item.h - 0.04, '#f4f1ea')
  } else if (item.catalogId === 'wardrobe') {
    add(item.w, item.h, item.d, item.h / 2, color)
    add(0.04, item.h - 0.3, 0.04, item.h / 2, '#f4efe6')
  } else if (item.catalogId === 'wc') {
    add(item.w, 0.7, item.d * 0.7, 0.45, '#f7f4ee')
    add(item.w * 0.7, 0.9, 0.28, 1.05, '#f7f4ee', -item.d / 2 + 0.2)
  } else {
    add(item.w, item.h, item.d, item.h / 2, color)
  }
  group.position.set(item.x, elevation, item.y)
  group.rotation.y = (-item.rot * Math.PI) / 180
  return group
}

function addLabels(root: THREE.Group, floor: Floor) {
  for (const room of floor.rooms) {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 64
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'rgba(20,24,28,0.72)'
    ctx.roundRect(8, 8, 240, 48, 16)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = '28px Outfit, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(room.name, 128, 40)
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false }))
    sprite.position.set(room.cx, floor.elevation + 7.4, room.cy)
    sprite.scale.set(6, 1.5, 1)
    root.add(sprite)
  }
}

function wallHit(x: number, z: number, floor: Floor) {
  for (const wall of floor.walls) {
    const hit = projectOnWall(wall, x, z)
    if (hit.dist > 0.55) continue
    const open = floor.openings.some(
      (op) => op.wallId === wall.id && op.kind === 'door' && Math.abs(op.t - hit.t) * wallLength(wall) < op.width / 2,
    )
    if (!open) return true
  }
  return false
}

function blocked(x: number, z: number, floor: Floor) {
  if (wallHit(x, z, floor)) return true
  return floor.furniture.some((item) => {
    const rad = (-item.rot * Math.PI) / 180
    const dx = x - item.x
    const dz = z - item.y
    const lx = dx * Math.cos(rad) - dz * Math.sin(rad)
    const lz = dx * Math.sin(rad) + dz * Math.cos(rad)
    return Math.abs(lx) < item.w / 2 + 0.85 && Math.abs(lz) < item.d / 2 + 0.85
  })
}

function houseBounds(floor: Floor) {
  const xs = floor.walls.flatMap((wall) => [wall.x1, wall.x2])
  const ys = floor.walls.flatMap((wall) => [wall.y1, wall.y2])
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
}

function clearance(floor: Floor, x: number, z: number) {
  let best = 8
  for (const wall of floor.walls) best = Math.min(best, projectOnWall(wall, x, z).dist)
  for (const item of floor.furniture) {
    const rad = (-item.rot * Math.PI) / 180
    const dx = x - item.x
    const dz = z - item.y
    const lx = Math.abs(dx * Math.cos(rad) - dz * Math.sin(rad)) - item.w / 2
    const lz = Math.abs(dx * Math.sin(rad) + dz * Math.cos(rad)) - item.d / 2
    const outside = Math.hypot(Math.max(lx, 0), Math.max(lz, 0))
    best = Math.min(best, outside)
  }
  return best
}

function nearestRoom(floor: Floor, x: number, z: number) {
  let best = floor.rooms[0]
  let dist = Infinity
  for (const room of floor.rooms) {
    const next = Math.hypot(room.cx - x, room.cy - z)
    if (next < dist) {
      dist = next
      best = room
    }
  }
  return best
}

function safePoint(floor: Floor, x: number, z: number) {
  const box = houseBounds(floor)
  const home = nearestRoom(floor, x, z)
  const inside = (px: number, pz: number) =>
    px > box.minX + 1.2 &&
    px < box.maxX - 1.2 &&
    pz > box.minY + 1.2 &&
    pz < box.maxY - 1.2 &&
    (!home || nearestRoom(floor, px, pz)?.id === home.id)
  let best = { x, z, score: blocked(x, z, floor) || !inside(x, z) ? -1 : clearance(floor, x, z) }
  for (let r = 0.5; r <= 8; r += 0.5) {
    for (let i = 0; i < 16; i++) {
      const nx = x + Math.cos((i / 16) * Math.PI * 2) * r
      const nz = z + Math.sin((i / 16) * Math.PI * 2) * r
      if (!inside(nx, nz) || blocked(nx, nz, floor)) continue
      const score = clearance(floor, nx, nz) - r * 0.12
      if (score > best.score) best = { x: nx, z: nz, score }
    }
  }
  return { x: best.x, z: best.z }
}

function indoors(floor: Floor, x: number, z: number) {
  const box = houseBounds(floor)
  return x > box.minX + 0.6 && x < box.maxX - 0.6 && z > box.minY + 0.6 && z < box.maxY - 0.6
}

function wallClear(floor: Floor, x: number, z: number, yaw: number) {
  const room = nearestRoom(floor, x, z)
  let clear = 0
  for (let step = 1; step <= 40; step++) {
    const nx = x + Math.sin(yaw) * step * 0.35
    const nz = z + Math.cos(yaw) * step * 0.35
    if (!indoors(floor, nx, nz) || wallHit(nx, nz, floor) || nearestRoom(floor, nx, nz)?.id !== room?.id) break
    clear++
  }
  return clear
}

function seesFurniture(floor: Floor, x: number, z: number, yaw: number, clear: number) {
  const fx = Math.sin(yaw)
  const fz = Math.cos(yaw)
  const reach = clear * 0.35
  return floor.furniture.some((item) => {
    const dx = item.x - x
    const dz = item.y - z
    const along = dx * fx + dz * fz
    if (along < 1.2 || along > reach) return false
    return Math.abs(dx * fz - dz * fx) < Math.max(item.w, item.d) / 2 + 1.1
  })
}

function viewYaw(floor: Floor, x: number, z: number) {
  let best = 0
  let score = -1
  for (let i = 0; i < 24; i++) {
    const yaw = (i / 24) * Math.PI * 2
    const clear = wallClear(floor, x, z, yaw)
    const next = clear + (seesFurniture(floor, x, z, yaw, clear) ? 14 : 0)
    if (next > score) {
      score = next
      best = yaw
    }
  }
  return best
}

function furnitureGap(item: Furniture, x: number, z: number) {
  const rad = (-item.rot * Math.PI) / 180
  const dx = x - item.x
  const dz = z - item.y
  const lx = Math.abs(dx * Math.cos(rad) - dz * Math.sin(rad)) - item.w / 2
  const lz = Math.abs(dx * Math.sin(rad) + dz * Math.cos(rad)) - item.d / 2
  return Math.hypot(Math.max(lx, 0), Math.max(lz, 0))
}

function entryPose(floor: Floor, x: number, z: number) {
  const room = nearestRoom(floor, x, z)
  const piece = floor.furniture
    .filter((item) => nearestRoom(floor, item.x, item.y)?.id === room?.id)
    .sort((a, b) => b.w * b.d - a.w * a.d)[0]
  const stair = floor.stairs.find((item) => nearestRoom(floor, item.x + item.w / 2, item.y + item.d / 2)?.id === room?.id)
  const focus = piece
    ? { x: piece.x, y: piece.y, gap: (px: number, pz: number) => furnitureGap(piece, px, pz), name: piece.catalogId }
    : stair
      ? { x: stair.x + stair.w / 2, y: stair.y + stair.d / 2, gap: (px: number, pz: number) => Math.hypot(px - (stair.x + stair.w / 2), pz - (stair.y + stair.d / 2)) - 1.2, name: 'stair' }
      : null
  const origin = { x: room?.cx ?? x, z: room?.cy ?? z }
  let stand = safePoint(floor, origin.x, origin.z)
  let best = -1
  for (let ix = -10; ix <= 10; ix++) {
    for (let iz = -10; iz <= 10; iz++) {
      const px = origin.x + ix * 0.5
      const pz = origin.z + iz * 0.5
      if (blocked(px, pz, floor) || !indoors(floor, px, pz) || nearestRoom(floor, px, pz)?.id !== room?.id) continue
      const clear = clearance(floor, px, pz)
      const wallGap = floor.walls.reduce((best, wall) => Math.min(best, projectOnWall(wall, px, pz).dist), 8)
      if (clear < 0.7 || wallGap < 1.7) continue
      let score = clear + wallGap
      if (focus) {
        const gap = focus.gap(px, pz)
        const toward = Math.atan2(focus.x - px, focus.y - pz)
        const view = wallClear(floor, px, pz, toward)
        if (view < 4 || gap < 2.6) continue
        const span = Math.hypot(focus.x - px, focus.y - pz) || 1
        const frontal = Math.max(Math.abs(focus.x - px), Math.abs(focus.y - pz)) / span
        const opening = floor.openings.some((op) => {
          const wall = floor.walls.find((item) => item.id === op.wallId)
          if (!wall) return false
          const p = pointOnWall(wall, op.t)
          const dx = p.x - px
          const dz = p.y - pz
          const along = dx * Math.sin(toward) + dz * Math.cos(toward)
          return along > 1 && Math.abs(dx * Math.cos(toward) - dz * Math.sin(toward)) < 5
        })
        score = view * 0.2 + clear + wallGap * 1.4 + frontal * 22 + (opening ? 4 : 0) + (gap >= 3.4 && gap <= 7 ? 12 : 0) - Math.abs(gap - 5)
      }
      if (score > best) {
        best = score
        stand = { x: px, z: pz }
      }
    }
  }
  let yaw = viewYaw(floor, stand.x, stand.z)
  if (focus) {
    const toward = Math.atan2(focus.x - stand.x, focus.y - stand.z)
    if (focus.gap(stand.x, stand.z) > 2.2 && wallClear(floor, stand.x, stand.z, toward) >= 5) yaw = toward
  }
  return { x: stand.x, z: stand.z, yaw }
}

function surface(finish: Floor['floorFinish']) {
  if (finish !== 'oak') return mat(FLOOR_COLORS[finish], finish === 'marble' ? 0.28 : 0.55)
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  for (let y = 0; y < 256; y += 18) {
    ctx.fillStyle = y % 36 === 0 ? '#c49a62' : '#d2ae78'
    ctx.fillRect(0, y, 256, 17)
    ctx.fillStyle = '#8d6840'
    ctx.fillRect(0, y + 16, 256, 2)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.repeat.set(8, 8)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map, roughness: 0.52 })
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
      pieces.push({ a, b, len: b - a, h: 3.2, y: 1.6 })
      pieces.push({ a, b, len: b - a, h: 2.2, y: 8.9 })
    } else {
      pieces.push({ a, b, len: b - a, h: 2.8, y: 8.6 })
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
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.35, d + 1.2), mat('#8d6b4a', 0.7))
    roof.position.set((minX + maxX) / 2, top + 0.25, (minY + maxY) / 2)
    roof.castShadow = true
    root.add(roof)
    return
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 4, 4), mat('#8d4a32', 0.65))
  roof.position.set((minX + maxX) / 2, top + 2, (minY + maxY) / 2)
  roof.rotation.y = Math.PI / 4
  root.add(roof)
}
