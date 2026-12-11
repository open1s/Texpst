## ADDED Requirements

### Requirement: Source-preserving inline syntax concealment

The Typst Zen Editor MUST keep the VS Code TextDocument as the authoritative source and MUST conceal only parser-confirmed delimiter ranges from explicitly supported constructs.

#### Scenario: Conceal supported markup delimiters

- **WHEN** a complete supported strong or emphasis construct is outside the active cursor and selection reveal region
- **THEN** the editor visually conceals its markup delimiters
- **AND** the underlying TextDocument remains byte-for-byte unchanged

#### Scenario: Reveal syntax at the cursor

- **WHEN** the cursor touches or enters a supported construct or one of its delimiters
- **THEN** the complete delimiter pair for that construct becomes visible
- **AND** the source text and cursor mapping remain stable

#### Scenario: Preserve unsupported or malformed syntax

- **WHEN** the parser reports an incomplete construct, malformed structure, or a node outside the explicit concealment policy
- **THEN** the editor displays the original source for that region without concealment

#### Scenario: Preserve syntax in excluded regions

- **WHEN** delimiter-like characters occur inside comments, raw blocks, code expressions, or math bodies
- **THEN** those characters remain visible unless a future requirement explicitly enables their concealment

#### Scenario: Commit webview edits to the canonical document

- **WHEN** a user edits text in the Typst Zen Editor
- **THEN** the extension applies a version-checked WorkspaceEdit to the same VS Code TextDocument URI
- **AND** Tinymist receives the normal document change
- **AND** undo/redo and preview continue to operate on the canonical Typst source

#### Scenario: Reject stale webview edits

- **WHEN** the webview submits an edit based on a stale document version
- **THEN** the extension rejects that edit batch
- **AND** sends the latest authoritative document snapshot to resynchronize the webview
