import { categoryFor } from './categories'

// Convierte el XML de draw.io en { nodes, edges, bounds } con coordenadas absolutas.

function parseStyle(style = '') {
  const out = {}
  for (const part of style.split(';')) {
    if (!part) continue
    const i = part.indexOf('=')
    if (i === -1) out[part] = true
    else out[part.slice(0, i)] = part.slice(i + 1)
  }
  return out
}

// Los "value" de draw.io son HTML (<div>, <br>, <font>...). Lo pasamos a texto plano con saltos de línea.
function htmlToText(html = '') {
  if (!html) return ''
  const withBreaks = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<div[^>]*>/gi, '\n')
    .replace(/<\/div>/gi, '')
  const doc = new DOMParser().parseFromString(`<body>${withBreaks}</body>`, 'text/html')
  return doc.body.textContent
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n')
}

const num = (v, d = 0) => (v == null || v === '' ? d : Number(v))

export function parseDrawio(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const cells = [...doc.getElementsByTagName('mxCell')]
  const byId = new Map(cells.map((c) => [c.getAttribute('id'), c]))

  const geomOf = (cell) => {
    const g = [...cell.children].find((n) => n.tagName === 'mxGeometry')
    return g
  }

  // Posición absoluta: suma la de los padres que sean vértices (grupos)
  const absCache = new Map()
  const absPos = (id) => {
    if (absCache.has(id)) return absCache.get(id)
    const cell = byId.get(id)
    let res = { x: 0, y: 0 }
    if (cell && cell.getAttribute('vertex') === '1') {
      const g = geomOf(cell)
      const parent = absPos(cell.getAttribute('parent'))
      res = { x: parent.x + num(g?.getAttribute('x')), y: parent.y + num(g?.getAttribute('y')) }
    }
    absCache.set(id, res)
    return res
  }

  const nodes = []
  const nodeById = new Map()
  const edgeLabels = new Map() // edgeId -> [{text, x}]

  for (const cell of cells) {
    if (cell.getAttribute('vertex') !== '1') continue
    const style = parseStyle(cell.getAttribute('style'))
    const parentId = cell.getAttribute('parent')
    const parent = byId.get(parentId)

    // Etiquetas de flecha guardadas como celdas hijas de la flecha
    if (style.edgeLabel && parent?.getAttribute('edge') === '1') {
      const g = geomOf(cell)
      const list = edgeLabels.get(parentId) ?? []
      list.push({ text: htmlToText(cell.getAttribute('value')), pos: num(g?.getAttribute('x')) })
      edgeLabels.set(parentId, list)
      continue
    }
    if (style.group) continue

    const g = geomOf(cell)
    const { x, y } = absPos(cell.getAttribute('id'))
    const text = htmlToText(cell.getAttribute('value'))
    const w = num(g?.getAttribute('width'))
    const h = num(g?.getAttribute('height'))

    // Texto sin caja dentro de un grupo: se fusiona con la forma del grupo (p. ej. "ISLA")
    if (style.strokeColor === 'none' && style.fillColor === 'none') {
      nodes.push({ id: cell.getAttribute('id'), kind: 'text', parentId, text, x, y, w, h, category: categoryFor(null) })
      continue
    }

    const node = {
      id: cell.getAttribute('id'),
      kind: style.ellipse ? 'ellipse' : 'rect',
      parentId,
      text,
      x, y, w, h,
      fill: style.fillColor,
      stroke: style.strokeColor,
      fontColor: style.fontColor,
      category: categoryFor(style.fillColor),
    }
    nodes.push(node)
    nodeById.set(node.id, node)
  }

  // Si un grupo tiene forma + texto suelto, el texto pasa a ser la etiqueta de la forma
  const merged = new Set()
  for (const t of nodes.filter((n) => n.kind === 'text')) {
    const sibling = nodes.find((n) => n.kind !== 'text' && n.parentId === t.parentId && t.parentId !== '1')
    if (sibling && !sibling.text) {
      sibling.text = t.text
      sibling.bigLabel = true
      merged.add(t.id)
    }
  }
  // Los textos sueltos que no se han fusionado se conservan como notas de texto en el lienzo
  const finalNodes = nodes.filter((n) => !merged.has(n.id))

  const edges = []
  for (const cell of cells) {
    if (cell.getAttribute('edge') !== '1') continue
    const style = parseStyle(cell.getAttribute('style'))
    const source = nodeById.get(cell.getAttribute('source'))
    const target = nodeById.get(cell.getAttribute('target'))
    if (!source || !target) continue
    // draw.io no dibuja una flecha de un elemento a sí mismo con estilo ortogonal y sin puntos de paso
    // (suele quedar así al reconectar una flecha): se omite para que la web coincida con el editor
    if (source === target && style.edgeStyle === 'orthogonalEdgeStyle' && !cell.querySelector('Array[as="points"]')) continue
    const g = geomOf(cell)
    const arr = g ? [...g.children].find((n) => n.tagName === 'Array' && n.getAttribute('as') === 'points') : null
    const points = arr
      ? [...arr.children].map((p) => ({ x: num(p.getAttribute('x')), y: num(p.getAttribute('y')) }))
      : []
    const labels = []
    const ownLabel = htmlToText(cell.getAttribute('value'))
    if (ownLabel) labels.push({ text: ownLabel, pos: num(g?.getAttribute('x')) })
    labels.push(...(edgeLabels.get(cell.getAttribute('id')) ?? []))

    edges.push({
      id: cell.getAttribute('id'),
      source: source.id,
      target: target.id,
      points,
      labels,
      orthogonal: style.edgeStyle === 'orthogonalEdgeStyle',
      exit: style.exitX != null ? { x: num(style.exitX), y: num(style.exitY) } : null,
      entry: style.entryX != null ? { x: num(style.entryX), y: num(style.entryY) } : null,
      bidirectional: style.startArrow && style.startArrow !== 'none',
    })
  }

  const xs = finalNodes.flatMap((n) => [n.x, n.x + n.w]).concat(edges.flatMap((e) => e.points.map((p) => p.x)))
  const ys = finalNodes.flatMap((n) => [n.y, n.y + n.h]).concat(edges.flatMap((e) => e.points.map((p) => p.y)))
  const bounds = xs.length
    ? { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
    : { minX: 0, minY: 0, maxX: 100, maxY: 100 }

  return { nodes: finalNodes, edges, bounds }
}
