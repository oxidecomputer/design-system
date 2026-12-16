/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import type { StateModel } from 'pele/lazy'

import { EPS, fmt, nums } from './svg'

// `keep` gains `drop`'s arrowhead at its start; when both are straight and
// parallel, `keep` moves halfway towards `drop` so it sits between the ports
function mergeInto(keep: Element, drop: Element) {
  const path = keep.querySelector('path:not(.pele-marker)')
  const marker = drop.querySelector('.pele-marker')
  const p = nums(path?.getAttribute('d'))
  const m = nums(marker?.getAttribute('d'))
  if (!path || !marker || p.length < 4 || m.length !== 6) return

  const other = nums(drop.querySelector('path:not(.pele-marker)')?.getAttribute('d'))
  if (p.length === 4 && other.length === 4) {
    const vertical = Math.abs(p[0] - p[2]) < EPS && Math.abs(other[0] - other[2]) < EPS
    const horizontal = Math.abs(p[1] - p[3]) < EPS && Math.abs(other[1] - other[3]) < EPS
    if (vertical) p[0] = p[2] = (p[0] + other[0]) / 2
    if (horizontal) p[1] = p[3] = (p[1] + other[1]) / 2
  }

  // the arrowhead's tip goes where `keep` starts; the line starts at its base
  const [sx, sy, nx, ny] = p
  const dx = m[0] - (m[2] + m[4]) / 2
  const dy = m[1] - (m[3] + m[5]) / 2
  const len = Math.hypot(dx, dy)
  const seg = Math.hypot(nx - sx, ny - sy) || 1
  const q = m.map((v, i) => fmt(v + (i % 2 ? sy - m[1] : sx - m[0])))
  marker.setAttribute('d', `M${q[0]},${q[1]}L${q[2]},${q[3]}L${q[4]},${q[5]}Z`)
  p[0] = sx + ((nx - sx) / seg) * len
  p[1] = sy + ((ny - sy) / seg) * len
  path.setAttribute(
    'd',
    p.length === 4
      ? `M${fmt(p[0])},${fmt(p[1])}L${fmt(p[2])},${fmt(p[3])}`
      : (path.getAttribute('d') ?? '').replace(
          /^M\s*-?[\d.]+,\s*-?[\d.]+/,
          `M${fmt(p[0])},${fmt(p[1])}`,
        ),
  )
  keep.append(marker)
  drop.remove()
}

// an unlabelled transition and its reverse become one two-way edge
export function decorateState(svg: Element, model?: StateModel) {
  if (!model) return
  const edges = [...svg.querySelectorAll('.pele-edges > .pele-edge')]
  // edge order follows the model's relations; anything else, leave alone
  if (edges.length !== model.relations.length) return
  const seen = new Map<string, Element>()
  model.relations.forEach(({ id1, id2, relationTitle }, i) => {
    if (relationTitle || id1 === id2) return
    const reverse = seen.get(`${id2}\n${id1}`)
    if (reverse) {
      mergeInto(reverse, edges[i])
      seen.delete(`${id2}\n${id1}`)
    } else seen.set(`${id1}\n${id2}`, edges[i])
  })
}
