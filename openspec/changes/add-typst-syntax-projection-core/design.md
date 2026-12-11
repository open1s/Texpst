## 1. Goals and invariants

The projection core converts a Typst source string into a compact list of supported syntax spans. It does not edit or normalize source.

Normative invariants:

1. Input source is immutable.
2. Every returned range is half-open: [start, end).
3. Rust-facing offsets are UTF-8 byte offsets and must lie on UTF-8 character boundaries.
4. Editor-facing offsets are absolute UTF-16 code-unit offsets, derived from the exact same source snapshot. They are not VS Code line/character positions; the extension host converts them using the matching document snapshot.
5. The projection result carries the caller-supplied source generation, which applies to every span in that result.
6. Unsupported or ambiguous syntax is omitted from the projection result, never guessed.
7. Node-kind IDs are explicit constants owned by this crate; parser enum discriminants are never serialized as a public contract.
8. Results are deterministic for identical source and parser version.

## 2. Crate boundary

Create the focused workspace crate `crates/typst-syntax-projection`. The workspace's `crates/*` member glob discovers it automatically.

Dependencies:
- `typst-syntax.workspace = true`
- `serde.workspace = true` only if a later consumer needs serialization; avoid adding it to the initial core unless required by the public API.
- Standard library for coordinate conversion and compact result structures.

Do not depend on the full `typst` compiler, Tinymist LSP runtime, VS Code APIs, or any web framework. The crate should be usable by native Rust tests and a future WASM wrapper.

## 3. Public data contract

The initial API should be deliberately small:

- M1 has no public configuration object: supported constructs and exclusion policy are intentionally fixed to keep the first contract deterministic. Add configuration only when a concrete second consumer requires it.
- `ProjectionResult`: caller-provided source generation, parser compatibility identifier, and ordered node spans.
- `ProjectionNode`: stable `kind`, full construct range, opening delimiter range, content range, closing delimiter range.
- `SourceRange`: half-open UTF-8 byte range.
- `Utf16Range`: half-open UTF-16 code-unit range.
- `NodeKind`: explicit `repr(u16)` with crate-owned stable values; never serialize Typst parser enum discriminants.
- `Utf16Index`: one per-source-snapshot index for bidirectional UTF-8 byte / UTF-16 code-unit conversion, with invalid-boundary errors.

The exact public Rust names may be adapted to local conventions, but the semantic fields and invariants above are required.

Do not export parser-internal AST nodes wholesale. The editor only needs a minimal projection vocabulary.

## 4. Syntax extraction

Use the pinned `typst-syntax` parser/CST and source spans. Do not classify markup using regular expressions, TextMate scopes, or character scanning as a substitute for parsing.

Initial candidates:
- Strong markup.
- Emphasis markup.

A candidate is emitted only if:
- The parser identifies the corresponding complete construct.
- Opening and closing delimiters can be identified unambiguously.
- All ranges are ordered, nested consistently, and within source bounds.
- The construct is not inside excluded contexts.

Excluded contexts for this milestone:
- Code expressions.
- Raw inline and block content.
- Line and block comments.
- Math bodies.
- Escaped delimiter sequences and parser error/incomplete regions.

Important implementation note: verify the exact Typst 0.15.1 CST node variants and span semantics in the checked-out dependency before coding. Do not assume names or child layouts from upstream documentation or another Typst revision. Where the parser cannot prove the exact delimiter range, omit that node.

Nested strong/emphasis constructs should be emitted as nested spans when the CST provides an unambiguous structure. Adjacent constructs must remain distinct. Overlapping but non-nested ranges are invalid and must fail closed for the affected candidates.

## 5. Coordinate model

UTF-8 byte offsets are canonical inside Rust because Typst parser spans are byte-oriented.

Implement conversion to UTF-16 offsets by scanning Unicode scalar values from the start of the exact source snapshot:
- BMP scalar: one UTF-16 code unit.
- Supplementary scalar: two UTF-16 code units.
- A byte offset inside a UTF-8 scalar is invalid.
- A UTF-16 offset inside a surrogate pair is invalid when converting in the reverse direction.

Do not compute UTF-16 offsets by counting bytes, Unicode scalar values, or grapheme clusters. VS Code and JavaScript string indexing use UTF-16 code units; grapheme clusters are a separate display concern.

