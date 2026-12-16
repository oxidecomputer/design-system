/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

// how far a head on the arrow's main axis reaches past the shaft, matching
// Pele's single-direction block arrows
const OVERHANG = 7
const EPS = 0.01

type Pt = [number, number]
type Side = 'left' | 'right' | 'top' | 'bottom'
type Head = { depth: number; half: number }

// block arrows pointing along both axes, e.g. `(x, down)`: Pele draws the
// heads on the main axis narrower than the shaft. Redraw them so they overhang
// it like single arrows do, keeping each tip where Pele put it.
function redrawComboArrow(polygon: Element) {
  const pts: Pt[] = (polygon.getAttribute('points') ?? '')
    .trim()
    .split(/\s+/)
    .map((p) => p.split(',').map(Number) as Pt)
  if (pts.length < 6 || pts.some((p) => p.some(Number.isNaN))) return

  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const extremes: Record<Side, [axis: 0 | 1, value: number]> = {
    left: [0, Math.min(...xs)],
    right: [0, Math.max(...xs)],
    top: [1, Math.min(...ys)],
    bottom: [1, Math.max(...ys)],
  }

  // a side has a head when a single vertex (the tip) reaches its extreme; the
  // tip's neighbours are the corners of the head's base, on the shaft's edge
  const body = {} as Record<Side, number>
  const heads: Partial<Record<Side, Head>> = {}
  for (const side of Object.keys(extremes) as Side[]) {
    const [axis, value] = extremes[side]
    const at = pts.flatMap((p, i) => (Math.abs(p[axis] - value) < EPS ? [i] : []))
    if (at.length !== 1) {
      body[side] = value
      continue
    }
    const i = at[0]
    const prev = pts[(i - 1 + pts.length) % pts.length]
    const next = pts[(i + 1) % pts.length]
    const tip = pts[i]
    // a lone extreme vertex can also be an overhang corner of another head;
    // only a tip sits centred between base corners on one line
    const centred =
      Math.abs(prev[axis] - next[axis]) < EPS &&
      Math.abs(prev[1 - axis] + next[1 - axis] - 2 * tip[1 - axis]) < EPS
    if (!centred) {
      body[side] = value
      continue
    }
    body[side] = prev[axis]
    heads[side] = {
      depth: Math.abs(tip[axis] - prev[axis]),
      half: Math.abs(prev[1 - axis] - next[1 - axis]) / 2,
    }
  }

  const horizontal = Number(!!heads.left) + Number(!!heads.right)
  const vertical = Number(!!heads.top) + Number(!!heads.bottom)
  if (!horizontal || !vertical) return
  const mainIsX = horizontal >= vertical

  const { left: l, right: r, top: t, bottom: b } = body
  const cx = (l + r) / 2
  const cy = (t + b) / 2

  // walk clockwise from the top-left corner, adding a head on each side that has one
  const out: Pt[] = []
  const side = (s: Side, start: Pt, end: Pt, center: Pt, normal: Pt) => {
    out.push(start)
    const head = heads[s]
    if (!head) return
    const along = s === 'left' || s === 'right' ? 'y' : 'x'
    const onMain = (along === 'y') === mainIsX
    const length = along === 'y' ? b - t : r - l
    const half = onMain ? length / 2 + OVERHANG : head.half
    const dir: Pt = [Math.sign(end[0] - start[0]), Math.sign(end[1] - start[1])]
    out.push(
      [center[0] - dir[0] * half, center[1] - dir[1] * half],
      [center[0] + normal[0] * head.depth, center[1] + normal[1] * head.depth],
      [center[0] + dir[0] * half, center[1] + dir[1] * half],
    )
  }
  side('top', [l, t], [r, t], [cx, t], [0, -1])
  side('right', [r, t], [r, b], [r, cy], [1, 0])
  side('bottom', [r, b], [l, b], [cx, b], [0, 1])
  side('left', [l, b], [l, t], [l, cy], [-1, 0])

  polygon.setAttribute(
    'points',
    out.map(([x, y]) => `${+x.toFixed(2)},${+y.toFixed(2)}`).join(' '),
  )
}

// sequence: frames are solid and cover the lifelines, but Pele draws `rect`
// highlights and activation bars beneath them; lift both above the frames.
// Participant `box` backgrounds stay below: they span the full height, so
// lifting them would hide the frames instead.
function liftAboveFrames(el: HTMLElement) {
  const frames = el.querySelector('svg.pele-sequence .pele-frames')
  const layer = frames?.parentElement
  if (!frames || !layer) return
  const lifted = ['.pele-rects', '.pele-activations']
    .map((c) => layer.querySelector(`:scope > ${c}`))
    .filter((g) => g !== null)
  frames.after(...lifted)
}

export function decorateShapes(el: HTMLElement) {
  for (const polygon of el.querySelectorAll('.pele-shape-block-arrow > polygon')) {
    redrawComboArrow(polygon)
  }
  liftAboveFrames(el)
}
