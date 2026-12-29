/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { CheckpointNotePart } from "../../../fixtures/checkpoint-note-part.fixture";
import { CopiedLine } from "../../../fixtures/copied-line.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FocusRing } from "../../../fixtures/focus-ring.fixture";
import { RanCommand } from "../../../fixtures/ran-command.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("CheckpointNoteComponent", () => {
  let card: CheckpointNotePart;

  afterEach(() => card.fixture.destroy());

  it("says the folder is too large to checkpoint in the approved words, named by its title, with the link and hint to Follow .gitignore files while it is unset", async () => {
    card = await CheckpointNotePart.createAsync(null);

    expect([card.root.getAttribute("role"), document.getElementById(card.root.getAttribute("aria-labelledby") ?? String.empty)?.textContent]).toEqual(["note",
      "This folder is too large to checkpoint"]);
    expect(card.texts(".nol-teamrun-checkpoint-note-title")).toEqual(["This folder is too large to checkpoint"]);
    expect(card.texts(".nol-teamrun-checkpoint-note-points li")).toEqual(["Only the changes the teammate's own tools made are listed.",
      "Rewinding to this reply won't restore its files.", "Rewinding to an earlier reply still restores the whole folder."]);
    expect(card.texts(".nol-teamrun-checkpoint-note-link")).toEqual(["Turn on Follow .gitignore files"]);
    expect(card.texts(".nol-teamrun-checkpoint-note-hint")).toEqual(["Leaves out build output and other ignored files, so the folder fits"]);
    expect(card.texts(".nol-teamrun-checkpoint-note-glyph")).toEqual(["warning", "settings"]);
    expect(card.one(".nol-teamrun-checkpoint-note-dismiss").getAttribute("aria-label")).toBe("Dismiss");
  });

  it("leaves out the link and hint while Follow .gitignore files is on, and shows them again once it is turned off", async () => {
    card = await CheckpointNotePart.createAsync(true);

    expect([card.has(".nol-teamrun-checkpoint-note-setting"), card.texts(".nol-teamrun-checkpoint-note-points li")]).toEqual([false,
      expect.arrayContaining(["Rewinding to this reply won't restore its files."])]);
    card.context.changeSetting(CheckpointNotePart.setting, false);
    await Wait.until(() => expect(card.texts(".nol-teamrun-checkpoint-note-link")).toEqual(["Turn on Follow .gitignore files"]));
    card.context.changeSetting(CheckpointNotePart.setting, true);
    await Wait.until(() => expect(card.has(".nol-teamrun-checkpoint-note-setting")).toBe(false));
  });

  it("opens Settings at the Checkpoints page from its link", async () => {
    card = await CheckpointNotePart.createAsync(false);
    await card.clickAsync(".nol-teamrun-checkpoint-note-link");

    expect([card.context.ranCommands, card.context.shownNotices()]).toEqual([[new RanCommand("desktop.openSettings", { page: "Checkpoints" })], []]);
  });

  it("says Settings couldn't open when its link fails, and stays shown", async () => {
    card = await CheckpointNotePart.createAsync(false);
    vi.spyOn(card.context, "runCommandAsync").mockRejectedValue(new Error("Settings is closed."));
    await card.clickAsync(".nol-teamrun-checkpoint-note-link");

    await Wait.until(() => expect(card.context.noticeText()).toContain("Settings is closed."));
    expect([card.context.shownNotices().at(-1)?.title, card.dismissals, card.has(".nol-teamrun-checkpoint-note-link")])
      .toEqual(["Couldn't open Settings", 0, true]);
  });

  it.each([true, false])("gives a copy the words it is drawn with, without its buttons, while Follow .gitignore files is %s", async follows => {
    card = await CheckpointNotePart.createAsync(follows);

    expect(CopiedLine.copied(card.fixture)).toEqual(CopiedLine.drawn(card.fixture, "button"));
  });

  it("asks to be dismissed from its dismiss button", async () => {
    card = await CheckpointNotePart.createAsync(null);
    await card.clickAsync(".nol-teamrun-checkpoint-note-dismiss");

    expect(card.dismissals).toBe(1);
  });

  it("stops following Follow .gitignore files once it goes, and not before", async () => {
    const stop = vi.fn<() => void>();
    card = await CheckpointNotePart.createAsync(false, t => vi.spyOn(t, "onSettingChanged").mockReturnValue(stop));

    expect(card.context.onSettingChanged).toHaveBeenCalledWith(CheckpointNotePart.setting, expect.any(Function));
    expect(stop).not.toHaveBeenCalled();
    card.fixture.destroy();

    expect(stop).toHaveBeenCalledTimes(1);
  });

  describe.each([
    { look: "light", mode: ThemeMode.Light, forcedColors: "none", linkColor: "var(--nol-link)", hintColor: "var(--nol-text-muted)" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none", linkColor: "var(--nol-link)", hintColor: "var(--nol-text-muted)" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active", linkColor: "LinkText", hintColor: "CanvasText" }
  ])("in $look", ({ mode, forcedColors, linkColor, hintColor }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    afterAll(() => EmulatedMediaFixture.resetAsync());

    beforeEach(() => AppearanceFixture.apply(DefaultTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    it("lines up the title, each point and the link on one start edge past the icons, the dismiss button at the card's end, and a full-width hairline in the card's border colour over the setting row, with an outer edge only in forced colours", async () => {
      card = await CheckpointNotePart.createAsync(false);
      const outer = card.root.getBoundingClientRect();
      const style = getComputedStyle(card.root);
      const border = Number.parseFloat(style.borderLeftWidth);
      const warning = card.box(".nol-teamrun-checkpoint-note-head .nol-teamrun-checkpoint-note-glyph");
      const settings = card.box(".nol-teamrun-checkpoint-note-setting .nol-teamrun-checkpoint-note-glyph");
      const title = card.box(".nol-teamrun-checkpoint-note-title");
      const row = card.one(".nol-teamrun-checkpoint-note-setting");
      const space = AppearanceFixture.measureLook("space-3");

      if (forcedColors !== "active")
        expect(getComputedStyle(card.one(".nol-teamrun-checkpoint-note-setting .nol-teamrun-checkpoint-note-glyph")).color)
          .toBe(AppearanceFixture.readColor(DefaultTheme.theme, mode, "icon-color"));
      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      expect(space).toBeGreaterThan(0);
      AppearanceFixture.expectPixels(warning.left, outer.left + border + space);
      AppearanceFixture.expectPixels(settings.left, outer.left + border + space);
      for (const point of card.boxes(".nol-teamrun-checkpoint-note-points li"))
        AppearanceFixture.expectPixels(point.left, title.left);
      AppearanceFixture.expectPixels(card.box(".nol-teamrun-checkpoint-note-link").left, title.left);
      AppearanceFixture.expectPixels(title.left - warning.right, AppearanceFixture.measureLook("space-2"));
      AppearanceFixture.expectPixels(card.box(".nol-teamrun-checkpoint-note-dismiss").right, outer.right - border - AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(row.getBoundingClientRect().left, outer.left + border);
      AppearanceFixture.expectPixels(row.getBoundingClientRect().right, outer.right - border);
      const hairline = card.root.appendChild(document.createElement("span"));
      hairline.style.setProperty("border-top", "var(--nol-border-width) solid var(--nol-card-border)");
      const line = getComputedStyle(hairline);
      expect([getComputedStyle(row).borderTopWidth, getComputedStyle(row).borderTopStyle, getComputedStyle(row).borderTopColor])
        .toEqual([line.borderTopWidth, "solid", line.borderTopColor]);
      expect([style.borderLeftStyle, border]).toEqual(forcedColors === "active" ? ["solid", Number.parseFloat(line.borderTopWidth)] : ["none", 0]);
      expect(Number.parseFloat(line.borderTopWidth)).toBeGreaterThan(0);
      hairline.remove();
    });

    it("draws the link in the link colour and the hint muted after it on the setting row, and the points in the card's own type", async () => {
      card = await CheckpointNotePart.createAsync(false);
      const link = card.one(".nol-teamrun-checkpoint-note-link");
      const hint = card.one(".nol-teamrun-checkpoint-note-hint");
      const linkBox = link.getBoundingClientRect();
      const hintBox = hint.getBoundingClientRect();

      expect([getComputedStyle(link).color, getComputedStyle(hint).color])
        .toEqual([FocusRing.colorOf(card.root, linkColor), FocusRing.colorOf(card.root, hintColor)]);
      expect(getComputedStyle(card.one(".nol-teamrun-checkpoint-note-points")).fontSize).toBe(getComputedStyle(card.root).fontSize);
      expect(getComputedStyle(link).fontSize).toBe(getComputedStyle(hint).fontSize);
      expect(hintBox.left > linkBox.right || hintBox.top >= linkBox.bottom).toBe(true);
    });
  });
});
