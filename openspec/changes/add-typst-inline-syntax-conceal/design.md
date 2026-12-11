## 1. Product Behavior

### 1.1 Editing modes

The initial implementation adds one new `Typst Zen Editor` custom text editor. The ordinary VS Code text editor remains the source-mode fallback and recovery path.

The Zen Editor initially remains source-shaped: it displays the same Typst text, but conceals a deliberately small set of markup delimiters. It does not yet turn the document into a ProseMirror visual tree.

### 1.2 Concealment rules

A syntax range is eligible only when all of the following are true:

1. The parser identifies the exact delimiter token and its enclosing supported construct.
2. The construct is complete and structurally valid.
3. The delimiter is not inside a code expression, raw block, comment, math body, or another excluded region.
4. The delimiter is not touched by the current selection or cursor reveal window.
5. The editor is not in an active IME composition that overlaps the construct.

Initial supported constructs should be limited to strong and emphasis markup. Heading markers may be added only after their line-layout behavior is separately tested. No broad "hide punctuation" rule is allowed.

### 1.3 Cursor and selection behavior

- When the selection is outside a supported construct, conceal its eligible delimiters.
- When the cursor enters, touches, or selects a delimiter or its content boundary, reveal the complete delimiter pair for that construct.
- When a selection spans multiple constructs, reveal every touched construct; unrelated constructs remain concealed.
- On cursor exit, concealment returns without changing document text or selection.
- During IME composition, reveal the enclosing construct and defer parse-driven decoration changes until composition ends.
- If parsing fails or a node is incomplete, show the original source unchanged.

## 2. Architecture

### 2.1 Source of truth

The VS Code `TextDocument` is the only authoritative document.

The custom editor is registered through VS Code's `CustomTextEditorProvider`. The webview keeps a versioned mirror for rendering and interaction, but it cannot independently commit an authoritative document state.

All user edits from CodeMirror are translated into a version-checked `WorkspaceEdit` against the original document URI. This keeps the normal VS Code text-document change pipeline active, including Tinymist LSP synchronization, diagnostics, preview updates, file watching, and Git diffs.

The webview must never write directly to disk. It must never send a whole-document replacement unless a full-document operation was explicitly initiated and its base version still matches.

### 2.2 Webview editor

Use CodeMirror 6 as the source editor surface for this stage:

- Its document remains the exact Typst source.
- Parser-backed `Decoration.replace` hides delimiter ranges without deleting them from the document.
- Atomic ranges prevent ordinary cursor movement from getting trapped inside a concealed delimiter.
- Selection-aware decorations reveal syntax when needed.
- Native CodeMirror transaction mapping handles position shifts when source text changes.

This stage intentionally does not introduce ProseMirror. Rich visual nodes and bidirectional source maps are a separate milestone.

### 2.3 Typst parser bridge

Consume the `typst-syntax-projection` workspace crate (see the `add-typst-syntax-projection-core` change) as the single parser contract for this editor. Do not define a second, competing parser interface here.

The webview consumes the parser contract through the `typst-syntax-projection-wasm` adapter (see the `add-syntax-projection-wasm-adapter` change), which exposes `project(source, generation)` over `wasm-bindgen` and serializes node ranges as UTF-16 `[start, end)` pairs. The adapter adds no parser semantics of its own: it passes the caller-owned generation through unchanged, discloses `parser_compat` on every result, and keeps no cached state, so stale-result rejection stays with the editor.

The projection crate already provides the minimum stable interface needed by the editor:

- Stateless projection over one immutable source snapshot (`project(source, generation)`), so the editor owns parser lifecycle and disposal.
- Stable `NodeKind` identifiers (`Strong`, `Emphasis`) that never mirror Typst's internal `SyntaxKind` discriminants, with `PARSER_COMPAT` recording the pinned parser revision (`typst-syntax/tinymist-v0.15.1`).
- Half-open `SourceRange` (UTF-8 bytes) and `Utf16Range` (absolute UTF-16 code-unit offsets, not VS Code line/character positions) for the construct, its delimiters, and its content.
- A caller-supplied `generation` on every `ProjectionResult` so stale results can be discarded.

Incremental edits remain the extension host's responsibility: apply each edit to the authoritative `TextDocument`, then re-project the new snapshot and compare generations. The crate is deliberately stateless; it does not cache trees or own edit application.

The webview converts projection output into a small, explicit concealment policy table. It must not infer syntax meaning from regular expressions or TextMate scopes.

### 2.4 Versioned synchronization protocol

