/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type Type } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, ChatIdParams, ChatListParams, ChatMember, ChatResponder, DetailKind, EventName, Harness, Message, MessageAuthor, MessageStatus, MethodName, PersonFlag,
  Teammate, TeammatePlacement, OrganizationParent } from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { SampleFlags } from "../fixtures/sample-flags.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ProjectsViewComponent } from "../../src/app/components/projects-view/projects-view.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";

describe("the messages page's docs shots of what teammates flag for the person", () => {
  const at = SampleData.timestamp;
  const clock = new FakeClock(Date.parse(at) + 12_000);
  const team = [["ada", "Ada"], ["leo", "Leo"], ["mia", "Mia"], ["zoe", "Zoe"]]
    .map(([id, name]) => new Teammate(String(id), String(name), null, "a1", Harness.Provider, null, null, at, at));
  const organization = SampleData.organizationOf([], team.map((t, index) => new TeammatePlacement(t.id, OrganizationParent.person, index)));
  const chats = [new Chat("c1", "p1", "Pick the logo", at, at, false, null, new ChatResponder("ada")),
    new Chat("c2", "p1", "Icon set", at, at), new Chat("c3", "p1", "Docs search", at, at)];
  const flags = [new PersonFlag("f1", "c1", "ada", "m2", 1, "Round or square: which logo?", at),
    new PersonFlag("f2", "c2", "leo", "w1", 1, "The icon set needs your look before the release.", at)];
  const asked = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Please draft a logo for the docs site.")], null, at, null, at);
  const answered = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Two drafts are ready: a round one and a square one. The round one reads better at 16 pixels.")],
    SampleData.provenance, at, at, at, [], "ada", "Ada");
  const running = (id: string, chatId: string, teammateId: string): Message =>
    new Message(id, chatId, 1, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance, at, at, null, [], teammateId, teammateId);
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let context: FakeWindowPartContext;

  const showAsync = async <T>(component: Type<T>, width: string, height: string, inputs: Readonly<Record<string, unknown>> = {}): Promise<ComponentFixture<T>> => {
    const fixture = TestBed.createComponent(component);
    for (const [name, value] of Object.entries(inputs))
      fixture.componentRef.setInput(name, value);
    const element = fixture.nativeElement as HTMLElement;
    Object.assign(element.style, { width, height, zoom: "2", background: "var(--nol-panel)" });
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    for (const message of [running("w1", "c2", "leo"), running("w2", "c3", "mia")])
      context.emit(EventName.MessageCreated, message.toJson());
    await fixture.whenStable();
    return fixture;
  };

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.TeammateList, () => team.map(t => t.toJson()))
      .answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.ChatListMembers, t => ChatIdParams.fromJson(t).chatId === "c1" ? [new ChatMember("c1", "ada", at, null, false).toJson()] : [])
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
      .answer(MethodName.MessagePage, () => SampleData.page([asked, answered], false, false).toJson());
    SampleFlags.listIn(context, ...flags);
    ChatDetails.register(context);
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() },
        { provide: WindowPartTokens.activeDocument, useValue: signal(true).asReadonly() }, CodeHighlightingFixture.sharedShiki,
        { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
  });

  afterEach(async () => {
    await page.viewport(viewportWidth, viewportHeight);
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows the line above the message box, with Answer and Done, in light and dark", async () => {
    const element = (await showAsync(ConversationComponent, "560px", "390px", { instance: "c1", title: "Pick the logo" })).nativeElement as HTMLElement;
    await Wait.until(() => expect(element.querySelector("nol-teamrun-person-flags .line")?.textContent?.trim()).toBe(flags[0]?.line));
    await Wait.until(() => expect(element.textContent).toContain("Two drafts are ready: a round one"));
    await DocsShot.takeAsync("messages-flags", element);
  });

  it("shows three of the flags its teammates raised in other chats under the chat's own, and how many more there are, in light and dark", async () => {
    const minute = (index: number): string => `2026-09-10T08:0${index}:00.000Z`;
    context.answer(MethodName.ChatListMembers, () => team.map(t => new ChatMember("c1", t.id, at, null, false).toJson()));
    chats.push(new Chat("c4", "p1", "Release notes", at, at));
    onTestFinished(() => {
      chats.pop();
    });
    SampleFlags.listIn(context, new PersonFlag("f1", "c1", "ada", "m2", 1, "Round or square: which logo?", at),
      new PersonFlag("f3", "c4", "zoe", "w3", 1, "Which of the two titles do you prefer?", minute(1)),
      new PersonFlag("f4", "c2", "leo", "w1", 1, "Should the dark icons keep their outline?", minute(2)),
      new PersonFlag("f5", "c3", "mia", "w2", 1, "May I remove the old index?", minute(3)),
      new PersonFlag("f6", "c2", "leo", "w1", 1, "The icon set needs your look before the release, the small sizes first, since they changed the most.", minute(4)),
      new PersonFlag("f7", "c3", "mia", "w2", 1, "Which search words should come first?", minute(5)));
    await page.viewport(1200, 1500);
    const element = (await showAsync(ConversationComponent, "560px", "510px", { instance: "c1", title: "Pick the logo" })).nativeElement as HTMLElement;
    await Wait.until(() => expect(element.querySelectorAll("nol-teamrun-person-flags .elsewhere .line")).toHaveLength(3));
    await Wait.until(() => expect(element.textContent).toContain("Two drafts are ready: a round one"));
    await DocsShot.takeAsync("messages-flags-other-chats", element);
  });

  it("shows a suggested answer selected under the draft and the quoted line, in light and dark", async () => {
    SampleFlags.listIn(context, new PersonFlag("f1", "c1", "ada", "m2", 1, "Round or square: which logo?", at, "The round one."));
    await page.viewport(1200, 1500);
    const element = (await showAsync(ConversationComponent, "560px", "450px", { instance: "c1", title: "Pick the logo" })).nativeElement as HTMLElement;
    await Wait.until(() => expect(element.textContent).toContain("Two drafts are ready: a round one"));
    const box = Required.of(element.querySelector<HTMLTextAreaElement>(".nol-teamrun-composer-text"));
    box.value = "Thanks, both look good.";
    box.dispatchEvent(new Event("input", { bubbles: true }));
    Required.of(element.querySelector<HTMLButtonElement>("nol-teamrun-person-flags .answer")).click();
    await Wait.until(() => expect([box.value.startsWith("Thanks, both look good.\n\n> Round or square: which logo?\n\n"),
      box.value.slice(box.selectionStart, box.selectionEnd), document.activeElement === box]).toEqual([true, "The round one.", true]));
    await DocsShot.takeAsync("messages-flags-answer", element);
  });

  it("shows the blue dot of a teammate that's done and of one still at work, beside the green one, in light and dark", async () => {
    const element = (await showAsync(ProjectsViewComponent, "260px", "360px")).nativeElement as HTMLElement;
    await Wait.until(() => expect(element.querySelectorAll(".nol-teamrun-teammate-row .dot.for-you")).toHaveLength(2));
    await Wait.until(() => expect(Required.of(element.querySelector(".nol-teamrun-conversation-row")).textContent).not.toBe(""));
    const fading = document.getAnimations().map(t => t.effect).filter(t => t instanceof KeyframeEffect).map(t => t.target)
      .filter(t => t instanceof HTMLElement).filter(t => t.classList.contains("dot"));
    expect(fading.length).toBeGreaterThanOrEqual(2);
    for (const dot of fading)
      dot.style.opacity = "0.4";
    await DocsShot.takeAsync("messages-flags-dots", element);
  });
});
