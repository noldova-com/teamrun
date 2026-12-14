/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ChatSearchHit, DetailKind, Message, MessageAuthor, MessageDetail, MessagePageParams, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { HistoryView } from "../../../fixtures/history-view.fixture";
import { ListedPages } from "../../../fixtures/listed-pages.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { HistoryComponent } from "../../../../src/app/components/history/history.component";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent holding a long chat's steps", () => {
  const output = `${"line of output ".repeat(6)}\n`.repeat(24_000);
  const answer = "A paragraph of the answer.\n\n".repeat(40);
  const messages = Array.from({ length: 80 }, (_, index) => index % 2 === 0
    ? new Message(`m${index}`, "c1", index, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Message ${index}`)], null,
      SampleData.timestamp, null, SampleData.timestamp)
    : new Message(`m${index}`, "c1", index, MessageAuthor.Provider, `m${index - 1}`, MessageStatus.Completed, [
      SampleData.detail(0, DetailKind.Text, `Message ${index}`),
      new MessageDetail(1, DetailKind.Command, `$ run ${index}\n${output}`, { status: "completed", exitCode: 0, shellCommand: `run ${index}`, shellOutput: output }, SampleData.timestamp),
      SampleData.detail(2, DetailKind.Text, index === 31 ? "Answer 31" : `Answer ${index}\n\n${answer}`)], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp));
  const listed = new ListedPages(() => messages);
  const wait = { timeout: 10_000 };
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<HistoryComponent>;
  const feed = new HistoryView(() => fixture, () => context);

  const isCut = (index: number): boolean | null => feed.store().history()?.heldAt(index)?.details.some(t => t.isPartial) ?? null;
  const rows = (): readonly number[] => [...feed.element().querySelectorAll<HTMLElement>(".nol-virtual-list-slot")].map(t => Number(t.dataset["nolRow"]));
  const places = (): readonly string[] => rows().map(t => `${t}: ${feed.boxOf(feed.slotOf(t)).top} ${feed.boxOf(feed.slotOf(t)).height}`);
  const replies = (): readonly number[] => rows().filter(t => t % 2 === 1);

  beforeEach(async () => {
    AppearanceFixture.apply();
    context = SampleData.createContext().answer(MethodName.MessagePage, t => listed.pageOf(t));
    ChatDetails.register(context);
    TestBed.configureTestingModule({
      imports: [HistoryComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: signal(true) }, ChatStoreService.provider,
        provideMarkdown(), provideCodeHighlighting(), CodeHighlightingFixture.sharedShiki]
    });
    fixture = TestBed.createComponent(HistoryComponent);
    fixture.componentRef.setInput("chatId", "c1");
    feed.element().style.height = "600px";
    fixture.detectChanges();
    await feed.openAsync("c1");
    await Wait.until(() => expect(feed.rowOf(79)).toBeDefined(), wait);
    await feed.settleAsync();
  });

  afterEach(() => {
    feed.disconnect();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("cuts the steps of replies off the screen and moves no row, and never cuts one on the screen", async () => {
    const before = places();
    const height = feed.viewport()?.scrollHeight;

    await Wait.until(() => expect(isCut(31)).toBe(true), wait);
    await feed.settleAsync();

    expect(replies().length).toBeGreaterThan(0);
    expect(replies().map(t => isCut(t))).toEqual(replies().map(() => false));
    expect(places()).toEqual(before);
    expect(feed.viewport()?.scrollHeight).toBe(height);
  }, HistoryView.revealLimit);

  it("reads a cut reply's steps once it comes on the screen, and the read moves no row", async () => {
    await Wait.until(() => expect(isCut(31)).toBe(true), wait);
    const holding = new DeferredResponse();
    context.answer(MethodName.MessagePage, async t => {
      if (MessagePageParams.fromJson(t).limit === 1)
        await holding.promise;
      return listed.pageOf(t);
    });

    await feed.store().showMessage(new ChatSearchHit("c1", "p1", "First", "m31", "Answer 31", SampleData.timestamp, 31), "answer 31");
    await Wait.until(() => feed.expectInView(feed.boxOf(Required.of(feed.rowOf(31)))), wait);
    await feed.settleAsync();
    const before = places();
    expect([isCut(31), feed.slotOf(31)?.textContent?.includes("Answer 31")]).toEqual([true, true]);
    holding.resolve(null);

    await Wait.until(() => expect(replies().map(t => isCut(t))).toEqual(replies().map(() => false)), wait);
    await feed.settleAsync();
    expect(places()).toEqual(before);
    feed.expectInView(feed.boxOf(feed.rowOf(31)));
    expect(feed.store().history()?.heldAt(31)?.details[1]?.text).toBe(messages[31]?.details[1]?.text);
  }, HistoryView.revealLimit);

  it("keeps a step the reader opened whole once its reply has left the screen", async () => {
    await Wait.until(() => expect(isCut(31)).toBe(true), wait);
    await feed.store().showMessage(new ChatSearchHit("c1", "p1", "First", "m31", "Answer 31", SampleData.timestamp, 31), "answer 31");
    await Wait.until(() => expect(isCut(31)).toBe(false), wait);
    await feed.settleAsync();
    Required.of(feed.slotOf(31)?.querySelector<HTMLElement>(".activity-toggle, .run-toggle")).click();
    await feed.settleAsync();
    Required.of(feed.slotOf(31)?.querySelector<HTMLElement>("nol-teamrun-activity-block button[aria-expanded]")).click();
    await feed.settleAsync();
    expect(feed.slotOf(31)?.querySelector("nol-teamrun-activity-block button[aria-expanded]")?.getAttribute("aria-expanded")).toBe("true");

    const view = Required.of(feed.viewport());
    view.scrollTop = view.scrollHeight;
    await Wait.until(() => expect([feed.slotOf(31), isCut(33)]).toEqual([null, true]), wait);
    await feed.settleAsync();

    expect(isCut(31)).toBe(false);
  }, HistoryView.revealLimit);

  it("leaves a reply's steps cut when they can't be read, so opening one can still load it", async () => {
    await Wait.until(() => expect(isCut(31)).toBe(true), wait);
    context.fail(MethodName.MessagePage, "It can't be read.");

    const read = context.count(MethodName.MessagePage);
    feed.store().showSteps(context, [Required.of(feed.store().history()?.heldAt(31))]);
    await Wait.until(() => expect(context.count(MethodName.MessagePage)).toBe(read + 1));
    await feed.settleAsync();

    expect(isCut(31)).toBe(true);
    expect(feed.store().history()?.heldAt(31)?.details[1]?.text.length).toBeLessThan(Resources.droppedStepMinimumBytes);
  }, HistoryView.revealLimit);
});
