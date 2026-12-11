## Why

The next Texpile-inspired editing milestone depends on reliable syntax classification and source coordinates. Before introducing a custom editor, CodeMirror, or WASM packaging, Texpst needs a small independently testable projection core that extracts supported Typst markup constructs from the repository-pinned parser.

The core must preserve exact source text and provide stable source ranges. This reduces the risk of coupling parser correctness, Unicode coordinate conversion, editor synchronization, and webview behavior into one implementation step.

## What Changes

- Add an independent Rust crate for editor-oriented Typst syntax projection.
- Reuse the workspace-pinned `typst-syntax` dependency; do not introduce a second Typst parser version.
- Extract complete strong and emphasis markup constructs with explicit delimiter and content spans.
- Define stable node-kind identifiers owned by the projection crate, not Rust enum discriminants.
- Define UTF-8 byte offsets as the canonical Rust range representation and provide tested UTF-16 conversion helpers for editor consumers.
- Preserve malformed, incomplete, unsupported, and excluded syntax as raw source.
- Add parser fixture tests, Unicode coordinate tests, and full-parse consistency tests.

## Non-goals

- No VS Code CustomTextEditorProvider.
- No CodeMirror or ProseMirror dependency.
- No WASM target or browser packaging in this change.
- No source edits, serialization, or reverse conversion.
- No concealment UI, cursor tracking, or IME integration.
- No incremental parser API until the full-parse contract is correct and benchmarked.

## Impact

- Rust workspace: one new crate and workspace membership.
- Typst syntax integration: use the exact dependency and patch revision already pinned by the workspace.
- Tests: parser classification, nested markup, malformed syntax, exclusions, UTF-8/UTF-16 mapping, LF/CRLF.
- Follow-up: the same core API can later be wrapped for WASM without changing its semantic contract.
