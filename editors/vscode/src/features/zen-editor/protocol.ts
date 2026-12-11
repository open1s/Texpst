/**
 * Versioned synchronization protocol between the extension host and the
 * Typst Zen Editor webview.
 *
 * This module is pure TypeScript: it must not import `vscode` so that the
 * message validation rules can be unit-tested without a running editor.
 *
 * See `openspec/changes/add-typst-inline-syntax-conceal/design.md` §2.4.
 * All webview messages are treated as untrusted input: every message is
 * shape-validated before use.
 */

/** Host → Webview: initial text, URI identity, version, and language mode. */
export interface DocumentSnapshotMessage {
  type: "documentSnapshot";
  /** Authoritative VS Code document version at snapshot time. */
  version: number;
  /** Document URI as a string, for identity display only. */
  uri: string;
  /** Full authoritative text. */
  text: string;
  /** Document language identifier. */
  languageId: string;
}

/** Host → Webview: authoritative text changes and the new version. */
export interface DocumentChangedMessage {
  type: "documentChanged";
  /** New authoritative VS Code document version. */
  version: number;
  /** Full authoritative text after the change. */
  text: string;
}

/** A single text edit in UTF-16 offsets against one base version. */
export interface SourceEdit {
  /** Inclusive start UTF-16 offset in the base document. */
  start: number;
  /** Exclusive end UTF-16 offset in the base document. */
  end: number;
  /** Replacement text (may be empty for deletions). */
  text: string;
}

/** Webview → Host: ordered source edits with the base version. */
export interface ApplyEditsMessage {
  type: "applyEdits";
  /** Document version the edits were computed against. */
  baseVersion: number;
  /** Ordered, non-overlapping edits in ascending start order. */
  edits: SourceEdit[];
}

/** Webview → Host: webview initialization complete. */
export interface ReadyMessage {
  type: "ready";
}

/** Webview → Host: selection/composition state for host-side UX decisions. */
export interface EditorStateMessage {
  type: "editorState";
  /** Whether an IME composition is active in the webview. */
  composing: boolean;
}

export type HostToWebviewMessage = DocumentSnapshotMessage | DocumentChangedMessage;

export type WebviewToHostMessage = ApplyEditsMessage | ReadyMessage | EditorStateMessage;

/**
 * Result of validating a webview edit batch against the authoritative state.
 */
export type EditBatchDecision =
  | { action: "apply"; edits: SourceEdit[] }
  | { action: "reject-stale" }
  | { action: "reject-invalid"; reason: string };

/**
 * Validates an edit batch against the authoritative document state.
 *
 * Rules (design §2.4):
 * - A batch whose base version is behind the current version is stale and
 *   must be rejected; the host responds with a fresh snapshot.
 * - Edits must be ordered, in-bounds, non-overlapping, and non-reversed.
 * - A batch for a future version is treated as invalid, not stale.
 *
 * @param baseVersion the version claimed by the webview batch
 * @param currentVersion the authoritative document version
 * @param docLength the authoritative document length in UTF-16 units
 * @param edits the claimed edits
 */
export function decideEditBatch(
  baseVersion: number,
  currentVersion: number,
  docLength: number,
  edits: unknown,
): EditBatchDecision {
  if (!Number.isInteger(baseVersion) || !Number.isInteger(currentVersion)) {
    return { action: "reject-invalid", reason: "versions must be integers" };
  }

  if (baseVersion > currentVersion) {
    return { action: "reject-invalid", reason: "base version is ahead of the document" };
  }

  if (baseVersion < currentVersion) {
    return { action: "reject-stale" };
  }

  if (!Array.isArray(edits)) {
    return { action: "reject-invalid", reason: "edits must be an array" };
  }

  let lastEnd = -1;
  for (const edit of edits) {
    if (!isSourceEdit(edit)) {
      return { action: "reject-invalid", reason: "edit must have integer offsets and text" };
    }

    if (edit.start < 0 || edit.end > docLength) {
      return { action: "reject-invalid", reason: "edit is out of document bounds" };
    }

    if (edit.start > edit.end) {
      return { action: "reject-invalid", reason: "edit range is reversed" };
    }

    if (edit.start < lastEnd) {
      return { action: "reject-invalid", reason: "edits must be ordered and non-overlapping" };
    }

    lastEnd = edit.end;
  }

  return { action: "apply", edits: edits.slice() };
}

/** Narrows an unknown webview message after shape validation. */
export function parseWebviewMessage(data: unknown): WebviewToHostMessage | undefined {
  if (typeof data !== "object" || data === null) {
    return undefined;
  }

  const message = data as Record<string, unknown>;

  switch (message.type) {
    case "ready":
      return { type: "ready" };
    case "editorState":
      return { type: "editorState", composing: message.composing === true };
    case "applyEdits": {
      if (typeof message.baseVersion !== "number") {
        return undefined;
      }
      return {
        type: "applyEdits",
        baseVersion: message.baseVersion,
        edits: Array.isArray(message.edits) ? (message.edits as SourceEdit[]) : [],
      };
    }
    default:
      return undefined;
  }
}

function isSourceEdit(value: unknown): value is SourceEdit {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const edit = value as Record<string, unknown>;
  return (
    typeof edit.start === "number" &&
    Number.isInteger(edit.start) &&
    typeof edit.end === "number" &&
    Number.isInteger(edit.end) &&
    typeof edit.text === "string"
  );
}
