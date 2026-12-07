import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createAdr, listAdrs, setAdrStatus } from "../src/adr.ts";
import { makeProject } from "./helpers.ts";

describe("ADRs", () => {
  it("numbers after existing ADRs, always starts proposed and never overwrites", async () => {
    const root = await makeProject({
      "docs/adr/0002-existing.md": "# ADR 0002: Existing\n\nStatus: accepted · 2026-01-01\n",
      "docs/adr/README.md": "not an ADR",
    });
    const a = await createAdr(root, {
      title: "## Use the shared <Button>\nfor actions",
      today: "2026-12-08",
    });
    expect(a).toMatchObject({
      number: 3,
      status: "proposed",
      file: "docs/adr/0003-use-the-shared-button-for-actions.md",
    });
    const text = await readFile(path.join(root, a.file), "utf8");
    expect(text.split("\n").slice(0, 3)).toEqual([
      "# ADR 0003: Use the shared <Button> for actions",
      "",
      "Status: proposed · 2026-12-08",
    ]);
    expect((await listAdrs(root)).map((x) => [x.number, x.status])).toEqual([
      [2, "accepted"],
      [3, "proposed"],
    ]);
  });

  it("changes status only on request and records what supersedes what", async () => {
    const root = await makeProject({});
    await createAdr(root, { title: "First approach", today: "2026-12-01" });
    await createAdr(root, { title: "Second approach", today: "2026-12-02" });
    await expect(setAdrStatus(root, 1, "superseded", { today: "2026-12-08" })).rejects.toThrow(
      /--by/,
    );
    await expect(
      setAdrStatus(root, 1, "superseded", { today: "2026-12-08", supersededBy: 9 }),
    ).rejects.toThrow(/does not exist/);
    await setAdrStatus(root, 2, "accepted", { today: "2026-12-08" });
    await setAdrStatus(root, 1, "superseded", { today: "2026-12-08", supersededBy: 2 });
    expect(await listAdrs(root)).toMatchObject([
      { number: 1, status: "superseded", supersededBy: 2, date: "2026-12-08" },
      { number: 2, status: "accepted" },
    ]);
    await expect(setAdrStatus(root, 7, "accepted", { today: "2026-12-08" })).rejects.toThrow(
      /No ADR 7/,
    );
  });

  it("keeps a trailing note on the status line", async () => {
    const root = await makeProject({
      "docs/adr/0001-x.md":
        "# ADR 0001: X\n\nStatus: proposed · 2026-12-01 · research: docs/r.md\n",
    });
    await setAdrStatus(root, 1, "accepted", { today: "2026-12-08" });
    expect(await readFile(path.join(root, "docs/adr/0001-x.md"), "utf8")).toContain(
      "Status: accepted · 2026-12-08 · research: docs/r.md\n",
    );
  });

  it("refuses ADR folders outside the project", async () => {
    const root = await makeProject({});
    await expect(
      createAdr(root, { title: "Escape", today: "2026-12-08", dir: "../x" }),
    ).rejects.toThrow(/inside the project/);
  });

  it("reads StackSeal's own ADRs", async () => {
    const own = await listAdrs(path.resolve(import.meta.dirname, "../../.."));
    expect(own.length).toBeGreaterThanOrEqual(8);
    expect(own.every((a) => a.status === "accepted")).toBe(true);
  });
});
