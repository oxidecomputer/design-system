/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import {
  clusterBoxes,
  contains,
  EPS,
  fmt,
  nums,
  parsePath,
  rectBox,
  SVG_NS,
  type Pt,
} from './svg'

const CORNER_RADIUS = 6
const DOT_RADIUS = 3.25
// marks an edge with no arrowhead that still gets a dot at its source
export const SOURCE_DOT = 'pele-source-dot'

const toward = ([cx, cy]: Pt, [x, y]: Pt): Pt => {
  const k = Math.min(1, CORNER_RADIUS / (Math.hypot(x - cx, y - cy) || 1))
  return [cx + (x - cx) * k, cy + (y - cy) * k]
}

// Pele hardcodes 12px corners as `Q`; pull both ends of each curve toward its
// corner, keeping the following segment on the same leg
function tightenCorners(d: string) {
  const cmds = parsePath(d)
  if (cmds.some(({ c }) => !'MLQC'.includes(c))) return d
  let prev: Pt = [0, 0]
  let prevWasQ = false
  let out = ''
  for (const { c, n } of cmds) {
    const end: Pt = [n[n.length - 2], n[n.length - 1]]
    if (c === 'Q') {
      const corner: Pt = [n[0], n[1]]
      out += `L${toward(corner, prev)}Q${corner} ${toward(corner, end)}`
    } else {
      if (c === 'C' && prevWasQ) out += `L${prev}`
      const pts = []
      for (let i = 0; i < n.length; i += 2) pts.push(`${n[i]},${n[i + 1]}`)
      out += c + pts.join(' ')
    }
    prev = end
    prevWasQ = c === 'Q'
  }
  return out
}

// class, ER, requirement and use case diagrams ignore `curve` and join ports
// with an S-curve; draw it as a right angle with rounded corners, turning
// midway between the control points, like the step edges elsewhere
function squareCurves(d: string) {
  const cmds = parsePath(d)
  if (cmds.some(({ c }) => !'MLC'.includes(c))) return d
  const same = (a: number, b: number) => Math.abs(a - b) < EPS
  let prev: Pt = [0, 0]
  let out = ''
  for (const { c, n } of cmds) {
    const end: Pt = [n[n.length - 2], n[n.length - 1]]
    const [x1, y1, x2, y2] = n
    // `along` is the axis the curve leaves and enters on; it turns at `mid`
    let along: 0 | 1 | undefined
    if (c === 'C' && same(x1, prev[0]) && same(x2, end[0])) along = 1
    else if (c === 'C' && same(y1, prev[1]) && same(y2, end[1])) along = 0
    const across = along === 1 ? 0 : 1
    if (along === undefined || same(end[across], prev[across])) {
      const pts = []
      for (let i = 0; i < n.length; i += 2) pts.push(`${fmt(n[i])},${fmt(n[i + 1])}`)
      out += c + pts.join(' ')
      prev = end
      continue
    }
    const mid = along === 1 ? (y1 + y2) / 2 : (x1 + x2) / 2
    const r = Math.min(
      CORNER_RADIUS,
      Math.abs(mid - prev[along]),
      Math.abs(end[along] - mid),
      Math.abs(end[across] - prev[across]) / 2,
    )
    // a point given as (along, across)
    const pt = (a: number, b: number) =>
      along === 1 ? `${fmt(b)},${fmt(a)}` : `${fmt(a)},${fmt(b)}`
    const da = Math.sign(end[along] - prev[along]) || 1
    const db = Math.sign(end[across] - prev[across])
    out +=
      `L${pt(mid - da * r, prev[across])}` +
      `Q${pt(mid, prev[across])} ${pt(mid, prev[across] + db * r)}` +
      `L${pt(mid, end[across] - db * r)}` +
      `Q${pt(mid, end[across])} ${pt(mid + da * r, end[across])}` +
      `L${pt(end[along], end[across])}`
    prev = end
  }
  return out
}

// node-and-edge diagram types; sequence messages and chart lines are left alone
export const GRAPHS = new Set([
  'flowchart',
  'state',
  'swimlane',
  'agentflow',
  'architecture',
  'class',
  'requirement',
  'usecase',
  'er',
])

// label chips over a cluster take the cluster's fill
function markLabelsOnClusters(svg: Element) {
  const boxes = clusterBoxes(svg)
  if (!boxes.length) return
  for (const label of svg.querySelectorAll('.pele-edge-label')) {
    const r = label.querySelector('rect')
    if (!r) continue
    const { x, y, w, h } = rectBox(r)
    if (boxes.some((b) => contains(b, x + w / 2, y + h / 2))) {
      label.classList.add('pele-on-cluster')
    }
  }
}

