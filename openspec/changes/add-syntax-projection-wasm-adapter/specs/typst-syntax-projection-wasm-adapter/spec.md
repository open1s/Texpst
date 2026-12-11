## ADDED Requirements

### Requirement: WASM projection bridge

The adapter MUST expose the parser-backed projection to JavaScript through `wasm-bindgen` and MUST serialize node ranges as half-open UTF-16 code-unit pairs suitable for VS Code `TextDocument` coordinates.

#### Scenario: Project from JavaScript

- **WHEN** the adapter's `project` function is called with Typst source and a generation
- **THEN** it returns the stable node kinds and full, opening, content, and closing ranges for supported constructs in UTF-16 coordinates
- **AND** unsupported, malformed, and excluded syntax is omitted exactly as in the core contract

#### Scenario: Disclose parser compatibility

- **WHEN** any projection result is returned
- **THEN** it carries the parser compatibility identifier of the pinned parser revision

### Requirement: Version-safe result passthrough

The adapter MUST pass the caller-owned generation through unchanged and MUST NOT cache results or generate version identifiers of its own.

#### Scenario: Generation passthrough

- **WHEN** `project` is called with an arbitrary generation value
- **THEN** the returned result carries that exact value
- **AND** a consumer comparing the returned generation against its current document version can detect and discard stale results

#### Scenario: No stale adapter state

- **WHEN** the same source is projected twice with different generations
- **THEN** each result reflects only the snapshot passed to its own call

### Requirement: Target-independent serialization

The adapter's serialization DTOs MUST be testable on the native host without a WASM runtime, and the crate MUST compile for `wasm32-unknown-unknown`.

#### Scenario: Native DTO tests

- **WHEN** the crate's unit tests run on the host
- **THEN** the serialized result shape, generation passthrough, and parser compatibility value are verified without requiring a browser or node WASM runner
