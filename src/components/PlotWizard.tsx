import { useState } from 'react'
import { CITY_PRESETS, defaultPlot, envelope, envelopeArea } from '../model/setbacks'
import type { Plot, PlotType, Side } from '../model/types'
import { listProjects } from '../storage'
import { useStore } from '../store'

const SIDES: Side[] = ['north', 'south', 'east', 'west']

export function PlotWizard() {
  const start = useStore((s) => s.start)
  const load = useStore((s) => s.load)
  const [plot, setPlot] = useState<Plot>(defaultPlot())
  const box = envelope(plot)

  const patch = (partial: Partial<Plot>) => setPlot((cur) => ({ ...cur, ...partial }))

  return (
    <main className="wizard">
      <section className="card">
        <div>
        <h1>House designer</h1>
        <p>Set the plot, start from a furnished 2BHK, then edit walls and walk the house. Guidance only, not a permit drawing.</p>
        <div className="grid">
          <label>
            Width
            <input type="number" value={plot.width} onChange={(e) => patch({ width: Number(e.target.value) })} />
          </label>
          <label>
            Depth
            <input type="number" value={plot.depth} onChange={(e) => patch({ depth: Number(e.target.value) })} />
          </label>
          <label>
            Units
            <select value={plot.units} onChange={(e) => patch({ units: e.target.value as Plot['units'] })}>
              <option value="ft">Feet</option>
              <option value="m">Metres</option>
            </select>
          </label>
          <label>
            Plot type
            <select
              value={plot.type}
              onChange={(e) => {
                const type = e.target.value as PlotType
                const roads =
                  type === 'middle'
                    ? { north: false, south: true, east: false, west: false }
                    : type === 'end'
                      ? { north: false, south: true, east: true, west: true }
                      : { north: false, south: true, east: true, west: false }
                patch({ type, roads })
              }}
            >
              <option value="corner">Corner</option>
              <option value="middle">Middle</option>
              <option value="end">End</option>
            </select>
          </label>
          <label>
            City
            <select
              value={plot.city}
              onChange={(e) => {
                const city = e.target.value
                patch({ city, ...CITY_PRESETS[city] })
              }}
            >
              {Object.keys(CITY_PRESETS).map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </label>
          <label>
            Floors
            <input type="number" min={1} max={3} value={plot.floors} onChange={(e) => patch({ floors: Number(e.target.value) })} />
          </label>
        </div>
        <fieldset>
          <legend>Road sides</legend>
          {SIDES.map((side) => (
            <label key={side} className="check">
              <input
                type="checkbox"
                checked={plot.roads[side]}
                onChange={(e) => patch({ roads: { ...plot.roads, [side]: e.target.checked } })}
              />
              {side}
            </label>
          ))}
        </fieldset>
        <div className="grid">
          {(
            [
              ['front', 'Front setback'],
              ['side', 'Side setback'],
              ['rear', 'Rear setback'],
              ['coverage', 'Coverage %'],
              ['far', 'FAR'],
              ['maxHeight', 'Max height ft'],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <input type="number" step="0.1" value={plot[key]} onChange={(e) => patch({ [key]: Number(e.target.value) })} />
            </label>
          ))}
        </div>
        <p className="muted">
          Buildable {box.w.toFixed(1)} x {box.d.toFixed(1)} ft, {envelopeArea(plot).toFixed(0)} sq ft. Open space stays outside
          the dashed box.
        </p>
        <div className="row">
          <button
            type="button"
            className="primary"
            onClick={() => {
              sessionStorage.removeItem('hd-new')
              start(plot)
            }}
          >
            Start designing
          </button>
          <button
            type="button"
            onClick={async () => {
              sessionStorage.removeItem('hd-new')
              const all = await listProjects()
              if (all[0]) load(all[0])
            }}
          >
            Open last project
          </button>
        </div>
        </div>
        <aside className="preview">
          <svg viewBox={`-2 -2 ${plot.width + 4} ${plot.depth + 4}`}>
            <rect x={0} y={0} width={plot.width} height={plot.depth} fill="#e4d3b4" stroke="#8a6a45" strokeWidth="0.2" />
            <rect x={box.x} y={box.y} width={box.w} height={box.d} fill="#fff8ea" stroke="#b5523a" strokeDasharray="0.8 0.5" strokeWidth="0.15" />
            <text x={plot.width / 2} y={-0.4} textAnchor="middle" fontSize="1.6" fill="#5b666c">N</text>
          </svg>
          <p className="muted">
            {plot.width} x {plot.depth} ft {plot.type} plot. Dashed box is the buildable area.
          </p>
        </aside>
      </section>
    </main>
  )
}
