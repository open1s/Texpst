# Design: Syntax Projection WASM Adapter

## 1. Boundary placement

The adapter is a separate crate, not a feature of the core crate, so that:

- The core crate stays dependency-light and host-testable without `wasm-bindgen`.
- The WASM surface can evolve (bundler targets, TS codegen) without touching parser logic.
- The workspace convention for optional web support (`sync-lsp`, `tinymist-package`) uses optional `wasm-bindgen`; here the crate exists only to be a bridge, so the dependency is unconditional within the crate.

## 2. Serialization contract

The editor consumes UTF-16 offsets (VS Code `TextDocument` coordinates). The core already returns `Utf16Range` values; the adapter serializes them as `[start, end)` pairs.

```ts
interface ProjectionResult {
  generation: number;        // caller-owned, passed through
  parserCompat: string;      // e.g. "typst-syntax/tinymist-v0.15.1"
  nodes: Array<{
    kind: number;            // stable NodeKind id (1 = strong, 2 = emphasis)
    source: [number, number];
    opening: [number, number];
    content: [number, number];
    closing: [number, number];
  }>;
}
```

DTOs live in a target-independent module and derive `Serialize`, so their shape is verified by native unit tests using `serde_json` before any WASM build.

## 3. Version-safe synchronization

The adapter enforces three invariants at the bridge boundary:

1. **Generation passthrough.** `project(source, generation)` echoes the generation verbatim. The adapter never invents, increments, or reorders versions.
2. **Parser compatibility disclosure.** Every result carries `parser_compat`; a consumer that sees an unexpected value must discard the result rather than interpret ranges against a different grammar.
3. **No caching.** Each call parses the given snapshot; there is no adapter-side state that could return a stale result.

Stale-result rejection itself remains the editor's responsibility (it owns document versions); the adapter only makes the check possible by passing both values through.

## 4. Error handling

`project` never panics on malformed input (the core guarantees this). The adapter returns a rejected promise / `JsError` only for programmer errors such as non-UTF-8 input, which cannot occur through `wasm-bindgen` string conversion; therefore no error path is exposed beyond `Result<JsValue, JsValue>` for future-proofing.

## 5. Testing strategy

- **Native (host):** DTO serialization shape, generation passthrough, `parser_compat` value, UTF-16 range correctness for Unicode fixtures — all runnable without a WASM runtime.
- **WASM target:** `cargo build --target wasm32-unknown-unknown` proves the bridge links. `wasm-bindgen-test` execution is deferred to the consuming Phase 2 change, which will already have a JS test harness; this story does not add a browser/node test runner.
