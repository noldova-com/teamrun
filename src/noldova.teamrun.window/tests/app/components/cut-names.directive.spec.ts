/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, CUSTOM_ELEMENTS_SCHEMA, signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { onTestFinished, vi } from "vitest";

import { CutNamesDirective } from "../../../src/app/components/cut-names.directive";
import { Resources } from "../../../src/resources";
import { HistoryView } from "../../fixtures/history-view.fixture";
import { Wait } from "../../fixtures/wait.fixture";

@Component({
  imports: [CutNamesDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    @for (line of lines(); track $index) {
      <nol-teamrun-work-line><span class="names" [nolTeamrunCutNames]="line"></span></nol-teamrun-work-line>
    }
  `,
  styles: `nol-teamrun-work-line { display: block; width: 400px; font: 16px monospace; }
    .names { display: block; white-space: nowrap; overflow: hidden; }`
})
class LinesHostComponent {
  public readonly lines: WritableSignal<readonly (readonly string[])[]> = signal(
    [["Alice, Bob", "Alice…"], ["Alice, Bob, Carol", "Alice, Bob…", "Alice…"], ["Alice"]]);
}

@Component({
  imports: [CutNamesDirective],
  template: `<span class="names" [nolTeamrunCutNames]="line"></span>`,
  styles: `.names { display: block; width: 70px; overflow: hidden; white-space: nowrap; font: 16px monospace; }`
})
class OutsideRowComponent {
  public readonly line: readonly string[] = ["Alice, Bob", "Alice…"];
}

describe("CutNamesDirective", () => {
  let fixture: ComponentFixture<LinesHostComponent>;

  function names(): readonly HTMLElement[] {
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(".names")];
  }

  function shown(): readonly (string | null)[] {
    return names().map(t => t.textContent);
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(LinesHostComponent);
  });

  it("writes the lines of one drawing before it measures any of them", async () => {
    const seen: string[] = [];
    const measure = Range.prototype.getBoundingClientRect;
    const spy = vi.spyOn(Range.prototype, "getBoundingClientRect").mockImplementation(function (this: Range): DOMRect {
      seen.push(shown().join(" | "));
      return measure.call(this);
    });
    onTestFinished(() => spy.mockRestore());
    await fixture.whenStable();

    expect(seen).toEqual(Array.from({ length: 2 }, () => "Alice, Bob | Alice, Bob, Carol | Alice"));
  });

  it("writes a line again only once its row's size changes, and cuts its names to the room it has then", async () => {
    await fixture.whenStable();
    let writes = 0;
    const watcher = new MutationObserver(t => writes += t.length);
    onTestFinished(() => watcher.disconnect());
    names().forEach(t => watcher.observe(t, { childList: true }));
    await HistoryView.renderedFrameAsync();
    await HistoryView.renderedFrameAsync();
    const drawn = [writes, ...shown()];
    const [, second] = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(Resources.cutNamesRowSelector);
    second!.style.width = "120px";
    await Wait.until(() => expect(shown()).toEqual(["Alice, Bob", "Alice, Bob…", "Alice"]));
    second!.style.width = "400px";
    await Wait.until(() => expect(shown()).toEqual(["Alice, Bob", "Alice, Bob, Carol", "Alice"]));

    expect(drawn).toEqual([0, "Alice, Bob", "Alice, Bob, Carol", "Alice"]);
  });

  it("cuts a line outside a row to its own room", async () => {
    const outside = TestBed.createComponent(OutsideRowComponent);
    await outside.whenStable();

    expect((outside.nativeElement as HTMLElement).textContent).toBe("Alice…");
  });

  it("writes and cuts a line whose names change", async () => {
    await fixture.whenStable();
    const long = Array.from({ length: 12 }, () => "Alice").join(", ");
    fixture.componentInstance.lines.set([[long, "Alice, Alice…", "Alice…"]]);
    await fixture.whenStable();

    expect(shown()).toEqual(["Alice, Alice…"]);
  });
});