Messages between extension host and webview must carry a monotonically increasing document version or request sequence.

Minimum messages:

| Direction | Message | Purpose |
|---|---|---|
| Host → Webview | `documentSnapshot` | Initial text, URI identity, version, language mode |
| Host → Webview | `documentChanged` | Authoritative VS Code text changes and new version |
| Webview → Host | `applyEdits` | Ordered source edits with the base version |
| Webview → Host | `ready` | Webview initialization complete |
| Webview → Host | `editorState` | Selection/composition state needed for UX telemetry or host commands |

Rules:

- Reject an edit batch whose base version is stale; send the latest authoritative snapshot instead.
- Apply one user gesture as one coherent WorkspaceEdit/undo step.
- Do not echo a webview-originated change back as a second edit.
- Host-originated changes (other editor, formatter, refactor, file reload) must update the webview mirror and remap its selection.
- Dispose message handlers and parser resources when the webview closes.

### 2.5 LSP and preview

Because all edits are committed to the existing TextDocument URI, Tinymist remains unaware of the custom editor and continues to receive normal document changes. No parallel LSP client and no duplicate language-server document are introduced.

Preview remains the existing Tinymist preview. A preview action from the Zen Editor should invoke the existing preview command for the same URI.

### 2.6 Fallback and recovery

- If the WASM module fails to load, open the same document with concealment disabled and show a non-blocking warning.
- If the projection result's `parser_compat` does not match the expected `typst-syntax/tinymist-v0.15.1` identifier, render the complete source.
- Provide an explicit `Open in Text Editor` command for the same URI.
- Never auto-rewrite source to make it fit the visual projection.
- Unknown syntax nodes remain visible and editable as raw source.

## 3. Performance

- Parse incrementally using the parser's native edit API where possible.
- Debounce only decoration recomputation, never the authoritative text edit.
- Drop stale parse responses by document version.
- Project each immutable snapshot with `typst-syntax-projection::project`; the measured cost is ~7 µs for a one-screen document and ~9.5 ms for a 300 KB document (see `benches/typst-syntax-projection`).
- Drop stale parse responses by comparing the caller-supplied generation on each `ProjectionResult` with the authoritative document version.
- Avoid serializing a full syntax object graph through the WASM boundary on every keystroke; prefer the crate's compact `ProjectionNode` records.
- Add large-document benchmarks before enabling concealment by default (done: `benches/typst-syntax-projection`).

## 4. Security and Webview

- Use a restrictive Content Security Policy and a nonce for scripts.
- Set `localResourceRoots` to the editor bundle only.
- Do not enable arbitrary remote resource loading.
- Validate message shape, document URI, version, and edit ranges in the extension host.
- Treat all webview messages as untrusted input.
- Do not allow the webview to choose arbitrary filesystem paths or execute extension commands by string.

## 5. Testing Strategy

### Parser tests

- Nested strong/emphasis markup.
- Escaped delimiters and adjacent markup.
- Delimiters inside comments, raw blocks, code expressions, and math.
- Incomplete and malformed markup.
- Chinese, emoji, combining marks, and supplementary Unicode characters.
- LF and CRLF documents.
- Incremental edits compared with a fresh full parse.

### Editor behavior tests

- Conceal outside the cursor/selection.
- Reveal on cursor entry, boundary contact, and selection.
- Reveal multiple constructs for a spanning selection.
- Re-conceal after cursor exit.
- IME composition does not hide or disrupt the active composition.
- Multi-cursor and undo/redo preserve source.

### Synchronization tests

- Webview edit updates the same VS Code TextDocument URI.
- Host-side edit is reflected in the webview.
- Stale webview edit is rejected and resynchronized.
- Formatter/refactor edits do not desynchronize the webview.
- Closing/reopening the editor releases and recreates parser state.
- Tinymist diagnostics and preview continue to update.

## 6. Licensing

Do not copy Texpile's AGPL-3.0 editor implementation, source files, generated WASM, CSS, icons, or assets.

Use the Typst parser dependency already selected by Texpst and independently implement the bridge and editor behavior. Record provenance and licenses for all added dependencies and generated artifacts. Re-check the license of the exact pinned Typst source and each WASM dependency before merging.

## 7. Rollout

1. Ship behind an explicit command; do not replace the default Typst editor.
2. Start with strong and emphasis only.
3. Collect correctness and performance feedback before adding heading concealment.
4. Add rich inline objects only after source-span and edit-transaction contracts are designed and tested.
