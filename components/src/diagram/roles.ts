/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import type { DiagramModel, FlowchartModel, SequenceModel } from 'pele/lazy'

import { AUTHORED, toneFor, type Tone } from './authored'

// Infer node roles from diagram structure so authors write plain Mermaid.
// Each role is a class styled in diagram.css; nodes with a `:::class` or
// authored colours are left alone.
type Role = 'pele-role-entry' | 'pele-role-optional' | Tone
type Roles = Map<string, Role>

const GOOD =
  /\b(succeed(s|ed)?|success(ful)?|completed?|done|pass(es|ed)?|ok|approved?|accepted?)\b/i
const BAD =
  /\b(fail(s|ed|ure)?|errors?|reject(s|ed)?|abort(s|ed)?|denied|timeout|timed out)\b/i
// branch labels only; too ambiguous inside node text
const GOOD_BRANCH = /^\s*(yes|true)\s*$/i
const BAD_BRANCH = /^\s*(no|false)\s*$/i

function tone(text: string, branch = false): Role | undefined {
  if (BAD.test(text) || (branch && BAD_BRANCH.test(text))) return 'destructive'
  if (GOOD.test(text) || (branch && GOOD_BRANCH.test(text))) return 'success'
}

function flowchartRoles(model: FlowchartModel): Roles {
  const subgraphs = new Set(model.subgraphs.map((s) => s.id))
  const edges = model.edges.filter((e) => e.stroke !== 'invisible')
  const roles: Roles = new Map()
  let connected = 0

  for (const node of model.nodes.values()) {
    const { id } = node
    if (subgraphs.has(id)) continue
    const touching = edges.filter((e) => e.start === id || e.end === id)
    if (touching.length === 0) continue
    connected++
    if (node.classes.length > 0 || node.type === 'diamond') continue

    // open (---) and two-way (<-->) links have no direction
    const undirected = touching.some(
      (e) => e.type === 'arrow_open' || e.type?.startsWith('double_'),
    )
    const incoming = touching.filter((e) => e.end === id)
    const outgoing = touching.filter((e) => e.start === id)

    let role: Role | undefined
    if (!undirected && outgoing.length === 0) {
      // terminal: its own label decides, else the branch that leads to it
      role = tone(node.text ?? '')
      for (const e of incoming) role ??= tone(e.text, true)
    }
    if (!role && touching.every((e) => e.stroke === 'dotted')) role = 'pele-role-optional'
    if (!role && !undirected && incoming.length === 0) role = 'pele-role-entry'
    if (role) roles.set(id, role)
  }

  // emphasis only helps when it singles something out; in data-structure
  // diagrams a whole row has no incoming edges
  const entries = [...roles].filter(([, r]) => r === 'pele-role-entry')
  if (entries.length > connected / 4) for (const [id] of entries) roles.delete(id)
  return roles
}

// a `box` colour tints the participants in it; with no colours, the first box
// is the system the diagram is about
function sequenceRoles(model: SequenceModel): Roles {
  const roles: Roles = new Map()
  const tones = new Map(model.boxes.map((b) => [b, toneFor(b.fill)]))
  const coloured = [...tones.values()].some(Boolean)
  for (const [key, { box }] of model.actors) {
    if (!box) continue
    const role = coloured ? tones.get(box) : box === model.boxes[0] ? 'success' : undefined
    if (role) roles.set(key, role)
  }
  return roles
}

export function inferRoles(model: DiagramModel | undefined): Roles {
  if (model?.type === 'flowchart') return flowchartRoles(model)
  if (model?.type === 'sequence') return sequenceRoles(model)
  return new Map()
}

export function applyRoles(svg: Element, roles: Roles) {
  if (!roles.size) return
  for (const node of svg.querySelectorAll<SVGElement>('.pele-node[data-id]')) {
    const role = roles.get(node.dataset.id!)
    if (role && !node.classList.contains(AUTHORED)) node.classList.add(role)
  }
}
