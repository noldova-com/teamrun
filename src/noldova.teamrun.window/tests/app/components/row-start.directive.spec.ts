/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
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

class RowStartTests {
  public static rowInMessage(): HTMLElement {
    const message = document.body.appendChild(document.createElement("nol-teamrun-history-message"));
    onTestFinished(() => message.remove());
    message.style.display = "block";
    const row = message.appendChild(document.createElement("div"));
    row.className = Resources.rowStartRowSelector.slice(1);
    return row;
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
