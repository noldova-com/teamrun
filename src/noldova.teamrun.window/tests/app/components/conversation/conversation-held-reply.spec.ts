/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Chat,
  ChatListParams,
  DetailKind,
  EventName,
  Harness,
  Message,
  MessageAuthor,
  MessageDetail,
  MessagesMovedPayload,
  MessageStatus,
  MethodName,
  Teammate
} from "@noldova/teamrun.protocol";
import { CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { ConversationComponent } from "../../../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { PagesClock } from "../../../../src/app/services/pages/pages-clock";
import { Resources } from "../../../../src/resources";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ConversationComponent while a reply waits for the reply to a background task's end", () => {
  const start = Date.parse(SampleData.timestamp);
  const at = (seconds: number): string => new Date(start + seconds * 1_000).toISOString();
  const text = (sequence: number, value: string, seconds: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, value, null, at(seconds));
  const asked = (id: string, sequence: number, value: string, seconds: number, into: string | null): Message =>
    new Message(id, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, value, Object.isNull(into) ? null : { steeredInto: into }, at(seconds))], null, at(seconds), null, at(seconds));
  const reply = (id: string, sequence: number, details: readonly MessageDetail[], started: number, ended: number | null): Message =>
    new Message(id, "c1", sequence, MessageAuthor.Provider, "q", Object.isNull(ended) ? MessageStatus.Running : MessageStatus.Completed, details,
      SampleData.provenance, at(id === "held" ? 1 : started), at(started), Object.isNull(ended) ? null : at(ended), [], "builder", "Builder");
  const question = asked("q", 0, "Run the checks.", 0, null);
  const held = (sequence: number, details: readonly MessageDetail[] = [], started: number = 1, ended: number | null = null): Message =>
    reply("held", sequence, details, started, ended);
  const waiting = (sequence: number): Message => held(sequence).withoutStart();
  const note = new MessageDetail(0, DetailKind.Note, "npm test ended", { source: "backgroundTask" }, at(5));
  const answers = [text(1, "Both are noted.", 40), text(2, "The tests pass.", 60)];
  const [one, two] = [asked("one", 2, "Skip the slow ones.", 20, "woken"), asked("two", 3, "Then tell me the count.", 30, "woken")];
  const three = asked("three", 5, "And the links too.", 90, "held");
  const ended = [new MessageDetail(0, DetailKind.Command, "npm test -- --list", { tool: "Bash", toolUseId: "tu-1" }, at(75)), text(1, "I count them now.", 80),
    text(2, "Fourteen checks and two links.", 120)];
  const written = [question, one, two, three].map(t => String(t.details[0]?.text));
  const inOrder = [written[0], written[1], written[2], "Both are noted.", "The tests pass.", "I count them now.", written[3], "Fourteen checks and two links."];
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const topOf = (value: string): number => {
    const found = [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message *")]
      .filter(t => t.childElementCount === 0 && t.textContent.trim() === value);
    return found[0]?.getBoundingClientRect().top ?? Number.NaN;
  };
  const onScreen = (values: readonly (string | undefined)[]): readonly (string | undefined)[] => {
    fixture.detectChanges();
    return values.filter(t => !Number.isNaN(topOf(String(t)))).toSorted((t, u) => topOf(String(t)) - topOf(String(u)));
  };
  const working = (): string => {
    fixture.detectChanges();
    const said = element().textContent.match(/working for|thinking…/giu)?.length ?? 0;
    return `${said}/${element().querySelectorAll("nol-teamrun-history-message button.cancel").length}`;
  };
  const openAsync = async (messages: readonly Message[]): Promise<void> => {
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id
        ? [new Chat("c1", "p1", "Checks", at(0), at(0)).toJson()] : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t").toJson()])
      .answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson());
    ChatDetails.register(context);
    shown = signal(false);
    const clock = new FakeClock(start + 200_000);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Checks");
    element().style.width = "600px";
    element().style.height = "900px";
    fixture.detectChanges();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(onScreen([written[0]])).toHaveLength(1), MarkdownWait.coldImport);
  };
  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
  });

  it("shows the person's messages in the order they were written, each above its answer, as Core sends them", async () => {
    await openAsync([question, held(1)]);
    const seen = [working()];
    const update = (message: Message): void => context.emit(EventName.MessageUpdated, message.toJson());
    const create = (message: Message): void => context.emit(EventName.MessageCreated, message.toJson());
    const move = (...messages: readonly Message[]): void => context.emit(EventName.MessagesMoved, new MessagesMovedPayload("c1", messages).toJson());
    const opened = reply("woken", 1, [note], 5, null).withoutStart();
    const steps: readonly (() => void)[] = [
      () => move(opened, held(2)),
      () => update(waiting(2)),
      () => create(opened),
      () => update(reply("woken", 1, [note], 5, null)),
      () => move(one, waiting(3)),
      () => create(one),
      () => move(two, waiting(4)),
      () => create(two),
      () => update(reply("woken", 1, [note, ...answers], 5, null)),
      () => update(reply("woken", 1, [note, ...answers], 5, 70)),
      () => update(held(4, [], 71)),
      () => create(three),
      () => update(held(4, ended, 71))];
    for (const step of steps) {
      step();
      await fixture.whenStable();
      seen.push(working());
    }
    update(held(4, ended, 71, 130));

    expect(seen).toEqual(["1/1", "0/0", "0/0", "0/0", "1/1", "1/1", "1/1", "1/1", "1/1", "1/1", "0/1", "1/1", "1/1", "1/1"]);
    await Wait.until(() => expect(onScreen(inOrder)).toEqual(inOrder), MarkdownWait.coldImport);
    const worked = new RegExp(Resources.formatWorkedFor("(?:\\d+[hms] ?)+"), "giu");
    await Wait.until(() => expect((element().textContent.match(worked) ?? []).map(t => t.trim()))
      .toContain(Resources.formatWorkedFor(Resources.formatDuration((70 - 30 + 90 - 71) * 1_000))));
  });

  it("shows them in that order when the chat is opened again", async () => {
    await openAsync([question, reply("woken", 1, [note, ...answers], 5, 70), one, two, held(4, ended, 71, 130), three]);

    await Wait.until(() => expect(onScreen(inOrder)).toEqual(inOrder), MarkdownWait.coldImport);
  });
});
