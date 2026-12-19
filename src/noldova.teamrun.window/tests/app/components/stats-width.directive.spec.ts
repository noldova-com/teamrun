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

import { StatsWidthDirective } from "../../../src/app/components/stats-width.directive";
import { Resources } from "../../../src/resources";
import { Required } from "../../fixtures/required.fixture";
import { Wait } from "../../fixtures/wait.fixture";

@Component({
  imports: [StatsWidthDirective],
  template: `<div class="outside"><button nolTeamrunStatsWidth style="width: 50px"></button></div>`
})
class OutsideMessageComponent {
}

describe("StatsWidthDirective", () => {
  it.each(Resources.statsRowSelector.split(", "))("keeps the button's width on its %s as it changes, and takes it back with the button", async row => {
    const message = document.body.appendChild(document.createElement(row));
    onTestFinished(() => message.remove());
    const host = message.appendChild(document.createElement("div"));
    const fixture = TestBed.createComponent(OutsideMessageComponent);
    const widths = (): string => message.style.getPropertyValue(Resources.statsWidthProperty);
    host.append(fixture.nativeElement as HTMLElement);
    const button = Required.of((fixture.nativeElement as HTMLElement).querySelector("button"));
    button.style.boxSizing = "border-box";
    await fixture.whenStable();
    await Wait.until(() => expect(widths()).toBe("50px"));
    button.style.width = "72px";
    await Wait.until(() => expect(widths()).toBe("72px"));
    fixture.destroy();

    expect(widths()).toBe(String.empty);
  });

  it("changes nothing around a button outside a message", async () => {
    const fixture = TestBed.createComponent(OutsideMessageComponent);
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector("[style*=nol-teamrun]")).toBeNull();
  });
});
