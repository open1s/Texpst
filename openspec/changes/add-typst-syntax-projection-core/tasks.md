## 1. Repository and Parser Investigation

- [x] 1.1 Inspect existing workspace crate conventions, test helpers, and benchmark conventions.
- [x] 1.2 Inspect the exact pinned `typst-syntax` 0.15.1 CST node variants, span semantics, and parser behavior for strong/emphasis.
- [x] 1.3 Record the resolved Typst source revision and parser license/provenance.

## 2. Projection Core

- [x] 2.1 Add the focused Rust crate; the workspace's `crates/*` glob discovers it automatically.
- [x] 2.2 Implement explicit stable node-kind identifiers and compact projection result types.
- [x] 2.3 Implement parser-backed strong/emphasis extraction with conservative context exclusions.
- [x] 2.4 Implement UTF-8 byte and UTF-16 code-unit conversion with typed boundary errors.
- [x] 2.5 Implement range, nesting, ordering, and caller-generation handling.

## 3. Correctness Tests

- [x] 3.1 Add strong/emphasis, nesting, adjacency, and plain-text fixtures.
- [x] 3.2 Add escaped, malformed, incomplete, comment, raw, code, and math fixtures.
- [x] 3.3 Add Chinese, emoji, supplementary-plane, combining-mark, LF, and CRLF coverage.
- [x] 3.4 Add coordinate round-trip and invalid-boundary tests.
- [x] 3.5 Add malformed-input no-panic and deterministic-output tests.

## 4. Validation and Handoff

- [x] 4.1 Run crate tests and workspace formatting/lint checks (17 tests pass; clippy clean; cargo fmt applied).
- [x] 4.2 Add a small representative benchmark (`benches/typst-syntax-projection`, divan; ~7 µs small / ~9.5 ms 300 KB).
- [x] 4.3 Document the public API and parser compatibility identifier in Rust API documentation.
- [x] 4.4 Update the inline-concealment OpenSpec to consume this crate rather than defining a second parser contract.