For repeated conversions, a per-source line-start/index table may be introduced only if profiling justifies it. The first implementation should favor correctness and simple bounded algorithms.

Line/column helpers must explicitly document whether columns are UTF-8 bytes or UTF-16 code units. Avoid an ambiguous generic `Position` type.

## 6. Ordering and validation

Sort nodes deterministically by:
1. start byte ascending;
2. end byte descending (outer node before nested node);
3. stable node kind.

Validate:
- all offsets are within source length;
- all offsets are UTF-8 boundaries;
- opening/content/closing ranges compose the full range without gaps unless the parser representation explicitly includes intervening syntax;
- child spans are contained by parent spans;
- siblings do not overlap;
- UTF-16 mappings round-trip to the original byte boundaries.

If validation fails for a candidate, omit that candidate and record a test-visible diagnostic reason. Do not panic on user-authored malformed Typst.

## 7. Versioning

The result should include a caller-provided generation/version. This is not a parser version and must not be generated internally from wall-clock time.

Expose `PARSER_COMPAT`, tied to the exact pinned Typst syntax revision (`tinymist/v0.15.1`, commit `59b5999da8e74e74583069408d2564fc1f9bc973`). A future WASM adapter must report this value so the webview can reject incompatible parser artifacts.

Do not use Rust enum discriminants as stable wire IDs. Any wire representation added later must have an explicit mapping and compatibility tests.

## 8. Error model

Distinguish:
- invalid caller range / invalid UTF-8 boundary;
- parser-level incomplete or malformed syntax (normal user input; not a fatal error);
- unsupported syntax (normal; omitted);
- internal projection invariant violation (candidate omitted and test-visible);
- incompatible parser artifact (fatal to projection consumer; consumer must show raw source).

Malformed documents are normal editor input. The public API must not require the whole document to parse successfully before returning valid, independent candidates elsewhere.

## 9. Testing

Unit and fixture tests:
- simple strong and emphasis;
- nested strong/emphasis in both nesting orders where valid Typst syntax permits;
- adjacent constructs and plain text boundaries;
- escaped delimiters;
- delimiters inside comments, raw inline/block, code expressions, and math;
- unclosed/open-only/close-only delimiters;
- malformed outer construct containing otherwise valid-looking inner text;
- Chinese text before, inside, and after nodes;
- emoji and other supplementary-plane characters before and inside nodes;
- combining marks;
- LF and CRLF;
- empty input and very large single-line input.

Coordinate tests:
- byte-to-UTF-16 and UTF-16-to-byte round trips at every valid boundary;
- reject byte positions inside a multibyte UTF-8 scalar;
- reject UTF-16 positions inside surrogate pairs;
- ensure line/column conventions are explicit.

Differential tests:
- compare incremental edits only if incremental parsing is introduced later;
- for this milestone, compare projection results against fresh full parse after a sequence of source edits.

Property tests may be added if the repository already has an established property-testing dependency; do not add a new framework solely for this small crate without justification.

## 10. Performance

The first milestone is correctness-first full parsing. Add a baseline benchmark for representative small, medium, and large Typst documents if the repository's benchmark conventions make this inexpensive.

Avoid:
- serializing a complete CST;
- allocating a String per token/node unnecessarily;
- repeated whole-source UTF-16 conversion for every node;
- parsing the same unchanged source more than once inside a single API call.

Do not promise incremental parsing until the exact parser API is verified and parity tests exist.

## 11. Licensing and provenance

Do not copy Texpile AGPL-3.0 implementation, assets, generated code, or WASM artifacts.

Record the exact Typst source revision resolved by Cargo and the license of the parser dependency. Keep new dependencies minimal and record their licenses before adoption.

## 12. Acceptance criteria

- The crate builds under the workspace's declared Rust version.
- Strong/emphasis candidates are extracted from parser-confirmed CST nodes only.
- Excluded and malformed regions remain unprojected.
- Every returned range is validated and deterministic.
- UTF-8/UTF-16 conversion passes Unicode boundary tests.
- Tests cover LF/CRLF, nesting, escaped delimiters, and malformed input.
- No VS Code, Webview, CodeMirror, or WASM dependency is introduced in this milestone.
