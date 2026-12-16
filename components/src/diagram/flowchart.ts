/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import type { FlowchartModel } from 'pele/lazy'

import { clusterBoxes, contains, EPS, fmt, nums, type Pt } from './svg'

// rectangular nodes with their absolute extents
function rectNodes(svg: Element) {
  return [...svg.querySelectorAll('.pele-node')].flatMap((node) => {
    const rect = node.querySelector(':scope > rect')
    if (!rect || node.querySelector(':scope > :is(path, polygon, circle, ellipse)')) {
      return []
    }
    const [cx, cy] = nums(
      node.getAttribute('transform')?.match(/translate\(([^)]*)\)/)?.[1],
    )
    const [rx, ry, w, h] = ['x', 'y', 'width', 'height'].map((a) =>
      Number(rect.getAttribute(a)),
    )
    if ([cx, cy, rx, ry, w, h].some((n) => !Number.isFinite(n))) return []
    const [left, top] = [cx + rx, cy + ry]
    return [{ node, rect, cx, cy, left, right: left + w, top, bottom: top + h }]
  })
}

// Stretch each rectangle to span its rank within its subgraph: a row's height
// top-down, a column's width left-right. The label stays centred and edge
// ends move to the new sides. `a` is the axis stretched: 0 for x, 1 for y.
function equalizeRanks(svg: Element, a: 0 | 1) {
  const c = 1 - a
  const edges = [...svg.querySelectorAll('.pele-edge')].flatMap((edge) => {
    const path = edge.querySelector('path:not(.pele-marker)')
    const pts = nums(path?.getAttribute('d'))
    if (!path || pts.length < 4) return []
    const markers = [...edge.querySelectorAll('.pele-marker')].map((el) => {
      const [x, y] = nums(el.getAttribute('d'))
      return { el, tip: [x, y] as Pt }
    })
    const start: Pt = [pts[0], pts[1]]
    const end: Pt = [pts[pts.length - 2], pts[pts.length - 1]]
    return [{ path, markers, start, end, dStart: 0, dEnd: 0 }]
  })

  const clusters = clusterBoxes(svg)
  const boxes = rectNodes(svg).map((b) => ({
    ...b,
    // [low, high] along the stretched axis, then across it
    along: a === 1 ? [b.top, b.bottom] : [b.left, b.right],
    across: a === 1 ? [b.left, b.right] : [b.top, b.bottom],
    centre: a === 1 ? b.cy : b.cx,
    // innermost subgraph; ranks don't cross subgraphs
    parent: clusters
      .filter((cl) => contains(cl, b.cx, b.cy))
      .reduce<
        (typeof clusters)[number] | undefined
      >((best, cl) => (!best || cl.w * cl.h < best.w * best.h ? cl : best), undefined),
  }))
  type Box = (typeof boxes)[number]
  const [posAttr, sizeAttr] = a === 1 ? ['y', 'height'] : ['x', 'width']
  const translate = (d: number) => (a === 1 ? `translate(0,${d})` : `translate(${d},0)`)

  // shift edge ends lying on `box`'s side at `v` by `dv`
  const follow = (box: Box, v: number, dv: number) => {
    if (Math.abs(dv) < EPS) return
    const on = (p: Pt) =>
      Math.abs(p[a] - v) < 0.5 && p[c] >= box.across[0] - EPS && p[c] <= box.across[1] + EPS
    for (const e of edges) {
      if (on(e.start)) e.dStart = dv
      if (on(e.end)) e.dEnd = dv
      for (const m of e.markers) {
        if (!on(m.tip)) continue
        m.el.setAttribute('transform', translate(dv))
        e.dEnd = dv
      }
    }
  }

  // a rank is a run of boxes in one subgraph whose extents along `a` overlap
  for (const group of Map.groupBy(boxes, (b) => b.parent).values()) {
    group.sort((x, y) => x.along[0] - y.along[0])
    const ranks: Box[][] = []
    let rankEnd = -Infinity
    for (const b of group) {
      const [lo, hi] = b.along
      if (lo < rankEnd) ranks[ranks.length - 1].push(b)
      else ranks.push([b])
      rankEnd = lo < rankEnd ? Math.max(rankEnd, hi) : hi
    }
    for (const rank of ranks) {
      if (rank.length < 2) continue
      const lo = Math.min(...rank.map((b) => b.along[0]))
      const hi = Math.max(...rank.map((b) => b.along[1]))
      for (const b of rank) {
        if (b.along[0] - lo < 0.5 && hi - b.along[1] < 0.5) continue
        b.rect.setAttribute(posAttr, String(lo - b.centre))
        b.rect.setAttribute(sizeAttr, String(hi - lo))
        const shift = (lo + hi - b.along[0] - b.along[1]) / 2
        if (Math.abs(shift) >= EPS) {
          for (const child of b.node.children) {
            if (child === b.rect) continue
            const t = child.getAttribute('transform')
            child.setAttribute('transform', `${translate(shift)}${t ? ` ${t}` : ''}`)
          }
        }
        follow(b, b.along[0], lo - b.along[0])
        follow(b, b.along[1], hi - b.along[1])
      }
    }
  }

  const move = (x: string, y: string, d: number) =>
    a === 1 ? `${x},${+y + d}` : `${+x + d},${y}`
  for (const { path, dStart, dEnd } of edges) {
    if (!dStart && !dEnd) continue
    let d = path.getAttribute('d') ?? ''
    if (dStart)
      d = d.replace(/^M\s*(-?[\d.]+),(-?[\d.]+)/, (_, x, y) => `M${move(x, y, dStart)}`)
    if (dEnd)
      d = d.replace(
        /(-?[\d.]+),\s*(-?[\d.]+)(\s*)$/,
        (_, x, y, ws) => `${move(x, y, dEnd)}${ws}`,
      )
    path.setAttribute('d', d)
  }
}

