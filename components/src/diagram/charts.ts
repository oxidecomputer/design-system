/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

// inner radius as a share of the outer, leaving room for Pele's in-slice labels
const RING = 0.6
// px between neighbouring slices, constant across the ring's width
const GAP = 2

const SLICE =
  /^M0,0L(-?[\d.]+),(-?[\d.]+)A([\d.]+),[\d.]+ 0 ([01]) 1 (-?[\d.]+),(-?[\d.]+)Z$/

const pt = (r: number, a: number) =>
  `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`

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

// pie: wedges become a ring of padded slices, like the console's RoundedSector
function donut(svg: Element) {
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

const SVG_NS = 'http://www.w3.org/2000/svg'
// commits shrink to about the size of a flowchart edge dot
const COMMIT_SCALE = 0.6

// git graph: scale each commit's marker about its centre, keeping the glyphs
// inside cherry-pick and reverse commits aligned; labels and tags stay put
function shrinkCommits(svg: Element) {
  for (const commit of svg.querySelectorAll('.pele-commit')) {
    const shape = commit.firstElementChild
    if (!shape) continue
    const [cx, cy] =
      shape.tagName === 'rect'
        ? [
            Number(shape.getAttribute('x')) + Number(shape.getAttribute('width')) / 2,
            Number(shape.getAttribute('y')) + Number(shape.getAttribute('height')) / 2,
          ]
        : [Number(shape.getAttribute('cx')), Number(shape.getAttribute('cy'))]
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
const fmt = (n: number) => `${+n.toFixed(2)}`

// git graph: Pele joins lanes with an S-curve; draw a right angle with a
// rounded corner instead. A branch leaves its commit straight across the lanes
// then turns along its own; a merge runs along its lane then turns into the
// merge commit.
function squareBranches(svg: Element) {
  for (const path of svg.querySelectorAll('.pele-edges path')) {
    const d = path.getAttribute('d')
    if (!d?.includes('C')) continue
    const cmds = [...d.matchAll(/([MLC])([^MLC]*)/g)].map(
      ([, c, args]) =>
        [
          c,
          args
            .trim()
            .split(/[\s,]+/)
            .map(Number),
        ] as const,
    )
    let prev = [0, 0]
    let out = ''
    cmds.forEach(([c, n], i) => {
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
      const pt = (pu: number, pv: number) => {
        const p = []
        p[u] = pu
        p[v] = pv
        return `${fmt(p[0])},${fmt(p[1])}`
      }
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
          ? `L${pt(prev[u], end[v] - dv * radius)}` +
            `Q${pt(prev[u], end[v])} ${pt(prev[u] + du * radius, end[v])}` +
            `L${pt(end[u], end[v])}`
          : `L${pt(end[u] - du * radius, prev[v])}` +
            `Q${pt(end[u], prev[v])} ${pt(end[u], prev[v] + dv * radius)}` +
            `L${pt(end[u], end[v])}`
      prev = end
    })
    path.setAttribute('d', out)
  }
}

const TAG_PAD = 6
const TAG_TIP = /^M(-?[\d.]+),(-?[\d.]+)L(-?[\d.]+),(-?[\d.]+)H(-?[\d.]+)V(-?[\d.]+)H/

// git graph: Pele sizes tags for its own font; refit them around the text as
// rendered, centred where Pele centred it
function fitTags(svg: Element) {
  for (const tag of svg.querySelectorAll('.pele-tag')) {
    const path = tag.querySelector('path')
    const text = tag.querySelector('text')
    const m = path?.getAttribute('d')?.match(TAG_TIP)
    if (!path || !text || !m || !(text instanceof SVGTextContentElement)) continue
    const [tipX, midY, bodyX, top, , bottom] = m.slice(1).map(Number)
    const width = text.getComputedTextLength()
    if (!width) continue
    const cx = Number(text.getAttribute('x'))
    const left = cx - width / 2 - TAG_PAD
    const right = cx + width / 2 + TAG_PAD
    const shift = left - bodyX
    path.setAttribute(
      'd',
      `M${fmt(tipX + shift)},${fmt(midY)}L${fmt(left)},${fmt(top)}` +
        `H${fmt(right)}V${fmt(bottom)}H${fmt(left)}Z`,
    )
    const hole = tag.querySelector('circle')
    if (hole) hole.setAttribute('cx', fmt(Number(hole.getAttribute('cx')) + shift))
  }
}

export function decorateCharts(el: HTMLElement) {
  const pie = el.querySelector('svg.pele-pie')
  if (pie) donut(pie)
  const git = el.querySelector('svg.pele-gitGraph')
  if (git) {
    shrinkCommits(git)
    squareBranches(git)
    fitTags(git)
  }
}
