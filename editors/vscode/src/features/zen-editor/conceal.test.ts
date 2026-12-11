import { describe, expect, it } from "vitest";

import { selectConcealRanges } from "./webview/main";
import type { ProjectionNode } from "./webview/main";

function strongNode(
  opening: [number, number],
  content: [number, number],
  closing: [number, number],
): ProjectionNode {
  const end = closing[1];
  return { kind: 1, source: [opening[0], end], opening, content, closing };
}

describe("selectConcealRanges", () => {
  // "*bold* _em_" — strong at 0..6, emphasis at 7..11.
  const strong = strongNode([0, 1], [1, 5], [5, 6]);
  const emphasis: ProjectionNode = {
    kind: 2,
    source: [7, 11],
    opening: [7, 8],
    content: [8, 10],
    closing: [10, 11],
  };

  it("conceals both delimiters of untouched constructs", () => {
    const ranges = selectConcealRanges([strong, emphasis], []);
    expect(ranges).toEqual([
      { from: 0, to: 1 },
      { from: 5, to: 6 },
      { from: 7, to: 8 },
      { from: 10, to: 11 },
    ]);
  });

  it("reveals the complete pair when the cursor is inside the content", () => {
    const ranges = selectConcealRanges([strong, emphasis], [{ from: 3, to: 3 }]);
    expect(ranges).toEqual([
      { from: 7, to: 8 },
      { from: 10, to: 11 },
    ]);
  });

  it("reveals the pair when the cursor touches a delimiter boundary", () => {
    // Cursor exactly on the closing delimiter start.
    const ranges = selectConcealRanges([strong], [{ from: 5, to: 5 }]);
    expect(ranges).toEqual([]);
  });

  it("reveals every construct touched by a spanning selection", () => {
    const ranges = selectConcealRanges([strong, emphasis], [{ from: 2, to: 9 }]);
    expect(ranges).toEqual([]);
  });

  it("keeps unrelated constructs concealed with a spanning selection", () => {
    // Selection spans only the emphasis.
    const ranges = selectConcealRanges([strong, emphasis], [{ from: 8, to: 9 }]);
    expect(ranges).toEqual([
      { from: 0, to: 1 },
      { from: 5, to: 6 },
    ]);
  });

  it("reveals on boundary contact from either side of a delimiter", () => {
    // Cursor just before the opening delimiter.
    expect(selectConcealRanges([strong], [{ from: 1, to: 1 }])).toEqual([]);
    // Cursor just after the closing delimiter.
    expect(selectConcealRanges([strong], [{ from: 6, to: 6 }])).toEqual([]);
  });

  it("re-conceals after cursor exit", () => {
    const inside = selectConcealRanges([strong], [{ from: 2, to: 2 }]);
    expect(inside).toEqual([]);

    const after = selectConcealRanges([strong], [{ from: 8, to: 8 }]);
    expect(after).toEqual([
      { from: 0, to: 1 },
      { from: 5, to: 6 },
    ]);
  });

  it("handles multi-cursor selections", () => {
    // Two cursors: one inside strong content, one past both constructs.
    const ranges = selectConcealRanges(
      [strong, emphasis],
      [
        { from: 2, to: 2 },
        { from: 12, to: 12 },
      ],
    );
    // Strong is revealed; emphasis (untouched) stays concealed.
    expect(ranges).toEqual([
      { from: 7, to: 8 },
      { from: 10, to: 11 },
    ]);
  });
});
