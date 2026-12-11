// Webview bootstrap for the Typst Zen Editor.
// Bundled separately by esbuild (esbuild.zen-editor.mjs) and loaded by the
// provider's generated HTML.

import { applySnapshot, bootstrapWasm, createEditor } from "./main";

// The WASM binary is resolved from the same directory as this bundle via the
// esbuild loader (see esbuild.zen-editor.mjs).
// @ts-expect-error esbuild file loader
import wasmAsset from "../../../../out/typst_syntax_projection_bg.wasm";

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
};

declare global {
  interface Window {
    /** Webview resource base injected by the provider's HTML. */
    __ZEN_RESOURCE_BASE__?: string;
  }
}

const vscode = acquireVsCodeApi();

const parent = document.getElementById("editor");
if (!parent) {
  throw new Error("zen editor root element is missing");
}

const handle = createEditor(parent, "", (message) => {
  vscode.postMessage(message);
});

const version = { current: 0 };

type HostMessage =
  | { type: "documentSnapshot"; version: number; uri: string; text: string; languageId: string }
  | { type: "documentChanged"; version: number; text: string };

function isHostMessage(data: unknown): data is HostMessage {
  if (typeof data !== "object" || data === null) {
    return false;
  }
  const message = data as Record<string, unknown>;
  if (message.type === "documentSnapshot") {
    return (
      typeof message.version === "number" &&
      typeof message.text === "string" &&
      typeof message.uri === "string"
    );
  }
  if (message.type === "documentChanged") {
    return typeof message.version === "number" && typeof message.text === "string";
  }
  return false;
}

window.addEventListener("message", (event: MessageEvent) => {
  const message: unknown = event.data;

  if (!isHostMessage(message)) {
    return;
  }

  if (message.type === "documentSnapshot") {
    version.current = message.version;
    handle.setVersion(message.version);
    handle.reflectingHost = true;
    try {
      applySnapshot(handle.view, message.text);
    } finally {
      handle.reflectingHost = false;
    }
    return;
  }

  // documentChanged: the webview's own edits are echoed back as authoritative
  // confirmations; only replace the mirror when the text actually differs to
  // preserve the cursor wherever possible.
  version.current = message.version;
  handle.setVersion(message.version);
  if (handle.view.state.doc.toString() !== message.text) {
    handle.reflectingHost = true;
    try {
      applySnapshot(handle.view, message.text);
    } finally {
      handle.reflectingHost = false;
    }
  }
});

bootstrapWasm(new URL(wasmAsset, window.__ZEN_RESOURCE_BASE__ ?? "./").toString()).then((ready) => {
  handle.setReady(ready);
  vscode.postMessage({ type: "ready" });
});
