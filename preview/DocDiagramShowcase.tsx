/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */
import { MermaidBlock } from './DiagramShowcase'
// diagrams from design docs, with all text replaced by placeholder words;
// structure, shapes, classes and line breaks are as written
import diagrams from './doc-diagrams.json'

const diagramType = (source: string) =>
  source
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('%%'))
    ?.split(/[\s;]/)[0]

export function DocDiagramShowcase() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-12 p-8">
      <h1 className="text-sans-2xl text-raise">Document diagrams</h1>
      <p className="text-sans-md text-secondary">
        {diagrams.length} diagrams from internal design docs, with placeholder text
      </p>
      {diagrams.map((d, i) => (
        <div key={i}>
          <h3 className="text-mono-sm text-secondary mb-2">
            {i + 1}/{diagrams.length} · {diagramType(d.source)}
          </h3>
          <MermaidBlock source={d.source} />
        </div>
      ))}
    </div>
  )
}
