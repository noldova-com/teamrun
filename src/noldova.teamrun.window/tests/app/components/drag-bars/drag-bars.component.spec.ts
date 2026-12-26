/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { MessagePage, MessageShape, MessageShapeListParams, MessageShapes, MethodName } from "@noldova/teamrun.protocol";
import { VirtualListDrag, VirtualListDragRow } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DragBarsComponent } from "../../../../src/app/components/drag-bars/drag-bars.component";
import { ConversationHistorySource } from "../../../../src/app/models/conversation-history-source";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("DragBarsComponent", () => {
  const now = new Date(2026, 11, 25, 12, 0).getTime();
  const sentAt = new Date(2026, 9, 12, 8, 41).toISOString();
  let context: FakeWindowPartContext;
  let clock: FakeClock;
  let place: HTMLElement;
  let fixture: ComponentFixture<DragBarsComponent>;

  beforeEach(() => {
    AppearanceFixture.apply();
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    clock = new FakeClock(now);
    vi.stubGlobal("requestIdleCallback", (callback: IdleRequestCallback): number => window.setTimeout(() => callback({ didTimeout: false, timeRemaining: () => 50 })));
    context = SampleData.createContext().answer(MethodName.MessageShapeList, t => {
      const { beforeSequence, limit } = MessageShapeListParams.fromJson(t);
      return new MessageShapes(beforeSequence - limit, Array.from({ length: limit }, (_, index) => new MessageShape(sentAt, 240, index % 2 === 0 ? 30 : null))).toJson();
    });
    TestBed.configureTestingModule({
      imports: [DragBarsComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, { provide: ClockService, useValue: clock }]
    });
    fixture = TestBed.createComponent(DragBarsComponent);
    place = document.body.appendChild(document.createElement("div"));
    place.style.cssText = "display: grid; width: 900px; height: 600px; container-type: inline-size";
    place.append(element());
    fixture.componentRef.setInput("chatId", "c1");
    fixture.componentRef.setInput("source", new ConversationHistorySource(new MessagePage([], true, false, 1_000), () => Promise.resolve([])));
    fixture.componentRef.setInput("isOpening", true);
    drag(null);
  });

  afterEach(() => {
    fixture.destroy();
    vi.unstubAllGlobals();
    place.remove();
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  });

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const all = (selector: string): readonly HTMLElement[] => [...element().querySelectorAll<HTMLElement>(selector)];
  const boxOf = (selector: string, index: number = 0): DOMRect => Required.of(all(selector)[index]).getBoundingClientRect();
  const asked = (): number => context.count(MethodName.MessageShapeList);

  function drag(value: VirtualListDrag | null): void {
    fixture.componentRef.setInput("drag", value);
    fixture.detectChanges();
  }

  function step(isRead: boolean, isDrawn: boolean, thumb: number = 200, isHeld: boolean = true): VirtualListDrag {
    return new VirtualListDrag([new VirtualListDragRow(510, -20, 160, isRead, isDrawn), new VirtualListDragRow(511, 140, 160, isRead, isDrawn)], thumb, isHeld);
  }

  it("covers the rows in view from the first one that isn't read until all have stood drawn for a moment", () => {
    drag(step(true, true));
    const read = all(".layer").length;
    drag(step(false, false));
    const shown = all(".row").map(t => t.getBoundingClientRect()).map(t => [t.top - place.getBoundingClientRect().top, t.height]);
    drag(step(true, false));
    drag(step(true, true));
    clock.advance(60);
    drag(step(true, true, 210));
    fixture.detectChanges();
    const waiting = all(".layer").length;
    clock.advance(40);
    fixture.detectChanges();

    expect(read).toBe(0);
    expect(shown).toEqual([[-20, 160], [140, 160]]);
    expect(waiting).toBe(1);
    expect(all(".layer")).toHaveLength(0);
  });

  it("stays when rows that aren't read come again before that moment is over", () => {
    drag(step(false, false));
    drag(step(true, true));
    clock.advance(60);
    drag(step(false, false));
    clock.advance(60);
    fixture.detectChanges();

    expect(all(".layer")).toHaveLength(1);
  });

  it("goes at once when the drag is over, and leaves the time out from the release on", async () => {
    drag(step(false, false));
    await Wait.until(() => expect(asked()).toBe(1));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(all(".time")).toHaveLength(1);
    });
    drag(step(false, false, 200, false));
    const released = [all(".layer").length, all(".time").length];
    drag(null);

    expect(released).toEqual([1, 0]);
    expect([all(".layer").length, all(".time").length]).toEqual([0, 0]);
  });

  it("reads the shapes of the rows in view at once when a drag comes before the rest was read, and draws each message at its place and width", async () => {
    drag(step(false, false));
    const unread = [all(".from-person").length, all(".time").length];
    await Wait.until(() => {
      fixture.detectChanges();
      expect(all(".from-person")).toHaveLength(1);
    });
    const [box, reply, bubble, avatar] = [place.getBoundingClientRect(), boxOf(".row:not(.from-person) .text"), boxOf(".from-person .text"), boxOf(".avatar")];

    expect(unread).toEqual([0, 0]);
    expect(asked()).toBe(1);
    expect(bubble.right).toBeCloseTo(reply.right, 0);
    expect(bubble.width).toBeLessThan(reply.width * 0.7);
    expect(avatar.right).toBeLessThan(reply.left);
    expect(avatar.left).toBeGreaterThan(box.left);
    expect(Math.max(...all(".row:not(.from-person) .bar").map(t => t.getBoundingClientRect().bottom))).toBeLessThanOrEqual(boxOf(".row", 1).bottom);
    expect(all(".time").map(t => t.textContent)).toEqual(["Mon, Oct 12, 8:41 AM"]);
  });

  it("sets the bars a text line apart, and a little more after a paragraph", () => {
    drag(new VirtualListDrag([new VirtualListDragRow(510, 0, 300, false, false)], 200, true));
    const line = Number.parseFloat(getComputedStyle(element()).lineHeight);
    const tops = all(".bar").map(t => t.getBoundingClientRect().top);
    const steps = tops.slice(1, 6).map((t, index) => t - (tops[index] ?? 0) - line);

    expect(steps).toHaveLength(5);
    [0, 0, 0, 6, 0].forEach((t, index) => expect(steps[index]).toBeCloseTo(t, 1));
  });

  it("keeps the time beside the thumb and inside the view", async () => {
    drag(step(false, false, 300));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(all(".time")).toHaveLength(1);
    });
    const middle = (): number => boxOf(".time").top + boxOf(".time").height / 2 - place.getBoundingClientRect().top;
    const beside = middle();
    drag(step(false, false, 5));
    const top = boxOf(".time").top - place.getBoundingClientRect().top;
    drag(step(false, false, 598));

    expect(beside).toBeCloseTo(300, 0);
    expect(top).toBe(4);
    expect(place.getBoundingClientRect().bottom - boxOf(".time").bottom).toBeCloseTo(4, 0);
    expect(place.getBoundingClientRect().right - boxOf(".time").right).toBeGreaterThan(0);
  });

  it("reads the rest of the chat only a while after it has opened, and nothing more once it is left", async () => {
    clock.advance(60_000);
    fixture.componentRef.setInput("isOpening", false);
    fixture.detectChanges();
    clock.advance(2_999);
    const early = asked();
    clock.advance(1);
    await Wait.until(() => expect(asked()).toBe(10));
    fixture.componentRef.setInput("source", new ConversationHistorySource(new MessagePage([], true, false, 1_000), () => Promise.resolve([])));
    fixture.detectChanges();
    fixture.destroy();
    clock.advance(60_000);

    expect(early).toBe(0);
    expect(clock.remaining).toEqual([]);
    expect(asked()).toBe(10);
  });

  it("is there only for the eye", () => {
    expect(element().getAttribute("aria-hidden")).toBe("true");
  });
});
