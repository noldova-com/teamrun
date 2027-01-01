/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import {
  AttachmentInput, AuthStatus, ChatResponder, Chat, ChatIdParams, ChatListParams, ChatMember, ChatMemberSettings, Department, DetailKind, ErrorCode,
  EventName, Harness,
  Message, MessageAttachment, MessageAuthor, MessageDelivery, MessageIdParams, MessagePageParams, MessageSendOutcome, MessageSendParams, MessageSendResult,
  MessageStatus, MethodName, Organization, OrganizationChat, OrganizationParent, OrganizationTarget, OrganizationTargetKind,
  Provider, Resources as ProtocolResources, SentWaitingMessage, Teammate, TeammateLastReply, TeammatePlacement, WaitingMessage,
  WaitingMessageAddParams, WaitingMessageIdParams, WaitingMessagesPayload
} from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { ComposerComponent } from "../../../../src/app/components/composer/composer.component";
import { OrganizationChatComponent } from "../../../../src/app/components/organization-chat/organization-chat.component";
import { FanOutMessage } from "../../../../src/app/models/fan-out-message";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { KeptComposerDraftService } from "../../../../src/app/services/kept-composer-draft.service";
import { OrganizationCatalog } from "../../../../src/app/services/organization-catalog";
import { OrganizationScope } from "../../../../src/app/services/organization-scope";
import { OrganizationStoreService } from "../../../../src/app/services/organization-store.service";
import { SendFailureService } from "../../../../src/app/services/send-failure.service";
import { Resources } from "../../../../src/resources";
import { CutTooltip } from "../../../fixtures/cut-tooltip.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { IconColor } from "../../../fixtures/icon-color.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { MessageGlyphs } from "../../../fixtures/message-glyphs.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { RefusedError } from "../../../fixtures/refused-error.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../../fixtures/sample-flags.fixture";
import { ShortChat } from "../../../fixtures/short-chat.fixture";
import { SessionResets } from "../../../fixtures/session-resets.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WaitingListEdges } from "../../../fixtures/waiting-list-edges.fixture";

