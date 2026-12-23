/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, input, type InputSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { LineTotalsComponent } from "../../../../src/app/components/line-totals/line-totals.component";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { TokenColor } from "../../../fixtures/token-color.fixture";

@Component({
  selector: "nol-test-line-of-text",
  template: `<span class="line">3 files, <nol-teamrun-line-totals [added]="added()" [removed]="removed()" /></span>`,
  styles: ".line { position: fixed; white-space: nowrap; color: var(--nol-text-muted); font-variant-numeric: tabular-nums; }",
  imports: [LineTotalsComponent]
})
class LineOfTextComponent {
  public readonly added: InputSignal<number> = input.required<number>();
  public readonly removed: InputSignal<number> = input.required<number>();
}

describe("LineTotalsComponent", () => {
  let fixture: ComponentFixture<LineOfTextComponent>;

  const show = (added: number, removed: number): HTMLElement => {
    fixture = TestBed.createComponent(LineOfTextComponent);
    fixture.componentRef.setInput("added", added);
    fixture.componentRef.setInput("removed", removed);
    fixture.autoDetectChanges();
    return PartReads.one(PartReads.elementOf(fixture.nativeElement), ".line");
  };

  afterEach(() => {
    getSelection()?.removeAllRanges();
    fixture.destroy();
  });

  describe.each([
    { look: "light", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it.each([[41, 7], [18, 0], [0, 5]])("colors +%i and −%i, or keeps the text's color when forced, and leaves the words before them muted", (added, removed) => {
      const line = show(added, removed);
      const colors = [".added", ".removed"].map(t => getComputedStyle(PartReads.one(line, t)).color);
      const text = getComputedStyle(line).color;

      expect(colors).toEqual(forcedColors === "active" ? [text, text] : ["--nol-added", "--nol-removed"].map(t => TokenColor.read(t, line)));
      expect(new Set([text, ...colors]).size).toBe(forcedColors === "active" ? 1 : 3);
    });

    it("reads, copies and measures as the same text in one color does", () => {
      const line = show(12_345, 67_890);
      const plain = PartReads.elementOf(line.cloneNode());
      line.after(plain);
      plain.textContent = "3 files, +12345 −67890";
      getSelection()?.selectAllChildren(line);
      const copied = getSelection()?.toString();
      const [box, plainBox] = [line.getBoundingClientRect(), plain.getBoundingClientRect()];
      plain.remove();

      expect([line.textContent, copied]).toEqual(["3 files, +12345 −67890", "3 files, +12345 −67890"]);
      AppearanceFixture.expectPixels(box.width, plainBox.width);
      AppearanceFixture.expectPixels(box.height, plainBox.height);
    });
  });
});