// an edge that steps sideways between two boxes that share a row (or column)
// runs straight across instead, at the arrowhead's height if that fits
const STRAIGHT_INSET = 8

// an arrowhead's tip, including any shift equalizeRanks gave it
function tipOf(marker: Element): Pt {
  const [x, y] = nums(marker.getAttribute('d'))
  const [tx = 0, ty = 0] = nums(marker.getAttribute('transform'))
  return [x + tx, y + ty]
}

function straightenJogs(svg: Element) {
  const boxes = rectNodes(svg)
  const labelled = new Set(
    [...svg.querySelectorAll('.pele-edge-label[data-id]')].map((l) =>
      l.getAttribute('data-id'),
    ),
  )
  const edges = [...svg.querySelectorAll('.pele-edges > .pele-edge')].flatMap((edge) => {
    const path = edge.querySelector('path:not(.pele-marker)')
    const pts = nums(path?.getAttribute('d'))
    if (!path || pts.length < 6 || labelled.has(edge.getAttribute('data-id'))) return []
    const markers = [...edge.querySelectorAll('.pele-marker')]
    const tips = markers.map((m) => tipOf(m))
    // an end touches the box its arrowhead points into, or that the line meets
    const ends = [pts.slice(0, 2), pts.slice(-2)].map((p) => {
      const tip = tips.find(([x, y]) => Math.hypot(x - p[0], y - p[1]) < 12)
      const [x, y] = tip ?? p
      return {
        p: p as Pt,
        touch: [x, y] as Pt,
        box: boxes.find(
          (b) => x >= b.left - 1 && x <= b.right + 1 && y >= b.top - 1 && y <= b.bottom + 1,
        ),
      }
    })
    const [from, to] = ends
    if (!from.box || !to.box || from.box === to.box) return []
    return [
      { edge, path, markers, from: { ...from, box: from.box }, to: { ...to, box: to.box } },
    ]
  })
  // parallel edges between one pair keep their separate routes
  const pair = (e: (typeof edges)[number]) =>
    [e.from.box, e.to.box]
      .map((b) => b.node.getAttribute('data-id'))
      .sort()
      .join('\n')
  const pairs = Map.groupBy(edges, pair)

  for (const e of edges) {
    if (pairs.get(pair(e))!.length > 1) continue
    const [S, E] = [e.from.p, e.to.p]
    // a: the axis the edge travels along; c: the one it steps across
    const a = Math.abs(E[0] - S[0]) >= Math.abs(E[1] - S[1]) ? 0 : 1
    const c = 1 - a
    if (Math.abs(E[c] - S[c]) < EPS) continue
    // both ends meet the faces that cross the travel axis
    const faces = (b: (typeof boxes)[number]) =>
      a === 0 ? [b.left, b.right] : [b.top, b.bottom]
    const onFace = (end: typeof e.from) =>
      faces(end.box).some((f) => Math.abs(end.touch[a] - f) < 1)
    if (!onFace(e.from) || !onFace(e.to)) continue
    const span = (b: (typeof boxes)[number]) =>
      c === 1 ? [b.top, b.bottom] : [b.left, b.right]
    const [fLo, fHi] = span(e.from.box)
    const [tLo, tHi] = span(e.to.box)
    const lo = Math.max(fLo, tLo) + STRAIGHT_INSET
    const hi = Math.min(fHi, tHi) - STRAIGHT_INSET
    if (lo > hi) continue
    const at =
      E[c] >= lo && E[c] <= hi ? E[c] : S[c] >= lo && S[c] <= hi ? S[c] : (lo + hi) / 2
    // nothing else in the way
    const [aLo, aHi] = [Math.min(S[a], E[a]), Math.max(S[a], E[a])]
    const blocked = boxes.some((b) => {
      if (b === e.from.box || b === e.to.box) return false
      const [bLo, bHi] = span(b)
      const [bA0, bA1] = faces(b)
      return at > bLo && at < bHi && bA1 > aLo && bA0 < aHi
    })
    if (blocked) continue
    const pt = (p: Pt) => (c === 1 ? `${fmt(p[0])},${fmt(at)}` : `${fmt(at)},${fmt(p[1])}`)
    e.path.setAttribute('d', `M${pt(S)}L${pt(E)}`)
    for (const m of e.markers) {
      const v = nums(m.getAttribute('d'))
      const tip = tipOf(m)
      const shift = at - (Math.hypot(tip[0] - E[0], tip[1] - E[1]) < 12 ? E[c] : S[c])
      const q = v.map((n, i) => fmt(i % 2 === c ? n + shift : n))
      m.setAttribute('d', `M${q[0]},${q[1]}L${q[2]},${q[3]}L${q[4]},${q[5]}Z`)
    }
  }
}

export function decorateFlowchart(svg: Element, model?: FlowchartModel) {
  equalizeRanks(svg, /^(LR|RL)$/.test(model?.direction ?? '') ? 0 : 1)
  straightenJogs(svg)
}
