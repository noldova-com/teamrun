/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import { TextClickDirective } from "../../../src/app/components/text-click.directive";
import { ClockService } from "../../../src/app/services/clock.service";
import { Resources } from "../../../src/resources";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { PartReads } from "../../fixtures/part-reads.fixture";
import { WordPoint } from "../../fixtures/word-point.fixture";

@Component({
  imports: [TextClickDirective],
  template: `<div #line><button type="button">Other</button>
    <button type="button" class="toggle" data-nol-resizes-row (click)="count()">Open</button>
    <button type="button" data-nol-resizes-row>Waiting</button></div>
    <div class="words" [nolTeamrunTextClick]="opens() ? line : null" [selectable]="selectable()">
    <span>Some words</span><a>a link</a><pre>code</pre><button type="button">Do</button></div>`
})
class ClickedWordsComponent {
  public readonly opens = signal(true);
  public readonly selectable = signal(false);
  public clicks: number = 0;

  public count(): void {
    this.clicks++;
  }
}

describe("TextClickDirective", () => {
  let clock: FakeClock;
  let fixture: ComponentFixture<ClickedWordsComponent>;
  const part = (selector: string): HTMLElement => PartReads.one(PartReads.elementOf(fixture.nativeElement), selector);
  const press = (selector: string, detail: number = 1): void => {
    const { clientX, clientY } = WordPoint.on(part(selector));
    part(selector).dispatchEvent(new MouseEvent("mousedown", { bubbles: true, detail, clientX, clientY }));
    part(selector).dispatchEvent(new MouseEvent("click", { bubbles: true, detail, clientX, clientY }));
  };
  const clicks = (): number => fixture.componentInstance.clicks;

  beforeEach(async () => {
    clock = new FakeClock(0);
    TestBed.configureTestingModule({ providers: [{ provide: ClockService, useValue: clock }] });
    fixture = TestBed.createComponent(ClickedWordsComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
  });

  afterEach(() => getSelection()?.removeAllRanges());

  it("presses its line's own button for each click on the words at once, and for none while nothing opens", async () => {
    press("span");
    press("span", 2);
    const told = [clicks(), part(".words").classList.contains("opens")];
    fixture.componentInstance.opens.set(false);
    await fixture.whenStable();
    press("span");

    expect([told, clicks(), part(".words").classList.contains("opens")]).toEqual([[2, true], 2, false]);
  });

  it("leaves a line without a button that resizes it alone", async () => {
    for (const button of PartReads.elementOf(fixture.nativeElement).querySelectorAll("[data-nol-resizes-row]"))
      button.removeAttribute("data-nol-resizes-row");
    press("span");
    await fixture.whenStable();

    expect(clicks()).toBe(0);
  });

  it("has the pointer of a button, and takes a click, only on the words a person can select, never on the blank space after them", async () => {
    fixture.componentInstance.selectable.set(true);
    await fixture.whenStable();
    const words = part(".words");
    const seen: unknown[] = [];
    for (const point of [WordPoint.on(part("span")), WordPoint.after(part(".words button")), WordPoint.on(part("span"))]) {
      words.dispatchEvent(new MouseEvent("mousemove", { clientX: point.clientX, clientY: point.clientY }));
      words.dispatchEvent(new MouseEvent("click", { detail: 1, clientX: point.clientX, clientY: point.clientY }));
      clock.advance(Resources.secondClickMilliseconds);
      await fixture.whenStable();
      seen.push([words.classList.contains("on-words"), clicks()]);
    }
    words.dispatchEvent(new MouseEvent("mouseleave"));
    await fixture.whenStable();

    expect([seen, words.classList.contains("on-words")]).toEqual([[[true, 1], [false, 1], [true, 2]], false]);
  });

  it.each(["a", "pre", "button"])("leaves a click on its own %s alone", selector => {
    press(`.words ${selector}`);

    expect(clicks()).toBe(0);
  });

  it("leaves a click alone while the words are selected, but not while other words are", () => {
    getSelection()?.selectAllChildren(part("span"));
    press("span");
    const selected = clicks();
    const other = document.body.appendChild(document.createElement("p"));
    onTestFinished(() => other.remove());
    other.textContent = "Other words";
    getSelection()?.selectAllChildren(other);
    press("span");

    expect([selected, clicks()]).toEqual([0, 1]);
  });

  it("presses for a click on words a person can select only once no second click comes, and for none after it's gone", async () => {
    fixture.componentInstance.selectable.set(true);
    await fixture.whenStable();
    press("span");
    const before = clicks();
    clock.advance(Resources.secondClickMilliseconds);
    const single = clicks();
    press("span");
    clock.advance(Resources.secondClickMilliseconds - 1);
    press("span", 2);
    clock.advance(Resources.secondClickMilliseconds);
    const twice = clicks();
    press("span");
    fixture.destroy();
    clock.advance(Resources.secondClickMilliseconds);

    expect([before, single, twice, clicks(), clock.remaining]).toEqual([0, 1, 1, 1, []]);
  });
});
