import { expect, test } from "vitest";
import { formatCount } from "./format";

test("formats large numbers compactly", () => {
  expect(formatCount(1200)).toBe("1.2K");
});
