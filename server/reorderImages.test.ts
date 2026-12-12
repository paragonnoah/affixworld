import { describe, expect, it } from "vitest";
import { reorderImages } from "../shared/reorderImages";

describe("photo reordering", () => {
  it("moves a dragged photo to the dropped position without losing photos", () => {
    expect(reorderImages(["cover", "kitchen", "bedroom", "view"], 3, 1)).toEqual([
      "cover",
      "view",
      "kitchen",
      "bedroom",
    ]);
  });

  it("can replace the cover photo", () => {
    expect(reorderImages(["cover", "new-cover", "bedroom"], 1, 0)).toEqual([
      "new-cover",
      "cover",
      "bedroom",
    ]);
  });
});
