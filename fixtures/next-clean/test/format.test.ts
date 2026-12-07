import { expect, test } from "vitest";
import { formatTitle } from "../lib/format";
test("formats", () => expect(formatTitle("a")).toBe("A"));
