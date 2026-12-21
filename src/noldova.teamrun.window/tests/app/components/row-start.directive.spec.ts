/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, signal, type WritableSignal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { onTestFinished } from "vitest";

import { RowStartDirective } from "../../../src/app/components/row-start.directive";
import { Resources } from "../../../src/resources";
import { Required } from "../../fixtures/required.fixture";
import { Wait } from "../../fixtures/wait.fixture";

@Component({
  imports: [RowStartDirective],
  template: `<div nolTeamrunRowStart style="display: flex"><span style="visibility: hidden">x</span></div>`
})
class HiddenPartComponent {
}

@Component({
  imports: [RowStartDirective],
  template: `<div nolTeamrunRowStart style="display: flex; gap: 6px">
    @if (running()) {
      <span class="lead" style="width: 20px"></span>
    } @else {
      <span class="lead" style="visibility: hidden" [style.width.px]="asWide() ? 20 : null">\u00b7</span>
    }
    <span class="label" style="width: 100px">Worked</span>
  </div>`,
  styles: `span {
    position: relative;
    inset-inline-start: var(--nol-teamrun-row-start-shift, 0);
    flex: none;
    height: 20px;
    line-height: 20px;
  }`
})
class SwappedLeadComponent {
  public readonly running: WritableSignal<boolean> = signal(true);
  public readonly asWide: WritableSignal<boolean> = signal(false);
}

class RowStartTests {
  public static rowInMessage(): HTMLElement {
    const message = document.body.appendChild(document.createElement("nol-teamrun-history-message"));
    onTestFinished(() => message.remove());
    message.style.display = "block";
    const row = message.appendChild(document.createElement("div"));
    row.className = Resources.rowStartRowSelector.slice(1);
    return row;
  }

  public static async wrappedAsync(running: boolean, asWide: boolean): Promise<[HTMLElement, () => HTMLElement, WritableSignal<boolean>]> {
    const row = RowStartTests.rowInMessage();
    Object.assign(row.style, { display: "flex", flexWrap: "wrap", width: "200px" });
    const name = row.appendChild(document.createElement("span"));
    Object.assign(name.style, { flex: "none", width: "150px", height: "20px" });
    const fixture = TestBed.createComponent(SwappedLeadComponent);
    fixture.componentInstance.running.set(running);
    fixture.componentInstance.asWide.set(asWide);
    row.append(fixture.nativeElement as HTMLElement);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const part = Required.of((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>("[nolTeamrunRowStart]"));
    await Wait.until(() => expect(part.classList.contains(Resources.rowStartClass)).toBe(true));
    const first = (): HTMLElement => Required.of([...part.querySelectorAll<HTMLElement>("span")].find(t => t.checkVisibility({ visibilityProperty: true })));
    await Wait.until(() => AppearanceFixture.expectPixels(first().getBoundingClientRect().left - row.getBoundingClientRect().left, 0));
    return [row, first, fixture.componentInstance.running];
  }
}

describe("RowStartDirective", () => {
  it("marks a part that starts its row and leaves it in place when nothing in it shows", async () => {
    const row = RowStartTests.rowInMessage();
    Object.assign(row.style, { display: "flex", width: "200px" });
    const fixture = TestBed.createComponent(HiddenPartComponent);
    const host = fixture.nativeElement as HTMLElement;
    row.append(host);
    const part = Required.of(host.querySelector<HTMLElement>("[nolTeamrunRowStart]"));
    await fixture.whenStable();
    await Wait.until(() => expect(part.classList.contains(Resources.rowStartClass)).toBe(true));

    expect(part.style.getPropertyValue(Resources.rowStartShiftProperty)).toBe("0px");
  });

  it("keeps a part's place while its row is hidden", async () => {
    const row = RowStartTests.rowInMessage();
    Object.assign(row.style, { display: "flex", width: "200px" });
    const fixture = TestBed.createComponent(HiddenPartComponent);
    const host = fixture.nativeElement as HTMLElement;
    row.append(host);
    const part = Required.of(host.querySelector<HTMLElement>("[nolTeamrunRowStart]"));
    await fixture.whenStable();
    await Wait.until(() => expect(part.style.getPropertyValue(Resources.rowStartShiftProperty)).toBe("0px"));
    const widths: number[] = [];
    const sizes = new ResizeObserver(entries => widths.push(...entries.map(u => u.contentRect.width)));
    onTestFinished(() => sizes.disconnect());
    sizes.observe(row);
    await Wait.until(() => expect(widths).toContain(200));
    row.style.display = "none";
    await Wait.until(() => expect(widths).toContain(0));

    expect(part.style.getPropertyValue(Resources.rowStartShiftProperty)).toBe("0px");
  });

  it.each([false, true])("moves a wrapped row's words back to the name's edge when its running dot goes, though the message keeps its size, "
    + "with the separator as wide as the dot: %s", async asWide => {
    const [row, first, running] = await RowStartTests.wrappedAsync(true, asWide);
    expect(first().classList.contains("lead")).toBe(true);

    running.set(false);

    await Wait.until(() => expect(first().classList.contains("label")).toBe(true));
    await Wait.until(() => AppearanceFixture.expectPixels(first().getBoundingClientRect().left - row.getBoundingClientRect().left, 0));
  });

  it.each([false, true])("starts a wrapped row's new running dot at the name's edge when its work resumes, though the message keeps its size, "
    + "with the separator as wide as the dot: %s", async asWide => {
    const [row, first, running] = await RowStartTests.wrappedAsync(false, asWide);
    expect(first().classList.contains("label")).toBe(true);

    running.set(true);

    await Wait.until(() => expect(first().classList.contains("lead")).toBe(true));
    await Wait.until(() => AppearanceFixture.expectPixels(first().getBoundingClientRect().left - row.getBoundingClientRect().left, 0));
  });

  it("changes nothing on a part in a name row outside a message", async () => {
    const row = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => row.remove());
    row.className = Resources.rowStartRowSelector.slice(1);
    const fixture = TestBed.createComponent(HiddenPartComponent);
    const host = fixture.nativeElement as HTMLElement;
    row.append(host);
    await fixture.whenStable();
    const part = Required.of(host.querySelector<HTMLElement>("[nolTeamrunRowStart]"));

    expect([part.classList.contains(Resources.rowStartClass), part.style.getPropertyValue(Resources.rowStartShiftProperty)]).toEqual([false, String.empty]);
  });

  it("changes nothing on a part outside a name row", async () => {
    const fixture = TestBed.createComponent(HiddenPartComponent);
    const host = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    const part = Required.of(host.querySelector<HTMLElement>("[nolTeamrunRowStart]"));

    expect([part.classList.contains(Resources.rowStartClass), part.style.getPropertyValue(Resources.rowStartShiftProperty)]).toEqual([false, String.empty]);
  });
});
