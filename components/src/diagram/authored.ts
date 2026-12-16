/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

// Snap inline `classDef`/`style` colours to the nearest diagram.css tone and
// drop them; transparent and `none` are kept

export type Tone = 'destructive' | 'notice' | 'success' | 'info' | 'accent-alt'

const COLOR_PROPS = ['fill', 'stroke', 'color'] as const
// below this HSL saturation a colour reads as grey and takes the neutral look
const MIN_SATURATION = 0.15

let ctx: CanvasRenderingContext2D | null | undefined

// any CSS colour to [hue 0-360, saturation 0-1], or undefined if it can't be read
function hueOf(value: string): [number, number] | undefined {
  ctx ??= document.createElement('canvas').getContext('2d')
  if (!ctx) return
  // an unparseable value leaves fillStyle unchanged, so start from a sentinel
  ctx.fillStyle = '#000001'
  ctx.fillStyle = value
  // reads back as #rrggbb or rgba(); alpha is ignored
  const read = ctx.fillStyle
  if (read === '#000001' && value !== '#000001') return
  const hex = read.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i)
  const rgba = read.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/)
  const channels = hex
    ? hex.slice(1).map((c) => parseInt(c, 16))
    : rgba?.slice(1).map(Number)
  if (!channels) return
  const [r, g, b] = channels.map((c) => c / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return [0, 0]
  const s = d / (1 - Math.abs(max + min - 1))
  const h =
    max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s]
}

export function toneFor(value: string): Tone | undefined {
  const hs = hueOf(value)
  if (!hs || hs[1] < MIN_SATURATION) return
  const h = hs[0]
  if (h < 20 || h >= 330) return 'destructive'
  if (h < 70) return 'notice'
  if (h < 170) return 'success'
  if (h < 260) return 'info'
  return 'accent-alt'
}

const KEEP = /^(transparent|none)$/i
export const AUTHORED = 'pele-authored'

export function adoptAuthoredStyles(svg: Element) {
  // each styled element belongs to its nearest node or cluster
  const groups = new Map<Element, SVGElement[]>()
  for (const s of svg.querySelectorAll<SVGElement>(
    ':is(.pele-node, .pele-cluster) [style]',
  )) {
    const group = s.closest('.pele-node, .pele-cluster')
    if (group) groups.set(group, [...(groups.get(group) ?? []), s])
  }
  for (const [group, styled] of groups) {
    let tone: Tone | undefined
    let authored = false
    // fill names the tone if it has one; otherwise the border, then the text
    for (const prop of COLOR_PROPS) {
      for (const s of styled) {
        const value = s.style.getPropertyValue(prop).trim()
        if (!value) continue
        authored = true
        if (KEEP.test(value)) continue
        tone ??= toneFor(value)
        s.style.removeProperty(prop)
      }
    }
    if (!authored) continue
    group.classList.add(AUTHORED)
    if (!tone) continue
    group.classList.add(tone)
    // a cluster's title is drawn in a separate layer; its halo takes the tone too
    const id = group.getAttribute('data-id')
    if (group.classList.contains('pele-cluster') && id) {
      svg
        .querySelector(`.pele-cluster-title[data-id="${CSS.escape(id)}"]`)
        ?.classList.add(tone)
    }
  }
}
