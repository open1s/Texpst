## 1. Design and Compatibility

- [x] 1.1 Define conceal/reveal semantics and exclusions for malformed, raw, code, comment, and math syntax.
- [x] 1.2 Select a source-backed VS Code custom text editor and CodeMirror 6 projection model.
- [x] 1.3 Define versioned host/webview synchronization and fallback behavior.
- [x] 1.4 Define parser bridge alignment with Texpst's pinned Typst syntax revision and licensing boundary.

## 2. Parser Bridge

- [x] 2.1 Add a minimal Rust/WASM parser bridge using the repository-pinned Typst syntax source. (`typst-syntax-projection` + `typst-syntax-projection-wasm`; 17 + 9 tests)
- [x] 2.2 Expose stable node-kind identifiers and UTF-16 source spans. (DTOs serialize UTF-16 `[start, end)` pairs; runtime-verified in Node)
- [x] 2.3 Add parser tests for nesting, malformed syntax, Unicode, CRLF, and incremental/full-parse parity. (core crate test suite; stateless full-parse contract)
- [x] 2.4 Add build and packaging integration for system and web VS Code extension targets. (`build:projection-wasm` script; wired into `buildTinymistVscodeWeb`; verified release wasm32 build + wasm-bindgen glue in `editors/vscode/out/`)

## 3. Custom Text Editor

- [x] 3.1 Register a `CustomTextEditorProvider` for the Typst Zen Editor. (`tinymist.zenEditor`, `priority: "option"` so it is opt-in)
- [x] 3.2 Bundle CodeMirror 6 and initialize it from the authoritative TextDocument snapshot. (esbuild webview bundle `out/zen-editor.js`; initialized from `documentSnapshot`)
- [x] 3.3 Implement versioned edit messages and apply validated edits through WorkspaceEdit. (`protocol.ts` validation; one batch = one `WorkspaceEdit`/undo step; 13 unit tests)
- [x] 3.4 Reflect host-originated TextDocument changes without echo loops or stale updates. (suppression flags on both host and webview; stale batches answered with a fresh snapshot)
- [x] 3.5 Add open-in-source-editor fallback and preview command integration. (`tinymist.zenEditor.openInSourceEditor` via `vscode.openWith ... "default"`; preview reuses the existing Tinymist preview command on the same URI)

## 4. Inline Concealment

- [x] 4.1 Implement parser-driven concealment for strong and emphasis delimiters only. (projection-driven `Decoration.replace` ranges; no regex/TextMate inference)
- [x] 4.2 Implement cursor/selection-aware reveal and atomic cursor movement. (8 unit tests: content entry, boundary contact, spanning selection, multi-cursor, re-conceal on exit)
- [x] 4.3 Preserve malformed and unsupported syntax as visible raw source. (projection omits them; conceal ranges only come from parser-confirmed nodes)
- [x] 4.4 Handle IME composition, multi-cursor, undo/redo, and external edits. (`update.view.composing` defers decoration changes; `editorState` messages report composition transitions; multi-cursor covered by tests; undo/redo via host WorkspaceEdit steps)

## 5. Verification and Rollout

- [ ] 5.1 Add webview, synchronization, and Extension Host tests.
- [ ] 5.2 Run TypeScript lint/type-check, parser tests, and Extension Host tests.
- [ ] 5.3 Benchmark large documents and verify parser/WASM memory disposal.
- [ ] 5.4 Keep the custom editor opt-in until correctness and performance gates pass.
