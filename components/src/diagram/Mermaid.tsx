/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import {
  detectType,
  load,
  mount,
  parse,
  type DiagramModel,
  type DiagramType,
  type Mounted,
} from 'pele/lazy'
import { memo, useEffect, useId, useRef, useState } from 'react'

import { adoptAuthoredStyles } from './authored'
import { decorateBlock } from './block'
import { decorateEdges, GRAPHS } from './edges'
import { decorateFlowchart } from './flowchart'
import { decorateGit } from './git'
import { decoratePie } from './pie'
import { decorateRequirement } from './requirement'
import { applyRoles, inferRoles } from './roles'
import { decorateSequence } from './sequence'
import { decorateState } from './state'

// right-angle edges with rounded corners; per-diagram frontmatter still wins
const config = { flowchart: { curve: 'step' } }

// per-type fixes to Pele's SVG; run before decorateEdges, which reads the result
const DECORATE: Partial<
  Record<DiagramType, (svg: Element, model: DiagramModel | undefined) => void>
> = {
  flowchart: (svg, model) =>
    decorateFlowchart(svg, model?.type === 'flowchart' ? model : undefined),
  sequence: decorateSequence,
  state: (svg, model) => decorateState(svg, model?.type === 'state' ? model : undefined),
  block: decorateBlock,
  gitGraph: decorateGit,
  pie: decoratePie,
  requirement: decorateRequirement,
}

function tryParse(content: string) {
  try {
    return parse(content, { config })
  } catch {
    // mount() reports parse errors itself
  }
}

// `highlighted` is Shiki output for the source view, e.g. a listing node's `content`;
// `sourceToggle={false}` hides the button that switches to that view
export const Mermaid = memo(function Mermaid({
  content,
  highlighted,
  sourceToggle = true,
}: {
  content: string
  highlighted?: string
  sourceToggle?: boolean
}) {
  const [showSource, setShowSource] = useState(false)
  const idPrefix = `mermaid-${useId().replace(/:/g, '_')}-`
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!ref.current || showSource) return
    const el = ref.current
    let mounted: Mounted | undefined
    let cancelled = false
    // mount only after load so a stale effect can't clear a newer mount
    load(detectType(content)).then(() => {
      if (cancelled) return
      const model = tryParse(content)
      const roles = inferRoles(model)
      mounted = mount(el, content, {
        idPrefix,
        config,
        fontSize: 14,
        // a diagram wider than its container at any width tries the other
        // direction and keeps it if narrower, rather than shrinking its text
        directionBreakpoint: Infinity,
        onRender: ({ type }) => {
          const svg = el.querySelector('svg.pele')
          if (!svg) return
          adoptAuthoredStyles(svg)
          applyRoles(svg, roles)
          DECORATE[type]?.(svg, model)
          if (GRAPHS.has(type)) decorateEdges(svg)
        },
      })
    })
    return () => {
      cancelled = true
      mounted?.destroy()
    }
  }, [content, idPrefix, showSource])

  return (
    <>
      {sourceToggle && (
        <button
          className="text-mono-xs text-tertiary absolute top-2 right-2"
          onClick={() => setShowSource(!showSource)}
        >
          {showSource ? 'Hide' : 'Show'} Source <span className="text-quaternary">|</span>{' '}
          Mermaid
        </button>
      )}
      {!showSource ? (
        <code ref={ref} className="pele-container block w-full" />
      ) : highlighted ? (
        <code
          className="language-mermaid"
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
      ) : (
        <code>{content}</code>
      )}
    </>
  )
})
