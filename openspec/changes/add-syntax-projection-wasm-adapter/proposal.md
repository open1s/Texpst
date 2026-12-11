# Add Syntax Projection WASM Adapter

## Why

Issue #6 Phase 1 (M1-03) requires that parser projection be usable from the editor surface with version-safe synchronization. The `typst-syntax-projection` core crate is Rust-only. The VS Code extension host and its webviews consume JavaScript, so a narrow WASM bridge is required before any editor-facing consumer (inline concealment, visual editing) can use the parser-backed projection.

The adapter must not widen the parser contract: it serializes the existing projection result and passes the caller-owned generation and parser compatibility identifier through unchanged, so stale results remain detectable at the editor boundary.

## What Changes

- Add a focused WASM adapter crate `typst-syntax-projection-wasm` wrapping `typst-syntax-projection`.
- Expose `project(source, generation)` to JavaScript via `wasm-bindgen`, returning UTF-16 ranges serialized for editor consumption.
- Expose the parser compatibility identifier so consumers can reject results from an unexpected parser revision.
- Pass the caller-owned generation through unchanged; the adapter never generates or mutates versions.
- Keep the serialization DTOs target-independent so their shape is unit-testable on the native host.
- Build for `wasm32-unknown-unknown` as part of validation.

## Non-goals

- No editor UI, concealment, or webview implementation (Phase 2).
- No incremental parsing API.
- No source edits, serialization, or reverse conversion.
- No bundler/packaging integration into the VS Code extension build (task left for the consuming change).
- No change to the projection core's semantic contract.

## Impact

- Rust workspace: one new crate (`crates/*` glob discovers it automatically).
- Dependencies: `wasm-bindgen`, `serde`, `serde-wasm-bindgen`, `serde_json` (test) — all already pinned in the workspace.
- Follow-up: Phase 2 inline concealment consumes this adapter instead of defining its own parser bridge.
