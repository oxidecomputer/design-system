/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import { fmt, num, parsePath, rectBox, SVG_NS } from './svg'

// commits shrink to about the size of a flowchart edge dot
const COMMIT_SCALE = 0.6

// scale each commit's marker about its centre, keeping cherry-pick and
// reverse glyphs aligned; labels and tags stay put
function shrinkCommits(svg: Element) {
  for (const commit of svg.querySelectorAll('.pele-commit')) {
    const shape = commit.firstElementChild
    if (!shape) continue
    const box = shape.tagName === 'rect' ? rectBox(shape) : undefined
    const [cx, cy] = box
      ? [box.x + box.w / 2, box.y + box.h / 2]
      : [num(shape, 'cx'), num(shape, 'cy')]
    const g = document.createElementNS(SVG_NS, 'g')
    g.setAttribute(
      'transform',
      `translate(${cx} ${cy}) scale(${COMMIT_SCALE}) translate(${-cx} ${-cy})`,
    )
    for (const child of [...commit.children]) {
      if (['circle', 'rect', 'path'].includes(child.tagName)) g.append(child)
    }
    commit.prepend(g)
  }
}

const BRANCH_RADIUS = 10

// Pele joins lanes with an S-curve; draw a rounded right angle instead. A
// branch crosses the lanes then turns along its own; a merge runs along its
// lane then turns into the merge commit.
function squareBranches(svg: Element) {
  for (const path of svg.querySelectorAll('.pele-edges path')) {
    const d = path.getAttribute('d')
    if (!d?.includes('C')) continue
    const cmds = parsePath(d)
    if (cmds.some(({ c }) => !'MLC'.includes(c))) continue
    let prev = [0, 0]
    let out = ''
    cmds.forEach(({ c, n }, i) => {
      const end = [n[n.length - 2], n[n.length - 1]]
      if (c !== 'C') {
        out += `${c}${fmt(end[0])},${fmt(end[1])}`
        prev = end
        return
      }
      // u runs along the lanes, v across them; lanes are rows when the first
      // control point stays level with the start
      const lanesAreRows = Math.abs(n[1] - prev[1]) < 0.01
      const [u, v] = lanesAreRows ? [0, 1] : [1, 0]
      const at = (pu: number, pv: number) =>
        lanesAreRows ? `${fmt(pu)},${fmt(pv)}` : `${fmt(pv)},${fmt(pu)}`
      const du = Math.sign(end[u] - prev[u]) || 1
      const dv = Math.sign(end[v] - prev[v]) || 1
      const radius = Math.min(
        BRANCH_RADIUS,
        Math.abs(end[u] - prev[u]),
        Math.abs(end[v] - prev[v]) / 2,
      )
      // a curve straight after the move leaves a commit, so turn at the start
      out +=
        i === 1
          ? `L${at(prev[u], end[v] - dv * radius)}` +
            `Q${at(prev[u], end[v])} ${at(prev[u] + du * radius, end[v])}` +
            `L${at(end[u], end[v])}`
          : `L${at(end[u] - du * radius, prev[v])}` +
            `Q${at(end[u], prev[v])} ${at(end[u], prev[v] + dv * radius)}` +
            `L${at(end[u], end[v])}`
      prev = end
    })
    path.setAttribute('d', out)
  }
}

export function decorateGit(svg: Element) {
  shrinkCommits(svg)
  squareBranches(svg)
}
