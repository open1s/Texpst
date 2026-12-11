# Tasks: Syntax Projection WASM Adapter

## 1. Adapter Crate

- [x] 1.1 Add `crates/typst-syntax-projection-wasm` with workspace-inherited metadata and `cdylib` + `rlib` crate types.
- [x] 1.2 Define target-independent serialization DTOs (UTF-16 ranges as `[start, end)` pairs) over the core projection result.
- [x] 1.3 Implement `wasm-bindgen` exports: `project(source, generation)` and `parser_compat()`, with generation passthrough and no adapter-side caching.

## 2. Tests

- [x] 2.1 Native unit tests: DTO shape via `serde_json`, generation passthrough, `parser_compat` value (9 tests pass).
- [x] 2.2 Native unit tests: UTF-16 ranges for Unicode fixtures (supplementary plane, CRLF) match the core's `Utf16Index` output.

## 3. Validation and Handoff

- [x] 3.1 Verify `cargo build -p typst-syntax-projection-wasm --target wasm32-unknown-unknown --locked` succeeds (dev profile, 1m31s).
- [x] 3.2 Run workspace gates: `cargo metadata --locked`, `cargo test`, `cargo fmt --check`, `cargo clippy` (all clean for the new crate).
- [x] 3.3 Update the inline-concealment OpenSpec design to name this adapter as the parser bridge for the editor surface.
