import { EditorState, type Extension, Transaction } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";

import init, { project } from "../../../../out/typst_syntax_projection.js";

/**
 * The parser compatibility identifier this webview was built against.
 * Results from any other parser revision are discarded (design §2.6).
 */
export const EXPECTED_PARSER_COMPAT = "typst-syntax/tinymist-v0.15.1";

export interface ProjectionNode {
  kind: number;
  source: [number, number];
  opening: [number, number];
  content: [number, number];
  closing: [number, number];
}

export interface ProjectionResult {
  generation: number;
  parser_compat: string;
  nodes: ProjectionNode[];
}

const concealMark = Decoration.replace({});

/**
 * Computes conceal decorations for supported delimiters that are not touched
 * by the cursor or selection (design §1.3).
 *
 * Exported for unit testing; `wasmReady: false` short-circuits to no
 * decorations (the WASM-failure fallback path).
 */
/**
 * Decides which delimiter ranges to conceal for one projection result.
 *
 * Pure decision logic, exported for unit testing: a delimiter is concealed
 * only when its construct is untouched by every cursor/selection range
 * (design §1.3). Malformed and unsupported syntax never appears in the
 * projection, so it stays visible by construction (task 4.3).
 */
export function selectConcealRanges(
  nodes: ProjectionNode[],
  selections: ReadonlyArray<{ from: number; to: number }>,
): Array<{ from: number; to: number }> {
  const touches = (start: number, end: number) =>
    selections.some((range) => range.from <= end && range.to >= start);

  const ranges: Array<{ from: number; to: number }> = [];
  for (const node of nodes) {
    // Reveal the complete delimiter pair when the cursor or selection
    // touches either delimiter or the content region.
    const touched =
      touches(node.opening[0], node.opening[1]) ||
      touches(node.content[0], node.content[1]) ||
      touches(node.closing[0], node.closing[1]);
    if (touched) {
      continue;
    }
    if (node.opening[0] < node.opening[1]) {
      ranges.push({ from: node.opening[0], to: node.opening[1] });
    }
    if (node.closing[0] < node.closing[1]) {
      ranges.push({ from: node.closing[0], to: node.closing[1] });
    }
  }

  return ranges.sort((a, b) => a.from - b.from || a.to - b.to);
}

export function computeConcealDeco(
  doc: string,
  selections: ReadonlyArray<{ from: number; to: number }>,
  wasmReady: boolean,
): DecorationSet {
  if (!wasmReady || doc.length === 0) {
    return Decoration.none;
  }

  let result: ProjectionResult;
  try {
    result = project(doc, doc.length);
  } catch {
    return Decoration.none;
  }

  if (result.parser_compat !== EXPECTED_PARSER_COMPAT) {
    return Decoration.none;
  }

  const ranges = selectConcealRanges(result.nodes, selections);

  return Decoration.set(
    ranges.map((r) => concealMark.range(r.from, r.to)),
    true,
  );
}

export function createConcealExtension(isReady: () => boolean): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = computeConcealDeco(
          view.state.doc.toString(),
          view.state.selection.ranges,
          isReady(),
        );
      }

      update(update: ViewUpdate) {
        // During an active IME composition, defer parse-driven decoration
        // changes so the composition is never hidden or disrupted
        // (design §1.3). Keep the previous decorations until it ends.
        if (update.view.composing) {
          return;
        }
        if (!update.docChanged && !update.selectionSet && !update.viewportChanged) {
          return;
        }
        this.decorations = computeConcealDeco(
          update.state.doc.toString(),
          update.state.selection.ranges,
          isReady(),
        );
      }
    },
    {
      decorations: (value) => value.decorations,
    },
  );
}

/**
 * Forwards document changes as one versioned `applyEdits` message per update,
 * so one user gesture becomes one coherent host-side undo step. Host-originated
 * reflections are suppressed to avoid echo loops (design §2.4).
 */
export function createSyncExtension(
  postMessage: (message: unknown) => void,
  getBaseVersion: () => number,
  isReflectingHost: () => boolean,
): Extension {
  let lastComposing: boolean | undefined;

  return EditorView.updateListener.of((update) => {
    // Report IME composition transitions for host-side UX decisions.
    if (update.view.composing !== lastComposing) {
      lastComposing = update.view.composing;
      postMessage({ type: "editorState", composing: lastComposing });
    }

    if (!update.docChanged || isReflectingHost()) {
      return;
    }

    const edits: Array<{ start: number; end: number; text: string }> = [];
    update.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
      edits.push({
        start: fromA,
        end: toA,
        text: update.state.doc.sliceString(fromB, toB),
      });
    });

    postMessage({
      type: "applyEdits",
      baseVersion: getBaseVersion(),
      edits,
    });
  });
}

/** Applies a host-originated authoritative snapshot to the editor. */
export function applySnapshot(view: EditorView, text: string): void {
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
    annotations: Transaction.userEvent.of("tinymist.zen.hostChange"),
  });
}

export interface ZenEditorHandle {
  view: EditorView;
  setReady(ready: boolean): void;
  setVersion(version: number): void;
  /** While true, document changes are host-originated and not re-sent. */
  reflectingHost: boolean;
}

/**
 * Creates the Zen editor. The returned handle lets the bootstrap glue feed
 * host snapshots and WASM readiness into the running editor.
 */
export function createEditor(
  parent: Element,
  initialText: string,
  postMessage: (message: unknown) => void,
): ZenEditorHandle {
  const runtime = { ready: false, version: 0, reflectingHost: false };

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: initialText,
      extensions: [
        createSyncExtension(
          postMessage,
          () => runtime.version,
          () => runtime.reflectingHost,
        ),
        createConcealExtension(() => runtime.ready),
        EditorView.lineWrapping,
      ],
    }),
  });

  return {
    view,
    setReady(ready: boolean) {
      runtime.ready = ready;
      view.requestMeasure();
    },
    setVersion(version: number) {
      runtime.version = version;
    },
    get reflectingHost() {
      return runtime.reflectingHost;
    },
    set reflectingHost(value: boolean) {
      runtime.reflectingHost = value;
    },
  };
}

/**
 * Loads the projection WASM module. Returns `false` on failure so the editor
 * falls back to plain source editing without concealment (design §2.6).
 */
export async function bootstrapWasm(wasmUrl: string): Promise<boolean> {
  try {
    await init(fetch(wasmUrl));
    return true;
  } catch (error) {
    console.warn("[zen-editor] WASM projection failed to load; concealment disabled", error);
    return false;
  }
}
