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

@Component({
  imports: [TextClickDirective],
  template: `<div class="words" [nolTeamrunTextClick]="opens()" [selectable]="selectable()" (textClick)="count()">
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
    part(selector).dispatchEvent(new MouseEvent("mousedown", { bubbles: true, detail }));
    part(selector).dispatchEvent(new MouseEvent("click", { bubbles: true, detail }));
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

  it("tells of each click on the words at once, and of none while nothing opens", async () => {
    press("span");
    press("span", 2);
    const told = [clicks(), part(".words").classList.contains("opens")];
    fixture.componentInstance.opens.set(false);
    await fixture.whenStable();
    press("span");

    expect([told, clicks(), part(".words").classList.contains("opens")]).toEqual([[2, true], 2, false]);
  });

  it("marks words that open their row at once as a control that resizes it, and no others", async () => {
    const marked = (): string | null => part(".words").getAttribute("data-nol-resizes-row");
    const seen = [marked()];
    fixture.componentInstance.selectable.set(true);
    await fixture.whenStable();
    seen.push(marked());
    fixture.componentInstance.selectable.set(false);
    fixture.componentInstance.opens.set(false);
    await fixture.whenStable();

    expect([...seen, marked()]).toEqual(["", null, null]);
  });

  it.each(["a", "pre", "button"])("leaves a click on its own %s alone", selector => {
    press(selector);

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

  it("tells of a click on words a person can select only once no second click comes, and of none after it's gone", async () => {
    fixture.componentInstance.selectable.set(true);
    await fixture.whenStable();
    press("span");
    const before = clicks();
    clock.advance(Resources.secondClickMilliseconds);
    const single = clicks();
    press("span");
    clock.advance(300);
    press("span", 2);
    clock.advance(Resources.secondClickMilliseconds);
    const twice = clicks();
    press("span");
    fixture.destroy();
    clock.advance(Resources.secondClickMilliseconds);

    expect([before, single, twice, clicks(), clock.remaining]).toEqual([0, 1, 1, 1, []]);
  });
});
