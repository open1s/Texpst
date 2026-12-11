## Why

Texpile's defining editing experience is not the surrounding window layout; it is the ability to read and edit Typst as structured content while retaining exact source fidelity. A native VS Code Zen Mode command is only a useful first step. The next meaningful increment is parser-backed inline syntax concealment: markup delimiters should disappear when they add no reading value, then reappear when the cursor or selection enters the corresponding construct.

The current VS Code TextEditor decoration API styles ranges but does not collapse the source characters' layout width. Transparent text or regular-expression replacement would leave visual gaps or misclassify nested, malformed, code, math, and raw syntax. A real concealment experience therefore needs a projection-capable editor surface.

## What Changes

- Define a Typst-focused custom text editor backed by the existing VS Code TextDocument.
- Use CodeMirror 6 in the webview for source-preserving replacement decorations and editor interaction.
- Build a small WASM bridge around the same pinned `typst-syntax` revision used by Texpst, exposing syntax node spans and kinds to the webview.
- Conceal only explicitly supported markup delimiters; reveal them when the cursor or selection touches the construct.
- Preserve unsupported or malformed constructs as ordinary editable source.
- Synchronize every edit through VS Code's TextDocument/WorkspaceEdit path so LSP, diagnostics, preview, undo/redo, and Git continue to observe the real Typst source.
- Define, but do not implement in this change, the later ProseMirror-style visual document and rich inline objects.

## Capabilities

### New Capabilities

- `typst-inline-syntax-conceal`: parser-backed concealment and cursor-aware reveal in the Typst Zen Editor.

### Modified Capabilities

- `typst-zen-editing`: the Zen Editing entry point may open a source-backed custom editor rather than only toggling the host's native Zen Mode.

## Non-goals

- Full visual-mode editing of headings, lists, tables, images, equations, citations, or code.
- A second authoritative document model or HTML-to-Typst serialization.
- Concealing code-mode expressions, comments, math bodies, raw blocks, or syntax that is not explicitly covered by tests.
- Copying Texpile source code, generated WASM binaries, assets, or editor components.

## Impact

- VS Code extension: custom text editor provider, webview protocol, command/keybinding integration.
- New webview editor bundle and CodeMirror dependencies.
- A Rust-to-WASM syntax bridge aligned with Texpst's pinned Typst parser version.
- Unit, parser, webview synchronization, and Extension Host tests.
