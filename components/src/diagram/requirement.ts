/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import { SOURCE_DOT } from './edges'
import { fmt, num, nums, type Pt } from './svg'

// the filled arrowhead Pele draws on flowchart edges
const ARROW_LENGTH = 8
const ARROW_HALF = 3.36

// `contains`: the ⊕ at the source becomes the usual source dot, so the
// edge starts at the box edge rather than below the circle
function dotContains(edge: Element) {
  const circle = edge.querySelector('circle.pele-marker')
  const path = edge.querySelector('path:not(.pele-marker)')
  const d = path?.getAttribute('d')
  if (!circle || !path || !d) return
  const [cx, cy, r] = ['cx', 'cy', 'r'].map((a) => num(circle, a))
  const pts = nums(d)
  const [x, y] = pts
  // Pele draws the ⊕ at the path's start; leave anything else alone
  if (
    Math.hypot(x - cx, y - cy) >
    Math.hypot(pts[pts.length - 2] - cx, pts[pts.length - 1] - cy)
  )
    return
  const k = r / (Math.hypot(x - cx, y - cy) || 1)
  const edgeX = cx - (x - cx) * k
  const edgeY = cy - (y - cy) * k
  path.setAttribute(
    'd',
    d.replace(/^M\s*-?[\d.]+,-?[\d.]+/, `M${fmt(edgeX)},${fmt(edgeY)}`),
  )
  for (const m of edge.querySelectorAll('.pele-marker')) m.remove()
  edge.classList.add(SOURCE_DOT)
}

// open `>` arrowheads become filled ones, tip unmoved
function fillArrow(marker: Element) {
  const p = nums(marker.getAttribute('d'))
  if (p.length !== 6) return
  const tip: Pt = [p[2], p[3]]
  const dx = tip[0] - (p[0] + p[4]) / 2
  const dy = tip[1] - (p[1] + p[5]) / 2
  const len = Math.hypot(dx, dy) || 1
  const [ux, uy] = [dx / len, dy / len]
  const bx = tip[0] - ux * ARROW_LENGTH
  const by = tip[1] - uy * ARROW_LENGTH
  marker.setAttribute(
    'd',
    `M${fmt(tip[0])},${fmt(tip[1])}` +
      `L${fmt(bx - uy * ARROW_HALF)},${fmt(by + ux * ARROW_HALF)}` +
      `L${fmt(bx + uy * ARROW_HALF)},${fmt(by - ux * ARROW_HALF)}Z`,
  )
  marker.setAttribute('fill', 'var(--_l)')
  marker.setAttribute('stroke', 'none')
}

export function decorateRequirement(svg: Element) {
  for (const edge of svg.querySelectorAll('.pele-edge')) {
    if (edge.classList.contains('pele-relationship-contains')) dotContains(edge)
    else for (const m of edge.querySelectorAll('path.pele-marker')) fillArrow(m)
  }
}
