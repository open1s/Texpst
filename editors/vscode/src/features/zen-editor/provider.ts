import * as vscode from "vscode";

import { IContext } from "../../context";

import { decideEditBatch, parseWebviewMessage, type HostToWebviewMessage } from "./protocol";

/**
 * The expected parser compatibility identifier for the pinned Typst parser.
 * See `crates/typst-syntax-projection` (`PARSER_COMPAT`).
 */
export const EXPECTED_PARSER_COMPAT = "typst-syntax/tinymist-v0.15.1";

interface EditorDocumentState {
  document: vscode.TextDocument;
  /** Suppresses echo of webview-originated edits back to the webview. */
  suppressChangeReflection: boolean;
}

/**
 * Host side of the Typst Zen Editor.
 *
 * The VS Code `TextDocument` remains the only authoritative document. The
 * webview keeps a mirror for rendering; every webview edit is validated and
 * committed through `WorkspaceEdit` so LSP, diagnostics, preview, undo/redo,
 * and Git observe the same source (design §2.1, §2.4).
 */
export class ZenEditorProvider implements vscode.CustomTextEditorProvider {
  public static readonly viewType = "tinymist.zenEditor";

  public static register(context: vscode.ExtensionContext): ZenEditorProvider {
    return new ZenEditorProvider(context);
  }

  private readonly documents = new Map<string, EditorDocumentState>();

  private constructor(private readonly context: vscode.ExtensionContext) {}

  async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    token: vscode.CancellationToken,
  ): Promise<void> {
    const state: EditorDocumentState = {
      document,
      suppressChangeReflection: false,
    };
    this.documents.set(document.uri.toString(), state);

    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, "out")],
    };

    const disposables: vscode.Disposable[] = [
      webviewPanel.onDidDispose(() => {
        for (const disposable of disposables.splice(0)) {
          disposable.dispose();
        }
        this.documents.delete(document.uri.toString());
      }),
    ];

    const postMessage = (message: HostToWebviewMessage) => {
      void webviewPanel.webview.postMessage(message);
    };

    const sendSnapshot = () => {
      postMessage({
        type: "documentSnapshot",
        version: document.version,
        uri: document.uri.toString(),
        text: document.getText(),
        languageId: document.languageId,
      });
    };

    // Authoritative host-side changes (other editor, formatter, reload) are
    // reflected into the webview unless the change originated from the
    // webview itself (no echo loop).
    disposables.push(
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (event.document.uri.toString() !== document.uri.toString()) {
          return;
        }
        if (state.suppressChangeReflection) {
          return;
        }
        postMessage({
          type: "documentChanged",
          version: document.version,
          text: document.getText(),
        });
      }),
    );

    disposables.push(
      webviewPanel.webview.onDidReceiveMessage((data: unknown) => {
        const message = parseWebviewMessage(data);
        if (!message) {
          return;
        }

        switch (message.type) {
          case "ready":
            sendSnapshot();
            break;
          case "editorState":
            // Selection/composition state is currently only informational.
            break;
          case "applyEdits":
            this.applyWebviewEdits(state, message.baseVersion, message.edits, postMessage);
            break;
        }
      }),
    );

    if (token.isCancellationRequested) {
      return;
    }

    webviewPanel.webview.html = this.buildHtml(webviewPanel.webview);
  }

  /**
   * Validates and applies one webview edit batch as one coherent
   * `WorkspaceEdit`/undo step. Stale batches are answered with a fresh
   * snapshot; invalid batches are dropped.
   */
  private async applyWebviewEdits(
    state: EditorDocumentState,
    baseVersion: number,
    edits: unknown,
    postMessage: (message: HostToWebviewMessage) => void,
  ): Promise<void> {
    const { document } = state;
    const decision = decideEditBatch(
      baseVersion,
      document.version,
      document.getText().length,
      edits,
    );

    if (decision.action === "reject-stale") {
      postMessage({
        type: "documentSnapshot",
        version: document.version,
        uri: document.uri.toString(),
        text: document.getText(),
        languageId: document.languageId,
      });
      return;
    }

    if (decision.action === "reject-invalid") {
      console.warn(`[tinymist] rejected invalid zen editor edit batch: ${decision.reason}`);
      return;
    }

    if (decision.edits.length === 0) {
      return;
    }

    const workspaceEdit = new vscode.WorkspaceEdit();
    for (const edit of decision.edits) {
      workspaceEdit.replace(
        document.uri,
        new vscode.Range(document.positionAt(edit.start), document.positionAt(edit.end)),
        edit.text,
      );
    }

    state.suppressChangeReflection = true;
    try {
      await vscode.workspace.applyEdit(workspaceEdit);
    } finally {
      state.suppressChangeReflection = false;
    }

    // The webview applied its own edit optimistically; confirm the
    // authoritative version so its next batch bases on reality.
    postMessage({
      type: "documentChanged",
      version: document.version,
      text: document.getText(),
    });
  }

  private buildHtml(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, "out", "zen-editor.js"),
    );
    const resourceBase = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, "out"),
    );
    const nonce = ZenEditorProvider.nonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'none'; script-src 'nonce-${nonce}' 'wasm-unsafe-eval'; style-src 'unsafe-inline' ${webview.cspSource}; font-src ${webview.cspSource}; connect-src ${resourceBase};">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Typst Zen Editor</title>
</head>
<body>
  <div id="editor"></div>
  <script nonce="${nonce}">window.__ZEN_RESOURCE_BASE__ = "${resourceBase}/";</script>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }

  private static nonce(): string {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let nonce = "";
    for (let i = 0; i < 32; i++) {
      nonce += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return nonce;
  }
}

/**
 * Registers the Typst Zen Editor custom text editor.
 *
 * The editor is opt-in: it is contributed with `priority: "option"` in the
 * manifest, so the ordinary text editor remains the default until the
 * correctness and performance gates pass (tasks 5.4).
 */
export function zenEditorActivate(context: IContext): void {
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      ZenEditorProvider.viewType,
      ZenEditorProvider.register(context.context),
      { supportsMultipleEditorsPerDocument: false },
    ),
    vscode.commands.registerCommand("tinymist.zenEditor.openInSourceEditor", async () => {
      const activeEditor = vscode.window.activeTextEditor;
      const document =
        activeEditor?.document ??
        vscode.workspace.textDocuments.find((candidate) => candidate.languageId === "typst");

      if (!document) {
        await vscode.window.showWarningMessage(
          "Open a Typst document before switching to the source editor.",
        );
        return;
      }

      // The ordinary text editor is the source-mode fallback and recovery
      // path (design §1.1, §2.6).
      await vscode.commands.executeCommand("vscode.openWith", document.uri, "default");
    }),
  );
}
