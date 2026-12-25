/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DetailKind, type Message, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { ActivityBlockComponent } from "../../../../src/app/components/activity-block/activity-block.component";
import { ReplyExpansion } from "../../../../src/app/models/reply-expansion";
import { ClippedContentService } from "../../../../src/app/services/clipped-content.service";
import { FormatterService } from "../../../../src/app/services/formatter.service";
import { PaintPacerService } from "../../../../src/app/services/paint-pacer.service";
import { Resources } from "../../../../src/resources";
import { HeldPaints } from "../../../fixtures/held-paints.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";

describe("ActivityBlockComponent opening many steps", () => {
  const steps = 110;
  const messageOf = (count: number): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Completed, Array.from({ length: count }, (_, index) =>
    new MessageDetail(index, DetailKind.Command, `> npm test ${index}\nPassed.`, { tool: "Bash", toolUseId: `b${index}`, title: `Run ${index}` }, SampleData.timestamp)));
  let paints: HeldPaints;
  let places: HTMLElement[];

  const render = (height: number | null, revealStart: Date | null = null, count: number = steps): ComponentFixture<ActivityBlockComponent> => {
    const message = messageOf(count);
    TestBed.configureTestingModule({
      imports: [ActivityBlockComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: SampleData.createContext() }, ClippedContentService.provider]
    });
    paints = HeldPaints.of(TestBed.inject(PaintPacerService));
    const fixture = TestBed.createComponent(ActivityBlockComponent);
    fixture.componentRef.setInput("message", message);
    fixture.componentRef.setInput("entries", TestBed.inject(FormatterService).activity(message));
    fixture.componentRef.setInput("expansion", new ReplyExpansion());
    fixture.componentRef.setInput("openingHeight", height);
    fixture.componentRef.setInput("revealStart", revealStart);
    fixture.detectChanges();
    return fixture;
  };
  const elementOf = (fixture: ComponentFixture<ActivityBlockComponent>): HTMLElement => fixture.nativeElement as HTMLElement;
  const countOf = (fixture: ComponentFixture<ActivityBlockComponent>): number => elementOf(fixture).querySelectorAll(".calls > li").length;
  const paint = (fixture: ComponentFixture<ActivityBlockComponent>): number => {
    Required.of(paints.held.shift())();
    fixture.detectChanges();
    return countOf(fixture);
  };
  const place = (...classes: readonly string[]): HTMLElement => {
    const element = document.createElement("div");
    element.classList.add(...classes);
    places.push(element);
    return element;
  };

  beforeEach(() => {
    places = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    places.forEach(t => t.remove());
  });

  it("draws every step at once when no press opened it", () => {
    const fixture = render(null);

    expect(countOf(fixture)).toBe(steps);
    expect(paints.held).toHaveLength(0);
  });

  it("opens up to 100 steps in one frame, and more over several", () => {
    const whole = countOf(render(200, null, Resources.rowsDrawnAtOnce));
    const waiting = paints.held.length;
    TestBed.resetTestingModule();

    expect([whole, waiting]).toEqual([100, 0]);
    expect(countOf(render(200, null, Resources.rowsDrawnAtOnce + 1))).toBe(10);
    expect(paints.held).toHaveLength(1);
  });

  it("draws every step at once when a jump opened it", () => {
    const fixture = render(200, new Date(SampleData.timestamp));

    expect(countOf(fixture)).toBe(steps);
    expect(paints.held).toHaveLength(0);
  });

  it("copies every step, the last one's words included, while steps are still missing", () => {
    const fixture = render(200);
    const drawn = countOf(fixture);
    const early = JSON.stringify(fixture.componentInstance.copiedParts());
    const counts = Array.from({ length: 5 }, () => paint(fixture));

    expect(drawn).toBe(10);
    expect(early).toContain(`Run ${steps - 1}`);
    expect(counts).toEqual([30, 50, 70, 90, 110]);
    expect(JSON.stringify(fixture.componentInstance.copiedParts())).toBe(early);
    expect(paints.held).toHaveLength(0);
  });

  it("goes on where no list of messages can hold the part after it", () => {
    const fixture = render(200);
    const [viewport, part, next] = [place("nol-virtual-list-viewport"), place("nol-message-part"), place("nol-message-part")];
    document.body.append(viewport);
    viewport.append(part);
    part.append(elementOf(fixture));
    const alone = paint(fixture);
    viewport.append(next);

    expect([alone, paint(fixture)]).toEqual([30, 50]);
  });

  it("stops waiting once it is gone", () => {
    const fixture = render(200);
    fixture.destroy();

    expect(paints.stopped.length).toBeGreaterThan(0);
  });
});
