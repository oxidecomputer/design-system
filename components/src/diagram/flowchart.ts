/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import type { FlowchartModel } from 'pele/lazy'

import { clusterBoxes, contains, EPS, nums, type Pt } from './svg'

// Stretch each rectangle to span its row within its subgraph, keeping the
// label centred and moving edge ends to the new top and bottom
function equalizeRows(svg: Element) {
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
  const boxes = [...svg.querySelectorAll('.pele-node')].flatMap((node) => {
    const rect = node.querySelector(':scope > rect')
    if (!rect || node.querySelector(':scope > :is(path, polygon, circle, ellipse)')) {
      return []
    }
    const [cx, cy] = nums(
      node.getAttribute('transform')?.match(/translate\(([^)]*)\)/)?.[1],
    )
    const [ry, w, h] = ['y', 'width', 'height'].map((a) => Number(rect.getAttribute(a)))
    if ([cx, cy, ry, w, h].some((n) => !Number.isFinite(n))) return []
    // innermost subgraph; rows don't cross subgraphs
    const parent = clusters
      .filter((c) => contains(c, cx, cy))
      .reduce<
        (typeof clusters)[number] | undefined
      >((best, c) => (!best || c.w * c.h < best.w * best.h ? c : best), undefined)
    const top = cy + ry
    return [
      { node, rect, cy, parent, left: cx - w / 2, right: cx + w / 2, top, bottom: top + h },
    ]
  })
  type Box = (typeof boxes)[number]

  // shift edge ends lying on `box`'s edge at `y` by `dy`
  const follow = (box: Box, y: number, dy: number) => {
    if (Math.abs(dy) < EPS) return
    const on = ([px, py]: Pt) =>
      Math.abs(py - y) < 0.5 && px >= box.left - EPS && px <= box.right + EPS
    for (const e of edges) {
      if (on(e.start)) e.dStart = dy
      if (on(e.end)) e.dEnd = dy
      for (const m of e.markers) {
        if (!on(m.tip)) continue
        m.el.setAttribute('transform', `translate(0,${dy})`)
        e.dEnd = dy
      }
    }
  }

  // a row is a run of boxes in one subgraph whose vertical extents overlap
  for (const group of Map.groupBy(boxes, (b) => b.parent).values()) {
    group.sort((a, b) => a.top - b.top)
    const rows: Box[][] = []
    let rowBottom = -Infinity
    for (const b of group) {
      if (b.top < rowBottom) rows[rows.length - 1].push(b)
      else rows.push([b])
      rowBottom = b.top < rowBottom ? Math.max(rowBottom, b.bottom) : b.bottom
    }
    for (const row of rows) {
      if (row.length < 2) continue
      const top = Math.min(...row.map((b) => b.top))
      const bottom = Math.max(...row.map((b) => b.bottom))
      for (const b of row) {
        if (b.top - top < 0.5 && bottom - b.bottom < 0.5) continue
        b.rect.setAttribute('y', String(top - b.cy))
        b.rect.setAttribute('height', String(bottom - top))
        const shift = (top + bottom - b.top - b.bottom) / 2
        if (Math.abs(shift) >= EPS) {
          for (const child of b.node.children) {
            if (child === b.rect) continue
            const t = child.getAttribute('transform')
            child.setAttribute('transform', `translate(0,${shift})${t ? ` ${t}` : ''}`)
          }
        }
        follow(b, b.top, top - b.top)
        follow(b, b.bottom, bottom - b.bottom)
      }
    }
  }

  for (const { path, dStart, dEnd } of edges) {
    if (!dStart && !dEnd) continue
    let d = path.getAttribute('d') ?? ''
    if (dStart)
      d = d.replace(/^M\s*(-?[\d.]+),(-?[\d.]+)/, (_, x, y) => `M${x},${+y + dStart}`)
    if (dEnd) d = d.replace(/(-?[\d.]+)(\s*)$/, (_, y, ws) => `${+y + dEnd}${ws}`)
    path.setAttribute('d', d)
  }
}

export function decorateFlowchart(svg: Element, model?: FlowchartModel) {
  // rows only exist in top-down and bottom-up layouts
  if (!/^(LR|RL)$/.test(model?.direction ?? '')) equalizeRows(svg)
}