describe("OrganizationChatComponent", () => {
  const design = new Department("d1", "Design", "department", OrganizationParent.person, "alice", 0, "c", "u");
  const placed = (...ids: readonly string[]): TeammatePlacement[] => ids.map((t, i) => new TeammatePlacement(t, OrganizationParent.department("d1"), i));
  const pair = SampleData.organizationOf([design], placed("alice", "bob"));
  const chatOf = (teammateId: string): Chat => new Chat(`org-${teammateId}`, null, `Organization · ${teammateId}`, SampleData.timestamp, SampleData.timestamp,
    false, null, null, false, null, false, [], false, false, null, new OrganizationChat("my-organization", teammateId));
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<OrganizationChatComponent>;
  let kept: readonly Chat[];
  let opened: string[];
  let refused: readonly string[];
  let organization: Organization;
  let scope: string;
  let running: readonly Message[];
  let lastReplies: readonly TeammateLastReply[];
  let pages: ReadonlyMap<string, readonly Message[]>;
  let unreadable: readonly string[];
  let openAnswer: (teammateId: string) => JsonValue | Promise<JsonValue>;
  let listing: Promise<void>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const sent = (): MessageSendParams[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessageSend))
    .map(t => MessageSendParams.fromJson(t.parameters));
  const scopeOf = (id: string): OrganizationScope => {
    const made = new OrganizationScope();
    made.follow(signal(id));
    return made;
  };
  const create = async (target: OrganizationTarget, prepare: (data: TeammateFixture) => void = () => undefined): Promise<void> => {
    context = SampleData.createContext();
    context.changeSetting(Resources.showLastTextOnlySetting, false);
    ChatDetails.register(context);
    const data = new TeammateFixture(context);
    data.teammates.push(data.reviewer);
    prepare(data);
    context.answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.MessageListOpen, () => running.map(t => t.toJson()))
      .answer(MethodName.TeammateLastReplyList, () => lastReplies.map(t => t.toJson()))
      .answer(MethodName.MessagePage, t => {
        const chatId = MessagePageParams.fromJson(t).chatId;
        return unreadable.includes(chatId) ? Promise.reject(new Error("Not read.")) : SampleData.page(pages.get(chatId) ?? [SampleData.userMessage], false, false).toJson();
      })
      .answer(MethodName.WaitingMessageAdd, t => {
        const params = WaitingMessageAddParams.fromJson(t);
        return new WaitingMessage(`w${context.count(MethodName.WaitingMessageAdd)}`, params.delivery, params.message, SampleData.timestamp).toJson();
      })
      .answer(MethodName.ChatList, async t => {
        await listing;
        return Object.isNull(ChatListParams.fromJson(t).projectId) ? kept.map(u => u.toJson()) : [SampleData.conversation.toJson()];
      })
      .answer(MethodName.OrganizationChatOpen, t => {
        const id = OrganizationChat.fromJson(t).teammateId;
        opened.push(id);
        return openAnswer(id);
      })
      .answer(MethodName.AttachmentPrepare, t => {
        const input = AttachmentInput.fromJson(t);
        return new MessageAttachment(input.name, input.mediaType, 4, `D:/data/attachments/drafts/${context.count(MethodName.AttachmentPrepare)}-${input.name}`).toJson();
      })
      .answer(MethodName.MessageSend, t => refused.includes(MessageSendParams.fromJson(t).chatId) ? Promise.reject(new Error("Not sent."))
        : new MessageSendResult(SampleData.userMessage, []).toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
      ChatStoreService.provider, { provide: OrganizationScope, useFactory: (): OrganizationScope => scopeOf(scope) }] });
    fixture = TestBed.createComponent(OrganizationChatComponent);
    fixture.componentRef.setInput("target", target);
    element().style.height = "40rem";
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await Wait.until(() => expect(OrganizationCatalog.of(context).organizations()[0]?.departments).toHaveLength(organization.departments.length));
    await fixture.whenStable();
  };
  const box = (): HTMLTextAreaElement | null => element().querySelector<HTMLTextAreaElement>("nol-teamrun-composer textarea");
  const queued = (): WaitingMessageAddParams[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.WaitingMessageAdd))
    .map(t => WaitingMessageAddParams.fromJson(t.parameters));
  const reply = (chatId: string, status: MessageStatus, id: string = `${chatId}-r`): Message => SampleData.withStatus(
    new Message(id, chatId, 1, MessageAuthor.Provider, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, "Working")], SampleData.provenance, SampleData.timestamp, null, SampleData.timestamp), status);
  const sendNow = async (): Promise<void> => {
    await Wait.until(() => expect(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled).toBe(false));
    element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.click();
  };
  const stopButton = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop");
  const chatOfReply = (id: string): string => id.replace(/(?:-r\d*| .*)$/u, "");
  const cancelled = (): string[] => context.requests.flatMap(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatCancel)
    ? [ChatIdParams.fromJson(t.parameters).chatId]
    : t.method === FakeWindowPartContext.qualify(MethodName.MessageCancel) ? [chatOfReply(MessageIdParams.fromJson(t.parameters).messageId)] : []);
  const answerCancel = (): void => void context.answer(MethodName.MessageCancel, t => {
    const { messageId } = MessageIdParams.fromJson(t);
    return reply(chatOfReply(messageId), MessageStatus.Cancelled, messageId).toJson();
  });
  const answerReplies = (): void => {
    context.answer(MethodName.MessageSend, t => new MessageSendResult(SampleData.userMessage, [reply(MessageSendParams.fromJson(t).chatId, MessageStatus.Running)]).toJson())
      .answer(MethodName.ChatCancel, t => [reply(ChatIdParams.fromJson(t).chatId, MessageStatus.Cancelled).toJson()]);
    answerCancel();
  };
  const texts = (selector: string): string[] => [...element().querySelectorAll(selector)].map(t => Required.of(t.textContent).trim());
  const type = async (text: string): Promise<void> => {
    const box = element().querySelector<HTMLTextAreaElement>("nol-teamrun-composer textarea");
    if (Object.isNull(box))
      throw new Error("No message box.");
    box.value = text;
    box.setSelectionRange(text.length, text.length);
    box.dispatchEvent(new Event("input", { bubbles: true }));
    await fixture.whenStable();
  };

  beforeEach(() => {
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    globalThis.localStorage.removeItem(Resources.keptComposerDraftsStorageKey);
    kept = [];
    opened = [];
    refused = [];
    organization = pair;
    scope = "my-organization";
    running = [];
    lastReplies = [];
    pages = new Map();
    unreadable = [];
    openAnswer = id => chatOf(id).toJson();
    listing = Promise.resolve();
    shown = signal(true);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fixture?.whenStable();
    ChatDetails.release(context);
    OrganizationStoreService.release(context);
    ChatStoreService.release(context);
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  });

  it("shows the teammate's own Organization chat with the chat's history and a composer answered by that teammate, opening none", async () => {
    kept = [chatOf("alice")];
    await create(OrganizationTarget.teammate("alice"));

    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message").length).toBeGreaterThan(0));
    await type("Ready?");
    await Wait.until(() => expect(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled).toBe(false));
    element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.click();
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect([opened, sent()[0]?.chatId, sent()[0]?.responderTeammateId, sent()[0]?.text]).toEqual([[], "org-alice", "alice", "Ready?"]);
  });

  it("has its teammate's chat in view only while its page is shown, and none for a group", async () => {
    kept = [chatOf("alice"), chatOf("bob")];
    await create(OrganizationTarget.teammate("alice"));
    const viewed = async (): Promise<readonly string[]> => {
      await fixture.whenStable();
      return ChatStoreService.of(context).viewedConversations();
    };
    const states = [await viewed()];

    shown.set(false);
    states.push(await viewed());
    shown.set(true);
    states.push(await viewed());
    for (const target of [OrganizationTarget.teammate("bob"), OrganizationTarget.everyone, OrganizationTarget.teammate("alice")]) {
      fixture.componentRef.setInput("target", target);
      states.push(await viewed());
    }
    fixture.destroy();
    states.push(ChatStoreService.of(context).viewedConversations());

    expect(states).toEqual([["org-alice"], [], ["org-alice"], ["org-bob"], [], ["org-alice"], []]);
  });

  it("keeps its teammate's own settings and mode while another chat is selected beside it, and drops them once the panel is gone", async () => {
    kept = [chatOf("alice"), chatOf("bob")];
    await create(OrganizationTarget.teammate("alice"), () => context.answer(MethodName.ChatListMembers, t => {
      const { chatId } = ChatIdParams.fromJson(t);
      return [new ChatMember(chatId, chatId === "org-bob" ? "bob" : "alice", "t", null, false, `${chatId}-mode`,
        new ChatMemberSettings(`${chatId}-model`, "high")).toJson()];
    }));
    const store = ChatStoreService.of(context);
    const known = (): readonly string[] => ["c1", "org-alice", "org-bob"].flatMap(t => store.membersOf(t).map(u => `${u.chatId} ${u.mode} ${u.settings?.model}`));
    await Wait.until(() => expect(known()).toEqual(["org-alice org-alice-mode org-alice-model"]));

    await store.selectConversation("c1");
    expect(store.selectedConversationId()).toBe("c1");
    expect(known()).toEqual(["c1 c1-mode c1-model", "org-alice org-alice-mode org-alice-model"]);

    fixture.destroy();
    await store.selectConversation("org-bob");
    expect(known()).toEqual(["org-bob org-bob-mode org-bob-model"]);
  });

  it.each(["22rem", "90rem"])("starts a note above its message box at a running reply's content column, its dot and words on the reply's name row, %s wide", async width => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    kept = [chatOf("alice")];
    running = [new Message("org-alice-r", "org-alice", 0, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null, [], "alice", "Alice")];
    pages = new Map([["org-alice", running]]);
    await create(OrganizationTarget.teammate("alice"), () => SampleFlags.listIn(context, SampleFlags.of("f1", "Which logo?", "alice", "org-alice")));
    element().style.width = width;
    const edges = (selector: string): DOMRect => Required.of(element().querySelector(selector)).getBoundingClientRect();
    await Wait.until(() => expect(texts("nol-teamrun-person-flags .line")).toEqual(["Which logo?"]));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message .activity-line .running-dot")).toHaveLength(1));

    await Wait.until(() => AppearanceFixture.expectPixels(edges("nol-teamrun-person-flags .flags").left,
      edges("nol-teamrun-history-message .nol-message-content").left));
  });

  it.each([13, 18].flatMap(size => ["22rem", "40rem", "58rem", "90rem"].map(width => ({ size, width }))))(
    "ends the messages at the message box's right edge, $width wide with messages of $size px", async ({ size, width }) => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    SizedChat.paint(TextSizeCase.default.withMessage(size));
    onTestFinished(() => AppearanceFixture.reset());
    kept = [chatOf("alice")];
    pages = new Map([["org-alice", [SampleData.userMessage, reply("org-alice", MessageStatus.Completed)]]]);
    await create(OrganizationTarget.teammate("alice"));
    element().style.width = width;
    const ends = (selector: string): number[] => WaitingListEdges.endsOf(element(), selector);

    await Wait.until(() => expect(ends(".history .nol-message-bubble .nol-message-content")).toHaveLength(1), MarkdownWait.coldImport);
    await Wait.until(() => {
      const card = Required.of(ends(".nol-teamrun-composer-card")[0]);
      for (const end of [...ends(".history .nol-message-bubble .nol-message-content"), WaitingListEdges.replyColumnEndOf(element())])
        AppearanceFixture.expectPixels(end, card);
    });
  });

  it("keeps the message box and Send inside a short panel while the chat's flags give way", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    await create(OrganizationTarget.teammate("alice"), () => SampleFlags.listIn(context, ...Array.from({ length: 12 }, (_, t) =>
      SampleFlags.at(`2026-09-10T08:${t + 10}:00.000Z`, `f${t + 1}`, "alice", "org-alice"))));
    await Wait.until(() => expect(element().querySelector("nol-teamrun-person-flags .more")).not.toBeNull());
    Required.of(element().querySelector<HTMLButtonElement>("nol-teamrun-person-flags .more")).click();
    element().style.height = "260px";
    await fixture.whenStable();

    ShortChat.expectSendInside(element());
    const others = Required.of(element().querySelector("nol-teamrun-person-flags .others"));
    expect(others.scrollHeight).toBeGreaterThan(others.clientHeight);
  });

  it.each([false, true])("keeps the teammate Core makes a new Organization chat's responder, saving no other, the window still reading its chats: %s", async late => {
    const claude = new Provider("claude-1", "claude", "Work", "D:/profiles/claude", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp);
    let release = (): void => undefined;
    const held = new Promise<void>(resolve => {
      release = resolve;
    });
    organization = SampleData.organizationOf([design], placed("alice", "bob", "grok"));
    openAnswer = id => {
      kept = [chatOf(id).withResponder(new ChatResponder(id))];
      listing = late ? held : Promise.resolve();
      context.emit(EventName.StateInvalidated, null);
      return Required.of(kept[0]).toJson();
    };
    await create(OrganizationTarget.teammate("grok"), data => {
      data.teammates.push(new Teammate("grok", "Grok", null, claude.id, Harness.Provider, null, null, "t", "t"));
      data.members.push(new ChatMember("org-grok", "grok", "t", null, false));
      context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), claude.toJson()]);
    });
    await Wait.until(() => expect(box()).not.toBeNull());
    await fixture.whenStable();

    release();

    await Wait.until(() => expect(ChatStoreService.of(context).conversation("org-grok")?.responder?.teammateId).toBe("grok"));
    await type("Ready?");
    await sendNow();
    await Wait.until(() => expect(sent()).toHaveLength(1));
    expect([opened, TeammateFixture.respondersSetIn(context, "org-grok"), sent()[0]?.responderTeammateId]).toEqual([["grok"], [], "grok"]);
  });

  it("opens the teammate's Organization chat once when it has none, and the next teammate's when the choice moves", async () => {
    await create(OrganizationTarget.teammate("alice"));
    await Wait.until(() => expect(element().querySelector("nol-teamrun-composer")).not.toBeNull());

    fixture.componentRef.setInput("target", OrganizationTarget.teammate("bob"));
    await Wait.until(() => expect(opened).toEqual(["alice", "bob"]));
    await fixture.whenStable();

    expect([element().querySelectorAll("nol-teamrun-composer").length, element().querySelector("[role=alert]")]).toEqual([1, null]);
  });

  it("asks once for a teammate's chat still opening when the choice comes back to it", async () => {
    let release = (): void => undefined;
    const held = new Promise<void>(resolve => {
      release = resolve;
    });
    openAnswer = async id => {
      if (id === "alice")
        await held;
      return chatOf(id).toJson();
    };
    await create(OrganizationTarget.teammate("alice"));
    await Wait.until(() => expect(opened).toEqual(["alice"]));
    fixture.componentRef.setInput("target", OrganizationTarget.teammate("bob"));
    await Wait.until(() => expect(opened).toEqual(["alice", "bob"]));
    fixture.componentRef.setInput("target", OrganizationTarget.teammate("alice"));
    await Wait.until(() => expect(texts(".nol-teamrun-organization-chat-title")).toEqual(["Chat with Alice"]));

    release();

    await Wait.until(() => expect(element().querySelector("nol-teamrun-composer")).not.toBeNull());
    expect(opened).toEqual(["alice", "bob"]);
  });

  it.each([false, true])("offers no message box while a teammate's new chat opens, then sends the first message once it opened, the window still reading its chats: %s",
    async holds => {
      let open = (): void => undefined;
      const opening = new Promise<void>(resolve => {
        open = resolve;
      });
      let release = (): void => undefined;
      const held = new Promise<void>(resolve => {
        release = resolve;
      });
      openAnswer = async id => {
        await opening;
        kept = [chatOf(id)];
        if (holds)
          listing = held;
        context.emit(EventName.StateInvalidated, null);
        return chatOf(id).toJson();
      };
      await create(OrganizationTarget.teammate("alice"));
      await Wait.until(() => expect(opened).toEqual(["alice"]));
      const whileOpening = box();
      open();
      await Wait.until(() => expect(box()).not.toBeNull());
      await type("Hello");
      await sendNow();

      await Wait.until(() => expect(sent().map(t => [t.chatId, t.responderTeammateId, t.text])).toEqual([["org-alice", "alice", "Hello"]]));
      await Wait.until(() => expect(box()?.value).toBe(""));
      expect([whileOpening, context.count(MethodName.ChatListPart) > 1]).toEqual([null, true]);
      release();
    });

  it("shows a teammate's new chat's first message, sent before the window listed the chat, once the window has read its chats, and then the reply", async () => {
    const first = new Message("org-alice-u", "org-alice", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "First words")],
      null, SampleData.timestamp, null, SampleData.timestamp);
    let release = (): void => undefined;
    const held = new Promise<void>(resolve => {
      release = resolve;
    });
    pages = new Map([["org-alice", []]]);
    openAnswer = id => {
      kept = [chatOf(id)];
      listing = held;
      context.emit(EventName.StateInvalidated, null);
      return chatOf(id).toJson();
    };
    await create(OrganizationTarget.teammate("alice"));
    await Wait.until(() => expect(box()).not.toBeNull());
    await type("First words");
    await sendNow();
    await Wait.until(() => expect(sent().map(t => [t.chatId, t.text])).toEqual([["org-alice", "First words"]]));
    pages = new Map([["org-alice", [first]]]);
    context.emit(EventName.MessageCreated, first.toJson());
    await fixture.whenStable();
    const whileListing = texts("nol-teamrun-history-message");

    release();

    await Wait.until(() => expect(texts("nol-teamrun-history-message").some(t => t.includes("First words"))).toBe(true));
    context.emit(EventName.MessageCreated, reply("org-alice", MessageStatus.Completed).toJson());
    await Wait.until(() => expect(texts("nol-teamrun-history-message").some(t => t.includes("Working"))).toBe(true));

    expect([whileListing, ChatStoreService.of(context).selectedConversationId()]).toEqual([[], "org-alice"]);
  });

  it.each(["my-organization", "studio"])("talks to a teammate in %s only in that organization's own chat, never one kept for another organization or left by a deleted one", async id => {
    const own = (organizationId: string, teammateId: string, chat: OrganizationChat | null = new OrganizationChat(organizationId, teammateId)): Chat =>
      new Chat(`${organizationId}-${teammateId}`, null, `Organization · ${teammateId}`, SampleData.timestamp, SampleData.timestamp, false, null, null, false, null,
        false, [], false, false, null, chat);
    const others = [...["my-organization", "studio"].filter(t => t !== id).map(t => own(t, "alice")), own("gone", "alice", null)];
    const openings = (): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.OrganizationChatOpen))
      .map(t => OrganizationChat.fromJson(t.parameters).organizationId);
    scope = id;
    organization = new Organization(id, id, null, 0, SampleData.timestamp, SampleData.timestamp, [SampleData.departmentType], [design], placed("alice", "bob"));
    kept = others;
    openAnswer = teammateId => own(id, teammateId).toJson();
    await create(OrganizationTarget.teammate("alice"));
    await Wait.until(() => expect(box()).not.toBeNull());

    await type("Status?");
    await sendNow();
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect([openings(), sent().map(t => t.chatId)]).toEqual([[id], [`${id}-alice`]]);
  });

  it("says why the teammate's chat couldn't open, with no composer", async () => {
    openAnswer = () => Promise.reject(new Error("There is no teammate alice."));
    await create(OrganizationTarget.teammate("alice"));

    await Wait.until(() => expect(element().querySelector("[role=alert]")?.textContent?.trim()).toBe("There is no teammate alice."));
    expect([element().querySelector("nol-teamrun-composer"), element().querySelector("nol-teamrun-history"), opened]).toEqual([null, null, ["alice"]]);
  });

  it("forgets why a chat couldn't open once another is chosen under To", async () => {
    openAnswer = () => Promise.reject(new Error("There is no teammate alice."));
    await create(OrganizationTarget.teammate("alice"));
    await Wait.until(() => expect(texts("[role=alert]")).toEqual(["There is no teammate alice."]));

    fixture.componentRef.setInput("target", OrganizationTarget.department("d1"));
    await Wait.until(() => expect(texts(".nol-teamrun-organization-chat-title")).toEqual(["Chat with Design"]));

    expect(texts("[role=alert]")).toEqual([]);
  });

  it("forgets a teammate's chat failing to open once another target is chosen while it opens", async () => {
    let refuse: (error: Error) => void = () => undefined;
    openAnswer = () => new Promise<JsonValue>((_, reject) => {
      refuse = reject;
    });
    const requested = vi.spyOn(OrganizationStoreService.prototype, "requestOrganizationChat");
    await create(OrganizationTarget.teammate("alice"));
    await Wait.until(() => expect(opened).toEqual(["alice"]));
    fixture.componentRef.setInput("target", OrganizationTarget.department("d1"));
    await Wait.until(() => expect(texts(".nol-teamrun-organization-chat-title")).toEqual(["Chat with Design"]));

    const request = requested.mock.results[0];
    if (request?.type !== "return")
      throw new Error("The panel didn't request Alice's chat.");
    refuse(new Error("There is no teammate alice."));
    await request.value.then(() => undefined, () => undefined);
    await fixture.whenStable();

    expect([requested.mock.calls, texts("[role=alert]")]).toEqual([[["alice", "my-organization"]], []]);
  });

  describe("a message to a group that is still being sent when the person looks elsewhere", () => {
    const stored = (): unknown => JSON.parse(Required.of(globalThis.localStorage.getItem(Resources.keptComposerDraftsStorageKey)));
    const draftKey = Resources.formatOrganizationDraftKey("my-organization", OrganizationTarget.department("d1"));
    const missedBob = Resources.formatOrganizationMissed(["Bob"], true);
    let saving: DeferredResponse;
    const look = async (target: OrganizationTarget): Promise<void> => {
      fixture.componentRef.setInput("target", target);
      const isGroup = target.kind !== OrganizationTargetKind.Teammate;
      await Wait.until(() => expect(!Object.isNull(element().querySelector(".nol-teamrun-composer-fan-out"))).toBe(isGroup));
      await fixture.whenStable();
    };
    const sendAndLeave = async (): Promise<void> => {
      kept = [chatOf("alice"), chatOf("bob")];
      await create(OrganizationTarget.department("d1"));
      saving = new DeferredResponse();
      context.answer(MethodName.MessageSend, t => MessageSendParams.fromJson(t).chatId === "org-bob" ? saving.promise
        : new MessageSendResult(SampleData.userMessage, []).toJson());
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(sent()).toHaveLength(2));
      await look(OrganizationTarget.teammate("alice"));
    };

    const reopen = async (): Promise<void> => {
      fixture.destroy();
      fixture = TestBed.createComponent(OrganizationChatComponent);
      fixture.componentRef.setInput("target", OrganizationTarget.department("d1"));
      fixture.autoDetectChanges();
      await Wait.until(() => expect(box()).not.toBeNull());
      await fixture.whenStable();
    };
    const arrive = (): void => {
      saving = new DeferredResponse();
      saving.resolve(new MessageSendResult(SampleData.userMessage, []).toJson());
    };

    it("leaves an empty box once it is sent, whether the person comes back after or before", async () => {
      await sendAndLeave();
      saving.resolve(new MessageSendResult(SampleData.userMessage, []).toJson());
      await Wait.until(() => expect(stored()).toEqual({}));
      await look(OrganizationTarget.department("d1"));
      const after = box()?.value;

      saving = new DeferredResponse();
      await type("And now?");
      await sendNow();
      await Wait.until(() => expect(sent()).toHaveLength(4));
      await look(OrganizationTarget.teammate("alice"));
      await look(OrganizationTarget.department("d1"));
      const before = [box()?.value, stored()];
      await type("Next");
      saving.resolve(new MessageSendResult(SampleData.userMessage, []).toJson());
      await Wait.until(() => expect(stored()).toEqual({ [draftKey]: "Next" }));
      await fixture.whenStable();

      expect([after, before, box()?.value, texts("[role=alert]")]).toEqual(["", ["", { [draftKey]: "And now?" }], "Next", []]);
    });

    it("keeps the message and names who didn't get it, also in a new panel, which sends it to that one alone", async () => {
      await sendAndLeave();
      saving.reject(new Error("Not sent."));
      await Wait.until(() => expect(KeptComposerDraftService.of(context).missedOf(draftKey)?.teammateIds).toEqual(["bob"]));
      const elsewhere = texts("[role=alert]");
      await look(OrganizationTarget.department("d1"));
      const back = [box()?.value, texts("[role=alert]")];
      await reopen();
      await Wait.until(() => expect([box()?.value, texts("[role=alert]")]).toEqual(["Status?", [missedBob]]));

      arrive();
      await sendNow();
      await Wait.until(() => expect(box()?.value).toBe(""));

      expect([elsewhere, back, sent().map(t => t.chatId), texts("[role=alert]")])
        .toEqual([[], ["Status?", [missedBob]], ["org-alice", "org-bob", "org-bob"], []]);
    });

    it("still names whom it missed once the message that waited behind it reached everyone, and sends it again to that one alone", async () => {
      await sendAndLeave();
      await look(OrganizationTarget.department("d1"));
      await type("Second");
      await sendNow();
      await fixture.whenStable();
      saving.reject(new Error("Not sent."));
      arrive();
      await Wait.until(() => expect([box()?.value, texts("[role=alert]")]).toEqual(["Status?", [missedBob]]));

      await sendNow();
      await Wait.until(() => expect(box()?.value).toBe(""));

      expect([sent().map(t => `${t.chatId} ${t.text}`), texts("[role=alert]")])
        .toEqual([["org-alice Status?", "org-bob Status?", "org-alice Second", "org-bob Second", "org-bob Status?"], []]);
    });

    it("says that sending goes to everyone while the box holds more than the message that missed someone", async () => {
      await sendAndLeave();
      await look(OrganizationTarget.department("d1"));
      await type("Next");
      saving.reject(new Error("Not sent."));
      await Wait.until(() => expect(box()?.value).toBe("Status?\n\nNext"));
      await fixture.whenStable();
      const more = texts("[role=alert]");
      await type("Status?");
      const same = texts("[role=alert]");
      await type("Status?\n\nNext");

      arrive();
      await sendNow();
      await Wait.until(() => expect(box()?.value).toBe(""));

      expect([more, same, sent().slice(2).map(t => t.chatId), texts("[role=alert]")])
        .toEqual([[Resources.formatOrganizationMissed(["Bob"], false)], [missedBob], ["org-alice", "org-bob"], []]);
    });

    it.each([false, true])("sends the next message to the group only after it, written in a new panel: %s", async isNew => {
      await sendAndLeave();
      await (isNew ? reopen() : look(OrganizationTarget.department("d1")));
      await type("Second");
      await sendNow();
      await fixture.whenStable();
      const during = sent().map(t => t.text);

      saving.resolve(new MessageSendResult(SampleData.userMessage, []).toJson());
      await Wait.until(() => expect(box()?.value).toBe(""));

      expect([during, sent().map(t => `${t.chatId} ${t.text}`)]).toEqual([["Status?", "Status?"],
        ["org-alice Status?", "org-bob Status?", "org-alice Second", "org-bob Second"]]);
    });

    it.each([false, true])("stops it and puts the next message, which waits, back into the box when Stop comes, in a new panel: %s", async isNew => {
      await sendAndLeave();
      context.answer(MethodName.ChatCancel, () => {
        saving.reject(new RuntimeRequestException(FailureCode.Internal, "The message was stopped before it was sent."));
        return [];
      });
      await (isNew ? reopen() : look(OrganizationTarget.department("d1")));
      await type("Second");
      await sendNow();
      await Wait.until(() => expect(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop")?.disabled).toBe(false));

      element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-stop")?.click();
      await Wait.until(() => expect(stored()).toEqual({ [draftKey]: "Second" }));
      await Wait.until(() => expect(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled).toBe(false));

      expect([sent().map(t => t.text), box()?.value]).toEqual([["Status?", "Status?"], "Second"]);
    });
  });

  it("says why a send to a group failed until a send reaches every recipient", async () => {
    openAnswer = () => Promise.reject(new Error("The runtime is busy."));
    await create(OrganizationTarget.department("d1"));
    await type("Status?");
    await sendNow();
    await Wait.until(() => expect(texts("[role=alert]")).toEqual(["The runtime is busy.", Resources.formatOrganizationMissed(["Alice", "Bob"], true)]));

    openAnswer = id => chatOf(id).toJson();
    await sendNow();
    await Wait.until(() => expect(sent()).toHaveLength(2));
    await fixture.whenStable();

    expect(texts("[role=alert]")).toEqual([]);
  });

  it("sends one message to each recipient's own Organization chat, answered by that recipient, lists them with their reply status, and opens one's chat", async () => {
    kept = [chatOf("alice")];
    await create(OrganizationTarget.department("d1"));
    const changes: OrganizationTarget[] = [];
    fixture.componentInstance.target.subscribe(t => changes.push(t));

    expect([element().querySelector("nol-teamrun-history"), element().querySelector(".nol-teamrun-composer-picker")?.checkVisibility(),
      texts(".nol-teamrun-organization-recipient-name"), texts(".nol-teamrun-organization-recipient-status")])
      .toEqual([null, false, ["Alice", "Bob"], ["No reply yet", "No reply yet"]]);

    await type("Status?");
    await Wait.until(() => expect(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled).toBe(false));
    element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.click();
    await Wait.until(() => expect(sent()).toHaveLength(2));

    expect([opened, sent().map(t => [t.chatId, t.responderTeammateId, t.text])])
      .toEqual([["bob"], [["org-alice", "alice", "Status?"], ["org-bob", "bob", "Status?"]]]);
    await Wait.until(() => expect(element().querySelector<HTMLTextAreaElement>("nol-teamrun-composer textarea")?.value).toBe(""));

    element().querySelectorAll<HTMLButtonElement>(".nol-teamrun-organization-recipient")[1]?.click();
    await fixture.whenStable();
    expect(changes.map(t => [t.kind, t.id])).toEqual([[OrganizationTarget.teammate("bob").kind, "bob"]]);
  });

  it.each([
    { title: "a department", target: OrganizationTarget.department("d1"), expected: [["org-alice", "alice"], ["org-bob", "bob"]] },
    { title: "one teammate", target: OrganizationTarget.teammate("alice"), expected: [["org-alice", "alice"]] }
  ])("sends a message to $title with an at-name as written, with no mentions, answered by each recipient", async ({ target, expected }) => {
    kept = [chatOf("alice"), chatOf("bob")];
    await create(target);

    await type("When you're done, hand your change to @Bob.");
    await Wait.until(() => expect(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled).toBe(false));
    element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.click();
    await Wait.until(() => expect(sent()).toHaveLength(expected.length));

    expect(sent().map(t => [t.chatId, t.responderTeammateId, t.text, t.mentionedTeammateIds]))
      .toEqual(expected.map(([chat, teammate]) => [chat, teammate, "When you're done, hand your change to @Bob.", []]));
  });

  it("still sends to the other recipients when one's send fails, keeps the text and its draft, and retries only the recipient it didn't reach", async () => {
    organization = SampleData.organizationOf([design], placed("alice", "bob", "reviewer"));
    kept = [chatOf("alice"), chatOf("bob"), chatOf("reviewer")];
    refused = ["org-bob"];
    await create(OrganizationTarget.department("d1"));
    await type("Status?");
    await sendNow();
    await Wait.until(() => expect(sent()).toHaveLength(3));
    await fixture.whenStable();
    const failed = [sent().map(t => t.chatId), box()?.value, Object.values(JSON.parse(Required.of(globalThis.localStorage.getItem(Resources.keptComposerDraftsStorageKey))))];

    refused = [];
    await sendNow();
    await Wait.until(() => expect(sent()).toHaveLength(4));
    await Wait.until(() => expect(box()?.value).toBe(""));

    expect([failed, sent().slice(3).map(t => t.chatId)]).toEqual([[["org-alice", "org-bob", "org-reviewer"], "Status?", ["Status?"]], ["org-bob"]]);
  });

  it("sends again only to the recipient it didn't reach and to one who joined meanwhile", async () => {
    kept = [chatOf("alice"), chatOf("bob"), chatOf("reviewer")];
    refused = ["org-bob"];
    await create(OrganizationTarget.department("d1"));
    await type("Status?");
    await sendNow();
    await Wait.until(() => expect(sent().map(t => t.chatId)).toEqual(["org-alice", "org-bob"]));
    await fixture.whenStable();

    refused = [];
    context.emit(EventName.OrganizationChanged, SampleData.organizationOf([design], placed("alice", "bob", "reviewer")).toJson());
    await Wait.until(() => expect(texts(".nol-teamrun-composer-reach")).toEqual(["Goes to 3 teammates"]));
    await sendNow();
    await Wait.until(() => expect(box()?.value).toBe(""));

    expect(sent().slice(2).map(t => t.chatId)).toEqual(["org-bob", "org-reviewer"]);
  });

  const pick = (name: string): void => {
    const picker = element().querySelector<HTMLInputElement>('nol-teamrun-composer input[type="file"]');
    if (Object.isNull(picker))
      throw new Error("The panel's composer has no file picker.");
    Object.defineProperty(picker, "files", { value: [new File(["plan"], name, { type: "text/plain" })], configurable: true });
    picker.dispatchEvent(new Event("change"));
  };

  it("keeps a fan-out's unsent text and files while the person looks at one teammate's chat, and sends both", async () => {
    kept = [chatOf("alice"), chatOf("bob")];
    await create(OrganizationTarget.everyone);
    pick("plan.txt");
    await type("Status?");
    await Wait.until(() => expect(texts(".nol-teamrun-composer-attachment-name")).toEqual(["plan.txt"]));

    fixture.componentRef.setInput("target", OrganizationTarget.teammate("alice"));
    await Wait.until(() => expect([element().querySelector(".nol-teamrun-composer-fan-out"), box()?.value]).toEqual([null, ""]));
    fixture.componentRef.setInput("target", OrganizationTarget.everyone);

    await Wait.until(() => expect([box()?.value, texts(".nol-teamrun-composer-attachment-name")]).toEqual(["Status?", ["plan.txt"]]));
    await sendNow();
    await Wait.until(() => expect(box()?.value).toBe(""));
    expect(new Set(sent().map(t => `${t.text} ${t.attachments.map(u => u.name).join()}`))).toEqual(new Set(["Status? plan.txt"]));
  });

  it("keeps what the person writes to a department when a teammate joins it meanwhile, and sends it to that one too", async () => {
    kept = [chatOf("alice"), chatOf("bob"), chatOf("reviewer")];
    await create(OrganizationTarget.department("d1"));
    pick("plan.txt");
    await type("Status?");

    context.emit(EventName.OrganizationChanged, SampleData.organizationOf([design], placed("alice", "bob", "reviewer")).toJson());

    await Wait.until(() => expect(texts(".nol-teamrun-composer-reach")).toEqual(["Goes to 3 teammates"]));
    expect([box()?.value, texts(".nol-teamrun-composer-attachment-name")]).toEqual(["Status?", ["plan.txt"]]);
    await sendNow();
    await Wait.until(() => expect(sent().map(t => t.chatId)).toEqual(["org-alice", "org-bob", "org-reviewer"]));
  });

  it.each([
    { title: "the shown department", target: OrganizationTarget.department("d1"), texts: ["Before the update"] },
    { title: "everyone, seen after a teammate's chat", target: OrganizationTarget.teammate("alice"), texts: ["Before the update"] }
  ])("shows what an earlier version kept for the same recipients to $title, and keeps it under the group alone", async ({ target, texts: expected }) => {
    kept = [chatOf("alice"), chatOf("bob")];
    globalThis.localStorage.setItem(Resources.keptComposerDraftsStorageKey, JSON.stringify({ "organization:my-organization:alice,bob": "Before the update" }));
    await create(target);
    if (target.kind === OrganizationTargetKind.Teammate)
      fixture.componentRef.setInput("target", OrganizationTarget.everyone);

    await Wait.until(() => expect(box()?.value).toBe(expected[0]));
    const shown = target.kind === OrganizationTargetKind.Teammate ? OrganizationTarget.everyone : target;
    expect(JSON.parse(Required.of(globalThis.localStorage.getItem(Resources.keptComposerDraftsStorageKey))))
      .toEqual({ [Resources.formatOrganizationDraftKey("my-organization", shown)]: "Before the update" });
  });

  describe("a message an earlier version kept for a group that has other teammates by now", () => {
    const old = "organization:my-organization:a-gone,alice,bob";
    const long = `First line\n${"word ".repeat(400)}end`;
    const stored = (): unknown => JSON.parse(Required.of(globalThis.localStorage.getItem(Resources.keptComposerDraftsStorageKey)));
    const put = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>(".nol-teamrun-organization-left-draft button");
    const key = Resources.formatOrganizationDraftKey("my-organization", OrganizationTarget.department("d1"));

    beforeEach(async () => {
      kept = [chatOf("alice"), chatOf("bob")];
      globalThis.localStorage.setItem(Resources.keptComposerDraftsStorageKey, JSON.stringify({ [old]: long }));
      await create(OrganizationTarget.department("d1"));
      await Wait.until(() => expect(put()).not.toBeNull());
    });

    it("shows above the empty box with the teammates it was written to, within the panel, and goes into the box when asked to", async () => {
      const line = Required.of(element().querySelector<HTMLElement>(".nol-teamrun-organization-left-draft"));
      const text = Required.of(line.querySelector<HTMLElement>(".nol-teamrun-organization-left-text"));
      const composer = Required.of(element().querySelector<HTMLElement>("nol-teamrun-composer"));
      const edges = [Required.of(line.querySelector(".nol-teamrun-organization-left-to")), text, Required.of(put())].map(t => t.getBoundingClientRect().left);
      const before = [texts(".nol-teamrun-organization-left-to"), box()?.value, sent(), stored(), new Set(edges).size,
        text.scrollWidth <= text.clientWidth, line.getBoundingClientRect().bottom <= composer.getBoundingClientRect().top];

      put()?.click();
      await Wait.until(() => expect(box()?.value).toBe(long));
      await Wait.until(() => expect(put()).toBeNull());

      expect([before, put(), sent(), stored()]).toEqual([
        [["You wrote this to Alice, Bob and a removed teammate, and it isn't sent:"], "", [], { [old]: long }, 1, true, true], null, [], { [key]: long }]);
    });

    it.each([ThemeMode.Light, ThemeMode.Dark])("starts where the names above it and the box below it do, in the %s theme", async mode => {
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      onTestFinished(() => AppearanceFixture.reset());
      element().style.width = "22rem";
      const start = (selector: string): number => Required.of(element().querySelector(selector)).getBoundingClientRect().left;

      await Wait.until(() => {
        for (const selector of [".nol-teamrun-organization-left-to", ".nol-teamrun-organization-left-text", ".nol-teamrun-organization-left-draft button",
          ".nol-teamrun-composer-card"])
          AppearanceFixture.expectPixels(start(selector), start(".nol-teamrun-organization-recipient-name"));
      });
    });

    it("stays and says why when it can't be put in the box", async () => {
      const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("The storage is full.");
      });

      put()?.click();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-chat-error")).toEqual([Resources.organizationLeftDraftNotPut]));
      write.mockRestore();

      expect([box()?.value, texts(".nol-teamrun-organization-left-draft button"), stored()])
        .toEqual(["", [Resources.organizationLeftDraftPut], { [old]: long }]);
    });
  });

  describe("a message whose file is still being prepared when the person looks elsewhere", () => {
    const department = OrganizationTarget.department("d1");
    let preparing: DeferredResponse;
    const prepared = (): JsonValue => new MessageAttachment("plan.txt", "text/plain", 4, "D:/data/attachments/drafts/plan.txt").toJson();
    const look = async (target: OrganizationTarget, reach: readonly string[]): Promise<void> => {
      fixture.componentRef.setInput("target", target);
      await Wait.until(() => expect(texts(".nol-teamrun-composer-reach")).toEqual(reach));
      await fixture.whenStable();
    };
    const sendFile = async (target: OrganizationTarget, ...names: readonly string[]): Promise<void> => {
      const files = names.length === 0 ? ["plan.txt"] : names;
      kept = [chatOf("alice"), chatOf("bob"), chatOf("reviewer")];
      organization = SampleData.organizationOf([design, new Department("d2", "Review", "department", OrganizationParent.person, "reviewer", 1, "c", "u")],
        [...placed("alice", "bob"), new TeammatePlacement("reviewer", OrganizationParent.department("d2"), 0)]);
      await create(target);
      preparing = new DeferredResponse();
      context.answer(MethodName.AttachmentPrepare, () => preparing.promise);
      files.forEach(t => pick(t));
      await type("Read this");
      await Wait.until(() => expect(texts(".nol-teamrun-composer-attachment-name")).toEqual(files));
      await sendNow();
      await Wait.until(() => expect(context.count(MethodName.AttachmentPrepare)).toBeGreaterThan(0));
    };
    const failures = (): string[] => texts("nol-teamrun-composer nol-field-message");
    const failureKey = (target: OrganizationTarget): string => target.kind === OrganizationTargetKind.Teammate ? `org-${target.id}`
      : Resources.formatOrganizationDraftKey("my-organization", target);
    const arrived = (): string[] => sent().map(t => `${t.chatId} ${t.text} ${t.attachments.map(u => u.name).join()}`.trim());

    it("goes to the department chosen at Send, and leaves what is written to everyone meanwhile", async () => {
      await sendFile(department);
      await look(OrganizationTarget.everyone, ["Goes to 3 teammates"]);
      await type("Not yet");

      preparing.resolve(prepared());
      await Wait.until(() => expect(arrived()).toHaveLength(2));
      await fixture.whenStable();
      const elsewhere = box()?.value;
      await look(department, ["Goes to 2 teammates"]);

      expect([arrived(), elsewhere, box()?.value, texts(".nol-teamrun-composer-attachment-name")])
        .toEqual([["org-alice Read this plan.txt", "org-bob Read this plan.txt"], "Not yet", "", []]);
    });

    it("goes to those in the department at Send when a teammate joins it meanwhile", async () => {
      await sendFile(department);
      context.emit(EventName.OrganizationChanged, SampleData.organizationOf([design], placed("alice", "bob", "reviewer")).toJson());
      await Wait.until(() => expect(texts(".nol-teamrun-composer-reach")).toEqual(["Goes to 3 teammates"]));

      preparing.resolve(prepared());
      await Wait.until(() => expect(box()?.value).toBe(""));
      await fixture.whenStable();

      expect(arrived()).toEqual(["org-alice Read this plan.txt", "org-bob Read this plan.txt"]);
    });

    it("comes back to its own department's box when its file can't be prepared, and lets the message behind it go", async () => {
      await sendFile(department);
      await look(OrganizationTarget.everyone, ["Goes to 3 teammates"]);
      await type("Hello all");
      await sendNow();
      await fixture.whenStable();
      const before = arrived();

      preparing.reject(new Error("Not prepared."));
      await Wait.until(() => expect(arrived()).toHaveLength(3));
      await Wait.until(() => expect(box()?.value).toBe(""));
      await look(department, ["Goes to 2 teammates"]);

      expect([before, arrived(), box()?.value, texts(".nol-teamrun-composer-attachment-name")])
        .toEqual([[], ["org-alice Hello all", "org-bob Hello all", "org-reviewer Hello all"], "Read this", ["plan.txt"]]);
    });

    it.each([
      { name: "a department", own: department, ownReach: ["Goes to 2 teammates"], other: OrganizationTarget.everyone, otherReach: ["Goes to 3 teammates"] },
      { name: "one teammate", own: OrganizationTarget.teammate("alice"), ownReach: [], other: OrganizationTarget.teammate("bob"), otherReach: [] }
    ])("says that its file can't be read only in the box of $name it was sent from, until it is sent again", async ({ own, ownReach, other, otherReach }) => {
      await sendFile(own);
      await look(other, otherReach);

      preparing.reject(new Error("Not prepared."));
      await Wait.until(() => expect(SendFailureService.of(ChatStoreService.of(context)).failureOf(failureKey(own))).not.toBeNull());
      await fixture.whenStable();
      const elsewhere = [failures(), box()?.value];
      await look(own, ownReach);
      await Wait.until(() => expect(box()?.value).toBe("Read this"));
      const back = failures();
      context.answer(MethodName.AttachmentPrepare, prepared);
      await sendNow();
      await Wait.until(() => expect(box()?.value).toBe(""));

      expect([elsewhere, back, failures()]).toEqual([[[], ""], [Resources.attachmentReadFailed], []]);
    });

    it("comes back to its box at once on Stop, and reaches no one once its file is ready", async () => {
      await sendFile(department);
      await Wait.until(() => expect(stopButton()?.disabled).toBe(false));

      stopButton()?.click();
      await Wait.until(() => expect(box()?.readOnly).toBe(false));
      await Wait.until(() => expect(stopButton()).toBeNull());
      const back = [box()?.value, texts(".nol-teamrun-composer-attachment-name"), failures()];
      preparing.resolve(prepared());
      await Wait.until(() => expect(context.count(MethodName.AttachmentDiscard)).toBe(1));
      await fixture.whenStable();

      expect([back, arrived(), opened]).toEqual([["Read this", ["plan.txt"], []], [], []]);
    });

    it("starts preparing none of its other files once Stop came during the first", async () => {
      await sendFile(department, "plan.txt", "notes.txt");
      await Wait.until(() => expect(stopButton()?.disabled).toBe(false));

      stopButton()?.click();
      await Wait.until(() => expect(stopButton()).toBeNull());
      const back = texts(".nol-teamrun-composer-attachment-name");
      preparing.resolve(prepared());
      await Wait.until(() => expect(context.count(MethodName.AttachmentDiscard)).toBe(1));
      await fixture.whenStable();

      expect([box()?.value, back, context.count(MethodName.AttachmentPrepare), arrived()]).toEqual(["Read this", ["plan.txt", "notes.txt"], 1, []]);
    });

    it("comes back above a second message to the same department when one Stop ends both, whichever file is ready first", async () => {
      await sendFile(department);
      await look(OrganizationTarget.everyone, ["Goes to 3 teammates"]);
      await look(department, ["Goes to 2 teammates"]);
      const second = new DeferredResponse();
      context.answer(MethodName.AttachmentPrepare, () => second.promise);
      pick("notes.txt");
      await type("Then this");
      await sendNow();
      await Wait.until(() => expect(context.count(MethodName.AttachmentPrepare)).toBe(2));
      const both = (): unknown[] => [box()?.value, texts(".nol-teamrun-composer-attachment-name")];

      stopButton()?.click();
      await Wait.until(() => expect(stopButton()).toBeNull());
      await fixture.whenStable();
      const back = both();
      second.resolve(prepared());
      preparing.resolve(prepared());
      await Wait.until(() => expect(context.count(MethodName.AttachmentDiscard)).toBe(2));
      await fixture.whenStable();

      const expected = ["Read this\n\nThen this", ["plan.txt", "notes.txt"]];
      expect([back, both(), arrived()]).toEqual([expected, expected, []]);
    });

    it("stops its replies on Stop while a later recipient still waits for an earlier message, which then goes alone", async () => {
      await sendFile(OrganizationTarget.teammate("bob"));
      answerReplies();
      await look(department, ["Goes to 2 teammates"]);
      await type("Then this");
      await sendNow();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")[0]).toBe("Replying"));

      await Wait.until(() => expect(stopButton()?.disabled).toBe(false));
      stopButton()?.click();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Stopped", "Stopped"]));
      await Wait.until(() => expect(stopButton()).toBeNull());
      const held = [arrived(), cancelled(), box()?.value];
      preparing.resolve(prepared());
      await Wait.until(() => expect(arrived()).toHaveLength(2));
      await fixture.whenStable();

      expect([held, arrived()]).toEqual([[["org-alice Then this"], ["org-alice"], ""], ["org-alice Then this", "org-bob Read this plan.txt"]]);
    });

    it("withdraws at once on Stop the copy queued for a teammate already replying, while a later recipient still waits", async () => {
      running = [reply("org-alice", MessageStatus.Running)];
      await sendFile(OrganizationTarget.teammate("bob"));
      answerReplies();
      context.answer(MethodName.WaitingMessageAdd, t => {
        const params = WaitingMessageAddParams.fromJson(t);
        const waiting = new WaitingMessage("w1", params.delivery, params.message, SampleData.timestamp);
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload(params.message.chatId, [waiting]).toJson());
        return waiting.toJson();
      }).answer(MethodName.WaitingMessageRemove, () => {
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("org-alice", []).toJson());
        return null;
      });
      await look(department, ["Goes to 2 teammates"]);
      await type("Then this");
      await sendNow();
      await Wait.until(() => expect(ChatStoreService.of(context).waitingOf("org-alice")).toHaveLength(1));

      await Wait.until(() => expect(stopButton()?.disabled).toBe(false));
      stopButton()?.click();
      await Wait.until(() => expect(stopButton()).toBeNull());

      expect([ChatStoreService.of(context).waitingOf("org-alice"), cancelled(), arrived()]).toEqual([[], [], []]);
      preparing.resolve(prepared());
      await Wait.until(() => expect(arrived()).toEqual(["org-bob Read this plan.txt"]));
    });

    it("comes back to its box on Stop while its first recipient still waits for an earlier message, and can be sent again behind it", async () => {
      await sendFile(OrganizationTarget.teammate("alice"));
      await look(department, ["Goes to 2 teammates"]);
      await type("Then this");
      await sendNow();

      await Wait.until(() => expect(stopButton()?.disabled).toBe(false));
      stopButton()?.click();
      await Wait.until(() => expect(box()?.value).toBe("Then this"));
      await Wait.until(() => expect(stopButton()).toBeNull());
      const held = arrived();
      await sendNow();
      await fixture.whenStable();
      const again = arrived();
      preparing.resolve(prepared());
      await Wait.until(() => expect(arrived()).toHaveLength(3));

      expect([held, again, arrived()]).toEqual([[], [], ["org-alice Read this plan.txt", "org-alice Then this", "org-bob Then this"]]);
    });

    it("arrives before a message of text alone sent to the same department after it", async () => {
      await sendFile(department);
      await look(OrganizationTarget.everyone, ["Goes to 3 teammates"]);
      await look(department, ["Goes to 2 teammates"]);
      await type("Then this");
      await sendNow();
      await fixture.whenStable();
      const before = arrived();

      preparing.resolve(prepared());
      await Wait.until(() => expect(arrived()).toHaveLength(4));

      expect([before, arrived()]).toEqual([[], ["org-alice Read this plan.txt", "org-bob Read this plan.txt", "org-alice Then this", "org-bob Then this"]]);
    });

    it("arrives before a message of text alone sent to one of its teammates after it", async () => {
      await sendFile(department);
      await look(OrganizationTarget.teammate("bob"), []);
      await type("Then this");
      await sendNow();
      await fixture.whenStable();
      const before = arrived();

      preparing.resolve(prepared());
      await Wait.until(() => expect(arrived()).toHaveLength(3));

      expect([before, arrived()]).toEqual([[], ["org-alice Read this plan.txt", "org-bob Read this plan.txt", "org-bob Then this"]]);
    });

    it("waits in a department for the message with a file sent to one of its teammates before it", async () => {
      await sendFile(OrganizationTarget.teammate("bob"));
      await look(department, ["Goes to 2 teammates"]);
      await type("Then this");
      await sendNow();
      await Wait.until(() => expect(arrived()).toEqual(["org-alice Then this"]));

      preparing.resolve(prepared());
      await Wait.until(() => expect(arrived()).toHaveLength(3));

      expect(arrived()).toEqual(["org-alice Then this", "org-bob Read this plan.txt", "org-bob Then this"]);
    });

    it("arrives before a message of text alone sent to the same teammate after it", async () => {
      await sendFile(OrganizationTarget.teammate("alice"));
      await look(OrganizationTarget.everyone, ["Goes to 3 teammates"]);
      await look(OrganizationTarget.teammate("alice"), []);
      await type("Then this");
      await sendNow();
      await fixture.whenStable();
      const before = arrived();

      preparing.resolve(prepared());
      await Wait.until(() => expect(arrived()).toHaveLength(2));

      expect([before, arrived()]).toEqual([[], ["org-alice Read this plan.txt", "org-alice Then this"]]);
    });
  });

  it("says which files of a fan-out's unsent message are gone after a reload", async () => {
    globalThis.localStorage.setItem(Resources.keptComposerDraftsStorageKey,
      JSON.stringify({ [Resources.formatOrganizationDraftKey("my-organization", OrganizationTarget.everyone)]: { text: "Status?", files: ["plan.txt"] } }));
    await create(OrganizationTarget.everyone);

    await Wait.until(() => expect(texts("nol-teamrun-composer nol-field-message")).toEqual([Resources.formatDraftFilesMissing(["plan.txt"])]));
    expect(box()?.value).toBe("Status?");
  });

  it("retries a file picked in the panel only to the recipient it didn't reach, though the file is prepared again under a new path", async () => {
    organization = SampleData.organizationOf([design], placed("alice", "bob", "reviewer"));
    kept = [chatOf("alice"), chatOf("bob"), chatOf("reviewer")];
    refused = ["org-bob"];
    await create(OrganizationTarget.department("d1"));
    pick("plan.txt");
    await type("Status?");

    await sendNow();
    await Wait.until(() => expect(sent()).toHaveLength(3));
    await fixture.whenStable();
    refused = [];
    await sendNow();
    await Wait.until(() => expect(box()?.value).toBe(""));

    const paths = sent().map(t => t.attachments.map(u => u.path));
    expect([context.count(MethodName.AttachmentPrepare), sent().map(t => [t.chatId, t.attachments.map(u => u.name)]), paths[3]?.[0] === paths[1]?.[0]])
      .toEqual([2, [["org-alice", ["plan.txt"]], ["org-bob", ["plan.txt"]], ["org-reviewer", ["plan.txt"]], ["org-bob", ["plan.txt"]]], false]);
  });

  it("sends again to every recipient when a retry carries other attachments", async () => {
    organization = SampleData.organizationOf([design], placed("alice", "bob", "reviewer"));
    kept = [chatOf("alice"), chatOf("bob"), chatOf("reviewer")];
    refused = ["org-bob"];
    await create(OrganizationTarget.department("d1"));
    const fanOut = fixture.debugElement.query(By.directive(ComposerComponent)).injector.get(ComposerComponent).fanOut();
    if (Object.isNull(fanOut))
      throw new Error("The panel's composer sends to no one.");
    const plan = new AttachmentInput("plan.txt", "text/plain", "cGxhbg==", null);
    const notes = new AttachmentInput("notes.txt", "text/plain", "bm90ZXM=", null);

    const first = await fanOut.start().deliver(new FanOutMessage("Status?", [plan], ["draft-plan"]));
    refused = [];
    const other = await fanOut.start().deliver(new FanOutMessage("Status?", [notes], ["draft-notes"]));

    expect([first, other, sent().map(t => [t.chatId, t.attachments.map(u => u.name)])]).toEqual([false, true, [
      ["org-alice", ["plan.txt"]], ["org-bob", ["plan.txt"]], ["org-reviewer", ["plan.txt"]],
      ["org-alice", ["notes.txt"]], ["org-bob", ["notes.txt"]], ["org-reviewer", ["notes.txt"]]]]);
  });

  it("queues the message in a recipient's chat that is replying, as that chat's own composer would, and sends the others", async () => {
    kept = [chatOf("alice"), chatOf("bob")];
    running = [reply("org-alice", MessageStatus.Running)];
    await create(OrganizationTarget.department("d1"));
    await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "No reply yet"]));
    await type("Status?");
    await sendNow();
    await Wait.until(() => expect(queued()).toHaveLength(1));
    await Wait.until(() => expect(sent()).toHaveLength(1));

    expect([queued().map(t => [t.message.chatId, t.message.responderTeammateId, t.message.text]), sent().map(t => t.chatId)])
      .toEqual([[["org-alice", "alice", "Status?"]], ["org-bob"]]);
  });

  it.each([MessageDelivery.Steer, MessageDelivery.StopAndSend])("queues a group's message behind a recipient's running reply while replying is set to %s", async setting => {
    kept = [chatOf("alice"), chatOf("bob")];
    running = [reply("org-alice", MessageStatus.Running)];
    await create(OrganizationTarget.department("d1"));
    context.changeSetting(Resources.whileReplyingSetting, setting);
    await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "No reply yet"]));
    await type("Status?");
    await sendNow();
    await Wait.until(() => expect(queued()).toHaveLength(1));

    expect(queued().map(t => [t.delivery, t.message.chatId])).toEqual([[MessageDelivery.Queue, "org-alice"]]);
  });

  it.each([MessageDelivery.Steer, MessageDelivery.StopAndSend])("queues a message to a replying teammate behind its reply, by Enter and by the send button, and marks Enter on Queue in the send menu, while replying is set to %s",
    async setting => {
      const main = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-deliver .nol-split-text-button-main");
      const arrow = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-deliver .nol-split-text-button-arrow");
      const offered = (): (string | null)[][] => [...document.querySelectorAll<HTMLElement>("button.nol-teamrun-deliver")]
        .map(t => [t.dataset["delivery"] ?? null, t.querySelector(".nol-menu-item-shortcut")?.textContent?.trim() ?? null]);
      vi.spyOn(navigator, "platform", "get").mockReturnValue("Win32");
      kept = [chatOf("alice")];
      running = [reply("org-alice", MessageStatus.Running)];
      await create(OrganizationTarget.teammate("alice"));
      context.changeSetting(Resources.whileReplyingSetting, setting);
      await Wait.until(() => expect(main()?.textContent?.trim()).toBe(Resources.deliveryLabels[MessageDelivery.Queue]));
      await type("By Enter");
      arrow()?.click();
      await Wait.until(() => expect(offered()).toHaveLength(3));
      const shortcuts = offered();
      arrow()?.click();
      await Wait.until(() => expect(offered()).toHaveLength(0));

      box()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await Wait.until(() => expect(queued()).toHaveLength(1));
      await Wait.until(() => expect(box()?.value).toBe(""));
      await type("By the button");
      await Wait.until(() => expect(main()?.disabled).toBe(false));
      main()?.click();
      await Wait.until(() => expect(queued()).toHaveLength(2));

      expect([shortcuts, queued().map(t => [t.delivery, t.message.chatId, t.message.text])]).toEqual([
        [[MessageDelivery.Steer, null], [MessageDelivery.Queue, "Enter"], [MessageDelivery.StopAndSend, "Ctrl+Enter"]],
        [[MessageDelivery.Queue, "org-alice", "By Enter"], [MessageDelivery.Queue, "org-alice", "By the button"]]
      ]);
    });

  it("keeps the text when a replying recipient's chat refuses to queue the message, and queues it only there on the retry", async () => {
    kept = [chatOf("alice"), chatOf("bob")];
    running = [reply("org-alice", MessageStatus.Running)];
    await create(OrganizationTarget.department("d1"));
    await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "No reply yet"]));
    context.fail(MethodName.WaitingMessageAdd, "The chat is gone.");
    await type("Status?");
    await sendNow();
    await Wait.until(() => expect(sent()).toHaveLength(1));
    await fixture.whenStable();
    const failed = [queued().length, box()?.value];
    context.answer(MethodName.WaitingMessageAdd, t => new WaitingMessage("w1", WaitingMessageAddParams.fromJson(t).delivery, WaitingMessageAddParams.fromJson(t).message,
      SampleData.timestamp).toJson());
    await sendNow();
    await Wait.until(() => expect(box()?.value).toBe(""));

    expect([failed, queued().map(t => t.message.chatId), sent().map(t => t.chatId)]).toEqual([[1, "Status?"], ["org-alice", "org-alice"], ["org-bob"]]);
  });

  it("shows each recipient's reply that ended in that recipient's own chat before the panel opened, read from the chat, whatever the teammate replied elsewhere", async () => {
    organization = SampleData.organizationOf([design], placed("alice", "bob", "reviewer"));
    kept = [chatOf("alice"), chatOf("bob"), chatOf("reviewer")];
    lastReplies = [new TeammateLastReply("bob", "c1", "r2", "Elsewhere.", SampleData.timestamp)];
    pages = new Map([["org-alice", [SampleData.userMessage, reply("org-alice", MessageStatus.Completed)]],
      ["org-bob", [reply("org-bob", MessageStatus.Failed), SampleData.userMessage]]]);
    unreadable = ["org-reviewer"];
    await create(OrganizationTarget.department("d1"));

    await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replied", "No reply yet", "No reply yet"]));
    expect(context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessagePage)).map(t => MessagePageParams.fromJson(t.parameters).chatId).sort())
      .toEqual(["org-alice", "org-bob", "org-reviewer"]);
  });

  it("offers the mention list in a message to one chat, and none in a message to several, after the same wait", async () => {
    const typeAndSettle = async (root: HTMLElement, text: string): Promise<void> => {
      const field = root.querySelector<HTMLTextAreaElement>("textarea");
      if (Object.isNull(field))
        throw new Error("No message box.");
      field.value = text;
      field.setSelectionRange(text.length, text.length);
      field.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      await fixture.whenStable();
    };
    const shown = (): number[] => [document.querySelectorAll(".nol-mention-name").length, document.querySelectorAll("nol-mention-list").length];
    kept = [chatOf("alice"), chatOf("bob")];
    await create(OrganizationTarget.department("d1"));
    const single = TestBed.createComponent(ComposerComponent);
    single.componentRef.setInput("conversationId", SampleData.conversation.id);
    single.autoDetectChanges();
    await single.whenStable();
    const root = PartReads.elementOf(single.nativeElement);
    await typeAndSettle(root, "@");
    const toOne = shown();
    single.destroy();
    await fixture.whenStable();

    await typeAndSettle(element(), "@");

    expect([toOne.every(t => t > 0), shown()]).toEqual([true, [0, 0]]);
  });

  it.each([
    { title: "a department, its member under its leader included", target: OrganizationTarget.department("d1"), expected: "Goes to 2 teammates" },
    { title: "the leaders and your direct reports", target: OrganizationTarget.leaders, expected: "Goes to 1 teammate" },
    { title: "everyone", target: OrganizationTarget.everyone, expected: "Goes to 2 teammates" }
  ])("says before sending how many teammates a message to $title goes to", async ({ target, expected }) => {
    organization = SampleData.organizationOf([design], [new TeammatePlacement("alice", OrganizationParent.department("d1"), 0),
      new TeammatePlacement("bob", OrganizationParent.teammate("alice"), 0)]);
    await create(target);

    await Wait.until(() => expect(texts(".nol-teamrun-composer-reach")).toEqual([expected]));
    expect(sent()).toEqual([]);
  });

  it.each([
    { title: "the leaders and your direct reports", target: OrganizationTarget.leaders, expected: "Goes to 3 teammates" },
    { title: "the unit with no leader", target: OrganizationTarget.department("d0"), expected: "Goes to 3 teammates" }
  ])("reaches the members of a unit with no leader under you and the leader of a unit inside it in a message to $title", async ({ target, expected }) => {
    organization = SampleData.organizationOf([new Department("d0", "Studio", "department", OrganizationParent.person, null, 0, "c", "u"),
      new Department("d1", "Design", "department", OrganizationParent.department("d0"), "alice", 0, "c", "u")],
    [new TeammatePlacement("bob", OrganizationParent.department("d0"), 0), new TeammatePlacement("reviewer", OrganizationParent.department("d0"), 1),
      new TeammatePlacement("alice", OrganizationParent.department("d1"), 0), new TeammatePlacement("offline", OrganizationParent.department("d1"), 1)]);
    await create(target);

    await Wait.until(() => expect(texts(".nol-teamrun-composer-reach")).toEqual([expected]));
    expect(sent()).toEqual([]);
  });

  it("gives the message box the count as its description, follows a change of structure, and shows none for one teammate's chat", async () => {
    await create(OrganizationTarget.department("d1"));
    const reach = (): HTMLElement | null => element().querySelector<HTMLElement>(".nol-teamrun-composer-reach");
    await Wait.until(() => expect(reach()?.textContent?.trim()).toBe("Goes to 2 teammates"));
    const described = [box()?.getAttribute("aria-describedby"), reach()?.id];
    const shown = (found: HTMLElement | null): HTMLElement => {
      if (Object.isNull(found))
        throw new Error("The count or the message box isn't shown.");
      return found;
    };
    const [line, field] = [shown(reach()), shown(box())];
    const textStart = (on: HTMLElement): number => on.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(on).borderInlineStartWidth)
      + Number.parseFloat(getComputedStyle(on).paddingInlineStart);
    expect([textStart(line) - textStart(field), line.getBoundingClientRect().bottom <= field.getBoundingClientRect().top]).toEqual([0, true]);

    context.emit(EventName.OrganizationChanged, SampleData.organizationOf([design], placed("alice")).toJson());
    await Wait.until(() => expect(reach()?.textContent?.trim()).toBe("Goes to 1 teammate"));
    fixture.componentRef.setInput("target", OrganizationTarget.teammate("alice"));
    await Wait.until(() => expect(element().querySelector(".nol-teamrun-composer-fan-out")).toBeNull());
    await Wait.until(() => expect(box()).not.toBeNull());

    expect([described[0] === described[1], described[0]?.startsWith(Resources.composerReachIdPrefix), reach(), box()?.hasAttribute("aria-describedby")])
      .toEqual([true, true, null, false]);
  });

  it.each([
    { reply: "a finished reply's footer row", status: MessageStatus.Completed, look: "the fixture theme", mode: ThemeMode.Light },
    { reply: "a finished reply's footer row", status: MessageStatus.Completed, look: "dark", mode: ThemeMode.Dark },
    { reply: "a running reply's row with Stop", status: MessageStatus.Running, look: "the fixture theme", mode: ThemeMode.Light },
    { reply: "a running reply's row with Stop", status: MessageStatus.Running, look: "dark", mode: ThemeMode.Dark }
  ])("keeps $reply whole in the thread, its last row space-3 of room under it, and a space step between the thread and its composer's top edge, in $look", async ({ status, mode }) => {
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    try {
      const steps = Array.from({ length: 24 }, (_, index) => `Step ${index + 1} is done.`).join("\n\n");
      const reply = new Message("r1", "org-alice", 1, MessageAuthor.Provider, "m1", status, [SampleData.detail(0, DetailKind.Text, steps)], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, status === MessageStatus.Completed ? SampleData.timestamp : null);
      pages = new Map([["org-alice", [SampleData.userMessage, reply]]]);
      running = status === MessageStatus.Running ? [reply] : [];
      kept = [chatOf("alice")];
      await create(OrganizationTarget.teammate("alice"));
      await Wait.until(() => expect(element().querySelector(".history")?.textContent).toContain("Step 24 is done."), MarkdownWait.coldImport);
      const fits = (): boolean[] => {
        const last = Required.of([...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")].at(-1));
        const history = Required.of(element().querySelector(".history")).getBoundingClientRect();
        const viewport = Required.of(element().querySelector(".nol-virtual-list-viewport")).getBoundingClientRect();
        const gap = Required.of(element().querySelector(".nol-teamrun-composer-card")).getBoundingClientRect().top - history.bottom;
        const room = Number.parseFloat(getComputedStyle(last).paddingBlockEnd);
        const under = viewport.bottom - MessageGlyphs.footerRowBottomOf(Required.of(last.querySelector(".nol-message-footer")));
        return [Math.abs(gap - AppearanceFixture.measureLook("space-4")) < 1, Math.abs(room - AppearanceFixture.measureLook("space-3")) < 1, under >= 0];
      };

      await Wait.until(() => expect(fits()).toEqual([true, true, true]));
    }
    finally {
      AppearanceFixture.reset();
    }
  });

  it("lists a group's recipients above its composer, which ends the panel with its card a space-3 in from the sides and bottom under the count in muted small text", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    try {
      await create(OrganizationTarget.department("d1"));
      element().style.width = "22rem";
      await Wait.until(() => expect(texts(".nol-teamrun-composer-reach")).toEqual(["Goes to 2 teammates"]));
      await fixture.whenStable();
      const rect = (selector: string): DOMRect => Required.of(element().querySelector(selector)).getBoundingClientRect();
      const space = (n: number): number => AppearanceFixture.measureLook(`space-${n}`);
      const list = rect(".nol-teamrun-organization-recipients");
      const composer = rect("nol-teamrun-composer");
      const card = rect(".nol-teamrun-composer-card");
      const reach = getComputedStyle(Required.of(element().querySelector(".nol-teamrun-composer-reach")));
      const probe = document.createElement("span");
      probe.style.cssText = "color: color-mix(in srgb, var(--nol-text-muted) 65%, transparent); font-size: var(--nol-text-small)";
      element().append(probe);
      const expected = [getComputedStyle(probe).color, getComputedStyle(probe).fontSize];
      probe.remove();

      expect(list.bottom).toBeLessThanOrEqual(composer.top + 0.5);
      AppearanceFixture.expectPixels(composer.bottom, element().getBoundingClientRect().bottom);
      AppearanceFixture.expectPixels(card.left, composer.left + space(3));
      AppearanceFixture.expectPixels(card.right, composer.right - space(3));
      AppearanceFixture.expectPixels(card.bottom, composer.bottom - space(3));
      expect([reach.color, reach.fontSize]).toEqual(expected);
      expect(reach.fontSize).not.toBe(getComputedStyle(Required.of(element().querySelector("nol-teamrun-composer textarea"))).fontSize);
      await IconColor.expectAsync(Required.of(element().querySelector(".nol-teamrun-organization-chat-icon")));
    }
    finally {
      AppearanceFixture.reset();
    }
  });

  it("shows no reply yet for recipients whose chats exist but who never replied", async () => {
    kept = [chatOf("alice"), chatOf("bob")];
    await create(OrganizationTarget.department("d1"));

    await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["No reply yet", "No reply yet"]));
  });

  it("refuses /reset to several teammates with a note, keeping the text, and resets and sends nothing", async () => {
    kept = [chatOf("alice"), chatOf("bob")];
    await create(OrganizationTarget.department("d1"));

    await type("/reset");
    await Wait.until(() => expect(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled).toBe(false));
    element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.click();

    await Wait.until(() => expect(texts(".nol-teamrun-composer-note")).toContain(Resources.resetFanOutRefused));
    expect([sent(), SessionResets.sentOf(context), element().querySelector<HTMLTextAreaElement>("nol-teamrun-composer textarea")?.value])
      .toEqual([[], [], "/reset"]);
  });

  it("keeps a fan-out's unsent text for the same target across a new panel, and clears it once sent", async () => {
    await create(OrganizationTarget.department("d1"));
    await type("Draft for both");
    fixture.destroy();
    fixture = TestBed.createComponent(OrganizationChatComponent);
    fixture.componentRef.setInput("target", OrganizationTarget.department("d1"));
    fixture.autoDetectChanges();

    await Wait.until(() => expect(element().querySelector<HTMLTextAreaElement>("nol-teamrun-composer textarea")?.value).toBe("Draft for both"));
    await Wait.until(() => expect(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled).toBe(false));
    element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.click();
    await Wait.until(() => expect(sent()).toHaveLength(2));
    await Wait.until(() => expect(globalThis.localStorage.getItem(Resources.keptComposerDraftsStorageKey)).toBe("{}"));
  });

  describe("Stop", () => {
    const stop = async (): Promise<void> => {
      await Wait.until(() => expect(stopButton()?.disabled).toBe(false));
      Required.of(stopButton()).click();
      await fixture.whenStable();
    };

    beforeEach(() => {
      kept = [chatOf("alice"), chatOf("bob")];
    });

    it("shows Stop beside Send once every recipient is replying, stops each reply, marks them Stopped, and goes away", async () => {
      await create(OrganizationTarget.department("d1"));
      answerReplies();
      const before = stopButton();
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
      const stopBox = Required.of(stopButton()).getBoundingClientRect();
      const sendBox = Required.of(element().querySelector<HTMLElement>(".nol-teamrun-composer-send")).getBoundingClientRect();

      await stop();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Stopped", "Stopped"]));
      await Wait.until(() => expect(stopButton()).toBeNull());

      expect([before, stopBox.right <= sendBox.left, stopBox.top + stopBox.height / 2 - (sendBox.top + sendBox.height / 2), cancelled().sort(), sent().map(t => t.chatId),
        box()?.value, element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled])
        .toEqual([null, true, 0, ["org-alice", "org-bob"], ["org-alice", "org-bob"], "", true]);
    });

    it("removes the message it queued for a recipient already replying, and lets that reply go on", async () => {
      running = [reply("org-alice", MessageStatus.Running)];
      await create(OrganizationTarget.department("d1"));
      answerReplies();
      context.answer(MethodName.WaitingMessageAdd, t => {
        const params = WaitingMessageAddParams.fromJson(t);
        const waiting = new WaitingMessage("w1", params.delivery, params.message, SampleData.timestamp);
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload(params.message.chatId, [waiting]).toJson());
        return waiting.toJson();
      }).answer(MethodName.WaitingMessageRemove, () => {
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("org-alice", []).toJson());
        return null;
      });
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(queued()).toHaveLength(1));
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));

      await stop();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Stopped"]));
      await Wait.until(() => expect(stopButton()).toBeNull());
      const removed = context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.WaitingMessageRemove))
        .map(t => WaitingMessageIdParams.fromJson(t.parameters).id);

      expect([removed, cancelled(), sent().map(t => t.chatId), ChatStoreService.of(context).waitingOf("org-alice")])
        .toEqual([["w1"], ["org-bob"], ["org-bob"], []]);
    });

    it("removes a message that Core queued behind a reply the window didn't know yet, so no new reply starts there after Stop", async () => {
      await create(OrganizationTarget.department("d1"));
      answerReplies();
      context.answer(MethodName.MessageSend, t => {
        const params = MessageSendParams.fromJson(t);
        const started = reply(params.chatId, MessageStatus.Running);
        if (params.chatId !== "org-alice")
          return new MessageSendResult(SampleData.userMessage, [started]).toJson();
        const waiting = new WaitingMessage("w1", MessageDelivery.Queue, params, SampleData.timestamp);
        context.emit(EventName.MessageCreated, started.toJson());
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload(params.chatId, [waiting]).toJson());
        return MessageSendOutcome.ofWaiting(waiting).toJson();
      }).answer(MethodName.WaitingMessageRemove, () => {
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("org-alice", []).toJson());
        return null;
      });
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
      const text = box()?.value;

      await stop();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Stopped"]));
      await Wait.until(() => expect(stopButton()).toBeNull());
      const removed = context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.WaitingMessageRemove))
        .map(t => WaitingMessageIdParams.fromJson(t.parameters).id);

      expect([text, removed, queued(), sent().map(t => t.chatId), cancelled()])
        .toEqual(["", ["w1"], [], ["org-alice", "org-bob"], ["org-bob"]]);
    });

    it("stops the replies while the removal of the message it queued still waits for the disk", async () => {
      running = [reply("org-alice", MessageStatus.Running)];
      await create(OrganizationTarget.department("d1"));
      answerReplies();
      const removal = new DeferredResponse();
      context.answer(MethodName.WaitingMessageAdd, t => {
        const params = WaitingMessageAddParams.fromJson(t);
        const waiting = new WaitingMessage("w1", params.delivery, params.message, SampleData.timestamp);
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload(params.message.chatId, [waiting]).toJson());
        return waiting.toJson();
      }).answer(MethodName.WaitingMessageRemove, () => removal.promise);
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(queued()).toHaveLength(1));
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));

      await stop();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Stopped"]));
      const whileWaiting = cancelled();
      removal.resolve(null);
      await Wait.until(() => expect(stopButton()).toBeNull());

      expect(whileWaiting).toEqual(["org-bob"]);
    });

    it("sends to no recipient not yet started when Stop comes between sends, stops the reply already started, and takes a new message at once", async () => {
      await create(OrganizationTarget.department("d1"));
      answerReplies();
      const first = new DeferredResponse();
      context.answer(MethodName.MessageSend, async t => {
        const chatId = MessageSendParams.fromJson(t).chatId;
        await first.promise;
        return new MessageSendResult(SampleData.userMessage, [reply(chatId, MessageStatus.Running)]).toJson();
      });
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(sent()).toHaveLength(1));
      await stop();
      const stopping = [stopButton()?.disabled, stopButton()?.getAttribute("aria-label")];
      first.resolve(null);
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Stopped", "Stopped"]));
      await Wait.until(() => expect(stopButton()).toBeNull());
      await Wait.until(() => expect(box()?.value).toBe(""));

      expect([stopping, sent().map(t => t.chatId), cancelled()]).toEqual([[true, Resources.stoppingLabel], ["org-alice"], ["org-alice", "org-alice"]]);
    });

    it("keeps the text when Stop takes back the first recipient's message, which waits for the disk, and sends to no one", async () => {
      await create(OrganizationTarget.department("d1"));
      const saving = new DeferredResponse();
      context.answer(MethodName.MessageSend, () => saving.promise).answer(MethodName.ChatCancel, () => {
        saving.reject(new RuntimeRequestException(FailureCode.Internal, "The message was stopped before it was sent."));
        return [];
      });
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(sent()).toHaveLength(1));

      await stop();
      await Wait.until(() => expect(stopButton()).toBeNull());
      await Wait.until(() => expect(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled).toBe(false));

      expect([sent().map(t => t.chatId), cancelled(), box()?.value, context.noticeText()]).toEqual([["org-alice"], ["org-alice"], "Status?", null]);
    });

    it("sends to no one else when Stop takes back the second recipient's message, and stops the reply the first one started", async () => {
      await create(OrganizationTarget.department("d1"));
      const saving = new DeferredResponse();
      context.answer(MethodName.MessageSend, t => {
        const chatId = MessageSendParams.fromJson(t).chatId;
        return chatId === "org-bob" ? saving.promise : new MessageSendResult(SampleData.userMessage, [reply(chatId, MessageStatus.Running)]).toJson();
      }).answer(MethodName.ChatCancel, () => {
        saving.reject(new RuntimeRequestException(FailureCode.Internal, "The message was stopped before it was sent."));
        return [];
      });
      answerCancel();
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(sent()).toHaveLength(2));

      await stop();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Stopped", "Stopped"]));
      await Wait.until(() => expect(stopButton()).toBeNull());

      expect([cancelled(), box()?.value, context.noticeText()]).toEqual([["org-bob", "org-alice"], "", null]);
    });

    it("stops the reply the first recipient started, and no later one, while the second one's message is still being taken back", async () => {
      await create(OrganizationTarget.department("d1"));
      const saving = new DeferredResponse();
      context.answer(MethodName.MessageSend, t => {
        const chatId = MessageSendParams.fromJson(t).chatId;
        return chatId === "org-bob" ? saving.promise : new MessageSendResult(SampleData.userMessage, [reply(chatId, MessageStatus.Running)]).toJson();
      }).answer(MethodName.ChatCancel, () => []);
      answerCancel();
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(sent()).toHaveLength(2));

      await stop();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")[0]).toBe("Stopped"));
      const held = [cancelled(), stopButton()?.disabled];
      context.emit(EventName.MessageCreated, reply("org-alice", MessageStatus.Running, "org-alice-r2").toJson());
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")[0]).toBe("Replying"));
      saving.reject(new RuntimeRequestException(FailureCode.Internal, "The message was stopped before it was sent."));
      await Wait.until(() => expect(stopButton()).toBeNull());

      expect([held, cancelled(), box()?.value, texts(".nol-teamrun-organization-recipient-status")[0]])
        .toEqual([[["org-bob", "org-alice"], true], ["org-bob", "org-alice"], "", "Replying"]);
    });

    it("leaves a reply that started in a chat of an earlier group alone, and shows no Stop for it", async () => {
      kept = [chatOf("alice"), chatOf("bob"), chatOf("reviewer")];
      organization = SampleData.organizationOf([design, new Department("d2", "Review", "department", OrganizationParent.person, "reviewer", 1, "c", "u")],
        [...placed("alice", "bob"), new TeammatePlacement("reviewer", OrganizationParent.department("d2"), 0)]);
      await create(OrganizationTarget.department("d1"));
      answerReplies();
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
      ["org-alice", "org-bob"].forEach(t => context.emit(EventName.MessageUpdated, reply(t, MessageStatus.Completed).toJson()));
      await Wait.until(() => expect(stopButton()).toBeNull());
      context.emit(EventName.MessageCreated, reply("org-alice", MessageStatus.Running, "org-alice-r2").toJson());
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replied"]));
      const afterOwn = stopButton();
      fixture.componentRef.setInput("target", OrganizationTarget.department("d2"));
      await Wait.until(() => expect(texts(".nol-teamrun-composer-reach")).toEqual(["Goes to 1 teammate"]));
      const preparing = new DeferredResponse();
      context.answer(MethodName.AttachmentPrepare, () => preparing.promise);
      pick("plan.txt");
      await type("Read this");
      await sendNow();

      await stop();
      await Wait.until(() => expect(stopButton()).toBeNull());

      expect([afterOwn, box()?.value, cancelled(), sent().length, ChatStoreService.of(context).runningReplyOf("org-alice")?.id])
        .toEqual([null, "Read this", [], 2, "org-alice-r2"]);
      preparing.resolve(new MessageAttachment("plan.txt", "text/plain", 4, "D:/data/attachments/drafts/plan.txt").toJson());
      await Wait.until(() => expect(context.count(MethodName.AttachmentDiscard)).toBe(1));
    });

    describe("a waiting copy of the message", () => {
      const removed = (): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.WaitingMessageRemove))
        .map(t => WaitingMessageIdParams.fromJson(t.parameters).id);
      let waiting: readonly WaitingMessage[];
      let isShown: boolean;
      const showWaiting = (messages: readonly WaitingMessage[]): void => {
        waiting = messages;
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("org-alice", messages).toJson());
      };
      const answerRemoval = (): void => void context.answer(MethodName.WaitingMessageRemove, t => {
        showWaiting(waiting.filter(u => u.id !== WaitingMessageIdParams.fromJson(t).id));
        return null;
      });

      beforeEach(async () => {
        waiting = [];
        isShown = true;
        running = [reply("org-alice", MessageStatus.Running, "org-alice-r9")];
        await create(OrganizationTarget.department("d1"));
        answerReplies();
        context.answer(MethodName.WaitingMessageAdd, t => {
          const params = WaitingMessageAddParams.fromJson(t);
          const added = new WaitingMessage(`w${context.count(MethodName.WaitingMessageAdd)}`, params.delivery, params.message, SampleData.timestamp);
          if (isShown)
            showWaiting([...waiting, added]);
          return added.toJson();
        });
      });

      it("keeps Stop when it couldn't be withdrawn, and the next Stop withdraws it", async () => {
        await type("Status?");
        await sendNow();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        context.answer(MethodName.WaitingMessageRemove, () => Promise.reject(new RuntimeRequestException(FailureCode.Internal, "The disk is full.")));

        await stop();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Stopped"]));
        await Wait.until(() => expect(stopButton()?.disabled).toBe(false));
        const failed = [removed(), waiting.map(t => t.id)];
        answerRemoval();
        await stop();
        await Wait.until(() => expect(stopButton()).toBeNull());

        expect([failed, removed(), waiting, cancelled()]).toEqual([[["w1"], ["w1"]], ["w1", "w1"], [], ["org-bob"]]);
      });

      it.each([
        { name: "before Stop", isEndedFirst: true },
        { name: "while it is withdrawn", isEndedFirst: false }
      ])("keeps Stop and holds Send until it is gone though the window doesn't list it, also when the other reply ends $name", async ({ isEndedFirst }) => {
        const removal = new DeferredResponse();
        const isSendOff = (): boolean | undefined => element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled;
        isShown = false;
        context.fail(MethodName.WaitingMessageList, "Busy").answer(MethodName.WaitingMessageRemove, () => removal.promise);
        await type("Status?");
        await sendNow();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        if (isEndedFirst) {
          context.emit(EventName.MessageUpdated, reply("org-bob", MessageStatus.Completed).toJson());
          await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replied"]));
        }

        await stop();
        await Wait.until(() => expect(removed()).toEqual(["w1"]));
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", isEndedFirst ? "Replied" : "Stopped"]));
        await type("And now?");
        const during = [isSendOff(), stopButton()?.disabled];
        removal.reject(new RuntimeRequestException(FailureCode.Internal, "The disk is full."));
        await Wait.until(() => expect(stopButton()?.disabled).toBe(false));
        answerRemoval();
        await stop();
        await Wait.until(() => expect(stopButton()).toBeNull());
        await Wait.until(() => expect(isSendOff()).toBe(false));

        expect([during, removed(), cancelled()]).toEqual([[true, true], ["w1", "w1"], isEndedFirst ? [] : ["org-bob"]]);
      });

      const went = (): JsonValue => new WaitingMessagesPayload("org-alice", [], false, [], false, [],
        [new SentWaitingMessage("w1", ["org-alice-r10"])]).toJson();
      const stoppedIds = (): string[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessageCancel))
        .map(t => MessageIdParams.fromJson(t.parameters).messageId);

      it("ends the reply it started once it went, and leaves the other reply of that chat alone", async () => {
        await type("Status?");
        await sendNow();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        context.emit(EventName.MessageUpdated, reply("org-bob", MessageStatus.Completed).toJson());
        context.emit(EventName.MessageCreated, reply("org-alice", MessageStatus.Running, "org-alice-r10").toJson());
        context.emit(EventName.WaitingMessagesChanged, went());

        await stop();
        await Wait.until(() => expect(stoppedIds()).toEqual(["org-alice-r10"]));
        context.emit(EventName.MessageUpdated, reply("org-alice", MessageStatus.Cancelled, "org-alice-r10").toJson());
        await Wait.until(() => expect(stopButton()).toBeNull());

        expect([stoppedIds(), removed()]).toEqual([["org-alice-r10"], []]);
      });

      it("ends the reply it started when it went as Stop came, before the window knew", async () => {
        await type("Status?");
        await sendNow();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        context.emit(EventName.MessageUpdated, reply("org-bob", MessageStatus.Completed).toJson());
        context.answer(MethodName.WaitingMessageRemove, () => {
          context.emit(EventName.MessageCreated, reply("org-alice", MessageStatus.Running, "org-alice-r10").toJson());
          context.answer(MethodName.WaitingMessageList, () => went());
          return Promise.reject(new RefusedError("The message waits no more.", ErrorCode.NotFound, "w1"));
        });

        await stop();
        await Wait.until(() => expect(stoppedIds()).toEqual(["org-alice-r10"]));

        expect(removed()).toEqual(["w1"]);
      });

      it("ends only the reply it started when Stop came while it was being sent", async () => {
        await type("Status?");
        await sendNow();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        context.emit(EventName.MessageUpdated, reply("org-bob", MessageStatus.Completed).toJson());
        context.answer(MethodName.WaitingMessageRemove, () => Promise.reject(removed().length < 3
          ? new RefusedError("It is being sent.", ErrorCode.Conflict, "w1", ProtocolResources.messageSentRefusal)
          : new RefusedError("The message waits no more.", ErrorCode.NotFound, "w1")));

        await stop();
        await Wait.until(() => expect(removed().length).toBe(1));
        showWaiting([...waiting]);
        await Wait.until(() => expect(removed().length).toBe(2));
        const before = stoppedIds();
        context.answer(MethodName.WaitingMessageList, () => went());
        context.emit(EventName.MessageCreated, reply("org-alice", MessageStatus.Running, "org-alice-r10").toJson());
        context.emit(EventName.WaitingMessagesChanged, went());
        await Wait.until(() => expect(stoppedIds()).toEqual(["org-alice-r10"]));

        expect([before, removed()]).toEqual([[], ["w1", "w1", "w1"]]);
      });

      it.each([
        { name: "before Core refused", isFirst: true },
        { name: "after Core refused", isFirst: false }
      ])("ends only the reply it started when just the next page of a list names it, $name, and no list comes after it", async ({ isFirst }) => {
        const [refusal, page] = [new DeferredResponse(), new DeferredResponse()];
        await type("Status?");
        await sendNow();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        context.emit(EventName.MessageUpdated, reply("org-bob", MessageStatus.Completed).toJson());
        context.answer(MethodName.WaitingMessageRemove, () => removed().length < 2 ? refusal.promise
          : Promise.reject(new RefusedError("The message waits no more.", ErrorCode.NotFound, "w1")));
        const lists = context.count(MethodName.WaitingMessageList);
        context.answer(MethodName.WaitingMessageList, () => page.promise);
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("org-alice", waiting, true).toJson());
        context.emit(EventName.MessageCreated, reply("org-alice", MessageStatus.Running, "org-alice-r10").toJson());
        const refuse = (): void => refusal.reject(new RefusedError("It is being sent.", ErrorCode.Conflict, "w1", ProtocolResources.messageSentRefusal));

        await stop();
        await Wait.until(() => expect(removed().length).toBe(1));
        if (!isFirst)
          refuse();
        page.resolve(went());
        await Wait.until(() => expect(context.count(MethodName.WaitingMessageList)).toBeGreaterThan(lists));
        await page.promise;
        if (isFirst)
          refuse();
        await Wait.until(() => expect(stoppedIds()).toEqual(["org-alice-r10"]));

        expect(removed()).toEqual(["w1", "w1"]);
      });

      it.each([
        { name: "before Stop", isStopped: false },
        { name: "while Stop withdraws it", isStopped: true }
      ])("offers no Stop for a listed one whose chat is deleted $name, and says nothing failed", async ({ isStopped }) => {
        const removal = new DeferredResponse();
        await type("Status?");
        await sendNow();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        context.emit(EventName.MessageUpdated, reply("org-bob", MessageStatus.Completed).toJson());
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replied"]));
        context.answer(MethodName.WaitingMessageRemove, () => removal.promise)
          .answer(MethodName.WaitingMessageList, () => Promise.reject(new RefusedError("The chat is gone.", ErrorCode.NotFound, "org-alice")));
        const before = [waiting.map(t => t.id), stopButton()?.disabled];
        if (isStopped) {
          await stop();
          await Wait.until(() => expect(removed()).toEqual(["w1"]));
        }

        context.emit(EventName.ChatDeleted, new ChatIdParams("org-alice").toJson());
        if (isStopped)
          removal.reject(new RefusedError("The message waits no more.", ErrorCode.NotFound, "w1"));
        await Wait.until(() => expect(stopButton()).toBeNull());

        expect([before, removed(), context.noticeText()]).toEqual([[["w1"], false], isStopped ? ["w1"] : [], null]);
      });

      it("offers no Stop for it once Core says that it waits no more", async () => {
        const list = new DeferredResponse();
        isShown = false;
        context.answer(MethodName.WaitingMessageList, () => list.promise);
        await type("Status?");
        await sendNow();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        context.emit(EventName.MessageUpdated, reply("org-bob", MessageStatus.Completed).toJson());
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replied"]));
        const before = stopButton()?.disabled;

        list.resolve(new WaitingMessagesPayload("org-alice", []).toJson());
        await Wait.until(() => expect(stopButton()).toBeNull());

        expect([before, removed()]).toEqual([false, []]);
      });

      it("holds the next message until its withdrawal is over, and the next Stop withdraws only that one's copy", async () => {
        const removal = new DeferredResponse();
        await type("Status?");
        await sendNow();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        context.answer(MethodName.WaitingMessageRemove, () => removal.promise);
        await stop();
        await Wait.until(() => expect(removed()).toEqual(["w1"]));
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Stopped"]));
        await type("And now?");
        const isHeld = element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-send")?.disabled;

        showWaiting([]);
        removal.resolve(null);
        answerRemoval();
        await sendNow();
        await Wait.until(() => expect(waiting.map(t => t.id)).toEqual(["w2"]));
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        await stop();
        await Wait.until(() => expect(stopButton()).toBeNull());

        expect([isHeld, removed(), waiting]).toEqual([true, ["w1", "w2"], []]);
      });
    });

    it.each([
      { name: "a reply it started", isQueued: false, ended: [["org-alice", "org-bob"], []] },
      { name: "a copy of it that waits", isQueued: true, ended: [["org-bob"], ["w1"]] }
    ])("ends nothing of an earlier message while a later one's file is prepared, and offers Stop for it again, with $name", async ({ isQueued, ended }) => {
      kept = [chatOf("alice"), chatOf("bob"), chatOf("reviewer")];
      organization = SampleData.organizationOf([design, new Department("d2", "Review", "department", OrganizationParent.person, "reviewer", 1, "c", "u")],
        [...placed("alice", "bob"), new TeammatePlacement("reviewer", OrganizationParent.department("d2"), 0)]);
      running = isQueued ? [reply("org-alice", MessageStatus.Running, "org-alice-r9")] : [];
      await create(OrganizationTarget.department("d1"));
      answerReplies();
      context.answer(MethodName.WaitingMessageAdd, t => {
        const params = WaitingMessageAddParams.fromJson(t);
        const waiting = new WaitingMessage("w1", params.delivery, params.message, SampleData.timestamp);
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("org-alice", [waiting]).toJson());
        return waiting.toJson();
      }).answer(MethodName.WaitingMessageRemove, () => {
        context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("org-alice", []).toJson());
        return null;
      });
      const endings = (): readonly string[][] => [cancelled(), context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.WaitingMessageRemove))
        .map(t => WaitingMessageIdParams.fromJson(t.parameters).id)];
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
      fixture.componentRef.setInput("target", OrganizationTarget.department("d2"));
      await Wait.until(() => expect(texts(".nol-teamrun-composer-reach")).toEqual(["Goes to 1 teammate"]));
      const preparing = new DeferredResponse();
      context.answer(MethodName.AttachmentPrepare, () => preparing.promise);
      pick("plan.txt");
      await type("Read this");
      await sendNow();
      await Wait.until(() => expect(context.count(MethodName.AttachmentPrepare)).toBe(1));

      await stop();
      await Wait.until(() => expect(box()?.readOnly).toBe(false));
      await Wait.until(() => expect(stopButton()?.disabled).toBe(false));
      const during = [box()?.value, ...endings()];
      preparing.resolve(new MessageAttachment("plan.txt", "text/plain", 4, "D:/data/attachments/drafts/plan.txt").toJson());
      await Wait.until(() => expect(context.count(MethodName.AttachmentDiscard)).toBe(1));
      await stop();
      await Wait.until(() => expect(stopButton()).toBeNull());

      expect([during, endings()]).toEqual([["Read this", [], []], ended]);
    });

    describe("while an earlier Stop is still ending the replies before it", () => {
      const chatIds = ["org-alice", "org-bob"];
      let stops: Map<string, DeferredResponse>;
      const endStops = async (...ended: readonly string[]): Promise<void> => {
        ended.forEach(t => stops.get(t)?.resolve(reply(t, MessageStatus.Cancelled, `${t} Status?`).toJson()));
        await Wait.until(() => expect(ended.some(t => ChatStoreService.of(context).isCancelling(`${t} Status?`))).toBe(false));
        await fixture.whenStable();
      };

      beforeEach(async () => {
        stops = new Map();
        await create(OrganizationTarget.department("d1"));
        context.answer(MethodName.MessageSend, t => {
          const { chatId, text } = MessageSendParams.fromJson(t);
          return new MessageSendResult(SampleData.userMessage, [reply(chatId, MessageStatus.Running, `${chatId} ${text}`)]).toJson();
        }).answer(MethodName.ChatCancel, () => []).answer(MethodName.MessageCancel, t => {
          const { messageId } = MessageIdParams.fromJson(t);
          const chatId = chatOfReply(messageId);
          if (messageId.endsWith("And now?"))
            return reply(chatId, MessageStatus.Cancelled, messageId).toJson();
          const ending = new DeferredResponse();
          stops.set(chatId, ending);
          return ending.promise;
        });
        await type("Status?");
        await sendNow();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        await stop();
        await Wait.until(() => expect(cancelled()).toEqual(chatIds));
        chatIds.forEach(t => context.emit(EventName.MessageUpdated, reply(t, MessageStatus.Cancelled, `${t} Status?`).toJson()));
        await type("And now?");
      });

      it.each([
        { name: "both chats", ended: chatIds },
        { name: "one chat", ended: ["org-alice"] },
        { name: "no chat", ended: [] }
      ])("stops the replies to a second message once the earlier Stop ended in $name", async ({ ended }) => {
        await sendNow();
        await Wait.until(() => expect(sent()).toHaveLength(4));
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Replying", "Replying"]));
        await endStops(...ended);

        await stop();
        await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Stopped", "Stopped"]));
        await endStops(...chatIds);
        await Wait.until(() => expect(stopButton()).toBeNull());

        expect(cancelled()).toEqual([...chatIds, ...chatIds]);
      });

      it.each([
        { name: "before", isStopFirst: true },
        { name: "after", isStopFirst: false }
      ])("sends a stopped second message to no later recipient when the earlier Stop ends $name its first delivery", async ({ isStopFirst }) => {
        const saving = new DeferredResponse();
        context.answer(MethodName.MessageSend, () => saving.promise);
        await sendNow();
        await Wait.until(() => expect(sent()).toHaveLength(3));

        await stop();
        if (isStopFirst)
          await endStops(...chatIds);
        saving.reject(new RuntimeRequestException(FailureCode.Internal, "The message was stopped before it was sent."));
        await Wait.until(() => expect(box()?.readOnly).toBe(false));
        await endStops(...chatIds);
        await Wait.until(() => expect(stopButton()).toBeNull());

        expect([sent().map(t => `${t.chatId} ${t.text}`), box()?.value])
          .toEqual([["org-alice Status?", "org-bob Status?", "org-alice And now?"], "And now?"]);
      });
    });

    it("stops the reply the first recipient started while the second one's chat is still opening, and sends nothing there", async () => {
      kept = [chatOf("alice")];
      const opening = new DeferredResponse();
      openAnswer = () => opening.promise;
      await create(OrganizationTarget.department("d1"));
      answerReplies();
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(opened).toEqual(["bob"]));

      await stop();
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Stopped", "Stopped"]));
      await Wait.until(() => expect(stopButton()).toBeNull());
      const held = cancelled();
      opening.resolve(chatOf("bob").toJson());
      await fixture.whenStable();

      expect([held, cancelled(), sent().map(t => t.chatId), box()?.value]).toEqual([["org-alice"], ["org-alice"], ["org-alice"], ""]);
    });

    it("sends to no one and opens no other chat when Stop comes while the first recipient's chat is still opening", async () => {
      kept = [];
      const opening = new DeferredResponse();
      openAnswer = id => id === "alice" ? opening.promise : chatOf(id).toJson();
      await create(OrganizationTarget.department("d1"));
      answerReplies();
      await type("Status?");
      await sendNow();
      await Wait.until(() => expect(opened).toEqual(["alice"]));
      await stop();
      opening.resolve(chatOf("alice").toJson());
      await Wait.until(() => expect(texts(".nol-teamrun-organization-recipient-status")).toEqual(["Stopped", "Stopped"]));
      await Wait.until(() => expect(stopButton()).toBeNull());

      await Wait.until(() => expect(box()?.value).toBe("Status?"));

      expect([sent(), cancelled(), opened]).toEqual([[], [], ["alice"]]);
    });
  });

  it("shows a cut title and a cut recipient's name whole in a tooltip", async () => {
    await create(OrganizationTarget.department("d1"));
    const title = PartReads.one(element(), ".nol-teamrun-organization-chat-title");

    expect([title, ...element().querySelectorAll<HTMLElement>(".nol-teamrun-organization-recipient")].map(t => CutTooltip.of(t)))
      .toEqual([title.textContent, "Alice", "Bob"]);
  });
});
