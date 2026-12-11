import { describe, expect, it } from "vitest";

import { decideEditBatch, parseWebviewMessage, type SourceEdit } from "./protocol";

describe("decideEditBatch", () => {
  const edits: SourceEdit[] = [{ start: 0, end: 2, text: "xy" }];

  it("applies a batch matching the current version", () => {
    const decision = decideEditBatch(5, 5, 10, edits);
    expect(decision).toEqual({ action: "apply", edits });
  });

  it("rejects a stale batch so the host resynchronizes", () => {
    const decision = decideEditBatch(4, 5, 10, edits);
    expect(decision).toEqual({ action: "reject-stale" });
  });

  it("rejects a batch from a future version as invalid", () => {
    const decision = decideEditBatch(6, 5, 10, edits);
    expect(decision).toEqual({
      action: "reject-invalid",
      reason: "base version is ahead of the document",
    });
  });

  it("rejects non-integer versions", () => {
    expect(decideEditBatch(1.5, 1, 10, edits).action).toBe("reject-invalid");
    expect(decideEditBatch(1, Number.NaN, 10, edits).action).toBe("reject-invalid");
  });

  it("rejects out-of-bounds edits", () => {
    expect(decideEditBatch(5, 5, 3, [{ start: 0, end: 4, text: "" }]).action).toBe(
      "reject-invalid",
    );
    expect(decideEditBatch(5, 5, 3, [{ start: -1, end: 1, text: "" }]).action).toBe(
      "reject-invalid",
    );
  });

  it("rejects reversed ranges", () => {
    expect(decideEditBatch(5, 5, 10, [{ start: 3, end: 2, text: "" }]).action).toBe(
      "reject-invalid",
    );
  });

  it("rejects overlapping or unordered edits", () => {
    expect(
      decideEditBatch(5, 5, 10, [
        { start: 0, end: 3, text: "a" },
        { start: 2, end: 5, text: "b" },
      ]).action,
    ).toBe("reject-invalid");
    expect(
      decideEditBatch(5, 5, 10, [
        { start: 4, end: 5, text: "a" },
        { start: 0, end: 1, text: "b" },
      ]).action,
    ).toBe("reject-invalid");
  });

  it("accepts adjacent ordered edits", () => {
    const decision = decideEditBatch(5, 5, 10, [
      { start: 0, end: 3, text: "a" },
      { start: 3, end: 5, text: "b" },
    ]);
    expect(decision.action).toBe("apply");
  });

  it("rejects malformed edit entries", () => {
    expect(decideEditBatch(5, 5, 10, [{ start: 0.5, end: 1, text: "" }]).action).toBe(
      "reject-invalid",
    );
    expect(decideEditBatch(5, 5, 10, [{ start: 0, end: 1 }]).action).toBe("reject-invalid");
    expect(decideEditBatch(5, 5, 10, "not-an-array").action).toBe("reject-invalid");
  });
});

describe("parseWebviewMessage", () => {
  it("parses ready messages", () => {
    expect(parseWebviewMessage({ type: "ready" })).toEqual({ type: "ready" });
  });

  it("parses editorState and defaults composing to false", () => {
    expect(parseWebviewMessage({ type: "editorState", composing: true })).toEqual({
      type: "editorState",
      composing: true,
    });
    expect(parseWebviewMessage({ type: "editorState" })).toEqual({
      type: "editorState",
      composing: false,
    });
  });

  it("parses applyEdits with a missing edits array as empty", () => {
    expect(parseWebviewMessage({ type: "applyEdits", baseVersion: 3 })).toEqual({
      type: "applyEdits",
      baseVersion: 3,
      edits: [],
    });
  });

  it("returns undefined for unknown or malformed messages", () => {
    expect(parseWebviewMessage({ type: "explode" })).toBeUndefined();
    expect(parseWebviewMessage(null)).toBeUndefined();
    expect(parseWebviewMessage("ready")).toBeUndefined();
    expect(parseWebviewMessage({ type: "applyEdits" })).toBeUndefined();
  });
});
