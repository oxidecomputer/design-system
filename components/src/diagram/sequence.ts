/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

// frames are solid and cover the lifelines; lift `rect` highlights and
// activation bars above them. Participant `box` backgrounds span the full
// height, so they stay below.
export function decorateSequence(svg: Element) {
  const frames = svg.querySelector('.pele-frames')
  const layer = frames?.parentElement
  if (!frames || !layer) return
  const lifted = ['.pele-rects', '.pele-activations']
    .map((c) => layer.querySelector(`:scope > ${c}`))
    .filter((g) => g !== null)
  frames.after(...lifted)
}
