import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { routeEdge, pathFromPoints, pointAlong } from './edgeRouting'

const PAD = 60
const GRID = 28

export default function DiagramView({ diagram, notes, onAnnotate }) {
  const { nodes, edges, bounds } = diagram
  const svgRef = useRef(null)
  const [view, setView] = useState(null) // {x, y, k}
  const [selected, setSelected] = useState(null)
  const [query, setQuery] = useState('')
  const [hidden, setHidden] = useState(() => new Set())
  const drag = useRef(null)

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])

  const routed = useMemo(
    () =>
      edges.map((e) => {
        const pts = routeEdge(e, nodeById.get(e.source), nodeById.get(e.target))
        return {
          ...e,
          pts,
          d: pathFromPoints(pts),
          labelPts: e.labels.map((l) => ({ ...l, at: pointAlong(pts, (l.pos + 1) / 2) })),
        }
      }),
    [edges, nodeById],
  )

  const categories = useMemo(() => {
    const map = new Map()
    for (const n of nodes) {
      const c = map.get(n.category.key) ?? { ...n.category, fill: n.fill, count: 0 }
      c.count++
      map.set(n.category.key, c)
    }
    return [...map.values()]
  }, [nodes])

  const fit = () => {
    const svg = svgRef.current
    if (!svg) return
    const { width, height } = svg.getBoundingClientRect()
    if (!width || !height) return false
    const w = bounds.maxX - bounds.minX + PAD * 2
    const h = bounds.maxY - bounds.minY + PAD * 2
    // En pantallas estrechas el diagrama completo quedaría ilegible: se abre con un zoom mínimo y centrado
    const k = Math.max(Math.min(width / w, height / h, 1.6), width < 700 ? 0.6 : 0)
    setView({
      k,
      x: (width - w * k) / 2 - (bounds.minX - PAD) * k,
      y: (height - h * k) / 2 - (bounds.minY - PAD) * k,
    })
  }

  // Al montar, el lienzo puede medir 0 o un tamaño provisional (antes de cargar los estilos).
  // Se vuelve a centrar cada vez que cambia su tamaño, mientras el usuario no haya movido el diagrama.
  const userMoved = useRef(false)
  useLayoutEffect(() => {
    userMoved.current = false
    fit()
    const ro = new ResizeObserver(() => {
      if (!userMoved.current) fit()
    })
    ro.observe(svgRef.current)
    return () => ro.disconnect()
  }, [bounds]) // eslint-disable-line react-hooks/exhaustive-deps

  // Zoom con la rueda, centrado en el cursor
  useEffect(() => {
    const svg = svgRef.current
    const onWheel = (ev) => {
      ev.preventDefault()
      userMoved.current = true
      const rect = svg.getBoundingClientRect()
      const mx = ev.clientX - rect.left
      const my = ev.clientY - rect.top
      setView((v) => {
        const k = Math.min(4, Math.max(0.2, v.k * Math.exp(-ev.deltaY * 0.0015)))
        return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k }
      })
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [])

  // Gestos: arrastrar con un dedo/ratón, pellizcar con dos dedos para hacer zoom
  const pointers = useRef(new Map())
  const pinch = useRef(null)

  const startPinch = () => {
    const [a, b] = [...pointers.current.values()]
    const rect = svgRef.current.getBoundingClientRect()
    pinch.current = {
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mx: (a.x + b.x) / 2 - rect.left,
      my: (a.y + b.y) / 2 - rect.top,
      view,
    }
  }

  const onPointerDown = (ev) => {
    ev.currentTarget.setPointerCapture(ev.pointerId)
    pointers.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
    if (pointers.current.size === 2) {
      drag.current = null
      startPinch()
    } else if (pointers.current.size === 1) {
      drag.current = { sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y, moved: false }
    }
  }
  const onPointerMove = (ev) => {
    if (!pointers.current.has(ev.pointerId)) return
    pointers.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })

    const p = pinch.current
    if (p && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const rect = svgRef.current.getBoundingClientRect()
      const mx = (a.x + b.x) / 2 - rect.left
      const my = (a.y + b.y) / 2 - rect.top
      const k = Math.min(4, Math.max(0.15, (p.view.k * Math.hypot(a.x - b.x, a.y - b.y)) / p.dist))
      // El punto del diagrama que estaba bajo los dedos sigue bajo los dedos
      const wx = (p.mx - p.view.x) / p.view.k
      const wy = (p.my - p.view.y) / p.view.k
      userMoved.current = true
      setView({ k, x: mx - wx * k, y: my - wy * k })
      return
    }

    const d = drag.current
    if (!d) return
    const dx = ev.clientX - d.sx
    const dy = ev.clientY - d.sy
    if (Math.abs(dx) + Math.abs(dy) > 6) d.moved = true
    if (d.moved) {
      userMoved.current = true
      setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }))
    }
  }
  const onPointerUp = (ev) => {
    pointers.current.delete(ev.pointerId)
    if (pinch.current) {
      // Al levantar un dedo tras pellizcar no se selecciona nada ni se arrastra de golpe
      if (pointers.current.size < 2) pinch.current = null
      drag.current = null
      if (pointers.current.size === 1) {
        const [rest] = [...pointers.current.values()]
        drag.current = { sx: rest.x, sy: rest.y, vx: view.x, vy: view.y, moved: true }
      }
      return
    }
    const d = drag.current
    drag.current = null
    if (d && !d.moved) {
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-node]')
      setSelected(el ? el.getAttribute('data-node') : null)
    }
  }

  const q = query.trim().toLowerCase()
  const matches = (n) => q && n.text.toLowerCase().includes(q)
  const isVisible = (n) => !hidden.has(n.category.key)

  const related = useMemo(() => {
    if (!selected) return null
    const ids = new Set([selected])
    for (const e of edges) {
      if (e.source === selected) ids.add(e.target)
      if (e.target === selected) ids.add(e.source)
    }
    return ids
  }, [selected, edges])

  const selectedNode = selected ? nodeById.get(selected) : null
  const label = (n) => n.text.replace(/\n/g, ' · ')
  const connections = selectedNode
    ? edges
        .filter((e) => e.source === selected || e.target === selected)
        .map((e) => {
          const outgoing = e.source === selected
          const other = nodeById.get(outgoing ? e.target : e.source)
          return { id: e.id, outgoing, other, text: e.labels.map((l) => l.text).join(' / '), self: e.source === e.target, bidirectional: e.bidirectional }
        })
    : []
  const nodeNotes = selectedNode
    ? notes.filter((n) => n.character && selectedNode.text.toLowerCase().includes(n.character.toLowerCase()))
    : []

  const toggleCategory = (key) =>
    setHidden((h) => {
      const next = new Set(h)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })

  return (
    <div className="diagram">
      <div className="diagram-toolbar">
        <input
          className="search"
          placeholder="Buscar en el diagrama…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="legend">
          {categories.map((c) => (
            <button
              key={c.key}
              className={`legend-item ${hidden.has(c.key) ? 'off' : ''}`}
              onClick={() => toggleCategory(c.key)}
              title={hidden.has(c.key) ? 'Mostrar' : 'Ocultar'}
            >
              <span className="swatch" style={{ background: c.fill ?? 'transparent' }} />
              {c.label} <small>{c.count}</small>
            </button>
          ))}
        </div>
        <button className="btn ghost" onClick={() => { userMoved.current = false; fit() }}>Centrar</button>
      </div>

      <div className="diagram-body">
        <svg
          ref={svgRef}
          className="canvas"
          style={view ? { backgroundSize: `${GRID * view.k}px ${GRID * view.k}px`, backgroundPosition: `${view.x}px ${view.y}px` } : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 L3,5 z" className="arrow-head" />
            </marker>
            <marker id="arrow-hi" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 L3,5 z" className="arrow-head hi" />
            </marker>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          {view && (
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {routed.map((e) => {
                const s = nodeById.get(e.source)
                const t = nodeById.get(e.target)
                if (!isVisible(s) || !isVisible(t)) return null
                const hi = selected && (e.source === selected || e.target === selected)
                const dim = selected && !hi
                return (
                  <g key={e.id} className={`edge ${hi ? 'hi' : ''} ${dim ? 'dim' : ''}`}>
                    <path
                      d={e.d}
                      markerEnd={`url(#${hi ? 'arrow-hi' : 'arrow'})`}
                      markerStart={e.bidirectional ? `url(#${hi ? 'arrow-hi' : 'arrow'})` : undefined}
                    />
                    {e.labelPts.map((l, i) => (
                      <text key={i} x={l.at.x} y={l.at.y} className="edge-label">
                        {l.text}
                      </text>
                    ))}
                  </g>
                )
              })}
              {nodes.filter(isVisible).map((n) => {
                const dim = (related && !related.has(n.id)) || (q && !matches(n))
                const cls = `node ${n.kind} ${dim ? 'dim' : ''} ${selected === n.id ? 'selected' : ''} ${matches(n) ? 'match' : ''}`
                return (
                  <g key={n.id} className={cls} data-node={n.id}>
                    {n.kind === 'ellipse' ? (
                      <ellipse cx={n.x + n.w / 2} cy={n.y + n.h / 2} rx={n.w / 2} ry={n.h / 2} fill={n.fill} stroke={n.stroke} />
                    ) : n.kind === 'rect' ? (
                      <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={6} fill={n.fill} stroke={n.stroke} />
                    ) : null}
                    <foreignObject x={n.x - 10} y={n.y} width={n.w + 20} height={n.h} overflow="visible">
                      <div className={`node-text ${n.bigLabel ? 'big' : ''}`} style={{ color: n.fontColor ?? '#e8e2c8' }}>
                        {n.text}
                      </div>
                    </foreignObject>
                  </g>
                )
              })}
            </g>
          )}
        </svg>

        {selectedNode && (
          <aside className="side-panel">
            <button className="close" onClick={() => setSelected(null)} aria-label="Cerrar">×</button>
            <span className="tag" style={{ background: selectedNode.fill }}>{selectedNode.category.label}</span>
            <h2>{label(selectedNode)}</h2>

            <h3>Conexiones</h3>
            {connections.length === 0 && <p className="muted">Sin conexiones.</p>}
            <ul className="connections">
              {connections.map((c) => (
                <li key={c.id}>
                  <button className="link" onClick={() => setSelected(c.other.id)}>
                    {c.self ? '↻ ' : c.bidirectional ? '↔ ' : c.outgoing ? '→ ' : '← '}
                    {c.self ? 'Sí mismo' : label(c.other)}
                  </button>
                  {c.text && <em> — {c.text}</em>}
                </li>
              ))}
            </ul>

            <h3>Anotaciones ({nodeNotes.length})</h3>
            {nodeNotes.length === 0 && <p className="muted">Aún no hay anotaciones sobre esto.</p>}
            <ul className="mini-notes">
              {nodeNotes.map((n) => (
                <li key={n.id}>
                  {n.season && <span className="ep">T{n.season}{n.episode ? `E${String(n.episode).padStart(2, '0')}` : ''}</span>}
                  {n.text}
                </li>
              ))}
            </ul>
            <button className="btn" onClick={() => onAnnotate(selectedNode.text.split('\n')[0])}>
              + Anotar sobre esto
            </button>
          </aside>
        )}
      </div>
      <p className="hint">
        <span className="hint-desktop">Arrastra para mover · rueda para hacer zoom · haz clic en un elemento para ver sus conexiones</span>
        <span className="hint-touch">Arrastra para mover · pellizca para hacer zoom · toca un elemento para ver sus conexiones</span>
      </p>
    </div>
  )
}