// push a filled triangular arrowhead into the box it points at by the dot
// radius, so it overlaps the border as the source dot does, and extend that
// end of the line to meet it. Hollow heads (UML inheritance) stay outside,
// where the border can't show through them.
function indentArrow(path: Element, marker: Element) {
  const p = nums(marker.getAttribute('d'))
  const d = path.getAttribute('d') ?? ''
  const pts = nums(d)
  const fill = marker.getAttribute('fill')
  if (p.length !== 6 || pts.length < 4 || !fill || fill === 'none') return false
  const dx = p[0] - (p[2] + p[4]) / 2
  const dy = p[1] - (p[3] + p[5]) / 2
  const len = Math.hypot(dx, dy) || 1
  const [ix, iy] = [(dx / len) * DOT_RADIUS, (dy / len) * DOT_RADIUS]
  const t = marker.getAttribute('transform')
  marker.setAttribute('transform', `translate(${fmt(ix)},${fmt(iy)})${t ? ` ${t}` : ''}`)
  const [sx, sy] = pts
  const [ex, ey] = pts.slice(-2)
  const atStart = Math.hypot(p[0] - sx, p[1] - sy) < Math.hypot(p[0] - ex, p[1] - ey)
  path.setAttribute(
    'd',
    atStart
      ? d.replace(/^M\s*-?[\d.]+,\s*-?[\d.]+/, `M${fmt(sx + ix)},${fmt(sy + iy)}`)
      : d.replace(/-?[\d.]+,\s*-?[\d.]+\s*$/, `${fmt(ex + ix)},${fmt(ey + iy)}`),
  )
  return true
}

// tighter corners, a dot where a one-way edge leaves its source, arrowheads
// set into their boxes, and label chips that match what's under them. Dots
// and arrowheads go in a layer above the nodes.
export function decorateEdges(svg: Element) {
  markLabelsOnClusters(svg)
  const ends = document.createElementNS(SVG_NS, 'g')
  ends.setAttribute('class', 'pele-edge-ends')
  // markers inherit stroke and fill from the edges layer
  const edgesLayer = svg.querySelector('.pele-edges')
  for (const a of ['fill', 'stroke', 'stroke-linecap']) {
    const v = edgesLayer?.getAttribute(a)
    if (v) ends.setAttribute(a, v)
  }
  // edges fanning out of one port start a few px apart; one dot covers them.
  // A state diagram's start node is already a dot, so it counts as placed.
  const placed: Pt[] = [...svg.querySelectorAll('.pele-state-start')].map(
    (n) => nums(n.getAttribute('transform')?.match(/translate\(([^)]*)\)/)?.[1]) as Pt,
  )
  for (const edge of svg.querySelectorAll('.pele-edge')) {
    const path = edge.querySelector('path:not(.pele-marker)')
    const d = path?.getAttribute('d')
    if (!path || !d) continue
    if (d.includes('Q')) path.setAttribute('d', tightenCorners(d))
    else if (d.includes('C')) path.setAttribute('d', squareCurves(d))
    const pts = nums(d)
    if (pts.length < 4) continue
    const [x, y] = pts
    const markers = [...edge.querySelectorAll('.pele-marker')]
    // a dot goes on edges with one arrowhead, at the far end from it
    let dotted = edge.classList.contains(SOURCE_DOT)
    if (markers.length === 1) {
      const [tx, ty] = nums(markers[0].getAttribute('d'))
      const [ex, ey] = pts.slice(-2)
      dotted = Math.hypot(x - tx, y - ty) > Math.hypot(ex - tx, ey - ty)
    }
    for (const m of markers) if (indentArrow(path, m)) ends.append(m)
    if (!dotted) continue
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < DOT_RADIUS * 3)) continue
    placed.push([x, y])
    const dot = document.createElementNS(SVG_NS, 'circle')
    dot.setAttribute('cx', `${x}`)
    dot.setAttribute('cy', `${y}`)
    dot.setAttribute('r', `${DOT_RADIUS}`)
    ends.append(dot)
  }
  // beside the edges layer, so a wrapper transform (architecture) applies to both
  const layer = edgesLayer?.parentElement ?? svg
  layer.append(ends)
}
