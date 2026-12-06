// Enrutado de flechas a partir de la geometría de draw.io (puntos de paso y puertos de salida/entrada).

const center = (n) => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 })

// Punto del borde del rectángulo en la dirección del punto p (desde el centro)
function perimeterToward(n, p) {
  const c = center(n)
  const dx = p.x - c.x
  const dy = p.y - c.y
  if (dx === 0 && dy === 0) return c
  if (n.kind === 'ellipse') {
    const a = n.w / 2
    const b = n.h / 2
    const t = 1 / Math.sqrt((dx * dx) / (a * a) + (dy * dy) / (b * b))
    return { x: c.x + dx * t, y: c.y + dy * t }
  }
  const sx = dx !== 0 ? n.w / 2 / Math.abs(dx) : Infinity
  const sy = dy !== 0 ? n.h / 2 / Math.abs(dy) : Infinity
  const s = Math.min(sx, sy)
  return { x: c.x + dx * s, y: c.y + dy * s }
}

// Puerto ortogonal: sale en horizontal o vertical hacia p si p está "alineado" con la caja
function orthoPort(n, p) {
  const c = center(n)
  if (p.y >= n.y && p.y <= n.y + n.h) {
    if (n.kind === 'ellipse') {
      const dy = (p.y - c.y) / (n.h / 2)
      const dx = (n.w / 2) * Math.sqrt(Math.max(0, 1 - dy * dy))
      return { x: p.x < c.x ? c.x - dx : c.x + dx, y: p.y }
    }
    return { x: p.x < c.x ? n.x : n.x + n.w, y: p.y }
  }
  if (p.x >= n.x && p.x <= n.x + n.w) {
    if (n.kind === 'ellipse') {
      const dx = (p.x - c.x) / (n.w / 2)
      const dy = (n.h / 2) * Math.sqrt(Math.max(0, 1 - dx * dx))
      return { x: p.x, y: p.y < c.y ? c.y - dy : c.y + dy }
    }
    return { x: p.x, y: p.y < c.y ? n.y : n.y + n.h }
  }
  return perimeterToward(n, p)
}

const fixedPort = (n, f) => ({ x: n.x + f.x * n.w, y: n.y + f.y * n.h })

export function routeEdge(edge, source, target) {
  // Bucle sobre sí mismo
  if (source.id === target.id) {
    const x = source.x + source.w
    const y = source.y + source.h / 2
    return [
      { x, y: y - 6 },
      { x: x + 22, y: y - 6 },
      { x: x + 22, y: y + 16 },
      { x: x - 10, y: y + 16 },
      { x: x - 10, y: source.y + source.h },
    ]
  }

  const pts = edge.points
  if (pts.length) {
    const first = pts[0]
    const last = pts[pts.length - 1]
    const start = edge.exit ? fixedPort(source, edge.exit) : edge.orthogonal ? orthoPort(source, first) : perimeterToward(source, first)
    const end = edge.entry ? fixedPort(target, edge.entry) : edge.orthogonal ? orthoPort(target, last) : perimeterToward(target, last)
    return [start, ...pts, end]
  }

  if (edge.exit || edge.entry || !edge.orthogonal) {
    const start = edge.exit ? fixedPort(source, edge.exit) : perimeterToward(source, center(target))
    const end = edge.entry ? fixedPort(target, edge.entry) : perimeterToward(target, center(source))
    return [start, end]
  }

  // Ortogonal sin puntos intermedios
  const overlapY = [Math.max(source.y, target.y), Math.min(source.y + source.h, target.y + target.h)]
  if (overlapY[0] <= overlapY[1]) {
    const y = (overlapY[0] + overlapY[1]) / 2
    const leftToRight = source.x < target.x
    return [
      { x: leftToRight ? source.x + source.w : source.x, y },
      { x: leftToRight ? target.x : target.x + target.w, y },
    ]
  }
  const overlapX = [Math.max(source.x, target.x), Math.min(source.x + source.w, target.x + target.w)]
  if (overlapX[0] <= overlapX[1]) {
    const x = (overlapX[0] + overlapX[1]) / 2
    const down = source.y < target.y
    return [
      { x, y: down ? source.y + source.h : source.y },
      { x, y: down ? target.y : target.y + target.h },
    ]
  }
  const sc = center(source)
  const tc = center(target)
  const leftToRight = sc.x < tc.x
  const sx = leftToRight ? source.x + source.w : source.x
  const tx = leftToRight ? target.x : target.x + target.w
  const midX = (sx + tx) / 2
  return [
    { x: sx, y: sc.y },
    { x: midX, y: sc.y },
    { x: midX, y: tc.y },
    { x: tx, y: tc.y },
  ]
}

// Elimina puntos repetidos/colineales y redondea esquinas como "rounded=1" de draw.io
export function pathFromPoints(points, radius = 8) {
  const p = points.filter((pt, i) => i === 0 || pt.x !== points[i - 1].x || pt.y !== points[i - 1].y)
  if (p.length < 2) return ''
  let d = `M ${p[0].x} ${p[0].y}`
  for (let i = 1; i < p.length - 1; i++) {
    const prev = p[i - 1]
    const cur = p[i]
    const next = p[i + 1]
    const d1 = Math.hypot(cur.x - prev.x, cur.y - prev.y)
    const d2 = Math.hypot(next.x - cur.x, next.y - cur.y)
    const r = Math.min(radius, d1 / 2, d2 / 2)
    const a = { x: cur.x - ((cur.x - prev.x) / d1) * r, y: cur.y - ((cur.y - prev.y) / d1) * r }
    const b = { x: cur.x + ((next.x - cur.x) / d2) * r, y: cur.y + ((next.y - cur.y) / d2) * r }
    d += ` L ${a.x} ${a.y} Q ${cur.x} ${cur.y} ${b.x} ${b.y}`
  }
  const last = p[p.length - 1]
  d += ` L ${last.x} ${last.y}`
  return d
}

// Punto a una fracción t (0..1) de la longitud total de la polilínea
export function pointAlong(points, t) {
  const segs = []
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const len = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
    segs.push(len)
    total += len
  }
  let target = total * Math.min(1, Math.max(0, t))
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const k = segs[i] ? target / segs[i] : 0
      return {
        x: points[i].x + (points[i + 1].x - points[i].x) * k,
        y: points[i].y + (points[i + 1].y - points[i].y) * k,
      }
    }
    target -= segs[i]
  }
  return points[0]
}

