/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  AttachmentInput,
  Chat,
  ChatListParams,
  DetailKind,
  EventName,
  Message,
  MessageAuthor,
  MessageDelivery,
  MessageStatus,
  MethodName,
  NotPutBackList,
  NotPutBackNotice,
  type WaitingMessage,
  WaitingMessagesPayload
} from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode, VirtualListComponent } from "@noldova/ui.components.angular";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";
import { page, userEvent } from "vitest/browser";

import { ConversationComponent } from "../../../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../../fixtures/sample-flags.fixture";
import { WaitingMessagesFixture as Waiting } from "../../../fixtures/waiting-messages.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ConversationComponent's Jump to latest", () => {
  const at = SampleData.timestamp;
  const lost = "TeamRun couldn't tell whether the reply got this message. Check the reply, then send the message again or remove it.";
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;

  const partOf = (selector: string): HTMLElement => Required.of((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(selector));
  const jump = (): HTMLElement => partOf(".nol-virtual-list-jump");
  const boxOf = (selector: string): DOMRect => partOf(selector).getBoundingClientRect();
  const aboveBox = (): number => boxOf(".nol-teamrun-composer-card").top - jump().getBoundingClientRect().bottom;

  const wait = async (...messages: readonly WaitingMessage[]): Promise<void> => {
    context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1", messages, false, []).toJson());
    await Wait.until(() => expect(partOf("nol-teamrun-waiting-messages").querySelectorAll(".nol-message-content")).toHaveLength(messages.length));
  };

  const lastFoot = (): HTMLElement => Required.of([...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(".nol-teamrun-waiting-foot")].at(-1));

  const covered = (): readonly string[] => {
    const circle = jump().getBoundingClientRect();
    return [...lastFoot().children].filter(t => {
      const words = document.createRange();
      words.selectNodeContents(t);
      const box = (t instanceof HTMLButtonElement ? t : words).getBoundingClientRect();
      return box.left < circle.right && box.right > circle.left && box.top < circle.bottom && box.bottom > circle.top;
    }).map(t => t.className);
  };

  const showAsync = async (width: string = "700px"): Promise<void> => {
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    Object.assign((fixture.nativeElement as HTMLElement).style, { width, height: "700px" });
    fixture.autoDetectChanges();
    await Wait.until(() => {
      expect(partOf(".nol-virtual-list-viewport").scrollTop).toBeGreaterThan(200);
      expect(fixture.debugElement.query(By.directive(VirtualListComponent)).injector.get(VirtualListComponent).isSettled()).toBe(true);
    }, MarkdownWait.coldImport);
    const viewport = partOf(".nol-virtual-list-viewport");
    viewport.dispatchEvent(new WheelEvent("wheel"));
    viewport.scrollTop = viewport.scrollHeight - viewport.clientHeight - 300;
    await Wait.until(() => expect(jump().classList.contains("nol-virtual-list-jump-shown")).toBe(true));
  };

  const expectAt = (place: number): Promise<void> => Wait.until(() => expect(Math.abs(aboveBox() - place)).toBeLessThan(1));

  beforeEach(async () => {
    await page.viewport(900, 800);
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = SampleData.createContext();
    const messages = Array.from({ length: 30 }, (_, t) => new Message(`m${String(t)}`, "c1", t, MessageAuthor.User, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, `Look at sign ${String(t)}.`)], null, at, null, at));
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p1" ? [new Chat("c1", "p1", "Trail notes", at, at).toJson()] : [])
      .answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson());
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, CodeHighlightingFixture.sharedShiki] });
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("keeps its place just above the message box while messages start to wait, pile up until they scroll, and are sent", async () => {
    await showAsync();
    const place = aboveBox();
    expect(place).toBeGreaterThanOrEqual(0);
    expect(place).toBeLessThan(AppearanceFixture.toPixels(1));

    await wait(Waiting.waiting("w1", "Then look at the bridge."));
    await expectAt(place);
    await wait(Waiting.waiting("w1", "Then look at the bridge."), Waiting.waiting("w2", "And the roof.\n\n".repeat(30)));
    expect(partOf(".nol-teamrun-waiting").scrollHeight).toBeGreaterThan(partOf(".nol-teamrun-waiting").clientHeight);
    await expectAt(place);
    await wait();
    await expectAt(place);
  });

  it("stands above the flags alone, and just above the message box once a message waits under them", async () => {
    await showAsync();
    const place = aboveBox();
    SampleFlags.emitIn(context, "c1", SampleFlags.of("f1", "The map needs a new cover picture."));
    await Wait.until(() => {
      expect(boxOf("nol-teamrun-person-flags").height).toBeGreaterThan(0);
      expect(jump().getBoundingClientRect().bottom).toBeLessThan(boxOf("nol-teamrun-person-flags").top);
    });

    await wait(Waiting.waiting("w1", "Then look at the bridge."));
    await expectAt(place);
  });

  it("leaves the space above a folder of files a restore couldn't put back once a message waits under its line", async () => {
    const folder = "Files not put back";
    const notice = new NotPutBackNotice("p1", `/work/trail-site/${folder}`, folder, ["menu.html"]);
    context.answer(MethodName.NotPutBackList, () => new NotPutBackList([notice]).toJson());
    await showAsync();
    await Wait.until(() => expect(boxOf("nol-teamrun-not-put-back").height).toBeGreaterThan(0));
    const above = (): number => boxOf("nol-teamrun-not-put-back").top - boxOf(".nol-teamrun-composer").top;
    const space = above();
    await wait(Waiting.waiting("w1", "Then look at the bridge."));

    expect(space).toBeGreaterThan(0);
    expect(Math.abs(above() - space)).toBeLessThan(1);
  });

  it.each([
    { title: "Waiting", files: 0, failure: null },
    { title: "Waiting and files", files: 12, failure: null },
    { title: "a wrapped failure", files: 0, failure: lost },
    { title: "a wrapped failure and files", files: 12, failure: lost },
    { title: "a short failure and files", files: 12, failure: "Not sent." }
  ])("covers no words or menu of the last waiting message at the chat's smallest width, and both take a press, with $title", async ({ files, failure }) => {
    const last = Waiting.waiting("w2", "And the roof.", MessageDelivery.Queue,
      Array.from({ length: files }, (_, t) => new AttachmentInput(`sign-${String(t)}.txt`, "text/plain", "aGk=", null)), failure);
    await showAsync("13.75rem");
    const place = aboveBox();
    await wait(last);
    await expectAt(place);
    expect(covered()).toEqual([]);

    await wait(Waiting.waiting("w1", "Then look at the bridge.\n\n".repeat(30)), last);
    const list = partOf(".nol-teamrun-waiting");
    list.scrollTop = list.scrollHeight;
    await expectAt(place);
    expect(list.scrollTop).toBeGreaterThan(0);
    expect(covered()).toEqual([]);

    await page.elementLocator(Required.of(lastFoot().querySelector(".nol-teamrun-waiting-menu"))).click();
    await Wait.until(() => expect(document.querySelector(".nol-teamrun-waiting-remove")).not.toBeNull());
    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect(document.querySelector(".nol-teamrun-waiting-remove")).toBeNull());
    await page.elementLocator(jump()).click();
    await Wait.until(() => expect(jump().classList.contains("nol-virtual-list-jump-shown")).toBe(false));
  });

  it("goes to the newest message by a press over the waiting messages' last line", async () => {
    await showAsync();
    await wait(Waiting.waiting("w1", "Then look at the bridge."));
    await Wait.until(() => expect(jump().getBoundingClientRect().top).toBeGreaterThan(boxOf(".history").bottom));

    await page.elementLocator(jump()).click();

    await Wait.until(() => expect(jump().classList.contains("nol-virtual-list-jump-shown")).toBe(false));
  });
});
