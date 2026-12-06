/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { CheckpointNoteComponent } from "../../../../src/app/components/checkpoint-note/checkpoint-note.component";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { RanCommand } from "../../../fixtures/ran-command.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("CheckpointNoteComponent", () => {
  const setting = "checkpoints.followIgnoreFiles";
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<CheckpointNoteComponent>;
  let dismissals: number;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const part = (selector: string): HTMLElement => {
    const found = element().querySelector<HTMLElement>(selector);
    if (Object.isNull(found))
      throw new Error(`Nothing matches ${selector}.`);
    return found;
  };
  const box = (target: Element): DOMRect => target.getBoundingClientRect();
  const texts = (selector: string): readonly (string | undefined)[] => Array.from(element().querySelectorAll(selector), t => t.textContent?.trim());
  const create = async (followsIgnoreFiles: boolean | null, configure: (context: FakeWindowPartContext) => void = () => undefined): Promise<void> => {
    context = new FakeWindowPartContext();
    if (!Object.isNull(followsIgnoreFiles))
      context.changeSetting(setting, followsIgnoreFiles);
    configure(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(CheckpointNoteComponent);
    dismissals = 0;
    fixture.componentInstance.dismissed.subscribe(() => dismissals++);
    fixture.autoDetectChanges();
    await fixture.whenStable();
  };

  afterEach(() => fixture.destroy());

  it("says the folder is too large to checkpoint in the approved words, named by its title, with the link and hint to Follow .gitignore files while it is unset", async () => {
    await create(null);

    expect([element().getAttribute("role"), document.getElementById(element().getAttribute("aria-labelledby") ?? String.empty)?.textContent]).toEqual(["note",
      "This folder is too large to checkpoint"]);
    expect(texts(".nol-teamrun-checkpoint-note-title")).toEqual(["This folder is too large to checkpoint"]);
    expect(texts(".nol-teamrun-checkpoint-note-points li")).toEqual(["Only the changes the teammate's own tools made are listed.",
      "Rewinding to this reply won't restore its files.", "Rewinding to an earlier reply still restores the whole folder."]);
    expect(texts(".nol-teamrun-checkpoint-note-link")).toEqual(["Turn on Follow .gitignore files"]);
    expect(texts(".nol-teamrun-checkpoint-note-hint")).toEqual(["Leaves out build output and other ignored files, so the folder fits"]);
    expect(texts(".nol-teamrun-checkpoint-note-glyph")).toEqual(["warning", "settings"]);
    expect(part(".nol-teamrun-checkpoint-note-dismiss").getAttribute("aria-label")).toBe("Dismiss");
  });

  it("leaves out the link and hint while Follow .gitignore files is on, and shows them again once it is turned off", async () => {
    await create(true);

    expect([element().querySelector(".nol-teamrun-checkpoint-note-setting"), texts(".nol-teamrun-checkpoint-note-points li")]).toEqual([null,
      expect.arrayContaining(["Rewinding to this reply won't restore its files."])]);
    context.changeSetting(setting, false);
    await Wait.until(() => expect(texts(".nol-teamrun-checkpoint-note-link")).toEqual(["Turn on Follow .gitignore files"]));
    context.changeSetting(setting, true);
    await Wait.until(() => expect(element().querySelector(".nol-teamrun-checkpoint-note-setting")).toBeNull());
  });

  it("opens Settings at the Checkpoints page from its link, and says nothing when Settings won't open", async () => {
    await create(false);
    part(".nol-teamrun-checkpoint-note-link").click();

    expect(context.ranCommands).toEqual([new RanCommand("desktop.openSettings", { page: "Checkpoints" })]);
    vi.spyOn(context, "runCommandAsync").mockRejectedValue(new Error("Settings is closed."));
    part(".nol-teamrun-checkpoint-note-link").click();
    await fixture.whenStable();

    expect(dismissals).toBe(0);
  });

  it("asks to be dismissed from its dismiss button", async () => {
    await create(null);
    part(".nol-teamrun-checkpoint-note-dismiss").click();

    expect(dismissals).toBe(1);
  });

  it("stops following Follow .gitignore files once it goes, and not before", async () => {
    const stop = vi.fn<() => void>();
    await create(false, t => vi.spyOn(t, "onSettingChanged").mockReturnValue(stop));

    expect(context.onSettingChanged).toHaveBeenCalledWith(setting, expect.any(Function));
    expect(stop).not.toHaveBeenCalled();
    fixture.destroy();

    expect(stop).toHaveBeenCalledTimes(1);
  });

  describe.each([
    { look: "light", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    afterAll(() => EmulatedMediaFixture.resetAsync());

    beforeEach(() => AppearanceFixture.apply(DefaultTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    it("lines up the title, each point and the link on one start edge past the icons, the dismiss button at the card's end, and a full-width hairline in the card's border colour over the setting row", async () => {
      await create(false);
      const card = box(element());
      const style = getComputedStyle(element());
      const border = Number.parseFloat(style.borderLeftWidth);
      const warning = box(part(".nol-teamrun-checkpoint-note-head .nol-teamrun-checkpoint-note-glyph"));
      const settings = box(part(".nol-teamrun-checkpoint-note-setting .nol-teamrun-checkpoint-note-glyph"));
      const title = box(part(".nol-teamrun-checkpoint-note-title"));
      const row = part(".nol-teamrun-checkpoint-note-setting");
      const space = AppearanceFixture.measureLook("space-3");

      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      expect(space).toBeGreaterThan(0);
      AppearanceFixture.expectPixels(warning.left, card.left + border + space);
      AppearanceFixture.expectPixels(settings.left, card.left + border + space);
      for (const point of element().querySelectorAll(".nol-teamrun-checkpoint-note-points li"))
        AppearanceFixture.expectPixels(box(point).left, title.left);
      AppearanceFixture.expectPixels(box(part(".nol-teamrun-checkpoint-note-link")).left, title.left);
      AppearanceFixture.expectPixels(title.left - warning.right, AppearanceFixture.measureLook("space-2"));
      AppearanceFixture.expectPixels(box(part(".nol-teamrun-checkpoint-note-dismiss")).right, card.right - border - AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(box(row).left, card.left + border);
      AppearanceFixture.expectPixels(box(row).right, card.right - border);
      expect([getComputedStyle(row).borderTopWidth, getComputedStyle(row).borderTopStyle, getComputedStyle(row).borderTopColor])
        .toEqual([style.borderLeftWidth, "solid", style.borderLeftColor]);
      expect(border).toBeGreaterThan(0);
    });

    it("draws the hint muted after the link on the setting row, and the points in the card's own type", async () => {
      await create(false);
      const link = box(part(".nol-teamrun-checkpoint-note-link"));
      const hint = part(".nol-teamrun-checkpoint-note-hint");

      expect(getComputedStyle(part(".nol-teamrun-checkpoint-note-points")).fontSize).toBe(getComputedStyle(element()).fontSize);
      expect(getComputedStyle(part(".nol-teamrun-checkpoint-note-link")).fontSize).toBe(getComputedStyle(hint).fontSize);
      expect(box(hint).left > link.right || box(hint).top >= link.bottom).toBe(true);
      if (forcedColors === "none")
        expect([getComputedStyle(hint).color, getComputedStyle(element()).backgroundColor]).toEqual([AppearanceFixture.readColor(DefaultTheme.theme, mode, "text-muted"),
          AppearanceFixture.readColor(DefaultTheme.theme, mode, "raised")]);
    });
  });
});
