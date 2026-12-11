## 1. Repository and Parser Investigation

- [ ] 1.1 Inspect existing workspace crate conventions, test helpers, and benchmark conventions.
- [ ] 1.2 Inspect the exact pinned `typst-syntax` 0.15.1 CST node variants, span semantics, and parser behavior for strong/emphasis.
- [ ] 1.3 Record the resolved Typst source revision and parser license/provenance.

## 2. Projection Core

- [ ] 2.1 Add the focused Rust crate and register it in the workspace.
- [ ] 2.2 Implement explicit stable node-kind identifiers and compact projection result types.
- [ ] 2.3 Implement parser-backed strong/emphasis extraction with conservative exclusions.
- [ ] 2.4 Implement UTF-8 byte and UTF-16 code-unit conversion with typed boundary errors.
- [ ] 2.5 Validate ranges, nesting, ordering, and source generation.

## 3. Correctness Tests

- [ ] 3.1 Add strong/emphasis, nesting, adjacency, and plain-text fixtures.
- [ ] 3.2 Add escaped, malformed, incomplete, comment, raw, code, and math fixtures.
- [ ] 3.3 Add Chinese, emoji, supplementary-plane, combining-mark, LF, and CRLF tests.
- [ ] 3.4 Add coordinate round-trip and invalid-boundary tests.
- [ ] 3.5 Add malformed-input no-panic tests and deterministic-output tests.

## 4. Validation and Handoff

- [ ] 4.1 Run crate tests and workspace formatting/lint checks.
- [ ] 4.2 Add a small representative benchmark if existing conventions support it.
- [ ] 4.3 Document the stable API and parser compatibility identifier for the future WASM adapter.
- [ ] 4.4 Update the inline-concealment OpenSpec to consume this crate rather than defining a second parser contract.
