/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { DiffLine, DiffLineKind, FileChangeSummary, FileEdit } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme, PointerFixture } from "@noldova/ui.components.angular/testing";
import { onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";

import { CardFile } from "../../../../src/app/models/card-file";
import { JoinedFileEdit } from "../../../../src/app/models/joined-file-edit";
import { ReplyExpansion } from "../../../../src/app/models/reply-expansion";
import { EditedFilesFixture } from "../../../fixtures/edited-files.fixture";
import { ExpandedStates } from "../../../fixtures/expanded-states.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { OwnCorners } from "../../../fixtures/own-corners.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { RelativePathCase } from "../../../fixtures/relative-path-case.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RowSize } from "../../../fixtures/row-size.fixture";
import { ShownPath } from "../../../fixtures/shown-path.fixture";
import { TokenColor } from "../../../fixtures/token-color.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("EditedFilesComponent", () => {
  const scaleProperty = "--nol-type-scale";
  const applyScale = (scale: number): (() => void) => {
    const root = document.documentElement;
    const earlier = root.style.getPropertyValue(scaleProperty);
    const restore = (): void => {
      AppearanceFixture.reset();
      root.style.setProperty(scaleProperty, earlier);
    };
    onTestFinished(restore);
    AppearanceFixture.apply();
    root.style.setProperty(scaleProperty, `${scale}`);
    return restore;
  };

  it.each(["", "1.25"])("puts the page's earlier text scale \"%s\" back after a size test", earlier => {
    const { style } = document.documentElement;
    onTestFinished(() => AppearanceFixture.reset());
    style.setProperty(scaleProperty, earlier);
    const restore = applyScale(1.5);
    const during = style.getPropertyValue(scaleProperty);

    restore();

    expect([during, style.getPropertyValue(scaleProperty)]).toEqual(["1.5", earlier]);
  });

  it("is as high as the kit's row while folded, with each file's row as high once open, and keeps a panel's corners", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    const files = EditedFilesFixture.render([EditedFilesFixture.edit("a.ts", []), EditedFilesFixture.edit("b.ts", [])], null, new ReplyExpansion(), true);
    const header = files.button("button.header");

    RowSize.expectHeight(header);
    RowSize.expectCorners(files.element, "radius-medium");
    header.click();
    await files.fixture.whenStable();
    RowSize.expectHeight(files.one(".name"));
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    const files = EditedFilesFixture.render([
      EditedFilesFixture.edit("a.ts", [new DiffLine(DiffLineKind.Removed, "x"), new DiffLine(DiffLineKind.Added, "y")]), EditedFilesFixture.edit("b.ts", [])
    ], null, new ReplyExpansion(), true);
    files.button("button.header").click();
    await files.fixture.whenStable();
    const items = [files.one("button.header"), files.one("li")];
    expect(items.map(t => [...t.querySelectorAll(".added, .removed")].map(u => u.textContent))).toEqual([["+1", "-1"], ["+1", "-1"]]);

    for (const item of items)
      expect(await PointedRow.changesAsync(item)).toEqual([]);
  });

  it("folds its file list behind the summary row by default, and the row's chevron opens and closes it by mouse, Enter and Space", async () => {
    const edits = [EditedFilesFixture.edit("a.ts", [new DiffLine(DiffLineKind.Added, "x")]), EditedFilesFixture.edit("b.ts", [])];
    const files = EditedFilesFixture.render(edits, null, new ReplyExpansion(), true);
    const header = files.button("button.header");

    const folded = files.foldState;
    expect(header.textContent).toContain("Edited 2 files");
    expect(PartReads.one(header, ".chevron").getAttribute("aria-hidden")).toBe("true");
    await files.clickAsync(header);
    const clicked = files.foldState;
    header.focus();
    await files.pressAsync("{Enter}");
    const entered = files.foldState;
    await files.pressAsync(" ");

    const closed = "false chevron_right 0 false";
    const open = "true keyboard_arrow_down 2 true";
    expect([folded, clicked, entered, files.foldState]).toEqual([closed, open, closed, open]);
    expect(document.activeElement).toBe(header);
  });

  it("keeps its list open with a plain summary row where it doesn't fold, as in the Changes panel", () => {
    const files = EditedFilesFixture.render([EditedFilesFixture.edit("a.ts", [new DiffLine(DiffLineKind.Added, "x")])]);

    expect([files.element.querySelector("header.header") === null, files.element.querySelector("button.header, .chevron"), files.all(".files > li").length])
      .toEqual([false, null, 1]);
  });

  it("keeps a long diff's tracks inside the card's rounded corners", async () => {
    onTestFinished(() => AppearanceFixture.reset());
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    const lines = Array.from({ length: 60 }, (_, index) => new DiffLine(DiffLineKind.Added, `const shelf${index} = "${"plank ".repeat(30)}";`));
    const files = EditedFilesFixture.render([EditedFilesFixture.edit("shed.ts", lines)]);
    const row = Required.of(files.all("li")[0]);
    await files.clickAsync(PartReads.one(row, "button.name"));
    const diff = PartReads.one(row, ".diff");

    expect([diff.scrollHeight > diff.clientHeight, diff.scrollWidth > diff.clientWidth]).toEqual([true, true]);
    expect([OwnCorners.roundedEndsOf(diff, true), OwnCorners.roundedEndsOf(diff, false)]).toEqual([1, 2]);
  });

  it("wraps each file on its own, keeps the choice while the diff is closed, and remembers it in the reply's expansion", async () => {
    const files = EditedFilesFixture.render([
      EditedFilesFixture.edit("a.ts", [new DiffLine(DiffLineKind.Added, "    const value = 'a long line';")]),
      EditedFilesFixture.edit("b.ts", [new DiffLine(DiffLineKind.Added, "second")])
    ]);
    const [first, second] = files.all("li");
    const row = Required.of(first);

    await files.clickAsync(PartReads.one(row, "button.name"));
    const wrap = EditedFilesFixture.buttonNamed(row, "Enable word wrap");
    expect(wrap.getAttribute("aria-pressed")).toBe("false");
    await files.clickAsync(wrap);

    expect(PartReads.one(row, ".diff").classList.contains("wrapped")).toBe(true);
    expect(PartReads.one(row, ".diff > div").textContent).toBe("+    const value = 'a long line';");
    await files.clickAsync(PartReads.one(Required.of(second), "button.name"));
    expect(EditedFilesFixture.buttonNamed(Required.of(second), "Enable word wrap").getAttribute("aria-pressed")).toBe("false");
    expect([...files.expansion.wrappedFiles()]).toEqual(["a.ts"]);

    await files.clickAsync(PartReads.one(row, "button.name"));
    expect(row.querySelector(".diff")).toBeNull();
    await files.clickAsync(EditedFilesFixture.buttonNamed(row, "Expand diff"));
    expect(PartReads.one(row, ".diff").classList.contains("wrapped")).toBe(true);

    await files.clickAsync(EditedFilesFixture.buttonNamed(row, "Disable word wrap"));
    expect(PartReads.one(row, ".diff").classList.contains("wrapped")).toBe(false);
    await files.clickAsync(EditedFilesFixture.buttonNamed(row, "Collapse diff"));
    expect(row.querySelector(".diff")).toBeNull();
    expect(files.element.querySelector("button button")).toBeNull();
  });

  it("shows the wrap and expand buttons' current labels as their tooltips", async () => {
    const files = EditedFilesFixture.render([EditedFilesFixture.edit("a.ts", [new DiffLine(DiffLineKind.Added, "x")])]);
    const row = files.one("li");
    const expand = EditedFilesFixture.expandButton(row);
    const closed = [row.querySelector(".wrap"), await EditedFilesFixture.tooltipOfAsync(expand)];
    await files.clickAsync(expand);
    const wrap = PartReads.one(row, ".wrap");

    expect(closed).toEqual([null, "Expand diff"]);
    expect([wrap, expand, PartReads.one(row, "button.name")].map(t => t.hasAttribute("data-nol-resizes-row"))).toEqual([true, true, true]);
    expect([await EditedFilesFixture.tooltipOfAsync(wrap), await EditedFilesFixture.tooltipOfAsync(expand)]).toEqual(["Enable word wrap", "Collapse diff"]);
    await files.clickAsync(wrap);
    expect([await EditedFilesFixture.tooltipOfAsync(wrap), await EditedFilesFixture.tooltipOfAsync(expand)]).toEqual(["Disable word wrap", "Collapse diff"]);
  });

  it.each([true, false])("points a file's arrow right while its diff is closed and down while it's open, in a card that folds: %s", async foldable => {
    const expansion = new ReplyExpansion();
    expansion.fileList.set(true);
    const files = EditedFilesFixture.render([EditedFilesFixture.edit("a.ts", [new DiffLine(DiffLineKind.Added, "x")])], null, expansion, foldable);
    const arrow = PartReads.one(EditedFilesFixture.expandButton(files.one("li")), ".material-symbols-rounded");
    const closed = arrow.textContent?.trim();
    await files.clickAsync(files.one("button.name"));
    const open = arrow.textContent?.trim();
    await files.clickAsync(EditedFilesFixture.expandButton(files.one("li")));

    expect([closed, open, arrow.textContent?.trim()]).toEqual(["chevron_right", "keyboard_arrow_down", "chevron_right"]);
  });

  it("says on the expand button whether its diff is open, as the file's name does, whichever of them opens or closes it", async () => {
    const files = EditedFilesFixture.render([EditedFilesFixture.edit("a.ts", [new DiffLine(DiffLineKind.Added, "x")])]);
    const row = files.one("li");
    const name = PartReads.one(row, "button.name");

    expect(EditedFilesFixture.expandedStates(row)).toEqual(new ExpandedStates("false", "false"));
    await files.clickAsync(EditedFilesFixture.expandButton(row));
    expect(EditedFilesFixture.expandedStates(row)).toEqual(new ExpandedStates("true", "true"));
    await files.clickAsync(name);
    expect(EditedFilesFixture.expandedStates(row)).toEqual(new ExpandedStates("false", "false"));
    await files.clickAsync(name);
    expect(EditedFilesFixture.expandedStates(row)).toEqual(new ExpandedStates("true", "true"));
    await files.clickAsync(EditedFilesFixture.expandButton(row));
    expect(EditedFilesFixture.expandedStates(row)).toEqual(new ExpandedStates("false", "false"));
  });

  it("sums the files, shows the first three until asked for the rest, and opens a diff with its lines' marks", async () => {
    const files = EditedFilesFixture.render([
      EditedFilesFixture.edit("D:\\repo\\src\\a.ts", [
        new DiffLine(DiffLineKind.Meta, "@@"), new DiffLine(DiffLineKind.Removed, "old"), new DiffLine(DiffLineKind.Added, "new"),
        new DiffLine(DiffLineKind.Context, "same")
      ]),
      EditedFilesFixture.edit("b.ts", []),
      EditedFilesFixture.edit("D:\\repo/c.ts", [new DiffLine(DiffLineKind.Added, "x")]),
      EditedFilesFixture.edit("D:\\repository\\d.ts", [new DiffLine(DiffLineKind.Added, "y")]),
      EditedFilesFixture.edit("e.ts", []),
      EditedFilesFixture.edit("f.ts", [new DiffLine(DiffLineKind.Removed, "z")])
    ], "D:\\repo");
    const header = files.one(".header");

    expect(header.textContent).toContain("Edited 6 files");
    expect(header.textContent).toContain("+3");
    expect(header.textContent).toContain("-2");
    expect(files.all("li")).toHaveLength(3);
    expect(files.names()).toEqual(["src\\a.ts", "b.ts", "c.ts"]);
    expect(files.one(".directory").textContent).toBe("src\\");
    const empty = PartReads.buttonOf(files.all("button.name")[1]);
    expect(empty.disabled).toBe(true);
    expect(empty.hasAttribute("aria-expanded")).toBe(false);

    await files.clickAsync(files.one("button.name"));
    expect([...files.one(".diff").children].map(t => [t.textContent, t.className])).toEqual([
      ["@@", "meta-line"], ["-old", "removed-line"], ["+new", "added-line"], [" same", ""]
    ]);

    const more = Required.of(files.all("button").find(t => t.textContent?.includes("Show 3 more files")));
    expect(more.hasAttribute("data-nol-resizes-row")).toBe(true);
    await files.clickAsync(more);
    expect(files.names()).toEqual(["src\\a.ts", "b.ts", "c.ts", "D:\\repository\\d.ts", "e.ts", "f.ts"]);
    expect(files.element.textContent).not.toContain("more file");
  });

  it("names a reply's added, edited and deleted files in its title and each row, counting a new file's content as its added lines", () => {
    const shown: string[][] = [];
    for (const changes of [
      [{ path: "a.ts", kind: { type: "add" }, diff: "one\ntwo\nthree\n" }, { path: "b.md", kind: "{\"type\":\"add\"}", diff: "# B\n" }],
      [{ path: "a.ts", kind: { type: "add" }, diff: "x\n" }, { path: "b.ts", kind: { type: "update", move_path: null }, diff: "@@ -1 +1 @@\n-a\n+b" },
        { path: "c.ts", kind: { type: "delete" }, diff: "gone\nalso\n" }],
      [{ path: "a.ts", kind: "update", diff: "@@ -1 +1 @@\n-a\n+b" }, { path: "b.ts", kind: { type: "update", move_path: "c.ts" }, diff: "@@ -1 +1 @@\n+c" }]
    ]) {
      shown.push(EditedFilesFixture.render(EditedFilesFixture.codexEdits(changes)).rowsShown());
      TestBed.resetTestingModule();
    }

    expect(shown).toEqual([
      ["Added 2 files +4 -0", "a.ts Added +3 -0", "b.md Added +1 -0"],
      ["Added 1 file, edited 1 file, deleted 1 file +2 -3", "a.ts Added +1 -0", "b.ts Edited +1 -1", "c.ts Deleted +0 -2"],
      ["Edited 1 file, moved 1 file +2 -1", "a.ts Edited +1 -1", "c.ts Moved +1 -0"]
    ]);
  });

  it("counts and colors changed lines whose text starts like a file header", async () => {
    const diff = "--- a/query.sql\n+++ b/query.sql\n@@ -1,3 +1,3 @@\n keep\n--- total\n---count;\n+++ total\n+++count;";
    const files = EditedFilesFixture.render(EditedFilesFixture.codexEdits([{ path: "query.sql", kind: "update", diff }]), null, new ReplyExpansion(), true);
    await files.clickAsync(files.button("button.header"));
    await files.clickAsync(EditedFilesFixture.expandButton(files.one(".files > li")));

    expect(files.rowsShown()).toEqual(["Edited 1 file +2 -2", "query.sql Edited +2 -2"]);
    expect(files.all(".diff .added-line").map(t => t.textContent.trim())).toEqual(["+++ total", "+++count;"]);
    expect(files.all(".diff .removed-line").map(t => t.textContent.trim())).toEqual(["--- total", "---count;"]);
  });

  it.each(["edit move", "move edit", "move move", "edit edit move", "edit move edit", "move edit edit", "edit move move", "move edit move", "move move edit", "move move move"])(
    "says Moved in the top line, the row and the names a screen reader hears for the changes %s, made in one reply or in joined ones", async order => {
      const changes = order.split(" ").map(t => ({ path: "a.ts", kind: t === "move" ? { type: "update", move_path: "b.ts" } : "update", diff: "@@ -1 +1 @@\n-a\n+b" }));
      const counts = `+${changes.length} -${changes.length}`;
      const summaries = changes.flatMap(t => EditedFilesFixture.codexEdits([t])).map(t => FileChangeSummary.fromEdit(t));
      const joined = [changes.map(t => EditedFilesFixture.codexEdits([t])), summaries.map(t => [t])].map(t => CardFile.of(t).map(u => u.edit));
      for (const edits of [EditedFilesFixture.codexEdits(changes), ...joined]) {
        const files = EditedFilesFixture.render(edits, null, new ReplyExpansion(), true);
        await files.clickAsync(files.button("button.header"));

        expect(files.rowsShown()).toEqual([`Moved 1 file ${counts}`, `b.ts Moved ${counts}`]);
        await expect.element(page.getByRole("button", { name: `Moved 1 file ${counts}`, exact: true })).toBeVisible();
        await expect.element(page.getByRole("button", { name: `b.ts Moved ${counts}`, exact: true })).toBeVisible();
        TestBed.resetTestingModule();
      }
    });

  it.each([
    ["only pictures", [{ path: "north.png", kind: "add" }, { path: "south.png", kind: "update" }],
      ["Added 1 file, edited 1 file", "north.png Added", "south.png Edited"]],
    ["only text files", [{ path: "a.ts", kind: "add", diff: "x\n" }, { path: "b.ts", kind: "delete", diff: "y\n" }],
      ["Added 1 file, deleted 1 file +1 -1", "a.ts Added +1 -0", "b.ts Deleted +0 -1"]],
    ["a picture and a text file", [{ path: "north.png", kind: "add" }, { path: "a.ts", kind: "add", diff: "x\n" }],
      ["Added 2 files +1 -0", "north.png Added", "a.ts Added +1 -0"]],
    ["a moved file", [{ path: "b.ts", kind: { type: "update", move_path: "c.ts" }, diff: "" }], ["Moved 1 file", "c.ts Moved"]],
    ["only moved files", [{ path: "b.ts", kind: { type: "update", move_path: "c.ts" }, diff: "@@ -1 +1 @@\n-a\n+b" },
      { path: "d.png", kind: { type: "update", move_path: "e.png" }, diff: "" }], ["Moved 2 files +1 -1", "c.ts Moved +1 -1", "e.png Moved"]],
    ["an empty new file", [{ path: "empty.txt", kind: "add", diff: "" }], ["Added 1 file", "empty.txt Added"]]
  ])("shows line counts only where lines were counted, folded and opened, for a card with %s", async (_, changes, expected) => {
    const files = EditedFilesFixture.render(EditedFilesFixture.codexEdits(changes), null, new ReplyExpansion(), true);
    const folded = files.rowsShown();
    await files.clickAsync(files.button("button.header"));

    expect(folded).toEqual(expected.slice(0, 1));
    expect(files.rowsShown()).toEqual(expected);
  });

  it("gives a screen reader no counts for files without lines, and ends their word where the counts would end", async () => {
    const changes = [{ path: "north.png", kind: "add" }, { path: "south.png", kind: "add" }];
    const pictures = EditedFilesFixture.render(EditedFilesFixture.codexEdits(changes), null, new ReplyExpansion(), true);
    await pictures.clickAsync(pictures.button("button.header"));

    await expect.element(page.getByRole("button", { name: "Added 2 files", exact: true })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "north.png Added", exact: true })).toBeVisible();
    for (const name of pictures.all("button.name"))
      AppearanceFixture.expectPixels(EditedFilesFixture.box(PartReads.one(name, ".kind")).right, EditedFilesFixture.box(name).right);
  });

  it.each([[900, 1], [900, 1.25], [300, 1], [300, 1.25]])(
    "lines up the numbers, the words and the arrows of all rows, closed and opened, in a card %i pixels wide at %f times the text size", async (width, scale) => {
      applyScale(scale);
      const lines = (kind: DiffLineKind, count: number): DiffLine[] => Array.from({ length: count }, (_, index) => new DiffLine(kind, `line ${index}`));
      const edit = (path: string, kind: string, added: number, removed: number): FileEdit =>
        new FileEdit(path, kind, [...lines(DiffLineKind.Added, added), ...lines(DiffLineKind.Removed, removed)]);
      const expansion = new ReplyExpansion();
      expansion.allFiles.set(true);
      const files = EditedFilesFixture.render([edit("src/a-trail-map-with-quite-a-long-name.ts", "update", 12_345, 9), edit("src/lake-detour.ts", "add", 46, 0),
        edit("docs/lake-detour.png", "add", 0, 0), edit("src/old-route.ts", "delete", 0, 992), edit("docs/old-route.png", "delete", 0, 0),
        edit("docs/a-walk-around-the-whole-lake.md", "move", 3, 3), edit("docs/moved.png", "move", 0, 0),
        new FileChangeSummary("build.log", "add", 1_111, 0, false, true)], null, expansion, true);
      files.element.style.width = `${width}px`;
      await files.clickAsync(files.button("button.header"));
      const closed = files.columns();
      const row = Required.of(files.all(".files > li")[5]);
      await files.clickAsync(EditedFilesFixture.expandButton(row));
      const opened = files.columns();
      const card = EditedFilesFixture.box(files.element);
      const cells = files.all(".name > .added, .name > .removed, .name > .kind, .arrow");
      const path = PartReads.one(row, ".path");
      const gaps = width === 900 ? [4, 4] : [1, 3];

      expect(row.querySelector(".diff")).not.toBeNull();
      expect(closed.filter(t => t.includes(" "))).toEqual([]);
      expect(opened).toEqual(closed);
      files.columnGaps().forEach((gap, i) => AppearanceFixture.expectPixels(gap, EditedFilesFixture.space(gaps[i] ?? 0)));
      expect(cells.filter(t => t.scrollWidth > t.clientWidth + 1 || EditedFilesFixture.box(t).right > card.right || EditedFilesFixture.box(t).left < card.left).map(t => t.textContent)).toEqual([]);
      expect(path.scrollWidth > path.clientWidth).toBe(width === 300);
      const arrow = PartReads.one(EditedFilesFixture.expandButton(row), ".material-symbols-rounded");
      AppearanceFixture.expectPixels(EditedFilesFixture.box(arrow).right, EditedFilesFixture.box(files.one(".header .chevron")).right);
    });

  it.each([640, 300, 220].flatMap(width => [1, 1.25].map(scale => [width, scale] as const)))(
    "keeps each number of the top line whole and the two together, in a card %i pixels wide at %f times the text size", async (width, scale) => {
      applyScale(scale);
      const summary = (kind: string, index: number): FileChangeSummary => new FileChangeSummary(`${index}.ts`, kind, index === 0 ? 12_345 : 0, index === 0 ? 67_890 : 0, false, true);
      const files = EditedFilesFixture.render(["update", "add", "add", "move", "move", "delete", "delete"].map(summary), null, new ReplyExpansion(), true);
      files.element.style.width = `${width}px`;
      const header = files.button("button.header");
      const parts = [".totals", ".totals > .added", ".totals > .removed"].map(t => files.one(t));
      const totals = EditedFilesFixture.box(files.one(".totals"));

      await expect.element(page.getByRole("button", { name: "Added 2 files, edited 1 file, moved 2 files, deleted 2 files +12345 -67890", exact: true })).toBeVisible();
      expect(parts.map(t => [t.textContent, t.getClientRects().length])).toEqual([["+12345-67890", 1], ["+12345", 1], ["-67890", 1]]);
      expect(totals.right).toBeLessThanOrEqual(EditedFilesFixture.box(files.one(".chevron")).left);
      expect([header.scrollWidth, header.scrollHeight]).toEqual([header.clientWidth, header.clientHeight]);
    });

  it("reaches Word wrap with the keyboard right after an opened file's name, and names each row by file, word and numbers", async () => {
    const changes = [{ path: "a.ts", kind: { type: "update", move_path: "c.ts" }, diff: "@@ -1 +1 @@\n-a\n+b" }, { path: "b.ts", kind: { type: "delete" }, diff: "gone\n" }];
    const files = EditedFilesFixture.render(EditedFilesFixture.codexEdits(changes));
    files.button("button.name").focus();
    await files.pressAsync("{Enter}");
    await files.pressAsync("{Tab}");
    const reached = document.activeElement?.getAttribute("aria-label");
    await files.pressAsync("{Tab}");

    expect([reached, document.activeElement?.getAttribute("aria-label")]).toEqual(["Enable word wrap", "Collapse diff"]);
    await expect.element(page.getByRole("button", { name: "c.ts Moved +1 -1", exact: true })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "b.ts Deleted +0 -1", exact: true })).toBeVisible();
  });

  it("keeps a file's diff open and wrapped when the file moves on, and closes it there, but opens none for a file added at its old path", async () => {
    const lines = [new DiffLine(DiffLineKind.Added, "one")];
    const expansion = new ReplyExpansion();
    expansion.files.set(new Set(["a.ts"]));
    expansion.wrappedFiles.set(new Set(["a.ts"]));
    const files = EditedFilesFixture.render([new FileEdit("b.ts", "move", lines, ["a.ts"])], null, expansion);
    const open = files.all(".diff.wrapped").length;

    await files.clickAsync(files.button("button.wrap"));
    await files.clickAsync(files.button("button.name"));
    const closed = [files.all(".diff").length, expansion.files().size, expansion.wrappedFiles().size];
    expansion.files.set(new Set(["a.ts"]));
    TestBed.resetTestingModule();
    const both = EditedFilesFixture.render([new FileEdit("b.ts", "move", lines, ["a.ts"]), new FileEdit("a.ts", "add", lines)], null, expansion);

    expect([open, closed]).toEqual([1, [0, 0, 0]]);
    expect(both.all(".file").map(t => t.classList.contains("open"))).toEqual([true, false]);
  });

  it("names a single file and offers each hidden file in the plural", () => {
    const one = EditedFilesFixture.render([EditedFilesFixture.edit("a.ts", [])]);
    expect(one.one(".header").textContent).toContain("Edited 1 file");
    TestBed.resetTestingModule();

    const many = EditedFilesFixture.render(Array.from({ length: 8 }, (_, index) => EditedFilesFixture.edit(`${index}.ts`, [])), " ");
    expect(many.element.textContent).toContain("Show 5 more files");
  });

  it("shows each file's folder in the chat before its name, from a macOS or a Windows path, and its whole path on hover, with or without a diff", async () => {
    const files = EditedFilesFixture.render([
      EditedFilesFixture.edit("/srv/repo/lib/range.ts", [new DiffLine(DiffLineKind.Added, "x")]),
      EditedFilesFixture.edit("D:\\repo\\src\\Range Set.cs", []),
      EditedFilesFixture.edit("/srv/repo/notes.md", [])
    ], "/srv/repo");
    const [first, second] = files.all(".path");

    expect(EditedFilesFixture.shownPaths(files.element)).toEqual([
      new ShownPath("lib/", "lib/range.ts"), new ShownPath("D:\\repo\\src\\", "D:\\repo\\src\\Range Set.cs"), new ShownPath("", "notes.md")
    ]);
    expect(await EditedFilesFixture.tooltipOfAsync(Required.of(first))).toBe("/srv/repo/lib/range.ts");
    expect(await EditedFilesFixture.tooltipOfAsync(Required.of(second))).toBe("D:\\repo\\src\\Range Set.cs");
  });

  it("shows a file's whole path when its name takes focus from the keyboard, beside the name, and hides it on Escape", async () => {
    const files = EditedFilesFixture.render([EditedFilesFixture.edit("/srv/repo/lib/range.ts", [new DiffLine(DiffLineKind.Added, "x")])], "/srv/repo");
    const name = files.one("button.name");
    document.body.tabIndex = -1;
    document.body.focus();
    await userEvent.tab();
    await Wait.until(() => expect(EditedFilesFixture.tooltip()).not.toBeNull());
    const tooltip = Required.of(EditedFilesFixture.tooltip());
    const shown = tooltip.getBoundingClientRect();
    const anchor = name.getBoundingClientRect();

    expect(document.activeElement).toBe(name);
    expect(tooltip.textContent?.trim()).toBe("/srv/repo/lib/range.ts");
    expect(shown.top >= anchor.bottom || shown.bottom <= anchor.top).toBe(true);

    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect(EditedFilesFixture.tooltip()).toBeNull());
    document.body.removeAttribute("tabindex");
  });

  it("shows paths relative to a chat folder that ends in a separator, as at a drive's root, and a sibling folder that shares its prefix in full", () => {
    const cases = [
      new RelativePathCase("D:\\", ["D:\\src\\a.ts", "D:\\notes.md"], [new ShownPath("src\\", "src\\a.ts"), new ShownPath("", "notes.md")]),
      new RelativePathCase("/", ["/srv/a.ts", "/notes.md"], [new ShownPath("srv/", "srv/a.ts"), new ShownPath("", "notes.md")]),
      new RelativePathCase("D:\\repo\\", ["D:\\repo\\src\\a.ts", "D:\\repository\\b.ts"],
        [new ShownPath("src\\", "src\\a.ts"), new ShownPath("D:\\repository\\", "D:\\repository\\b.ts")]),
      new RelativePathCase("/srv/repo/", ["/srv/repo/lib/a.ts", "/srv/repository/b.ts"],
        [new ShownPath("lib/", "lib/a.ts"), new ShownPath("/srv/repository/", "/srv/repository/b.ts")])
    ];

    for (const shownCase of cases) {
      const files = EditedFilesFixture.render(shownCase.paths.map(t => EditedFilesFixture.edit(t, [])), shownCase.root);
      expect(EditedFilesFixture.shownPaths(files.element), shownCase.root).toEqual(shownCase.shown);
      TestBed.resetTestingModule();
    }
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("fills its folding summary row with the hover color, inside the card's rounded corners, while the pointer is over it, and clear at rest, with its chevron in the icon color", async () => {
      const edits = [EditedFilesFixture.edit("a.ts", [new DiffLine(DiffLineKind.Added, "x")])];
      const files = EditedFilesFixture.render(edits, null, new ReplyExpansion(), true);
      const header = files.button("button.header");
      const row = EditedFilesFixture.box(header);
      const border = AppearanceFixture.measureLook("border-width");
      const park = await AppearanceFixture.parkPointerAsync();
      try {
        expect(getComputedStyle(header).backgroundColor).toMatch(/, 0\)$/);
        if (forcedColors === "none")
          expect(getComputedStyle(PartReads.one(header, ".chevron")).color).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "icon-color"));
      } finally {
        park.remove();
      }
      try {
        await PointerFixture.hoverAsync(header);
        const hovered = getComputedStyle(header).backgroundColor;
        const corners = [document.elementFromPoint(row.left + 0.5, row.top + 0.5), document.elementFromPoint(row.right - 0.5, row.bottom - 0.5)];

        expect(Number.parseFloat(getComputedStyle(files.element).borderTopLeftRadius)).toBeGreaterThan(border + 2);
        expect(corners.map(t => header.contains(t))).toEqual([false, false]);
        if (forcedColors === "none")
          expect(hovered).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "code-header-raised"));
      } finally {
        (await AppearanceFixture.parkPointerAsync()).remove();
      }
    });

    it("fills a file's whole row and Show more files inside the card's edge while the pointer is over them or the gap below, and no other row", async () => {
      const files = EditedFilesFixture.render(["a.ts", "b.ts", "c.ts", "d.ts"].map(t => EditedFilesFixture.edit(t, [new DiffLine(DiffLineKind.Added, "x")])));
      const rows = [...files.all(".file"), files.one(".more")];
      const [first, second] = [Required.of(rows[0]), Required.of(rows[1])];
      const filled = (): boolean[] => rows.map(t => forcedColors === "none"
        ? getComputedStyle(t).backgroundColor === AppearanceFixture.readColor(FixtureTheme.theme, mode, "code-header-raised")
        : getComputedStyle(t).outlineStyle === "solid");
      try {
        expect(filled()).toEqual([false, false, false, false]);
        for (const [target, index] of [[PartReads.one(first, "button.name"), 0], [EditedFilesFixture.expandButton(second), 1], [files.one(".more"), 3]] as const) {
          await PointerFixture.hoverAsync(target);
          expect(filled()).toEqual(rows.map((_, place) => place === index));
        }
        RowSize.expectGapAnswers(first, second);
        for (const row of rows)
          RowSize.expectCorners(row);
      } finally {
        (await AppearanceFixture.parkPointerAsync()).remove();
      }
    });

    it("outlines the row whose name takes the focus from the keyboard, and Show more files, inside their edges, also under the pointer", async () => {
      const files = EditedFilesFixture.render(["a.ts", "b.ts", "c.ts", "d.ts"].map(t => EditedFilesFixture.edit(t, [new DiffLine(DiffLineKind.Added, "x")])), null,
        new ReplyExpansion(), true);
      files.button("button.header").focus();
      await files.pressAsync("{Enter}");
      const parts = [files.one(".header"), Required.of(files.all(".file")[0]), files.one(".more")];
      const outlined = (): boolean[] => parts.map(t => getComputedStyle(t).outlineStyle === "solid");
      const width = AppearanceFixture.measureLook("border-width") * (forcedColors === "none" ? 1 : 2);

      const seen = [outlined()];
      files.button("button.name").focus();
      seen.push(outlined());
      files.button("button.more").focus();
      seen.push(outlined());

      expect(seen).toEqual([[true, false, false], [false, true, false], [false, false, true]]);
      expect(getComputedStyle(files.one("button.name")).outlineStyle).toBe("none");
      try {
        for (const [index, focused] of [files.button("button.header"), files.button("button.name"), files.button("button.more")].entries()) {
          focused.focus();
          const part = Required.of(parts[index]);
          for (const isHovered of [false, true]) {
            if (isHovered)
              await PointerFixture.hoverAsync(focused);
            const shown = getComputedStyle(part);
            expect([part.matches(":hover"), focused.matches(":focus-visible")]).toEqual([isHovered, true]);
            AppearanceFixture.expectPixels(Number.parseFloat(shown.outlineWidth), width);
            AppearanceFixture.expectPixels(Number.parseFloat(shown.outlineOffset), -width);
          }
          (await AppearanceFixture.parkPointerAsync()).remove();
        }
      } finally {
        (await AppearanceFixture.parkPointerAsync()).remove();
      }
    });

    it("sets an opened file and its diff off from the card's other rows as one block of its own background, outlined in forced colors", async () => {
      const files = EditedFilesFixture.render(["a.ts", "b.ts"].map(t => EditedFilesFixture.edit(t, [new DiffLine(DiffLineKind.Added, "x")])));
      await files.clickAsync(files.one("button.name"));
      const [opened, closed] = files.all(".files > li").map(t => getComputedStyle(t));

      expect([opened?.outlineStyle, closed?.outlineStyle]).toEqual([forcedColors === "none" ? "none" : "solid", "none"]);
      if (forcedColors === "none") {
        expect(opened?.backgroundColor).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "panel"));
        expect([closed?.backgroundColor, getComputedStyle(files.element).backgroundColor])
          .toEqual(["rgba(0, 0, 0, 0)", AppearanceFixture.readColor(FixtureTheme.theme, mode, "raised")]);
        (await AppearanceFixture.parkPointerAsync()).remove();
        expect(getComputedStyle(files.one(".glyph")).color).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "icon-color"));
      }
      RowSize.expectCorners(Required.of(files.all(".files > li")[0]));
    });

    it("sets a later reply's changes in one diff off by a gap of the card's own spacing, with a line only in forced colors", async () => {
      const lines = ["x", "y"].map(t => new DiffLine(DiffLineKind.Added, t));
      const files = EditedFilesFixture.render([new JoinedFileEdit(EditedFilesFixture.edit("a.ts", []), [lines, lines])]);
      await files.clickAsync(files.one("button.name"));
      const boxes = files.all(".diff > div").map(t => EditedFilesFixture.box(t));
      const gaps = boxes.slice(1).map((t, index) => t.top - Required.of(boxes[index]).bottom);

      [0, EditedFilesFixture.space(3), 0].forEach((t, index) => AppearanceFixture.expectPixels(Required.of(gaps[index]), t));
      expect(files.all(".diff > div").map(t => getComputedStyle(t).borderTopStyle))
        .toEqual(["none", "none", forcedColors === "none" ? "none" : "solid", "none"]);
    });

    it("paints each line across the whole scroll width of an unwrapped diff, and across its width when wrapped", async () => {
      const files = EditedFilesFixture.render([EditedFilesFixture.edit("a.ts", [
        new DiffLine(DiffLineKind.Added, `const long = "${"x".repeat(400)}";`),
        new DiffLine(DiffLineKind.Removed, "short"),
        new DiffLine(DiffLineKind.Added, "y")
      ])]);
      await files.clickAsync(files.one("button.name"));
      const diff = files.one(".diff");
      const lines = [...diff.children].map(t => PartReads.elementOf(t));

      expect(lines).toHaveLength(3);
      expect(diff.scrollWidth).toBeGreaterThan(diff.clientWidth * 2);
      diff.scrollLeft = diff.scrollWidth;
      for (const line of lines) {
        AppearanceFixture.expectPixels(EditedFilesFixture.box(line).left, EditedFilesFixture.box(diff).left - diff.scrollLeft);
        expect(Math.abs(EditedFilesFixture.box(line).width - diff.scrollWidth)).toBeLessThan(1);
        if (forcedColors === "none")
          expect(getComputedStyle(line).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
      }
      await files.clickAsync(EditedFilesFixture.buttonNamed(files.element, "Enable word wrap"));
      expect(diff.scrollWidth).toBe(diff.clientWidth);
      for (const line of lines) {
        AppearanceFixture.expectPixels(EditedFilesFixture.box(line).left, EditedFilesFixture.box(diff).left);
        expect(Math.abs(EditedFilesFixture.box(line).width - diff.clientWidth)).toBeLessThan(1);
      }
    });

    it("draws no stroke around the card but in forced colors and no line inside it, runs its header across its full width and its rows and an open diff a quarter of a rem inside, and gives the header its own height and each row the kit's row height and gap, their marks three quarters of a rem from the card's edge", async () => {
      const files = EditedFilesFixture.render([EditedFilesFixture.edit("a.ts", [new DiffLine(DiffLineKind.Added, "x")]),
        EditedFilesFixture.edit("b.ts", [new DiffLine(DiffLineKind.Removed, "y")])]);
      await files.clickAsync(files.one("button.name"));
      const box = EditedFilesFixture.box;
      const space = EditedFilesFixture.space;
      const middle = EditedFilesFixture.middle;
      const line = AppearanceFixture.measureLook("border-width");
      const stroke = Number.parseFloat(getComputedStyle(files.element).borderTopWidth);
      const card = box(files.element);
      const header = files.one(".header");
      const [list, diff] = [files.one(".files"), files.one(".diff")];
      const rows = files.all(".files > li");
      const [firstRow, secondRow] = [Required.of(rows[0]), Required.of(rows[1])];
      const names = files.all("button.name");
      const expand = PartReads.one(EditedFilesFixture.expandButton(secondRow), ".material-symbols-rounded");
      const glyph = PartReads.one(header, ".glyph");

      AppearanceFixture.expectPixels(stroke, forcedColors === "none" ? 0 : line);
      for (const [part, inset] of [[header, 0], [firstRow, space(1)], [secondRow, space(1)], [diff, space(1)]] as const) {
        AppearanceFixture.expectPixels(box(part).left, card.left + stroke + inset);
        AppearanceFixture.expectPixels(box(part).right, card.right - stroke - inset);
      }
      AppearanceFixture.expectPixels(box(header).top, card.top + stroke);
      AppearanceFixture.expectPixels(box(header).height, AppearanceFixture.measureLook("code-header-height"));
      AppearanceFixture.expectPixels(box(glyph).left - box(header).left, space(3));
      RowSize.expectGap(header, firstRow);
      RowSize.expectGap(firstRow, secondRow);
      for (const name of names) {
        RowSize.expectHeight(name);
        AppearanceFixture.expectPixels(box(PartReads.one(name, "nol-file-badge")).left - card.left - stroke, space(3));
        expect(Math.abs(middle(box(PartReads.one(name, ".path"))) - middle(box(name)))).toBeLessThanOrEqual(1);
      }
      AppearanceFixture.expectPixels(card.right - stroke - box(expand).right, space(3));
      AppearanceFixture.expectPixels(card.bottom - stroke - box(secondRow).bottom, space(1));
      expect([list, firstRow, secondRow, diff].map(t => getComputedStyle(t).borderWidth)).toEqual(["0px", "0px", "0px", "0px"]);
      AppearanceFixture.expectPixels(box(diff).top, box(PartReads.one(firstRow, ".file")).bottom);
      const first = Required.of(diff.firstElementChild);
      const text = document.createRange();
      text.selectNodeContents(first);
      AppearanceFixture.expectPixels(box(first).left, box(diff).left);
      AppearanceFixture.expectPixels(text.getBoundingClientRect().left - card.left - stroke, space(3));
    });

    it("takes no room for its list while folded, keeps the counts, and ends its row with the chevron centred on the title and in line with the files' arrows", async () => {
      const edits = ["a.ts", "b.ts", "c.ts", "d.ts"].map(t => EditedFilesFixture.edit(t, [new DiffLine(DiffLineKind.Added, "x")]));
      const files = EditedFilesFixture.render(edits, null, new ReplyExpansion(), true);
      const box = EditedFilesFixture.box;
      const middle = EditedFilesFixture.middle;
      const stroke = Number.parseFloat(getComputedStyle(files.element).borderTopWidth);
      const header = files.button("button.header");
      const chevron = PartReads.one(header, ".chevron");
      const title = Required.of(PartReads.one(header, ".glyph").nextElementSibling);
      const folded = box(files.element).height;

      expect([files.element.querySelector(".files"), files.element.querySelector(".more"), header.querySelector(".added")?.textContent])
        .toEqual([null, null, "+4"]);
      AppearanceFixture.expectPixels(folded, box(header).height + stroke * 2);
      const end = box(chevron).right;
      AppearanceFixture.expectPixels(middle(box(chevron)), middle(box(title)));
      await files.clickAsync(header);
      const list = files.one(".files");
      const rows = [...list.querySelectorAll<HTMLElement>(":scope > li")];
      expect(rows).toHaveLength(3);
      for (const [index, row] of rows.entries()) {
        RowSize.expectHeight(row);
        RowSize.expectGap(index === 0 ? header : Required.of(rows[index - 1]), row);
      }
      expect(box(files.element).height).toBeGreaterThan(folded + box(Required.of(rows[0])).height * 3);
      const arrow = PartReads.one(EditedFilesFixture.expandButton(Required.of(rows[0])), ".material-symbols-rounded");
      for (const right of [end, box(chevron).right])
        AppearanceFixture.expectPixels(right, box(arrow).right);
    });

    it("shows Show more files as one more row of the card, as high as a file's, its words where the files' names start, no line above it, and the rows' gap above and the card's edge under it", () => {
      const files = EditedFilesFixture.render(["a.ts", "b.ts", "c.ts", "d.ts"].map(t => EditedFilesFixture.edit(t, [])));
      const box = EditedFilesFixture.box;
      const space = EditedFilesFixture.space(1);
      const stroke = Number.parseFloat(getComputedStyle(files.element).borderTopWidth);
      const card = box(files.element);
      const list = files.one(".files");
      const last = Required.of([...list.querySelectorAll<HTMLElement>(":scope > li")].at(-1));
      const more = files.button("button.more");
      const words = document.createRange();
      words.selectNodeContents(more);

      expect([list.children.length, more.textContent?.trim()]).toEqual([3, "Show 1 more file"]);
      AppearanceFixture.expectPixels(box(more).left, card.left + stroke + space);
      AppearanceFixture.expectPixels(box(more).right, card.right - stroke - space);
      RowSize.expectGap(last, more);
      AppearanceFixture.expectPixels(box(more).height, box(PartReads.one(last, "button.name")).height);
      AppearanceFixture.expectPixels(words.getBoundingClientRect().left, box(PartReads.one(last, ".path")).left);
      AppearanceFixture.expectPixels(card.bottom - stroke - box(more).bottom, space);
      expect(getComputedStyle(more).borderWidth).toBe("0px");
    });

    it("leads the title with a file icon at the files' start, lines it up with their names, spaces each count pair, and leads each muted folder with its icon-sized type mark", async () => {
      const files = EditedFilesFixture.render([EditedFilesFixture.edit("D:\\repo\\src\\IntRange.cs",
        [new DiffLine(DiffLineKind.Added, "x"), new DiffLine(DiffLineKind.Added, "y")])], "D:\\repo");
      await files.fixture.whenStable();
      const box = EditedFilesFixture.box;
      const middle = EditedFilesFixture.middle;
      const space = EditedFilesFixture.space;
      const header = files.one(".header");
      const glyph = PartReads.one(header, ".glyph");
      const title = Required.of(glyph.nextElementSibling);
      const name = files.one("button.name");
      const path = PartReads.one(name, ".path");

      expect(glyph.textContent).toBe("edit_document");
      expect(glyph.getAttribute("aria-hidden")).toBe("true");
      AppearanceFixture.expectPixels(box(glyph).left, box(header).left + space(3));
      AppearanceFixture.expectPixels(box(title).left - box(glyph).right, space(2));
      AppearanceFixture.expectPixels(box(title).left, box(path).left);
      expect(Math.abs(middle(box(glyph)) - middle(box(title)))).toBeLessThanOrEqual(1);
      for (const [counts, gap] of [[header, 1], [name, 4]] as const) {
        const [added, removed] = [PartReads.one(counts, ".added"), PartReads.one(counts, ".removed")];
        AppearanceFixture.expectPixels(box(removed).left - box(added).right, space(gap));
        AppearanceFixture.expectPixels(middle(box(removed)), middle(box(added)));
      }
      const directory = PartReads.one(path, ".directory");
      const fileName = document.createRange();
      fileName.selectNodeContents(Required.of(path.lastChild));
      expect([directory.textContent, path.lastChild?.textContent]).toEqual(["src\\", "IntRange.cs"]);
      const badge = PartReads.one(name, "nol-file-badge");
      expect([badge.getAttribute("aria-hidden"), name.getAttribute("aria-label"), name.textContent?.includes("IntRange.cs")]).toEqual(["true", null, true]);
      AppearanceFixture.expectPixels(box(badge).width, AppearanceFixture.measureLook("icon"));
      AppearanceFixture.expectPixels(box(badge).height, AppearanceFixture.measureLook("icon"));
      AppearanceFixture.expectPixels(box(badge).left, box(glyph).left);
      AppearanceFixture.expectPixels(middle(box(badge)), middle(box(path)));
      expect(getComputedStyle(path).whiteSpace).toBe("nowrap");
      AppearanceFixture.expectPixels(box(path).left - box(badge).right, space(2));
      AppearanceFixture.expectPixels(box(directory).left, box(path).left);
      AppearanceFixture.expectPixels(fileName.getBoundingClientRect().left, box(directory).right);
      AppearanceFixture.expectPixels(middle(fileName.getBoundingClientRect()), middle(box(directory)));
      expect(getComputedStyle(directory).color).toBe(forcedColors === "active" ? getComputedStyle(glyph).color : TokenColor.read("--nol-text-muted", directory));
      if (forcedColors === "none")
        expect(getComputedStyle(directory).color).not.toBe(getComputedStyle(path).color);
      const kind = PartReads.one(name, ".kind");
      const nameAdded = PartReads.one(name, ".added");
      expect(kind.textContent).toBe("Edited");
      AppearanceFixture.expectPixels(box(nameAdded).left - box(path).right, space(3));
      AppearanceFixture.expectPixels(box(kind).left - box(PartReads.one(name, ".removed")).right, space(4));
      AppearanceFixture.expectPixels(middle(box(kind)), middle(box(path)));
      expect([getComputedStyle(kind).fontSize, getComputedStyle(kind).color]).toEqual([getComputedStyle(path).fontSize, getComputedStyle(directory).color]);
      expect(box(path).right).toBeLessThanOrEqual(box(nameAdded).left - space(3) + 0.5);
    });
  });
});
