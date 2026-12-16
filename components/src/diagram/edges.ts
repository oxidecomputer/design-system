/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

const SVG_NS = 'http://www.w3.org/2000/svg'
const CORNER_RADIUS = 6
const DOT_RADIUS = 3.25

type Pt = [number, number]
const toward = ([cx, cy]: Pt, [x, y]: Pt): Pt => {
  const k = Math.min(1, CORNER_RADIUS / (Math.hypot(x - cx, y - cy) || 1))
  return [cx + (x - cx) * k, cy + (y - cy) * k]
}

// Pele hardcodes 12px corners as `Q`; pull both ends of each curve toward its
// corner. Following segments start from the new end but stay on the same leg.
function tightenCorners(d: string) {
  const cmds = [...d.matchAll(/([MLQC])([^MLQC]*)/g)].map(([, c, args]) => ({
    c,
    n: args
      .trim()
      .split(/[\s,]+/)
      .map(Number),
  }))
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

// node-and-edge diagrams; sequence messages and chart lines are left alone
const GRAPHS = [
  'flowchart',
  'state',
  'swimlane',
  'agentflow',
  'architecture',
  'class',
  'requirement',
  'usecase',
]
  .map((t) => `svg.pele-${t}`)
  .join(',')

const num = (el: Element, attr: string) => Number(el.getAttribute(attr))

// Pele fills label chips with the page background; a label sitting on a
// cluster should take the cluster's fill instead. Cluster and label rects
// share the SVG's coordinates, so compare the label's centre with each box.
function markLabelsOnClusters(svg: Element) {
  const boxes = [...svg.querySelectorAll('.pele-cluster > rect')].map((r) => ({
    x: num(r, 'x'),
    y: num(r, 'y'),
    w: num(r, 'width'),
    h: num(r, 'height'),
  }))
  if (!boxes.length) return
  for (const label of svg.querySelectorAll('.pele-edge-label')) {
    const r = label.querySelector('rect')
    if (!r) continue
    const cx = num(r, 'x') + num(r, 'width') / 2
    const cy = num(r, 'y') + num(r, 'height') / 2
    if (boxes.some((b) => cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h)) {
      label.classList.add('pele-on-cluster')
    }
  }
}

// tighter corners, a dot where a one-way edge leaves its source (drawn in a
// top layer so nodes don't cover it), and label chips that match what's under them
export function decorateEdges(el: HTMLElement) {
  const svg = el.querySelector(GRAPHS)
  if (!svg) return
  markLabelsOnClusters(svg)
  const dots = document.createElementNS(SVG_NS, 'g')
  dots.setAttribute('class', 'pele-edge-dots')
  // edges fanning out of one port start a few px apart; one dot covers them
  const placed: Pt[] = []
  for (const edge of svg.querySelectorAll('.pele-edge')) {
    const path = edge.querySelector('path:not(.pele-marker)')
    const d = path?.getAttribute('d')
    if (!path || !d) continue
    if (d.includes('Q')) path.setAttribute('d', tightenCorners(d))
    const markers = edge.querySelectorAll('.pele-marker')
    if (markers.length !== 1) continue
    const nums = d.match(/-?[\d.]+/g)?.map(Number) ?? []
    const marker = markers[0]
      .getAttribute('d')
      ?.match(/-?[\d.]+/g)
      ?.map(Number)
    if (nums.length < 4 || !marker) continue
    const end: Pt = [nums[nums.length - 2], nums[nums.length - 1]]
    const near = (p: Pt) => Math.hypot(p[0] - marker[0], p[1] - marker[1])
    // class relations draw from the arrowhead and stop short of the source
    // box, so a dot there would float; only mark edges drawn source-first
    const [x, y] = [nums[0], nums[1]]
    if (near([x, y]) < near(end)) continue
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < DOT_RADIUS * 3)) continue
    placed.push([x, y])
    const dot = document.createElementNS(SVG_NS, 'circle')
    dot.setAttribute('cx', `${x}`)
    dot.setAttribute('cy', `${y}`)
    dot.setAttribute('r', `${DOT_RADIUS}`)
    dots.append(dot)
  }
  // beside the edges layer, so a wrapper transform (architecture) applies to both
  const layer = svg.querySelector('.pele-edges')?.parentElement ?? svg
  layer.append(dots)
}
