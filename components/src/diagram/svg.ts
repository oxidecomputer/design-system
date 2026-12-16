/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

// Helpers for reading and rewriting Pele's SVG output

export const SVG_NS = 'http://www.w3.org/2000/svg'
export const EPS = 0.01

export type Pt = [number, number]
export type Box = { x: number; y: number; w: number; h: number }

export const fmt = (n: number) => `${+n.toFixed(2)}`
export const num = (el: Element, attr: string) => Number(el.getAttribute(attr))
export const nums = (s: string | null | undefined) =>
  s?.match(/-?[\d.]+/g)?.map(Number) ?? []

export const rectBox = (r: Element): Box => ({
  x: num(r, 'x'),
  y: num(r, 'y'),
  w: num(r, 'width'),
  h: num(r, 'height'),
})

export const contains = (b: Box, x: number, y: number) =>
  x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h

export const clusterBoxes = (svg: Element) =>
  [...svg.querySelectorAll('.pele-cluster > rect')].map(rectBox)

// absolute-coordinate path commands; Pele emits no others in the paths we edit
export type Cmd = { c: string; n: number[] }
export const parsePath = (d: string): Cmd[] =>
  [...d.matchAll(/([MLQCHVZ])([^MLQCHVZ]*)/g)].map(([, c, args]) => ({
    c,
    n: nums(args),
  }))
