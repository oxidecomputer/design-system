/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import { fmt } from './svg'

// inner radius as a share of the outer, leaving room for Pele's in-slice labels
const RING = 0.6
// px between neighbouring slices, constant across the ring's width
const GAP = 2

const SLICE =
  /^M0,0L(-?[\d.]+),(-?[\d.]+)A([\d.]+),[\d.]+ 0 ([01]) 1 (-?[\d.]+),(-?[\d.]+)Z$/

const pt = (r: number, a: number) => `${fmt(r * Math.cos(a))},${fmt(r * Math.sin(a))}`

function ringSlice(r: number, a0: number, a1: number) {
  const ri = r * RING
  const span = a1 - a0
  // pad each edge by half the gap, measured along each arc; a slice too thin
  // to pad is drawn unpadded rather than lost
  const [po, pi] = span > GAP / ri ? [GAP / 2 / r, GAP / 2 / ri] : [0, 0]
  const large = span - 2 * po > Math.PI ? 1 : 0
  const largeInner = span - 2 * pi > Math.PI ? 1 : 0
  return (
    `M${pt(r, a0 + po)}A${r},${r} 0 ${large} 1 ${pt(r, a1 - po)}` +
    `L${pt(ri, a1 - pi)}A${ri},${ri} 0 ${largeInner} 0 ${pt(ri, a0 + pi)}Z`
  )
}

// wedges become a ring of padded slices, like the console's RoundedSector
export function decoratePie(svg: Element) {
  for (const slice of svg.querySelectorAll('.pele-slice')) {
    const m = slice.getAttribute('d')?.match(SLICE)
    if (!m) continue
    const [x0, y0, r, large, x1, y1] = m.slice(1).map(Number)
    const a0 = Math.atan2(y0, x0)
    let a1 = Math.atan2(y1, x1)
    while (a1 <= a0) a1 += 2 * Math.PI
    if (large && a1 - a0 < Math.PI) a1 += 2 * Math.PI
    slice.setAttribute('d', ringSlice(r, a0, a1))
  }
}
