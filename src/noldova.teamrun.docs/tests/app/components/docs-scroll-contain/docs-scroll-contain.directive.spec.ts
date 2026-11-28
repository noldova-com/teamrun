/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, signal, type WritableSignal } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import { DocsScrollContainDirective } from "../../../../src/app/components/docs-scroll-contain/docs-scroll-contain.directive";
import { DocsFixture } from "../../../fixtures/docs.fixture";

@Component({
  selector: "test-docs-scroll-contain",
  imports: [DocsScrollContainDirective],
  template: `<div nolDocsScrollContain class="box" style="max-block-size: 5rem; overflow-y: auto"><div [style.block-size.rem]="contentRem()"></div></div>`
})
class DocsScrollContainHostComponent {
  public readonly contentRem: WritableSignal<number> = signal(2);
}

describe("DocsScrollContainDirective", () => {
  afterEach(async () => {
    await DocsFixture.resetAsync();
  });

  it("contains the box's overscroll only while its content overflows it, so the page scrolls over a box with nothing to scroll", async () => {
    const fixture = TestBed.createComponent(DocsScrollContainHostComponent);
    await fixture.whenStable();
    const box = DocsFixture.one(DocsFixture.host(fixture), ".box");
    const behaviour = (): string => getComputedStyle(box).overscrollBehaviorY;

    await DocsFixture.untilAsync(() => expect(behaviour()).toBe("auto"));
    fixture.componentInstance.contentRem.set(8);
    await fixture.whenStable();
    await DocsFixture.untilAsync(() => expect(behaviour()).toBe("contain"));
    fixture.componentInstance.contentRem.set(3);
    await fixture.whenStable();
    await DocsFixture.untilAsync(() => expect(behaviour()).toBe("auto"));
  });
});
