/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type AfterViewInit, Component, CUSTOM_ELEMENTS_SCHEMA, ElementRef, inject, signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { onTestFinished, vi } from "vitest";

import { CutNamesDirective } from "../../../src/app/components/cut-names.directive";
import { StatsWidthDirective } from "../../../src/app/components/stats-width.directive";
import { Resources } from "../../../src/resources";
import { HistoryView } from "../../fixtures/history-view.fixture";
import { Required } from "../../fixtures/required.fixture";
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

@Component({
  imports: [CutNamesDirective],
  template: `<span class="names" [nolTeamrunCutNames]="line"></span>`
})
class FirstDrawComponent implements AfterViewInit {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  public readonly line: readonly string[] = ["Alice, Bob", "Alice…"];
  public drawn: string | null = null;

  public ngAfterViewInit(): void {
    this.drawn = this.host.textContent;
  }
}

@Component({
  imports: [CutNamesDirective, StatsWidthDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    @for (line of lines; track $index) {
      <nol-teamrun-work-line>
        <span class="head"><span class="names" [nolTeamrunCutNames]="line"></span></span>
        @if (areStatsShown()) {
          <button nolTeamrunStatsWidth [style.width.px]="stats()"></button>
        }
      </nol-teamrun-work-line>
    }
  `,
  styles: `nol-teamrun-work-line { display: block; position: relative; width: 200px; font: 16px monospace; }
    .head { display: block; padding-inline-end: var(--nol-teamrun-stats-width, 0px); }
    .names { display: block; white-space: nowrap; overflow: hidden; }
    button { box-sizing: border-box; position: absolute; top: 0; right: 0; height: 10px; padding: 0; border: 0; }`
})
class StatsLinesComponent {
  public readonly lines: readonly (readonly string[])[] = Array.from({ length: 2 }, () => ["Alice, Bob, Carol", "Alice, Bob…", "Alice…"]);
  public readonly stats: WritableSignal<number> = signal(20);
  public readonly areStatsShown: WritableSignal<boolean> = signal(true);
}

@Component({
  imports: [CutNamesDirective, StatsWidthDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <nol-teamrun-work-line [style.width.px]="row()">
      <span class="head"><span class="names" [nolTeamrunCutNames]="line"></span></span>
    </nol-teamrun-work-line>
    <nol-teamrun-work-line>
      <span class="head"><span class="names" [nolTeamrunCutNames]="line"></span></span>
      <button nolTeamrunStatsWidth [style.width.px]="stats()"></button>
    </nol-teamrun-work-line>
    <nol-teamrun-work-line [style.width.px]="row()">
      <span class="head"><span class="names" [nolTeamrunCutNames]="line"></span></span>
      <button nolTeamrunStatsWidth [style.width.px]="stats()"></button>
    </nol-teamrun-work-line>
  `,
  styles: `nol-teamrun-work-line { display: block; position: relative; width: 200px; font: 16px monospace; }
    .head { display: block; padding-inline-end: var(--nol-teamrun-stats-width, 0px); }
    .names { display: block; white-space: nowrap; overflow: hidden; }
    button { box-sizing: border-box; position: absolute; top: 0; right: 0; height: 10px; padding: 0; border: 0; }`
})
class MixedLinesComponent {
  public readonly line: readonly string[] = ["Alice, Bob, Carol", "Alice, Bob…", "Alice…"];
  public readonly row: WritableSignal<number> = signal(120);
  public readonly stats: WritableSignal<number> = signal(60);
}

@Component({
  imports: [CutNamesDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <nol-teamrun-work-line>
      <span class="names" [nolTeamrunCutNames]="line"></span>
      @if (hasSecond()) {
        <span class="names" [nolTeamrunCutNames]="line"></span>
      }
    </nol-teamrun-work-line>
  `,
  styles: `nol-teamrun-work-line { display: block; width: 400px; font: 16px monospace; }
    .names { display: block; white-space: nowrap; overflow: hidden; }`
})
class SharedRowComponent {
  public readonly line: readonly string[] = ["Alice, Bob", "Alice…"];
  public readonly hasSecond: WritableSignal<boolean> = signal(true);
}

@Component({
  imports: [CutNamesDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <nol-teamrun-work-line [style.font-size.px]="textSize()">
      <div class="work-head"><span class="names" [nolTeamrunCutNames]="line"></span><span class="beside" [style.height.px]="beside()"></span></div>
      <div [style.height.px]="body()"></div>
    </nol-teamrun-work-line>
    <nol-teamrun-history-message [style.font-size.px]="textSize()">
      <span class="names" [nolTeamrunCutNames]="line"></span>
      <div [style.height.px]="body()"></div>
    </nol-teamrun-history-message>
  `,
  styles: `nol-teamrun-work-line, nol-teamrun-history-message { display: block; width: 200px; font: 16px monospace; }
    .names { display: block; white-space: nowrap; overflow: hidden; }
    .beside { display: block; }`
})
class GrowingRowsComponent {
  public readonly line: readonly string[] = ["Alice, Bob, Carol", "Alice, Bob…", "Alice…"];
  public readonly body: WritableSignal<number> = signal(100);
  public readonly beside: WritableSignal<number> = signal(0);
  public readonly textSize: WritableSignal<number> = signal(16);
}

describe("CutNamesDirective", () => {
  let fixture: ComponentFixture<LinesHostComponent>;

  function names(): readonly HTMLElement[] {
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(".names")];
  }

  function shown(): readonly (string | null)[] {
    return shownIn(fixture);
  }

  function shownIn(host: ComponentFixture<unknown>): readonly (string | null)[] {
    return [...(host.nativeElement as HTMLElement).querySelectorAll(".names")].map(t => t.textContent);
  }

  function watchReads(host: ComponentFixture<unknown>): readonly string[] {
    const seen: string[] = [];
    const words = Range.prototype.getBoundingClientRect;
    const box = Element.prototype.getBoundingClientRect;
    const wordReads = vi.spyOn(Range.prototype, "getBoundingClientRect").mockImplementation(function (this: Range): DOMRect {
      seen.push(`words: ${shownIn(host).join(" | ")}`);
      return words.call(this);
    });
    const boxReads = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element): DOMRect {
      if (this.matches(Resources.cutNamesRowSelector))
        seen.push(`row: ${shownIn(host).join(" | ")}`);
      return box.call(this);
    });
    onTestFinished(() => {
      wordReads.mockRestore();
      boxReads.mockRestore();
    });
    return seen;
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(LinesHostComponent);
  });

  it("writes the lines of one drawing before it measures any of them", async () => {
    const seen = watchReads(fixture);
    await fixture.whenStable();

    expect([...new Set(seen)]).toEqual(["row: Alice, Bob | Alice, Bob, Carol | Alice", "words: Alice, Bob | Alice, Bob, Carol | Alice"]);
  });

  it("writes a line again only once its row's width changes, and cuts its names to the room it has then", async () => {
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

  it("cuts the names again when the stats beside them widen, narrow or go, though the row keeps its size", async () => {
    const lines = TestBed.createComponent(StatsLinesComponent);
    const whole = ["Alice, Bob, Carol", "Alice, Bob, Carol"];
    const cut = ["Alice, Bob…", "Alice, Bob…"];
    const row = (): DOMRect | undefined => (lines.nativeElement as HTMLElement).querySelector(Resources.cutNamesRowSelector)?.getBoundingClientRect();
    await lines.whenStable();
    await Wait.until(() => expect(shownIn(lines)).toEqual(whole));
    const size = row();
    lines.componentInstance.stats.set(60);
    await Wait.until(() => expect(shownIn(lines)).toEqual(cut));
    lines.componentInstance.stats.set(20);
    await Wait.until(() => expect(shownIn(lines)).toEqual(whole));
    lines.componentInstance.stats.set(60);
    await Wait.until(() => expect(shownIn(lines)).toEqual(cut));
    lines.componentInstance.areStatsShown.set(false);
    await Wait.until(() => expect(shownIn(lines)).toEqual(whole));

    expect([row()?.width, row()?.height]).toEqual([size?.width, size?.height]);
  });

  it("writes every line whose stats change before it measures any of them", async () => {
    const lines = TestBed.createComponent(StatsLinesComponent);
    lines.componentInstance.stats.set(60);
    await lines.whenStable();
    await Wait.until(() => expect(shownIn(lines)).toEqual(["Alice, Bob…", "Alice, Bob…"]));
    const seen = watchReads(lines);
    lines.componentInstance.stats.set(20);
    await Wait.until(() => expect(seen).toContain("words: Alice, Bob, Carol | Alice, Bob, Carol"));

    expect([...new Set(seen)]).toEqual(["row: Alice, Bob, Carol | Alice, Bob, Carol", "words: Alice, Bob, Carol | Alice, Bob, Carol"]);
  });

  it("writes a line whose row changes, one whose stats change and one with both once each, all before it measures any of their words", async () => {
    const lines = TestBed.createComponent(MixedLinesComponent);
    await lines.whenStable();
    await Wait.until(() => expect(shownIn(lines)).toEqual(["Alice, Bob…", "Alice, Bob…", "Alice…"]));
    const seen = watchReads(lines);
    const writes = vi.spyOn(CutNamesDirective.prototype, "writeWhole");
    onTestFinished(() => writes.mockRestore());
    lines.componentInstance.row.set(400);
    lines.componentInstance.stats.set(20);
    const whole = Array.from({ length: 3 }, () => "Alice, Bob, Carol");
    await Wait.until(() => expect(shownIn(lines)).toEqual(whole));
    await HistoryView.renderedFrameAsync();
    await HistoryView.renderedFrameAsync();

    expect([seen.find(t => t.startsWith("words: ")), writes.mock.calls.length]).toEqual([`words: ${whole.join(" | ")}`, 3]);
  });

  it("leaves a line as it is while its row grows downwards, and cuts it again when its text or what is beside it changes in size", async () => {
    const rows = TestBed.createComponent(GrowingRowsComponent);
    await rows.whenStable();
    await HistoryView.renderedFrameAsync();
    await HistoryView.renderedFrameAsync();
    const writes = vi.spyOn(CutNamesDirective.prototype, "writeWhole");
    onTestFinished(() => writes.mockRestore());
    for (const height of [200, 300, 50]) {
      rows.componentInstance.body.set(height);
      await rows.whenStable();
      await HistoryView.renderedFrameAsync();
      await HistoryView.renderedFrameAsync();
    }
    const whileGrowing = writes.mock.calls.length;
    rows.componentInstance.beside.set(20);
    await Wait.until(() => expect(writes.mock.calls.length).toBe(1));
    rows.componentInstance.textSize.set(24);
    await Wait.until(() => expect(shownIn(rows)).toEqual(["Alice, Bob…", "Alice, Bob…"]));

    expect(whileGrowing).toBe(0);
  });

  it("still cuts a line once another line of its row is gone", async () => {
    const lines = TestBed.createComponent(SharedRowComponent);
    await lines.whenStable();
    lines.componentInstance.hasSecond.set(false);
    await lines.whenStable();
    Required.of((lines.nativeElement as HTMLElement).querySelector<HTMLElement>(Resources.cutNamesRowSelector)).style.width = "80px";

    await Wait.until(() => expect(shownIn(lines)).toEqual(["Alice…"]));
  });

  it("cuts a line outside a row to its own room", async () => {
    const outside = TestBed.createComponent(OutsideRowComponent);
    await outside.whenStable();

    expect((outside.nativeElement as HTMLElement).textContent).toBe("Alice…");
  });

  it("has its words as soon as its line is made, so they're in the first frame that shows it", () => {
    const line = TestBed.createComponent(FirstDrawComponent);
    line.detectChanges();

    expect(line.componentInstance.drawn).toBe("Alice, Bob");
  });

  it("writes and cuts a line whose names change", async () => {
    await fixture.whenStable();
    const long = Array.from({ length: 12 }, () => "Alice").join(", ");
    fixture.componentInstance.lines.set([[long, "Alice, Alice…", "Alice…"]]);
    await fixture.whenStable();

    expect(shown()).toEqual(["Alice, Alice…"]);
  });
});
