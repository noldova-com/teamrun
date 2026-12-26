/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ApprovalStatus, EventName, Message, MessageAuthor, MessageStatus, MethodName, ReplySummary } from "@noldova/teamrun.protocol";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { HistoryView } from "../../../fixtures/history-view.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { RequestList } from "../../../fixtures/request-list.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { RequestOutOfSightComponent } from "../../../../src/app/components/request-out-of-sight/request-out-of-sight.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { RequestSightService } from "../../../../src/app/services/request-sight.service";
import { Resources } from "../../../../src/resources";

describe("RequestOutOfSightComponent for a reply the window hasn't read", () => {
  const approval = SampleData.approval;
  let context: FakeWindowPartContext;
  let list: RequestList;
  let fixture: ComponentFixture<RequestOutOfSightComponent>;

  const row = (): Element | null => PartReads.elementOf(fixture.nativeElement).querySelector(".card:not(.unplaced)");
  const setAsync = async (inputs: ReadonlyMap<string, unknown>): Promise<void> => {
    inputs.forEach((value, name) => fixture.componentRef.setInput(name, value));
    await fixture.whenStable();
  };
  const createAsync = async (history: HTMLElement): Promise<void> => {
    fixture = TestBed.createComponent(RequestOutOfSightComponent);
    for (const [name, value] of new Map<string, unknown>([["chatId", "c1"], ["history", history], ["isOpening", false], ["isReaderAtEnd", true]]))
      fixture.componentRef.setInput(name, value);
    fixture.autoDetectChanges();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.pendingApprovalsIn("c1")).toHaveLength(1));
    await fixture.whenStable();
  };

  beforeEach(() => {
    list = new RequestList(10);
    const reply = new Message(approval.messageId, "c1", 1, MessageAuthor.Provider, null, MessageStatus.Completed, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, SampleData.timestamp);
    context = SampleData.createContext().answer(MethodName.ApprovalListPending, () => [approval.toJson()])
      .answer(MethodName.MessageSummary, () => ReplySummary.fromMessage(reply).toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: ClockService, useValue: new FakeClock(Date.parse(SampleData.timestamp)) }, ChatStoreService.provider, RequestSightService, provideMarkdown()] });
  });

  afterEach(() => {
    fixture.destroy();
    list.release();
    ChatStoreService.release(context);
  });

  it("says a teammate waits, and leaves no empty room in the next chat", async () => {
    await createAsync(list.host);
    await Wait.until(() => expect(row()?.textContent).toContain("A teammate"));
    await setAsync(new Map([["isOpening", true]]));
    await Wait.until(() => expect(Number.parseFloat(list.room)).toBeGreaterThan(0));
    const room = list.room;

    await setAsync(new Map([["isOpening", false]]));
    context.emit(EventName.ApprovalUpdated, approval.withDecision(Required.of(approval.options[0]).id, SampleData.timestamp).toJson());
    await Wait.until(() => expect(row()).toBeNull());
    await fixture.whenStable();
    const left = list.room;
    await setAsync(new Map<string, unknown>([["chatId", "c2"], ["isOpening", true]]));

    expect([approval.status, left, list.room]).toEqual([ApprovalStatus.Pending, room, "0px"]);
  });

  it("starts anew with each chat, so a request in view shows no row and leaves no room when the reader comes back from a chat with none", async () => {
    const sight = TestBed.inject(RequestSightService);
    const showCard = (): () => void => {
      const card = list.add(60);
      card.setAttribute(Resources.approvalIdAttribute, approval.id);
      list.viewport.scrollTop = list.viewport.scrollHeight;
      const leave = sight.watch(card, approval.id);
      return () => {
        leave();
        card.remove();
      };
    };
    const lookedAsync = async (): Promise<void> => {
      const before = sight.looks();
      sight.look(list.viewport);
      await Wait.until(() => expect(sight.looks()).toBeGreaterThan(before));
      await fixture.whenStable();
    };
    const leaveChat = showCard();
    await createAsync(list.host);
    await lookedAsync();
    const shown: Element[] = [];
    const watch = new MutationObserver(() => shown.push(...[row()].filter(t => !Object.isNull(t))));
    watch.observe(PartReads.elementOf(fixture.nativeElement), { attributes: true, childList: true, subtree: true });
    leaveChat();
    await setAsync(new Map<string, unknown>([["chatId", "c2"], ["isOpening", true]]));
    await setAsync(new Map([["isOpening", false]]));
    await lookedAsync();
    showCard();
    await setAsync(new Map<string, unknown>([["chatId", "c1"], ["isOpening", true]]));
    await setAsync(new Map([["isOpening", false]]));
    await lookedAsync();
    watch.disconnect();

    expect([shown, row(), list.room]).toEqual([[], null, ""]);
  });

  it("waits for a list that is hidden or has no rows yet, and decides once it shows them", async () => {
    list.release();
    list = new RequestList(0);
    await createAsync(list.host);
    await setAsync(new Map([["isOpening", true]]));
    await HistoryView.renderedFrameAsync();
    const states = [row()];
    list.host.style.display = "none";
    list.add(400);
    await HistoryView.renderedFrameAsync();
    states.push(row());
    list.host.style.display = "";
    await Wait.until(() => expect(row()).not.toBeNull());

    expect(states).toEqual([null, null]);
  });

  it("covers the end of a chat that opens where the reader left it, and moves nothing", async () => {
    await createAsync(list.host);
    list.viewport.scrollTop = 40;
    await setAsync(new Map([["isReaderAtEnd", false], ["isOpening", true]]));
    await Wait.until(() => expect(row()).not.toBeNull());
    await fixture.whenStable();

    expect([list.viewport.scrollTop, list.viewport.style.translate]).toEqual([40, ""]);
  });

  it("shows nothing in a history without its list", async () => {
    await createAsync(document.createElement("div"));

    expect(row()).toBeNull();
  });
});
