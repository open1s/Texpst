## ADDED Requirements

### Requirement: Parser-backed source projection

The projection core MUST classify supported Typst constructs using the repository-pinned Typst syntax parser and MUST NOT infer markup semantics from regular expressions, TextMate scopes, or delimiter character scans.

#### Scenario: Project supported markup

- **WHEN** the parser identifies a complete, unambiguous strong or emphasis construct
- **THEN** the projection result contains its stable node kind and full, opening, content, and closing source ranges
- **AND** the original source remains unchanged

#### Scenario: Preserve unsupported and malformed syntax

- **WHEN** a construct is incomplete, malformed, unsupported, or cannot be mapped to exact delimiter spans
- **THEN** the projection result omits that construct
- **AND** consumers can continue displaying the original source unchanged

#### Scenario: Exclude non-markup contexts

- **WHEN** delimiter-like characters occur inside code expressions, raw content, comments, or math bodies
- **THEN** those characters are not emitted as concealment candidates

### Requirement: Stable source coordinates

The projection core MUST use half-open UTF-8 byte ranges as its canonical Rust coordinate system and MUST provide validated UTF-16 code-unit conversions for editor consumers.

#### Scenario: Convert supplementary Unicode characters

- **WHEN** a source range follows or contains supplementary-plane Unicode characters
- **THEN** its UTF-16 range accounts for the two-code-unit representation
- **AND** conversion round-trips to the original UTF-8 byte boundaries

#### Scenario: Reject invalid coordinate boundaries

- **WHEN** a caller supplies a byte offset inside a UTF-8 scalar or a UTF-16 offset inside a surrogate pair
- **THEN** conversion returns a typed error rather than rounding or producing an invalid span

### Requirement: Deterministic and validated projection results

The projection core MUST validate all emitted ranges against the exact source snapshot and MUST use explicit stable node-kind identifiers.

#### Scenario: Validate emitted ranges

- **WHEN** a projection result is produced
- **THEN** every range is within source bounds and on valid UTF-8 boundaries
- **AND** nested and sibling ranges obey the documented containment and ordering rules

#### Scenario: Preserve node-kind compatibility

- **WHEN** a consumer reads a projection node kind
- **THEN** the identifier is defined by the projection crate's explicit compatibility table
- **AND** it does not depend on Rust enum discriminant layout

#### Scenario: Handle malformed documents safely

- **WHEN** the input contains malformed or incomplete Typst syntax
- **THEN** projection returns valid independent candidates where possible
- **AND** does not panic or require the entire document to parse successfully
