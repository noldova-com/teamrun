/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, signal, type WritableSignal } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import { KeepsTabDirective } from "../../../src/app/components/keeps-tab.directive";
import { Resources } from "../../../src/resources";
import { KeepKeyCase } from "../../fixtures/keep-key-case.fixture";
import { PartReads } from "../../fixtures/part-reads.fixture";

@Component({
  imports: [KeepsTabDirective],
  template: `<button type="button" (nolTeamrunKeepsTab)="kept.set(kept() + 1)">Icon set</button>`
})
class KeptRowComponent {
  public readonly kept: WritableSignal<number> = signal(0);
}

describe("KeepsTabDirective", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    new KeepKeyCase("MacIntel", "Meta+Enter"), new KeepKeyCase("Win32", "Control+Enter"), new KeepKeyCase("Linux x86_64", "Control+Enter")
  ])("tells the key that keeps the tab on $platform as $shortcut", async ({ platform, shortcut }) => {
    vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);
    const fixture = TestBed.createComponent(KeptRowComponent);
    await fixture.whenStable();

    expect(PartReads.one(PartReads.elementOf(fixture.nativeElement), "button").getAttribute("aria-keyshortcuts")).toBe(shortcut);
  });

  it("keeps the tab with Ctrl+Enter or Cmd+Enter instead of the page's own action, and leaves Enter alone", async () => {
    const fixture = TestBed.createComponent(KeptRowComponent);
    await fixture.whenStable();
    const button = PartReads.one(PartReads.elementOf(fixture.nativeElement), "button");

    const passed = [{ ctrlKey: true }, { metaKey: true }, {}].map(t =>
      button.dispatchEvent(new KeyboardEvent("keydown", { key: Resources.enterKey, bubbles: true, cancelable: true, ...t })));

    expect([passed, fixture.componentInstance.kept()]).toEqual([[false, false, true], 2]);
  });
});
