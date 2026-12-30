/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FocusMonitor } from "@angular/cdk/a11y";
import { getDebugNode, signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { FailureCode, NotificationSeverity } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { GitLinkReferences } from "@noldova/git.window";
import {
  AbilityCell,
  Approval,
  ApprovalDecideParams,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalQuestion,
  ApprovalScope,
  ApprovalStatus,
  AttachmentContent,
  AttachmentReadParams,
  AuthStatus,
  BackgroundTask,
  BackgroundTaskStatus,
  ContentClip,
  ContentRange,
  ContextUsage,
  Chat,
  ChatIdParams,
  ChatListParams,
  ChatRenameParams,
  ChatReturn,
  ChatRewindParams,
  ChatRewindResult,
  CommandMoveParams,
  DataFolder,
  DetailKind,
  ErrorCode,
  EventName,
  FileChangeSummary,
  Harness,
  LimitPool,
  Message,
  LinkedFolderListParams,
  LinkedFile,
  LinkedFileReadParams,
  LinkedPaths,
  MessageAttachment,
  MessageAuthor,
  MessageContentReadParams,
  MessageDetail,
  MessageIdParams,
  MessagePage,
  MessageSender,
  MessageSendResult,
  MessageStatus,
  MethodName,
  ObservedSettings,
  PlanStep,
  PlanStepStatus,
  Project,
  Provenance,
  ProviderAbility,
  ProviderKind,
  ProviderModel,
  QuestionAnswer,
  QuestionOption,
  ReplyAction,
  ReplyPlan,
  ReplyUsage,
  RequestedSettings,
  SenderAutomation,
  SubAgent,
  SubAgentStatus,
  Teammate,
  TeammateMention,
  WrittenImageReadParams
} from "@noldova/teamrun.protocol";
import { TerminalRunBusy, TerminalRunEnd, TerminalRunNotTypedException, TerminalRunOutcome, TerminalShellKind } from "@noldova/terminal.window";
import { AvatarComponent, ClipboardWriter, DefaultTheme, LinkGesture, LinkReference, LinkReferenceAction, LinkReferenceColor, LinkReferenceImage,
  LinkReferenceState, MessageComponent, ShellRun, ThemeMode, TooltipDirective } from "@noldova/ui.components.angular";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";
import { AppearanceFixture, ClipboardWriterFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import type {} from "@vitest/browser-playwright";
import { cdp, page, userEvent } from "vitest/browser";

import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { AttachedFileCase } from "../../../fixtures/attached-file-case.fixture";
import { AttachedImageCase } from "../../../fixtures/attached-image-case.fixture";
import { AuthorLook } from "../../../fixtures/author-look.fixture";
import { AvatarLook } from "../../../fixtures/avatar-look.fixture";
import { BadgeBox } from "../../../fixtures/badge-box.fixture";
import { BurstSince } from "../../../fixtures/burst-since.fixture";
import { CallRows } from "../../../fixtures/call-rows.fixture";
import { ChatDetailProviderCase } from "../../../fixtures/chat-detail-provider-case.fixture";
import { ChatNameWalk } from "../../../fixtures/chat-name-walk.fixture";
import { Clock } from "../../../fixtures/clock.fixture";
import { CodedError } from "../../../fixtures/coded-error.fixture";
import { ControlPartCase } from "../../../fixtures/control-part-case.fixture";
import { CutReplyCase } from "../../../fixtures/cut-reply-case.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { DotGap } from "../../../fixtures/dot-gap.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import { FakeGitLinkReferences } from "../../../fixtures/fake-git-link-references.fixture";
import { FakeInlineTerminals, FakeRunStarter } from "../../../fixtures/fake-inline-terminals.fixture";
import { FakeLinkReferenceSource } from "../../../fixtures/fake-link-reference-source.fixture";
import { FrameWait } from "../../../fixtures/frame-wait.fixture";
import { HeaderChipLook } from "../../../fixtures/header-chip-look.fixture";
import { HeaderLook } from "../../../fixtures/header-look.fixture";
import { ImageLoads } from "../../../fixtures/image-loads.fixture";
import { ImageSize } from "../../../fixtures/image-size.fixture";
import { LinkedFileCase } from "../../../fixtures/linked-file-case.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { KeyboardFocus } from "../../../fixtures/keyboard-focus.fixture";
import { RightClick } from "../../../fixtures/right-click.fixture";
import { SessionResets } from "../../../fixtures/session-resets.fixture";
import { MentionCase } from "../../../fixtures/mention-case.fixture";
import { OrganizationChats } from "../../../fixtures/organization-chats.fixture";
import { OrganizationPlaceCase } from "../../../fixtures/organization-place-case.fixture";
import { OutsideLinkCase } from "../../../fixtures/outside-link-case.fixture";
import { PaceCase } from "../../../fixtures/pace-case.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FinishedStepCase } from "../../../fixtures/finished-step-case.fixture";
import { PartReadError } from "../../../fixtures/part-read-error.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PixelSpan } from "../../../fixtures/pixel-span.fixture";
import { PlanFirstCase } from "../../../fixtures/plan-first-case.fixture";
import { PlanStepShown } from "../../../fixtures/plan-step-shown.fixture";
import { PlanTitleCase } from "../../../fixtures/plan-title-case.fixture";
import { RefusedError } from "../../../fixtures/refused-error.fixture";
import { ReplyHeader } from "../../../fixtures/reply-header.fixture";
import { ReplyHistoryHost } from "../../../fixtures/reply-history-host.fixture";
import { ReplyLinePlace } from "../../../fixtures/reply-line-place.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RewindCase } from "../../../fixtures/rewind-case.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampledFrame } from "../../../fixtures/sampled-frame.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { ShownNotice } from "../../../fixtures/shown-notice.fixture";
import { ReplyTexts } from "../../../fixtures/reply-texts.fixture";
import { ShownText } from "../../../fixtures/shown-text.fixture";
import { StatRow } from "../../../fixtures/stat-row.fixture";
import { StatusMark } from "../../../fixtures/status-mark.fixture";
import { SteadyFrame } from "../../../fixtures/steady-frame.fixture";
import { StepTextCase } from "../../../fixtures/step-text-case.fixture";
import { StyleSelectors } from "../../../fixtures/style-selectors.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { ThemeCase } from "../../../fixtures/theme-case.fixture";
import { SamplePages } from "../../../fixtures/sample-pages.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WakeCase } from "../../../fixtures/wake-case.fixture";
import { VisibleText } from "../../../fixtures/visible-text.fixture";
import { ActivityBlockComponent } from "../../../../src/app/components/activity-block/activity-block.component";
import { HistoryMessageComponent } from "../../../../src/app/components/history-message/history-message.component";
import { TeammateAvatarComponent } from "../../../../src/app/components/teammate-avatar/teammate-avatar.component";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { ImageOpenMode } from "../../../../src/app/enums/image-open-mode";
import { RunChoice } from "../../../../src/app/enums/run-choice";
import { StepCategory } from "../../../../src/app/enums/step-category";
import type { IRowReveal } from "../../../../src/app/interfaces/i-row-reveal";
import { KeepShortcut } from "../../../../src/app/models/keep-shortcut";
import { MessageHeaders } from "../../../../src/app/models/message-headers";
import { ScrollReveal } from "../../../../src/app/models/scroll-reveal";
import { FolderShowLabel } from "../../../../src/app/models/folder-show-label";
import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { OrganizationCatalog } from "../../../../src/app/services/organization-catalog";
import { ChatTerminals } from "../../../../src/app/services/chat-terminals";
import { ClippedContentService } from "../../../../src/app/services/clipped-content.service";
import { CommandTargetsService } from "../../../../src/app/services/command-targets.service";
import { EngineResync } from "../../../../src/app/services/engine-resync";
import { FormatterService } from "../../../../src/app/services/formatter.service";
import { ImageViewerService } from "../../../../src/app/services/image-viewer.service";
import { InlineTerminals } from "../../../../src/app/services/inline-terminals";
import { MotionPreferenceService } from "../../../../src/app/services/motion-preference.service";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { UsageFormatterService } from "../../../../src/app/services/usage-formatter.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { ChatPages } from "../../../../src/app/services/pages/chat-pages";
import { PagesClock } from "../../../../src/app/services/pages/pages-clock";
import { Resources } from "../../../../src/resources";

describe("HistoryMessageComponent", () => {
  const decidedAt = "2026-09-10T08:05:00.000Z";
  const detail = (sequence: number, kind: DetailKind, text: string, payload: Record<string, unknown> | null = null): MessageDetail =>
    new MessageDetail(sequence, kind, text, Object.isNull(payload) ? null : JSON.parse(JSON.stringify(payload)), SampleData.timestamp);
  const steps = [
    detail(0, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash", title: "Listed the folder" }),
    detail(1, DetailKind.Text, "Here is **the** answer."),
    detail(2, DetailKind.FileChange, "Edit: D:\\other\\a.ts", { tool: "Edit", title: "Edited D:\\other\\a.ts", input: { file_path: "D:\\other\\a.ts", old_string: "a", new_string: "b" } }),
    detail(3, DetailKind.Note, "Generated image (completed): out.png", { itemType: "imageGeneration" }),
    detail(4, DetailKind.Text, "Done.")
  ];
  let context: FakeWindowPartContext;
  let clock: FakeClock;
  let shown: WritableSignal<boolean>;
  let fixture: ComponentFixture<HistoryMessageComponent>;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const store = (): ChatStoreService => TestBed.inject(ChatStoreService);
  const render = (message: Message): void => {
    fixture = TestBed.createComponent(HistoryMessageComponent);
    fixture.componentRef.setInput("message", message);
    fixture.componentRef.setInput("labelId", "label-1");
    fixture.detectChanges();
  };
  const withTerminals = async (check: () => Promise<void>): Promise<void> => {
    const terminals = ChatTerminals.provide(context, store(), null, () => new InlineTerminals(new FakeRunStarter(), (sessionId, _injector, rows) => new FakeInlineTerminals().open(sessionId, rows)));
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      await check();
    }
    finally {
      await terminals.removeAsync();
    }
  };
  const show = async (message: Message): Promise<void> => {
    fixture.componentRef.setInput("message", message);
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const frames = async (done: () => boolean): Promise<void> => {
    const end = performance.now() + FrameWait.hangGuard;
    for (let frame = 0; !done(); frame++) {
      if (frame >= 600 && performance.now() >= end)
        throw new Error(`Still waiting after ${frame} frames for ${done}, with the step title "${textOf(".activity-step-title")}".`);
      await new Promise(resolve => requestAnimationFrame(resolve));
      fixture.detectChanges();
    }
  };
  const click = async (button: HTMLElement | null): Promise<void> => {
    button?.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const textOf = (selector: string): string | null => element().querySelector(selector)?.textContent?.trim() ?? null;
  const callTitles = (root: ParentNode = element()): string[] => [...new CallRows(root).titles()];
  const box = (selector: string): DOMRect => one(selector).getBoundingClientRect();
  const one = (selector: string, root: ParentNode = element()): HTMLElement => {
    const found = root.querySelector<HTMLElement>(selector);
    if (Object.isNull(found))
      throw new PartReadError(`Nothing matches ${selector}.`);
    return found;
  };
  const hostOf = <T>(component: ComponentFixture<T>): HTMLElement => PartReads.elementOf(component.nativeElement);
  const messageView = (): MessageComponent => {
    const view: unknown = fixture.debugElement.query(By.directive(MessageComponent)).componentInstance;
    if (!(view instanceof MessageComponent))
      throw new PartReadError("The message shows no message view.");
    return view;
  };
  const clipboard = (): ClipboardWriterFixture => {
    const writer = TestBed.inject(ClipboardWriter);
    if (!(writer instanceof ClipboardWriterFixture))
      throw new PartReadError("The clipboard is not the fixture's.");
    return writer;
  };
  const middleOf = (rect: DOMRect): number => rect.top + rect.height / 2;
  const labelCap = (): number => {
    const probe = element().appendChild(document.createElement("span"));
    probe.style.cssText = "display: block; font-size: var(--nol-text-label); line-height: var(--nol-line-label); text-box: trim-both cap alphabetic";
    probe.textContent = "H";
    const cap = probe.getBoundingClientRect().height;
    probe.remove();
    return cap;
  };
  const textGap = (): number => Number.parseFloat(getComputedStyle(one(".nol-message-content")).getPropertyValue("--nol-message-text-gap"));
  const lineTrim = (): number => (AppearanceFixture.measureLook("line-label") - labelCap()) / 2;
  const lengthIn = (within: Element, length: string): number => {
    const probe = within.appendChild(document.createElement("span"));
    probe.style.cssText = `display: block; margin-block-start: ${length}`;
    const margin = Number.parseFloat(getComputedStyle(probe).marginBlockStart);
    probe.remove();
    return margin;
  };
  const partGap = (): number => lengthIn(one(".nol-message-content"), "var(--nol-teamrun-part-gap)");
  const awaitingPlan = (approved: boolean = false): Message => new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
    [detail(0, DetailKind.Plan, "Tidy", new ReplyPlan([], null, "Tidy the cache first.", false, approved).toJson())],
    new Provenance("a1", SampleData.provenance.requested.withPlanFirst(true), SampleData.provenance.observed, "s1", false), SampleData.timestamp, SampleData.timestamp,
    SampleData.timestamp);
  const planningChat = async (planFirst: boolean = true, messages: readonly Message[] = [SampleData.userMessage, awaitingPlan()]): Promise<void> => {
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id
      ? [SampleData.conversation.withPlanFirst(planFirst).toJson()] : [])
      .answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    await Wait.until(() => expect(store().messageIndexOf("c1").map(t => t.id)).toEqual(messages.map(t => t.id)));
  };
  const approveButton = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .approve");
  const cards = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>("nol-permission-card")];
  const awaiting = (): Message => SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval, steps.slice(0, 3));
  const question = (): Approval => new Approval("q1", "m2", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options,
    ApprovalStatus.Pending, null, SampleData.timestamp, null,
    [new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false)]);
  const request = (id: string, messageId: string): Approval =>
    new Approval(id, messageId, ApprovalKind.Tool, "tool", "read a file", null, SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null);
  const sentFrom = (chatId: string, details: readonly MessageDetail[] = [detail(0, DetailKind.Text, "What changed?")]): Message =>
    new Message("m9", "c2", 8, MessageAuthor.User, null, MessageStatus.Completed, details, null, SampleData.timestamp, null, SampleData.timestamp, [], null, null, [],
      new MessageSender(chatId, "t1", "Code Reviewer"));
  const measured = (status: MessageStatus, usage: ReplyUsage | null, kind: string = "codex"): Message =>
    new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", status, [detail(0, DetailKind.Text, "Done.")],
      new Provenance("a1", new RequestedSettings(kind, "gpt-5", "high"), new ObservedSettings(kind, "gpt-5", null, "1.0"), "s1", false, null, null, usage),
      SampleData.timestamp, SampleData.timestamp, status === MessageStatus.Running ? null : new Date(Date.parse(SampleData.timestamp) + 65_000).toISOString());
  const everyFigure = new ReplyUsage(260_000, 1_500, 0.0213, new ContextUsage(84_000, 200_000, null), 200_000, 10_000, 600);
  const statsSelector = ".nol-message-footer .stats-button";
  const panelSelector = ".cdk-overlay-container nol-teamrun-reply-stats";
  const statsButton = (): HTMLElement | null => element().querySelector<HTMLElement>(statsSelector);
  const panel = (): HTMLElement | null => document.querySelector<HTMLElement>(panelSelector);
  const footerEnd = (): string[] => [...element().querySelectorAll(".nol-message-footer-end > *")].map(t => t.classList.contains("stats-button") ? "stats" : t.className);
  const openStats = async (): Promise<HTMLElement> => {
    await click(statsButton());
    return Wait.until(() => one(panelSelector, document));
  };
  const statRows = (view: HTMLElement): StatRow[] => [...view.querySelectorAll(".stats-row")]
    .map(t => new StatRow(t.classList.contains("part") ? "part" : "row", Required.of(one("dt", t).textContent).trim(), Required.of(one("dd", t).textContent).trim()));
  const planned = (...statuses: PlanStepStatus[]): MessageDetail => detail(1, DetailKind.Plan, "Plan", new ReplyPlan(statuses.map((t, i) =>
    new PlanStep(Required.of(["Read the code", "Fix the bug", "Run the tests"][i]), t, i === 1 ? "Fixing the bug" : null)), null).toJson());
  const planReply = (plan: MessageDetail): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Running,
    [detail(0, DetailKind.Text, "Here's my plan."), plan, detail(2, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash", title: "Listed the folder" }), detail(3, DetailKind.Text, "Done.")]);
  const openConversation = async (): Promise<void> => {
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    await Wait.until(() => expect(store().pendingApprovals()).toHaveLength(1));
  };

  beforeEach(() => {
    AppearanceFixture.apply();
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    context = SampleData.createContext();
    context.changeSetting(Resources.showLastTextOnlySetting, false);
    context.changeSetting(Resources.showTokenCountsSetting, true);
    ChatDetails.register(context);
    clock = new FakeClock(Date.parse(SampleData.timestamp) + 12_000);
    shown = signal(true);
    TestBed.configureTestingModule({
      imports: [HistoryMessageComponent],
      providers: [
        { provide: WindowPartTokens.context, useValue: context },
        { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        { provide: ClockService, useValue: clock },
        { provide: PagesClock, useValue: clock },
        ChatStoreService.provider,
        provideMarkdown(),
        provideCodeHighlighting()
      ]
    });
  });

  afterEach(() => {
    ChatDetails.release(context);
    ImageViewerService.release(context);
    ChatPages.release(context);
    ChatStoreService.release(context);
    BackgroundTaskStoreService.release(context);
    TimeFormatService.release(context);
    AppearanceFixture.reset();
  });

  it("can be copied for a light row as soon as it is on the page, before the next frame, and no more once it left", () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps));
    const isLaidOut = fixture.componentInstance.isLaidOut;

    element().remove();

    expect(isLaidOut).toBe(true);
    expect(fixture.componentInstance.isLaidOut).toBe(false);
  });

  it("shows the person's message as markdown in a bubble with no avatar or name, with its attachments, and opens its links through the window", async () => {
    render(new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "See [the docs](https://example.com/docs).")], null,
      SampleData.timestamp, null, SampleData.timestamp, [new MessageAttachment("notes.txt", "text/plain", 2048, "D:/data/attachments/notes.txt")]));

    await Wait.until(() => expect(element().querySelector("a")).not.toBeNull(), MarkdownWait.coldImport);
    expect([Object.isNull(element().querySelector(".nol-message-bubble")), textOf(".nol-message-author"), element().querySelectorAll(".nol-message-avatar").length]).toEqual([false, null, 0]);
    expect(element().querySelector("#label-1")).not.toBeNull();
    expect(textOf(".attached-file-name")).toBe("notes.txt");
    expect(element().querySelector(".run-toggle, .activity-label")).toBeNull();
    await click(element().querySelector("a"));
    expect(context.links).toEqual(["https://example.com/docs"]);
  });

  it("opens a reply's link with how the person opened it, a click, Ctrl+click or a middle click, so the window places it by the Links settings", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "See [the docs](https://example.com/docs).")]));
    await Wait.until(() => expect(element().querySelector("a.nol-markdown-link")).not.toBeNull(), MarkdownWait.coldImport);
    const link = Required.of(element().querySelector<HTMLAnchorElement>("a.nol-markdown-link"));

    link.dispatchEvent(new MouseEvent("click", { button: 0, bubbles: true, cancelable: true }));
    link.dispatchEvent(new MouseEvent("click", { button: 0, ctrlKey: true, bubbles: true, cancelable: true }));
    link.dispatchEvent(new MouseEvent("auxclick", { button: 1, bubbles: true, cancelable: true }));

    expect([context.links, context.linkGestures])
      .toEqual([Array(3).fill("https://example.com/docs"), [LinkGesture.Plain, LinkGesture.Modified, LinkGesture.Middle]]);
  });

  it("shows the person's $ and $$ as typed, a shell command's included, and draws a reply's math", async () => {
    const typed = "Run kill $$ && echo $$, then echo $HOME$PATH.";
    render(new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, typed)], null, SampleData.timestamp, null,
      SampleData.timestamp));

    await Wait.until(() => expect(element().querySelector(".nol-message-content p")).not.toBeNull(), MarkdownWait.coldImport);
    expect([textOf(".nol-message-content p"), element().querySelectorAll(".nol-markdown-math").length]).toEqual([typed, 0]);

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "The area is $x^2$.")]));
    await Wait.until(() => expect(element().querySelector(".nol-markdown-math .katex")).not.toBeNull(), MarkdownWait.coldImport);
    expect(element().querySelectorAll(".nol-markdown-math")).toHaveLength(1);
  });

  it("shows a long reply's end first also when its Markdown is read only after the chat's opening has ended", async () => {
    const paragraphs = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".nol-markdown-paragraph")];
    const text = Array.from({ length: 600 }, (_, index) => `Paragraph ${index}.`).join("\n\n");
    fixture = TestBed.createComponent(HistoryMessageComponent);
    fixture.componentRef.setInput("message", SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, text)]));
    fixture.componentRef.setInput("labelId", "label-1");
    fixture.componentRef.setInput("opensAtEnd", true);
    fixture.detectChanges();
    expect(paragraphs()).toHaveLength(0);

    fixture.componentRef.setInput("opensAtEnd", false);
    await frames(() => paragraphs().length > 0);

    expect(paragraphs().length).toBeLessThan(600);
    expect(paragraphs().at(-1)?.textContent).toBe("Paragraph 599.");
  });

  it("shows a stored mention of a teammate it doesn't know as plain text, beside a current teammate's", async () => {
    new TeammateFixture(context);
    await Wait.until(() => expect(store().teammates()).toHaveLength(3));
    render(new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "@Atlas and @Alice, look at this.")], null,
      SampleData.timestamp, null, SampleData.timestamp, [], null, null, [new TeammateMention("stress-chat-atlas", "Atlas"), new TeammateMention("alice", "Alice")]));

    await Wait.until(() => expect(element().querySelector(".nol-markdown-mention")).not.toBeNull(), MarkdownWait.coldImport);
    expect([...element().querySelectorAll(".nol-markdown-mention")].map(t => t.textContent?.trim())).toEqual(["@Alice"]);
    expect(element().querySelector(".nol-message-content")?.textContent).toContain("@Atlas and @Alice, look at this.");
  });

  it("marks a stored teammate's name with spaces as a mention, as it marks the others'", async () => {
    const data = new TeammateFixture(context);
    data.teammates.push(new Teammate("chat", "Chat GPT", null, "a1", Harness.Provider, null, null, "t", "t"));
    await Wait.until(() => expect(store().teammates()).toHaveLength(4));
    render(new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "@Chat GPT and @Alice, look at this.")], null,
      SampleData.timestamp, null, SampleData.timestamp, [], null, null, [new TeammateMention("chat", "Chat GPT"), new TeammateMention("alice", "Alice")]));

    await Wait.until(() => expect(element().querySelector(".nol-markdown-mention")).not.toBeNull(), MarkdownWait.coldImport);
    expect([...element().querySelectorAll(".nol-markdown-mention")].map(t => t.textContent?.trim())).toEqual(["@Chat GPT", "@Alice"]);
    expect(element().querySelector(".nol-message-content")?.textContent).toContain("@Chat GPT and @Alice, look at this.");
  });

  it.each([
    new MentionCase("a reply, only the name it hands off to", MessageAuthor.Provider, SampleData.provenance, null, ["@Bob"]),
    new MentionCase("a teammate's send, only the name it sends to", MessageAuthor.User, null, new MessageSender("c2", "t1", "Code Reviewer"), ["@Bob"]),
    new MentionCase("the person's message, a quoted name too", MessageAuthor.User, null, null, ["@Alice", "@Bob"])
  ])("marks in $shown", async ({ author, provenance, sender, marked }) => {
    context.changeSetting(Resources.otherChatMessagesSetting, "Open");
    new TeammateFixture(context);
    await Wait.until(() => expect(store().teammates().length).toBeGreaterThan(1));
    const text = "In her \"@Alice hi\" chat, run `@Alice` and ask @Bob please.";
    render(new Message("m5", "c1", 4, author, null, MessageStatus.Completed, [detail(0, DetailKind.Text, text)], provenance, SampleData.timestamp,
      Object.isNull(provenance) ? null : SampleData.timestamp, SampleData.timestamp, [], null, null, [], sender));

    await Wait.until(() => expect(element().querySelector(".nol-markdown-mention")).not.toBeNull(), MarkdownWait.coldImport);
    expect([...element().querySelectorAll(".nol-markdown-mention")].map(t => t.textContent?.trim())).toEqual(marked);
    expect(element().textContent).toContain("In her \"@Alice hi\" chat");
  });

  it.each([
    new AttachedImageCase("the person's message with no name under it", MessageAuthor.User, null, ".nol-message-content", null, ThemeMode.Light),
    new AttachedImageCase("the person's message with no name under it", MessageAuthor.User, null, ".nol-message-content", null, ThemeMode.Dark),
    new AttachedImageCase("a reply with its name under it", MessageAuthor.Provider, SampleData.provenance, ".nol-message-content", "chart.png", ThemeMode.Light),
    new AttachedImageCase("a reply with its name under it", MessageAuthor.Provider, SampleData.provenance, ".nol-message-content", "chart.png", ThemeMode.Dark)
  ])("shows each attached image in $shown, in $mode, at the column's width up to 24rem high, and keeps a chip for other files", async ({ author, provenance, column, caption, mode }) => {
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 900;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.AttachmentShare, () => context.share(url));
    const attachments = [
      new MessageAttachment("chart.png", "image/png", 13_800, "D:/data/attachments/chart.png", 1200, 900),
      new MessageAttachment("notes.txt", "text/plain", 2048, "D:/data/attachments/notes.txt")
    ];
    const loads = ImageLoads.of(ImageViewerService.of(context, TestBed.inject(ImageViewerService.clipboard)));
    render(new Message("m5", "c1", 4, author, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "See the chart.")], provenance, SampleData.timestamp,
      Object.isNull(provenance) ? null : SampleData.timestamp, SampleData.timestamp, attachments));

    await loads.settledAsync(1, "The attached image's load");
    fixture.detectChanges();
    expect(element().querySelector(".nol-teamrun-image")).not.toBeNull();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const frame = box(".nol-teamrun-image-frame");
    const area = box(column);
    expect([...element().querySelectorAll(".attached-file-name")].map(t => t.textContent?.trim())).toEqual(["notes.txt"]);
    expect(textOf(".nol-teamrun-image-caption")).toBe(caption);
    expect(box(".nol-teamrun-image-preview").bottom).toBeCloseTo(Object.isNull(caption) ? frame.bottom : box(".nol-teamrun-image-caption").bottom, 0);
    expect(frame.width).toBeGreaterThan(0);
    expect(frame.left).toBeGreaterThanOrEqual(area.left - 0.5);
    expect(frame.right).toBeLessThanOrEqual(area.right + 0.5);
    expect(frame.height).toBeLessThanOrEqual(24 * rem + 0.5);
    expect(Math.min(Math.abs(frame.height - 24 * rem), Math.abs(frame.width - box(".attached-images").width))).toBeLessThan(1);
    expect(frame.width / frame.height).toBeCloseTo(1200 / 900, 1);
    if (!Object.isNull(caption)) {
      const named = box(".nol-teamrun-image-caption");
      expect(named.top).toBeGreaterThanOrEqual(frame.bottom - 0.5);
      expect(named.left).toBeCloseTo(frame.left, 0);
    }

    await click(element().querySelector<HTMLButtonElement>(".nol-teamrun-image-frame"));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer .nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("chart.png"));
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull());
  });

  it("sets narrow attached images side by side 0.25rem apart, wraps a wide one to its own row 1.5rem below, and names each in its tooltip", async () => {
    const sizes = new Map<string, ImageSize>().set("tall.png", new ImageSize(120, 160)).set("small.png", new ImageSize(90, 120)).set("wide.png", new ImageSize(6000, 1000));
    context.answer(MethodName.AttachmentShare, parameters => {
      const name = AttachmentReadParams.fromJson(parameters).path.slice("D:/data/attachments/".length);
      const canvas = document.createElement("canvas");
      const size = Required.of(sizes.get(name));
      canvas.width = size.width;
      canvas.height = size.height;
      return context.share(canvas.toDataURL("image/png"));
    });
    const attachments = [...sizes.keys()].map(name => {
      const size = Required.of(sizes.get(name));
      return new MessageAttachment(name, "image/png", 1000, `D:/data/attachments/${name}`, size.width, size.height);
    });
    const loads = ImageLoads.of(ImageViewerService.of(context, TestBed.inject(ImageViewerService.clipboard)));
    render(new Message("m6", "c1", 4, MessageAuthor.Provider, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "Three images.")], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, attachments));

    await loads.settledAsync(sizes.size, "The three attached images' loads");
    fixture.detectChanges();
    expect(element().querySelectorAll(".nol-teamrun-image")).toHaveLength(3);
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const previews = [...element().querySelectorAll("nol-teamrun-image-preview")];
    const rects = previews.map(t => t.getBoundingClientRect());
    const tall = Required.of(rects[0]);
    const small = Required.of(rects[1]);
    const wide = Required.of(rects[2]);
    const frames = [...element().querySelectorAll(".nol-teamrun-image-frame")].map(t => t.getBoundingClientRect());
    const area = box(".attached-images");
    expect(frames.slice(0, 2).map(t => `${Math.round(t.width)}x${Math.round(t.height)}`)).toEqual(["120x160", "90x120"]);
    expect((small.left - tall.right) / rem).toBeCloseTo(0.25, 1);
    expect(small.bottom).toBeCloseTo(tall.bottom, 0);
    expect(Required.of(frames[1]).bottom).toBeCloseTo(Required.of(frames[0]).bottom, 0);
    expect(tall.left).toBeCloseTo(area.left, 0);
    expect((wide.top - tall.bottom) / rem).toBeCloseTo(1.5, 1);
    expect(wide.left).toBeCloseTo(area.left, 0);
    expect(Required.of(frames[2]).width).toBeCloseTo(area.width, 0);

    const smallFrame = Required.of(Required.of(previews[1]).querySelector(".nol-teamrun-image-frame"));
    await userEvent.hover(smallFrame);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe("small.png"));
    await userEvent.unhover(smallFrame);
  });

  it("puts a finished reply's line at its top, closed until asked, opens each run of steps as its own closed line and the text between them in its place before the answer, keeps only the actions in its footer, and lists the files it edited, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps));

    await Wait.until(() => expect(element().querySelector(".nol-markdown-view")?.textContent?.trim()).toBe("Done."), MarkdownWait.coldImport);
    await Wait.until(() => expect(textOf(".nol-message-author")).toBe("Codex · Work"));
    const toggle = element().querySelector<HTMLButtonElement>(".activity-toggle");
    const answer = Required.of([...element().querySelectorAll(".nol-markdown-view")].at(-1));
    expect(Required.of(toggle).compareDocumentPosition(answer) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect([toggle?.closest(".nol-message-footer"), element().querySelector(".nol-message-footer .activity-line")]).toEqual([null, null]);
    expect(textOf(".activity-toggle .name-text")).toBe("Worked for 1s");
    expect(textOf(".activity-chevron")).toBe("chevron_right");
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    expect(element().querySelector("strong")).toBeNull();
    expect(box(".activity-chevron").left).toBeGreaterThanOrEqual(box(".name-text").right);
    expect(Math.abs(middleOf(box(".activity-chevron")) - middleOf(box(".name-text")))).toBeLessThanOrEqual(1);
    expect([element().querySelector(".cancel"), footerEnd()]).toEqual([null, ["stats"]]);
    expect(element().querySelector("nol-teamrun-activity-block")).toBeNull();
    expect(element().textContent).toContain("Done.");
    expect(element().textContent).not.toContain("Generated image");
    expect([textOf("nol-teamrun-edited-files .header .chevron"), element().querySelector("nol-teamrun-edited-files .path")]).toEqual(["chevron_right", null]);
    await click(element().querySelector("nol-teamrun-edited-files button.header"));
    expect(textOf("nol-teamrun-edited-files .path")).toBe("D:\\other\\a.ts");
    expect(element().querySelector(".nol-message-status, .nol-chip")).toBeNull();

    await click(toggle);
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");
    expect(textOf(".activity-chevron")).toBe("keyboard_arrow_down");
    await Wait.until(() => expect(ReplyTexts.outsideSteps(element())).toEqual(["Here is the answer.", "Done."]), MarkdownWait.coldImport);
    expect(element().querySelector(".nol-markdown-view strong")?.textContent).toBe("the");
    const runs = [...element().querySelectorAll<HTMLElement>(".run-toggle, .run-note")];
    const texts = [...element().querySelectorAll<HTMLElement>(".nol-markdown-view")];
    expect(runs.map(t => [t.querySelector(".run-text")?.textContent, t.getAttribute("aria-expanded")])).toEqual([["Listed the folder", "false"], ["Edited a.ts", null]]);
    const rows = [one(".activity-line"), runs[0], texts[0], runs[1], texts[1]].map(t => Required.of(t).getBoundingClientRect());
    expect(rows.slice(1).every((t, index) => t.top >= Required.of(rows[index]).bottom - 0.5)).toBe(true);
    await click(one(".run-toggle"));
    expect([one(".run-toggle").getAttribute("aria-expanded"), element().querySelectorAll("nol-teamrun-activity-block").length]).toEqual(["true", 1]);

    await click(toggle);
    expect([ReplyTexts.outsideSteps(element()), element().querySelector(".run-toggle, .run-note, nol-teamrun-activity-block")]).toEqual([["Done."], null]);
  });

  it("folds a finished reply's earlier text with its steps under its line once only a reply's last text is turned on, and shows every text in its place with its runs again once it is off", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps));
    await Wait.until(() => expect([...element().querySelectorAll(".nol-markdown-view")].map(t => t.textContent?.trim())).toEqual(["Here is the answer.", "Done."]),
      MarkdownWait.coldImport);

    context.changeSetting(Resources.showLastTextOnlySetting, true);
    fixture.detectChanges();
    await Wait.until(() => expect([...element().querySelectorAll(".nol-markdown-view")].map(t => t.textContent?.trim())).toEqual(["Done."]));
    expect([element().querySelectorAll(".run-toggle").length, element().querySelector(".activity-toggle")?.getAttribute("aria-expanded")])
      .toEqual([0, "false"]);

    context.changeSetting(Resources.showLastTextOnlySetting, false);
    fixture.detectChanges();
    await Wait.until(() => expect([...element().querySelectorAll(".nol-markdown-view")].map(t => t.textContent?.trim())).toEqual(["Here is the answer.", "Done."]));
    expect([element().querySelectorAll(".run-toggle").length, element().querySelector(".activity-toggle")]).toEqual([1, null]);
    expect(textOf(".run-note")).toBe("Edited a.ts");
  });

  it("names a textless reply's only step under its Worked for line while the line is folded, and only as its own note once it opens, and has no Worked for line for a reply without steps, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    const stopped = "TeamRun stopped this reply because Claude Code couldn't switch to its Accept edits mode";
    const outcome = (): string[] => [...element().querySelectorAll<HTMLElement>("p.activity-label")].filter(t => Object.isNull(t.closest(".activity-line")))
      .map(t => t.textContent?.trim() ?? "");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Interrupted, [detail(0, DetailKind.Note, stopped)]));
    await Wait.until(() => expect(outcome()).toEqual([stopped]));

    await click(element().querySelector(".activity-toggle"));
    await Wait.until(() => expect(textOf(".run-note")).toBe(stopped));

    expect([outcome(), (element().textContent ?? "").split(stopped).length - 1]).toEqual([[], 1]);
    await click(element().querySelector(".activity-toggle"));
    await Wait.until(() => expect(outcome()).toEqual([stopped]));

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Interrupted, []));
    expect([outcome(), Object.isNull(element().querySelector(".activity-line"))]).toEqual([[], true]);
  });

  it("shows no thought in the place of a textless reply's answer, only its Worked for line naming the message it sent, and the thought in its opened steps, with only a reply's last text shown", async () => {
    await Wait.until(() => expect(store().loaded()).toBe(true));
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    const thought = "Nothing to answer here.";
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      SendSteps.call(0, "teamrun_send_message", { chat_id: "c1", text: "@Bob check the release" }),
      SendSteps.answer(1, 0, JSON.stringify(SendSteps.result("c1", [], ["Bob"]).toJson())),
      detail(2, DetailKind.Reasoning, thought)
    ]));
    await Wait.until(() => expect(textOf(".name-work .name-text")).toBe("Worked for 1s · 1 message to Bob"));
    const labels = (): string[] => [...element().querySelectorAll<HTMLElement>("p.activity-label")].map(t => t.textContent?.trim() ?? "");

    expect([labels(), element().querySelectorAll(".activity-toggle").length, element().querySelector(".sent-toggle")]).toEqual([[], 1, null]);
    expect(element().textContent).not.toContain(thought);
    await click(element().querySelector(".activity-toggle"));
    await click(element().querySelector(".run-toggle"));
    await Wait.until(() => expect(element().querySelector("nol-teamrun-activity-block")?.textContent ?? "").toContain(thought));
  });

  it("shows every text of a finished reply in its place, folds each run of steps around them into its own closed line that opens to just that run, and lists the files it edited", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps));

    await Wait.until(() => expect([...element().querySelectorAll(".nol-markdown-view")].map(t => t.textContent?.trim())).toEqual(["Here is the answer.", "Done."]),
      MarkdownWait.coldImport);
    await Wait.until(() => expect(textOf(".nol-message-author")).toBe("Codex · Work"));
    const toggles = [...element().querySelectorAll<HTMLButtonElement>(".run-toggle")];
    const first = toggles.at(0);
    const last = one(".run-note");
    const texts = [...element().querySelectorAll(".nol-markdown-view")];
    const shown = [one(".name-work .activity-label"), first, texts[0], last, texts[1]].map(t => Required.of(t).getBoundingClientRect());
    expect(textOf(".name-work .activity-label")).toBe("Worked for 1s");
    expect(one(".activity-label").closest(".nol-message-header")).not.toBeNull();
    expect(toggles.map(t => [t.querySelector(".run-text")?.textContent?.trim(), t.getAttribute("aria-expanded"), t.querySelector(".run-chevron")?.textContent]))
      .toEqual([["Listed the folder", "false", "chevron_right"]]);
    expect(last.textContent?.trim()).toBe("Edited a.ts");
    expect(shown.slice(1).map((t, i) => t.top - Required.of(shown[i]).bottom).every(t => t >= -0.5)).toBe(true);
    expect(Required.of(first?.querySelector(".run-chevron")).getBoundingClientRect().left)
      .toBeGreaterThanOrEqual(Required.of(first?.querySelector(".run-text")).getBoundingClientRect().right);
    expect(Math.abs(middleOf(Required.of(first?.querySelector(".run-chevron")).getBoundingClientRect()) - middleOf(Required.of(first?.querySelector(".run-text")).getBoundingClientRect())))
      .toBeLessThanOrEqual(1);
    expect(element().querySelector(".run-toggle strong")).toBeNull();
    expect([element().querySelector(".cancel"), footerEnd()]).toEqual([null, ["stats"]]);
    expect(element().querySelector("nol-teamrun-activity-block")).toBeNull();
    expect(element().textContent).not.toContain("Generated image");
    expect([textOf("nol-teamrun-edited-files .header .chevron"), element().querySelector("nol-teamrun-edited-files .path")]).toEqual(["chevron_right", null]);
    await click(element().querySelector("nol-teamrun-edited-files button.header"));
    expect(textOf("nol-teamrun-edited-files .path")).toBe("D:\\other\\a.ts");
    expect(element().querySelector(".nol-message-status, .nol-chip")).toBeNull();

    await click(first ?? null);
    const block = one("nol-teamrun-activity-block");
    expect([first?.getAttribute("aria-expanded"), first?.querySelector(".run-chevron")?.textContent]).toEqual(["true", "keyboard_arrow_down"]);
    expect(element().querySelectorAll("nol-teamrun-activity-block")).toHaveLength(1);
    expect([callTitles(block), block.querySelector(".summary")]).toEqual([[], null]);
    expect(block.textContent).toContain("file.txt");
    expect(block.getBoundingClientRect().top).toBeGreaterThanOrEqual(Required.of(first).getBoundingClientRect().bottom - 0.5);
    expect(Required.of(texts[0]).getBoundingClientRect().top).toBeGreaterThanOrEqual(block.getBoundingClientRect().bottom - 0.5);
    expect(last.getBoundingClientRect().top).toBeGreaterThanOrEqual(Required.of(texts[0]).getBoundingClientRect().bottom - 0.5);

    await click(first ?? null);
    expect(element().querySelector("nol-teamrun-activity-block")).toBeNull();
  });

  it("leaves out of a finished reply's files card, its rows and its counts, the files its commands sent their output to, but an image among them, and shows no card when they are all it changed", async () => {
    const changed = (changes: readonly Record<string, string | boolean>[]): MessageDetail[] => [
      detail(0, DetailKind.Command, "> npx prettier -w src.ts > build.log", { tool: "Bash", writes: ["src.ts", "build.log"], unnamedWrites: ["."],
        outputWrites: ["build.log"] }),
      detail(1, DetailKind.FileChange, "Changed files", { files: changes.map(t => t["path"]), status: "completed", source: "workingTree", changes }),
      detail(2, DetailKind.Text, "Done.")
    ];
    const source = { path: "D:\\repo\\src.ts", kind: "update", diff: "@@ -1 +1 @@\n-let a\n+let a;\n" };
    const log = { path: "D:\\repo\\build.log", kind: "add", diff: "@@ -0,0 +1,2 @@\n+checked\n+done\n", commandOutput: true };
    const card = async (): Promise<unknown[]> => {
      await Wait.until(() => expect(element().querySelector(".nol-markdown-view")?.textContent?.trim()).toBe("Done."), MarkdownWait.coldImport);
      if (textOf("nol-teamrun-edited-files .header .chevron") === "chevron_right")
        await click(element().querySelector("nol-teamrun-edited-files button.header"));
      return [[...element().querySelectorAll("nol-teamrun-edited-files .header :is(.glyph, .title, .totals)")].map(t => t.textContent?.trim()),
        [...element().querySelectorAll("nol-teamrun-edited-files .path")].map(t => t.textContent?.trim())];
    };
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, changed([source])));
    const alone = await card();

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, changed([source, log])));
    const withLog = await card();
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, changed([{ ...source, commandOutput: false }, log])));
    const markedFalse = await card();
    const plot = { path: "D:\\repo\\plot.png", kind: "add", diff: "", commandOutput: true };
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, changed([log, plot])));
    const withPlot = [(await card())[1], element().querySelectorAll("nol-teamrun-image-preview").length];
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, changed([log])));
    await Wait.until(() => expect(element().querySelector(".nol-markdown-view")?.textContent?.trim()).toBe("Done."), MarkdownWait.coldImport);

    const title = Resources.formatActivitySummary(TestBed.inject(FormatterService).fileChangeParts(["update"]));
    expect(alone).toEqual([[Resources.editedFilesGlyph, title, "+1-1"], ["src.ts"]]);
    expect([withLog, markedFalse]).toEqual([alone, alone]);
    expect(withPlot).toEqual([["plot.png"], 0]);
    expect(element().querySelector("nol-teamrun-edited-files")).toBeNull();
  });

  it("notes under a clipped answer how much of it shows, says it loads the rest while it reads, offers Retry when the read fails, and shows the whole answer once read", async () => {
    const clipped = new MessageDetail(1, DetailKind.Text, "Start", null, SampleData.timestamp, null, [new ContentClip(ContentClip.pathOf(["text"]), 300_000)]);
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [clipped]);
    const read = new DeferredResponse();
    const reads = [read];
    context.answer(MethodName.MessageContentRead, () => reads.shift()?.promise ?? new ContentRange("Start and the rest.", 19, true).toJson());
    render(reply);
    await Wait.until(() => expect(textOf(".clipped-note")).toBe(Resources.loadingRestLabel));
    const loading = element().querySelector(".clipped-retry");

    read.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(textOf(".clipped-note .nol-teamrun-note-line-text")).toBe("Showing the first 5 of 300,000 characters.");
    });
    await Wait.until(() => expect(element().querySelector(".nol-markdown-view")?.textContent?.trim()).toBe("Start"), MarkdownWait.coldImport);
    const retry = one(".clipped-retry");
    const look = [retry.textContent?.trim(), retry.classList.contains("nol-button-text"), one(".clipped-note").getAttribute("role")];
    const startGap = box(".clipped-note").left - box(".nol-markdown-view").left;
    const topGap = box(".clipped-note").top - box(".nol-markdown-view").bottom;
    await click(retry);
    await Wait.until(() => expect(ClippedContentService.of(context).withLoaded(reply).details[0]?.text).toBe("Start and the rest."));
    await show(ClippedContentService.of(context).withLoaded(reply));

    expect(loading).toBeNull();
    expect(look).toEqual([Resources.retryLabel, true, "status"]);
    expect(startGap).toBeCloseTo(0, 1);
    expect(topGap).toBeGreaterThanOrEqual(0);
    await Wait.until(() => expect(element().querySelector(".nol-markdown-view")?.textContent?.trim()).toBe("Start and the rest."), MarkdownWait.coldImport);
    expect(element().querySelector(".clipped-note")).toBeNull();
  });

  it("copies a clipped answer whole by reading the rest first, and copies nothing and says so while the rest can't be read", async () => {
    const clipped = new MessageDetail(1, DetailKind.Text, "Start", null, SampleData.timestamp, null, [new ContentClip(ContentClip.pathOf(["text"]), 19)]);
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [clipped]);
    let reads = 0;
    context.answer(MethodName.MessageContentRead, () => ++reads <= 2 ? Promise.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"))
      : new ContentRange("Start and the rest.", 19, true).toJson());
    render(reply);
    const writer = clipboard();
    await Wait.until(() => {
      fixture.detectChanges();
      expect(element().querySelector(".clipped-retry")).not.toBeNull();
    });

    await click(one(".nol-message-copy"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(one(".nol-message-copy").getAttribute("aria-label")).toBe("Couldn't copy");
    });
    const refused = [...writer.texts];
    await click(one(".nol-message-copy"));

    await Wait.until(() => expect(writer.texts).toEqual(["Start and the rest."]));
    expect(refused).toEqual([]);
  });

  it("loads a clipped diff of a reply's files on its own, notes it loads the rest, and logs why and offers Retry when the read fails", async () => {
    const diff = "@@ -1 +1 @@\n-let a\n+let a;\n";
    const change = new MessageDetail(1, DetailKind.FileChange, "Changed files", { files: ["D:\\repo\\src.ts"], status: "completed", source: "workingTree",
      changes: [{ path: "D:\\repo\\src.ts", kind: "update", diff: diff.slice(0, 12) }] }, SampleData.timestamp, null,
    [new ContentClip(ContentClip.pathOf(["payload", "changes", 0, "diff"]), diff.length)]);
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [change, detail(2, DetailKind.Text, "Done.")]);
    const read = new DeferredResponse();
    const reads = [read];
    context.answer(MethodName.MessageContentRead, () => reads.shift()?.promise ?? new ContentRange(diff, diff.length, true).toJson());
    render(reply);
    await Wait.until(() => expect(textOf(".clipped-note")).toBe(Resources.loadingRestLabel));

    read.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(textOf(".clipped-note .nol-teamrun-note-line-text")).toBe(Resources.clippedDiffsNote);
    });
    expect(context.lines).toEqual([Resources.formatClippedContentUnread(MethodName.MessageContentRead, ContentClip.pathOf(["payload", "changes", 0, "diff"]),
      ErrorCode.NotFound, "Gone.")]);
    await click(one(".clipped-retry"));
    await Wait.until(() => expect(ClippedContentService.of(context).withLoaded(reply).details[0]?.clips).toEqual([]));
    await show(ClippedContentService.of(context).withLoaded(reply));

    expect(element().querySelector(".clipped-note")).toBeNull();
    expect(textOf("nol-teamrun-edited-files .header .added")).toBe("+1");
  });

  it("shows the counts a shortened reply's files came with, reads only an opened file's diff, and offers Retry when that fails", async () => {
    const diffOf = (path: string): string => `@@ -1 +1 @@\n-old ${path}\n+new ${path}\n`;
    const change = (sequence: number, path: string): MessageDetail => new MessageDetail(sequence, DetailKind.FileChange, "Changed files",
      { changes: [{ path, kind: "update", diff: "" }] }, SampleData.timestamp, null,
      [new ContentClip(ContentClip.pathOf(["payload", "changes", 0, "diff"]), diffOf(path).length)]);
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
      [change(1, "D:\\a.ts"), change(2, "D:\\b.ts"), detail(3, DetailKind.Text, "Done.")])
      .withFiles([new FileChangeSummary("D:\\a.ts", "update", 7, 2, true), new FileChangeSummary("D:\\b.ts", "update", 5, 1, true),
        new FileChangeSummary("D:\\build.log", "add", 90, 0, true, true)]);
    const answers = [(): Promise<never> => Promise.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"))];
    context.answer(MethodName.MessageContentRead, () => answers.shift()?.() ?? new ContentRange(diffOf("D:\\b.ts"), diffOf("D:\\b.ts").length, true).toJson());
    const countsOf = (): (string | undefined)[] => [".header .added", ".header .removed"].map(t => textOf(`nol-teamrun-edited-files ${t}`) ?? undefined);
    render(reply);
    await click(one("nol-teamrun-edited-files button.header"));
    const counts = [countsOf(), [...element().querySelectorAll("nol-teamrun-edited-files .path")].map(t => t.textContent?.trim())];
    const unopened = [context.count(MethodName.MessageContentRead), element().querySelector(".clipped-note")];

    await click(Required.of([...element().querySelectorAll<HTMLElement>("nol-teamrun-edited-files .name")][1]));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(textOf(".clipped-note .nol-teamrun-note-line-text")).toBe(Resources.clippedDiffsNote);
    });
    const failed = [element().querySelector("nol-teamrun-edited-files .diff"), countsOf()];
    await click(one(".clipped-retry"));
    await Wait.until(() => expect(ClippedContentService.of(context).withLoaded(reply).details[1]?.clips).toEqual([]));
    await show(ClippedContentService.of(context).withLoaded(reply));

    expect(counts).toEqual([["+12", "-3"], ["D:\\a.ts", "D:\\b.ts"]]);
    expect(unopened).toEqual([0, null]);
    expect(failed).toEqual([null, ["+12", "-3"]]);
    expect([...element().querySelectorAll("nol-teamrun-edited-files .diff > div")].map(t => t.textContent)).toEqual(
      ["@@ -1 +1 @@", "-old D:\\b.ts", "+new D:\\b.ts"]);
    expect([countsOf(), element().querySelector(".clipped-note")]).toEqual([["+12", "-3"], null]);
    expect(new Set(context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessageContentRead))
      .map(t => MessageContentReadParams.fromJson(t.parameters).sequence))).toEqual(new Set([2]));
  });

  it("shows no files card while a reply's earlier steps are unread unless its files came with it, and an open file's diff once they are", async () => {
    const change = detail(1, DetailKind.FileChange, "Changed files", { changes: [{ path: "D:\\a.ts", kind: "update", diff: "@@ -1 +1 @@\n-x\n+y\n" }] });
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [change, detail(2, DetailKind.Text, "Done.")]);
    const cut = reply.withDetails(reply.details, true);
    const files = [new FileChangeSummary("D:\\a.ts", "update", 3, 1, true)];
    render(cut);
    const unknown = element().querySelector("nol-teamrun-edited-files");

    await show(cut.withFiles(files));
    await click(one("nol-teamrun-edited-files button.header"));
    await click(one("nol-teamrun-edited-files .name"));
    const known = [textOf("nol-teamrun-edited-files .header .added"), element().querySelector("nol-teamrun-edited-files .diff")];
    await show(reply.withFiles(files));

    expect(unknown).toBeNull();
    expect(known).toEqual(["+3", null]);
    expect(element().querySelectorAll("nol-teamrun-edited-files .diff > div")).toHaveLength(3);
  });

  it("notes under a clipped plan and a clipped error that they show only their first part, says it loads the rest while it reads, and offers Retry when the read fails", async () => {
    const plan = new MessageDetail(0, DetailKind.Plan, "Move the cache", new ReplyPlan([], null, "## Move the cache").toJson(), SampleData.timestamp, null,
      [new ContentClip(ContentClip.pathOf(["payload", "text"]), 300_000)]);
    const error = new MessageDetail(1, DetailKind.Error, "The provider", null, SampleData.timestamp, null, [new ContentClip(ContentClip.pathOf(["text"]), 300_000)]);
    const read = new DeferredResponse();
    context.answer(MethodName.MessageContentRead, () => read.promise);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [plan, error]));
    await Wait.until(() => expect([...element().querySelectorAll(".clipped-note .nol-teamrun-note-line-text")].map(t => t.textContent?.trim()))
      .toEqual([Resources.loadingRestLabel, Resources.loadingRestLabel]));

    read.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect([...element().querySelectorAll(".clipped-note .nol-teamrun-note-line-text")].map(t => t.textContent?.trim()).sort())
        .toEqual(["Showing the first 12 of 300,000 characters.", Resources.clippedPlanNote].sort());
    });

    expect(element().querySelectorAll(".clipped-retry")).toHaveLength(2);
  });

  describe("the text a working reply writes between its steps", () => {
    const ls = detail(0, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash", title: "Listed the folder" });
    const narration = detail(1, DetailKind.Text, "Now the edit.");
    const edit = detail(2, DetailKind.FileChange, "Edit: D:\\other\\a.ts", { tool: "Edit", title: "Edited D:\\other\\a.ts", input: { file_path: "D:\\other\\a.ts", old_string: "a", new_string: "b" } });
    const running = (...details: MessageDetail[]): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Running, details);
    const shownTexts = (): string[] => [...element().querySelectorAll(".nol-markdown-view")].filter(t => Object.isNull(t.closest("nol-teamrun-activity-block")))
      .map(t => Required.of(t.textContent).trim());
    const blockTexts = (): string[] => [...element().querySelectorAll("nol-teamrun-activity-block .step-text")].map(t => Required.of(t.textContent).trim());

    it("keeps its newest text on its live line while it is closed, shows its texts in their places with its runs of steps between them and its live step under them once it opens, also as new texts and steps come and as it ends, and folds them again as it closes, with only a reply's last text shown", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const runs = (): (string | null)[] => [...element().querySelectorAll(".run-toggle")].map(t => t.getAttribute("aria-expanded"));
      render(running(ls, narration));
      await frames(() => textOf(".activity-step-title") === "Now the edit.");
      expect([shownTexts(), textOf(".activity-step-title"), runs()]).toEqual([[], "Now the edit.", []]);
      await click(element().querySelector<HTMLButtonElement>(".activity-toggle"));
      await Wait.until(() => expect([shownTexts(), runs()]).toEqual([["Now the edit."], ["false"]]), MarkdownWait.coldImport);
      const text = box(".nol-markdown-view");

      await show(running(ls, narration, edit));
      await frames(() => textOf(".activity-step-title") === "Edited a.ts");
      await Wait.until(() => expect([shownTexts(), runs()]).toEqual([["Now the edit."], ["false"]]), MarkdownWait.coldImport);
      const card = Required.of(one("nol-teamrun-edited-files").closest(".nol-message-part")).getBoundingClientRect();

      expect(box(".activity-step").top).toBeGreaterThanOrEqual(box(".nol-markdown-view").bottom - 0.5);
      expect(box(".nol-markdown-view").top - text.top).toBeLessThanOrEqual(card.height + AppearanceFixture.measureLook("space-4"));

      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [ls, narration, edit, detail(3, DetailKind.Text, "Done.")]));
      await Wait.until(() => expect([shownTexts(), runs()]).toEqual([["Now the edit.", "Done."], ["false"]]), MarkdownWait.coldImport);
      expect(textOf(".run-note .run-text")).toBe("Edited a.ts");
      expect([blockTexts(), element().querySelector(".activity-step")]).toEqual([[], null]);

      await click(element().querySelector<HTMLButtonElement>(".activity-toggle"));
      await Wait.until(() => expect([shownTexts(), runs()]).toEqual([["Done."], []]));
    });

    it("folds a text that comes while the reader is away from the feed's end at once, shows its answer as it ends while they are still away, "
      + "and starts another reply folded, with only a reply's last text shown", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      render(running(ls, narration));
      fixture.componentRef.setInput("isReaderAtEnd", false);
      await frames(() => textOf(".activity-step-title") === "Now the edit.");
      expect(shownTexts()).toEqual([]);

      await show(running(ls, narration, edit, detail(3, DetailKind.Text, "Checking.")));
      await frames(() => textOf(".activity-step-title") === "Checking.");
      expect(shownTexts()).toEqual([]);
      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [ls, narration, edit, detail(3, DetailKind.Text, "Done.")]));
      await fixture.whenStable();
      fixture.detectChanges();
      await Wait.until(() => expect([shownTexts(), element().querySelector(".activity-step")]).toEqual([["Done."], null]), MarkdownWait.coldImport);

      fixture.componentRef.setInput("isReaderAtEnd", true);
      await Wait.until(() => expect(shownTexts()).toEqual(["Done."]), MarkdownWait.coldImport);

      fixture.componentRef.setInput("isReaderAtEnd", false);
      await show(new Message("m9", "c1", 3, MessageAuthor.Provider, "m1", MessageStatus.Completed, [ls, detail(1, DetailKind.Text, "Then this."), edit,
        detail(3, DetailKind.Text, "Over.")], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp));
      await Wait.until(() => expect(shownTexts()).toEqual(["Over."]), MarkdownWait.coldImport);
    });

    const place = new ReplyLinePlace(element);

    it("keeps its live step under its newest text and step, inside its content, and its Working line with its Stop on its name row, as new texts and steps come, and its Worked for line there once it ends", async () => {
      const lineInFooter = (): boolean => !Object.isNull(element().querySelector(".nol-message-footer .activity-line"));
      render(running(ls, narration));
      await Wait.until(() => expect(shownTexts()).toEqual(["Now the edit."]), MarkdownWait.coldImport);
      await frames(() => !Object.isNull(element().querySelector(".activity-step")));

      expect(textOf(".activity-label")).toMatch(/^Working for/u);
      expect([element().querySelector(".name-work .cancel"), element().querySelector(".nol-message-footer .cancel")].map(t => Object.isNull(t))).toEqual([false, true]);
      expect([place.isUnderContent(), place.isStepInContent(), place.isOnNameRow(), lineInFooter()]).toEqual([true, true, true, false]);

      await show(running(ls, narration, edit));
      await Wait.until(() => expect(element().querySelectorAll(".run-toggle")).toHaveLength(1));
      await frames(() => textOf(".activity-step-title") === "Edited a.ts");
      expect([place.isUnderContent(), place.isStepInContent(), place.isOnNameRow(), lineInFooter()]).toEqual([true, true, true, false]);

      await show(running(ls, narration, edit, detail(3, DetailKind.Text, "Checking.")));
      await Wait.until(() => expect(shownTexts()).toEqual(["Now the edit.", "Checking."]), MarkdownWait.coldImport);
      expect([place.isUnderContent(), place.isStepInContent(), place.isOnNameRow(), lineInFooter()]).toEqual([true, true, true, false]);

      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [ls, narration, edit, detail(3, DetailKind.Text, "Done.")]));
      await Wait.until(() => expect(shownTexts()).toEqual(["Now the edit.", "Done."]), MarkdownWait.coldImport);
      await Wait.until(() => expect(textOf(".activity-label")).toMatch(/^Worked for/u));

      expect([element().querySelector(".activity-step"), element().querySelector(".cancel")]).toEqual([null, null]);
      expect([place.isOnNameRow(), lineInFooter()]).toEqual([true, false]);
    });

    it("keeps its Working line on its name row, puts its always-shown cards first in its content and its live step last while it runs, and its Worked for line on its name row, above its cards and its answer, once it ends, with only a reply's last text shown", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      render(running(ls, narration, edit));
      await frames(() => textOf(".activity-step-title") === "Edited a.ts");
      const card = (): DOMRect => Required.of(one("nol-teamrun-edited-files").closest(".nol-message-part")).getBoundingClientRect();
      const place = new ReplyLinePlace(element);

      expect(card().top - box(".nol-message-header").bottom).toBeLessThanOrEqual(AppearanceFixture.measureLook("space-4"));
      expect([place.isOnNameRow(), place.isStepInContent()]).toEqual([true, true]);
      expect(box(".activity-step").top).toBeGreaterThanOrEqual(card().bottom - 0.5);

      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [ls, narration, edit, detail(3, DetailKind.Text, "Done.")]));
      await Wait.until(() => expect(shownTexts()).toEqual(["Done."]), MarkdownWait.coldImport);

      expect(box(".activity-line").bottom).toBeLessThanOrEqual(box(".nol-markdown-view").top + 0.5);
      expect(box(".activity-line").bottom).toBeLessThanOrEqual(card().top + 0.5);
      expect(place.isOnNameRow()).toBe(true);
      expect(element().querySelector(".nol-message-footer .activity-line")).toBeNull();
    });

    it("keeps its Working line on its name row and its live step at its content's end, at once as only a reply's last text is turned on and off while it works", async () => {
      const footerLine = (): Element | null => element().querySelector(".nol-message-footer .activity-line");
      render(running(ls, narration, edit));
      await frames(() => textOf(".activity-step-title") === "Edited a.ts");
      expect([place.isUnderContent(), place.isStepInContent(), place.isOnNameRow(), footerLine()]).toEqual([true, true, true, null]);

      context.changeSetting(Resources.showLastTextOnlySetting, true);
      fixture.detectChanges();
      await Wait.until(() => expect(shownTexts()).toEqual([]));
      expect([place.isStepInContent(), place.isOnNameRow()]).toEqual([true, true]);
      expect([element().querySelector(".run-toggle"), footerLine()]).toEqual([null, null]);

      context.changeSetting(Resources.showLastTextOnlySetting, false);
      fixture.detectChanges();
      await Wait.until(() => expect(shownTexts()).toEqual(["Now the edit."]), MarkdownWait.coldImport);
      expect([place.isUnderContent(), place.isStepInContent(), place.isOnNameRow(), footerLine()]).toEqual([true, true, true, null]);
    });

    it("keeps its text in view in its place as its next step starts, shows that step on its live line under the text, and keeps the text and the open run before it in place as its answer comes", async () => {
      render(running(ls, narration));
      await Wait.until(() => expect(shownTexts()).toEqual(["Now the edit."]), MarkdownWait.coldImport);
      await click(element().querySelector<HTMLButtonElement>(".run-toggle"));
      const before = box("nol-teamrun-activity-block");
      const textBefore = box(".nol-markdown-view");

      expect(textBefore.top).toBeGreaterThanOrEqual(before.bottom);

      await show(running(ls, narration, edit));
      await frames(() => textOf(".activity-step-title") === "Edited a.ts");
      const runs = [...element().querySelectorAll<HTMLElement>(".run-toggle")];

      expect([shownTexts(), blockTexts(), textOf(".activity-step-title")]).toEqual([["Now the edit."], [], "Edited a.ts"]);
      expect(runs.map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
      expect([textOf(".run-toggle .run-text"), callTitles()]).toEqual(["Listed the folder", []]);
      expect([box("nol-teamrun-activity-block").top, box(".nol-markdown-view").top]).toEqual([before.top, textBefore.top]);
      expect(box(".activity-step").top).toBeGreaterThanOrEqual(box(".nol-markdown-view").bottom - 0.5);

      await show(running(ls, narration, edit, detail(3, DetailKind.Text, "Done.")));
      await Wait.until(() => expect(shownTexts()).toEqual(["Now the edit.", "Done."]), MarkdownWait.coldImport);
      const answer = Required.of([...element().querySelectorAll<HTMLElement>(".nol-markdown-view")].at(-1)).getBoundingClientRect();

      expect(blockTexts()).toEqual([]);
      expect([box("nol-teamrun-activity-block").top, box(".nol-markdown-view").top]).toEqual([before.top, textBefore.top]);
      expect(answer.top).toBeGreaterThanOrEqual(box(".nol-markdown-view").bottom - 0.5);
      expect(box(".activity-step").top).toBeGreaterThanOrEqual(answer.bottom - 0.5);
    });

    it("keeps its text shown and opens or closes no run on its own through its next step and its end, and shows another reply's text the same way", async () => {
      render(running(ls, narration));
      await Wait.until(() => expect(shownTexts()).toEqual(["Now the edit."]), MarkdownWait.coldImport);
      const first = [...element().querySelectorAll(".run-toggle")].map(t => t.getAttribute("aria-expanded"));

      await show(running(ls, narration, edit));
      const stepped = [shownTexts(), [...element().querySelectorAll(".run-toggle")].map(t => t.getAttribute("aria-expanded"))];
      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [ls, narration, edit, detail(3, DetailKind.Text, "Done.")]));
      await Wait.until(() => expect(shownTexts()).toEqual(["Now the edit.", "Done."]), MarkdownWait.coldImport);
      const ended = [...element().querySelectorAll(".run-toggle")].map(t => t.getAttribute("aria-expanded"));
      await show(new Message("m9", "c1", 3, MessageAuthor.Provider, "m1", MessageStatus.Completed, [ls, detail(1, DetailKind.Text, "Then this."), edit,
        detail(3, DetailKind.Text, "Over.")], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp));
      await Wait.until(() => expect(shownTexts()).toEqual(["Then this.", "Over."]), MarkdownWait.coldImport);

      expect([first, stepped, ended, [...element().querySelectorAll(".run-toggle")].map(t => t.getAttribute("aria-expanded"))])
        .toEqual([["false"], [["Now the edit."], ["false"]], ["false"], ["false"]]);
      expect(element().querySelector("nol-teamrun-activity-block")).toBeNull();
    });

    it("shows all the text of a working reply that has called no tool yet, as a finished one does", async () => {
      render(running(detail(0, DetailKind.Text, "Reading the issue."), detail(1, DetailKind.Text, "It asks for one change.")));

      await Wait.until(() => expect(shownTexts()).toEqual(["Reading the issue.", "It asks for one change."]), MarkdownWait.coldImport);
      expect(element().querySelector("nol-teamrun-activity-block")).toBeNull();
    });
  });

  describe("the Chat details settings", () => {
    const wake = detail(0, DetailKind.Note, "Started when the background task `npm test` ended.", { source: "wake", taskId: "t1", command: "npm test" });
    const compaction = detail(0, DetailKind.Note, "Compacted the session after it sat idle.", { source: "wake", idleCompaction: true });
    const step = detail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "t1" });
    const reply = (status: MessageStatus, note: MessageDetail = wake, ran: readonly MessageDetail[] = [step]): Message =>
      new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", status, [note, ...ran, detail(ran.length + 1, DetailKind.Text, "The tests passed.")],
        new Provenance("a1", new RequestedSettings("codex", "gpt-5", "high"), new ObservedSettings("codex", "gpt-5", null, "1.0"), "s1", false, null, null, everyFigure),
        SampleData.timestamp, SampleData.timestamp, status === MessageStatus.Running ? null : new Date(Date.parse(SampleData.timestamp) + 65_000).toISOString());
    const lines = (): (string | null)[] => [textOf(".activity-step-title"), statsButton()?.textContent?.trim() ?? null];
    const expectSameBox = (actual: DOMRect, expected: DOMRect): void => {
      AppearanceFixture.expectPixels(actual.left, expected.left);
      AppearanceFixture.expectPixels(actual.top, expected.top);
      AppearanceFixture.expectPixels(actual.width, expected.width);
      AppearanceFixture.expectPixels(actual.height, expected.height);
    };

    it("shows a running reply's live step and hides its token counts by default, keeping the stats button as an icon", async () => {
      ChatDetails.release(context);
      const fresh = SampleData.createContext();
      fresh.changeSetting(Resources.showLastTextOnlySetting, false);
      ChatDetails.register(fresh);
      render(reply(MessageStatus.Running));
      const running = lines();

      await show(reply(MessageStatus.Completed));

      expect([running, lines(), statsButton()?.getAttribute("aria-label")])
        .toEqual([["Running a command", null], [null, Resources.statsGlyph], Resources.showStatsLabel]);
      ChatDetails.release(fresh);
    });

    it("drops only the live step with its switch off and moves what follows up, preserving its text start and the summary gap", async () => {
      render(reply(MessageStatus.Running, wake, [detail(1, DetailKind.Command, "> ls", { tool: "Bash" }),
        detail(2, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "t1" })]));
      await fixture.whenStable();
      const line = box(".activity-step");
      const next = one(".nol-message-content");
      const text = box(".nol-markdown-view");
      const before = next.getBoundingClientRect();
      const header = box(".nol-message-header");
      const stats = statsButton()?.textContent?.trim() ?? null;

      context.changeSetting(Resources.showLiveStepSetting, false);
      fixture.detectChanges();
      const after = next.getBoundingClientRect();

      expect([element().querySelector(".activity-step"), statsButton()?.textContent?.trim() ?? null]).toEqual([null, stats]);
      AppearanceFixture.expectPixels(after.bottom, before.bottom - line.height - (line.top - text.bottom));
      AppearanceFixture.expectPixels(after.left, before.left);
      expectSameBox(box(".nol-message-header"), header);

      context.changeSetting(Resources.showLiveStepSetting, true);
      fixture.detectChanges();
      expectSameBox(box(".activity-step"), line);
    });

    it.each([["a background task's end", wake], ["an idle compaction", compaction]])("never opens a reply that %s started with why it started, also under an old saved on value",
      async (_name, note) => {
        context.changeSetting("teamrun.showWakeReason", true);
        render(reply(MessageStatus.Completed, note));
        await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view")).toHaveLength(1), MarkdownWait.coldImport);

        expect([element().querySelector(".wake-note"), element().textContent?.includes(note.text)]).toEqual([null, false]);
      });

    it.each([
      new ChatDetailProviderCase("claude", "claude-opus-5", "> npm test", { tool: "Bash", input: { command: "npm test" }, toolUseId: "t1" }, true, true),
      new ChatDetailProviderCase("codex", "gpt-5", "> npm test", { command: "npm test", cwd: "D:\\repo", exitCode: null, status: "inProgress" }, true, true),
      new ChatDetailProviderCase("pi", "model-1", "> npm test", { tool: "bash", input: { command: "npm test" }, toolUseId: "call-1" }, true, false),
      new ChatDetailProviderCase("copilot", "gpt-5", "Run the tests", { toolCallId: "call-1", kind: "execute", status: "in_progress", title: "Run the tests",
        rawInput: { command: "npm test", description: "Run the tests", initial_wait: 30, mode: "sync" }, files: [], tool: "execute" }, true, false),
      new ChatDetailProviderCase("cursor", "auto", "npm test", { toolCallId: "call-1", kind: "execute", status: "in_progress", title: "npm test",
        rawInput: { command: "npm test" }, files: [], tool: "execute" }, false, false),
      new ChatDetailProviderCase("grok", "grok-4", "Execute `npm test`", { toolCallId: "call-1", kind: "execute", status: "in_progress", title: "Execute `npm test`",
        rawInput: { variant: "run", command: "npm test", description: "Run the tests", is_background: false, block_until_ms: 30_000 }, files: [], tool: "execute",
        _meta: { "x.ai/tool": { kind: "run_terminal_command" } } }, true, true),
      new ChatDetailProviderCase("opencode", "big-pickle", "npm test", { toolCallId: "call-1", kind: "execute", status: "in_progress", title: "npm test",
        rawInput: { command: "npm test", description: "Run the tests" }, files: [], tool: "execute" }, false, false),
      new ChatDetailProviderCase("antigravity", "gemini-3-pro", "npm test", { toolCallId: "call-1", kind: "execute", status: "in_progress", title: "npm test",
        rawInput: { CommandLine: "npm test", Cwd: "D:\\repo", NotificationTimeoutSeconds: 0, WaitMsBeforeAsync: 0 }, files: [], tool: "execute" }, false, false),
      ...["muse", "my-agent"].map(provider => new ChatDetailProviderCase(provider, "model-1", "Run npm test", { toolCallId: "call-1", kind: "execute",
        status: "in_progress", title: "Run npm test", rawInput: { command: "npm test" }, files: [], tool: "execute" }, true, false))
    ])("shows $provider's live step from its own step and its token counts where it reports them, each only while its switch is on, and never why it started",
      async ({ provider, model, text, step, reportsTokens, wakes }) => {
        const usage = reportsTokens ? everyFigure : new ReplyUsage(null, null, 0.0213, new ContextUsage(84_000, 200_000, null));
        const made = (status: MessageStatus, details: MessageDetail[]): Message => new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", status, details,
          new Provenance("a1", new RequestedSettings(provider, model, null), new ObservedSettings(provider, model, null, "1.0"), "s1", false, null, null, usage),
          SampleData.timestamp, SampleData.timestamp, status === MessageStatus.Running ? null : new Date(Date.parse(SampleData.timestamp) + 65_000).toISOString());
        const notes = wakes ? [wake] : [];
        const earlier = detail(1, DetailKind.Command, "> ls", { tool: "Bash" });
        const titles = (): string[] => callTitles();
        render(made(MessageStatus.Running, [...notes, earlier, detail(2, DetailKind.Command, text, step)]));
        await fixture.whenStable();
        const shown = textOf(".activity-step-title");
        context.changeSetting(Resources.showLiveStepSetting, false);
        fixture.detectChanges();
        const hidden = element().querySelector(".activity-step");
        context.changeSetting(Resources.showLiveStepSetting, true);
        fixture.detectChanges();
        await show(made(MessageStatus.Running, [...notes, earlier, detail(2, DetailKind.Command, text, step),
          detail(3, DetailKind.Command, "> pwd", { tool: "Bash" })]));
        await click(element().querySelector(".run-toggle"));
        await Wait.until(() => expect(titles()).toHaveLength(2));
        const listed = titles().at(-1);

        await show(made(MessageStatus.Completed, [...notes, earlier, detail(2, DetailKind.Command, text, step), detail(3, DetailKind.Text, "The tests passed.")]));
        const finished = [element().querySelector(".wake-note"), statsButton()?.textContent?.trim() ?? null];
        context.changeSetting(Resources.showTokenCountsSetting, false);
        fixture.detectChanges();

        expect([shown !== null && shown.length > 0, shown, hidden]).toEqual([true, listed, null]);
        expect([finished, [element().querySelector(".wake-note"), statsButton()?.textContent?.trim() ?? null], notes.length]).toEqual([
          [null, reportsTokens ? "260K in · 1.5K out" : "42% context"],
          [null, reportsTokens ? Resources.statsGlyph : "42% context"], wakes ? 1 : 0
        ]);
      });

    it("turns the footer's token counts into the stats icon with their switch off, at once, at the same footer height and start, and the panel keeps the tokens", async () => {
      render(reply(MessageStatus.Completed));
      await fixture.whenStable();
      const tools = box(".nol-message-footer");
      const start = Required.of(statsButton()).getBoundingClientRect().left;
      const time = box(".nol-message-time");

      context.changeSetting(Resources.showTokenCountsSetting, false);
      fixture.detectChanges();
      const button = Required.of(statsButton());

      expect([button.textContent?.trim(), button.getAttribute("aria-label")]).toEqual([Resources.statsGlyph, Resources.showStatsLabel]);
      AppearanceFixture.expectPixels(box(".nol-message-footer").top, tools.top);
      AppearanceFixture.expectPixels(box(".nol-message-footer").height, tools.height);
      AppearanceFixture.expectPixels(button.getBoundingClientRect().left, start);
      expectSameBox(box(".nol-message-time"), time);
      await click(button);
      await Wait.until(() => expect(panel()?.textContent).toContain(Resources.tokensInLabel));
      expect(panel()?.textContent).toContain(Resources.tokensOutLabel);
    });
  });

  describe("the latest step under a collapsed Working line", () => {
    const line = (): HTMLElement | null => element().querySelector<HTMLElement>(".activity-step");
    const stepTitle = (): string | null => textOf(".activity-step-title");
    const glyph = (): string | null => textOf(".activity-step-glyph");
    const ls = detail(1, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash", title: "Listed the folder" });
    const edit = detail(2, DetailKind.FileChange, "Edit: D:\\other\\a.ts", { tool: "Edit", title: "Edited D:\\other\\a.ts", input: { file_path: "D:\\other\\a.ts", old_string: "a", new_string: "b" } });
    const running = (...details: MessageDetail[]): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Running, details);

    it("shows the step's icon and title in muted text while the turn runs, with no border, status or chevron", async () => {
      render(running(ls));

      expect([glyph(), stepTitle()]).toEqual([Resources.stepGlyphs[StepCategory.Command], "Listed the folder"]);
      const style = getComputedStyle(one(".activity-step"));
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = "var(--nol-text-muted)";
      expect(style.color).toBe(getComputedStyle(probe).color);
      probe.remove();
      expect(style.borderTopWidth).toBe("0px");
      expect(one(".activity-step").querySelector(".activity-chevron, nol-chip, .nol-tool-call-status")).toBeNull();
      expect([getComputedStyle(one(".step-live-toggle")).borderTopWidth, getComputedStyle(one(".step-live-toggle")).color]).toEqual(["0px", style.color]);
    });

    it("holds an empty line hidden from assistive technology before the first step, keeps the last step between two steps, and has none once the turn ends", async () => {
      render(running());
      expect([line()?.textContent?.trim(), line()?.getAttribute("aria-hidden")]).toEqual(["", "true"]);
      expect(element().querySelector(".activity-line .activity-dot")).not.toBeNull();

      await show(running(ls));
      const shown = line();
      await frames(() => stepTitle() === "Listed the folder");
      expect(stepTitle()).toBe("Listed the folder");

      await show(running(ls, detail(2, DetailKind.Text, "Now the edit.")));
      expect([line(), stepTitle()]).toEqual([shown, "Listed the folder"]);

      await show(running(ls, detail(2, DetailKind.Text, "Now the edit."), detail(3, DetailKind.Command, "> pwd", { tool: "Bash", title: "Check the working folder" })));
      await frames(() => stepTitle() === "Check the working folder");
      expect([line(), stepTitle()]).toEqual([shown, "Check the working folder"]);

      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [ls]));
      expect(line()).toBeNull();
    });

    it("holds nothing in the chat list as the line appears on a reply wholly above the view, where the list keeps the rows in view itself", async () => {
      const held: Element[] = [];
      const rows: IRowReveal = { isReaderAtEnd: signal(true), moves: signal(0), revealAt: () => undefined, placeAt: () => undefined, revealPart: () => undefined, holdPart: (_index, part) => held.push(part) };
      TestBed.configureTestingModule({ providers: [{ provide: ScrollReveal.rows, useValue: rows }] });
      render(running());
      const view = document.body.appendChild(document.createElement("div"));
      view.classList.add("nol-virtual-list-viewport");
      view.style.cssText = "height: 200px; overflow: auto";
      const below = document.createElement("div");
      below.style.height = "4000px";
      view.append(element(), below);
      view.scrollTop = element().getBoundingClientRect().bottom - view.getBoundingClientRect().top + 400;

      await show(running(ls));

      expect(line()?.getBoundingClientRect().bottom).toBeLessThan(view.getBoundingClientRect().top);
      expect(element().getBoundingClientRect().bottom).toBeLessThan(view.getBoundingClientRect().top);
      expect(held).toEqual([]);
      view.remove();
    });

    it("holds the part a reader is on under a finished reply's Worked for line in the chat list as the reply works again while they read inside it, with only a reply's last text shown",
      async () => {
        const held: Element[] = [];
        const rows: IRowReveal = { isReaderAtEnd: signal(true), moves: signal(0), revealAt: () => undefined, placeAt: () => undefined, revealPart: () => undefined, holdPart: (_index, part) => held.push(part) };
        TestBed.configureTestingModule({ providers: [{ provide: ScrollReveal.rows, useValue: rows }] });
        context.changeSetting(Resources.showLastTextOnlySetting, true);
        const text = detail(2, DetailKind.Text, Array.from({ length: 12 }, (_, index) => `Paragraph ${index + 1}`).join("\n\n"));
        render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [ls, text]));
        const view = document.body.appendChild(document.createElement("div"));
        view.classList.add("nol-virtual-list-viewport");
        view.style.cssText = "height: 200px; overflow: auto";
        const below = document.createElement("div");
        below.style.height = "4000px";
        view.append(element(), below);
        await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view p")).toHaveLength(12), MarkdownWait.coldImport);
        const workLine = one(".activity-line");
        view.scrollTop += workLine.getBoundingClientRect().bottom - view.getBoundingClientRect().top + 40;
        const top = view.getBoundingClientRect().top;
        const isLineAbove = workLine.getBoundingClientRect().bottom <= top;
        const read = [...element().querySelectorAll("*")].find(t => t.getBoundingClientRect().height > 0 && t.getBoundingClientRect().bottom > top
          && (workLine.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);

        await show(running(ls, text));

        expect([isLineAbove, Object.isUndefined(read), held]).toEqual([true, false, [read]]);
        view.remove();
      });

    it("shows the newest of several running steps", async () => {
      render(running(detail(1, DetailKind.Command, "> first", { tool: "Bash", toolUseId: "t1" }), detail(2, DetailKind.Command, "> second", { tool: "Bash", toolUseId: "t2" }), edit));

      expect([glyph(), stepTitle()]).toEqual([Resources.stepGlyphs[StepCategory.Edit], "Edited a.ts"]);
    });

    it("names the newest step not yet ended while an older one runs, and the last step once all have ended", async () => {
      const build = detail(1, DetailKind.Command, "> build", { tool: "Bash", title: "Build the app", toolUseId: "t1" });
      const read = detail(2, DetailKind.Note, "Read: a", { tool: "Read", title: "Read a", toolUseId: "t2" });
      const readDone = detail(3, DetailKind.Note, "text", { toolUseId: "t2", isError: false });
      render(running(build, read));
      expect(stepTitle()).toBe("Read a");

      await show(running(build, read, readDone));
      expect([glyph(), stepTitle()]).toEqual([Resources.stepGlyphs[StepCategory.Command], "Build the app"]);

      await show(running(build, read, readDone, detail(4, DetailKind.Note, "done", { toolUseId: "t1", isError: false })));
      expect(stepTitle()).toBe("Read a");
    });

    it("names a running sub-agent over a newer one that has ended", async () => {
      const agent = (sequence: number, name: string, status: SubAgentStatus): MessageDetail =>
        detail(sequence, DetailKind.SubAgent, name, new SubAgent(`t${sequence}`, null, name, null, status, false).toJson());
      render(running(agent(1, "Slow", SubAgentStatus.Running), agent(2, "Quick", SubAgentStatus.Running)));
      expect(stepTitle()).toBe("Quick");

      await show(running(agent(1, "Slow", SubAgentStatus.Running), agent(2, "Quick", SubAgentStatus.Completed)));
      expect(stepTitle()).toBe("Slow");
    });

    it("offers a cut title's whole text in a tooltip", async () => {
      const long = "Check the build and its dependencies ".repeat(30).trimEnd();
      render(running(detail(1, DetailKind.Command, "make", { tool: "Bash", title: long })));
      const title = one(".activity-step-title");

      await userEvent.hover(title);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe(long));
      await userEvent.unhover(title);
    });

    it("titles a thought as the list does, by its latest sentence and with the list's word when it has none", async () => {
      render(running(detail(1, DetailKind.Reasoning, "First I looked.\n\nNow I weigh it. Then more.")));
      expect([glyph(), stepTitle()]).toEqual([Resources.stepGlyphs[StepCategory.Thought], "Now I weigh it."]);

      await show(running(detail(1, DetailKind.Reasoning, " ")));
      await frames(() => stepTitle() === Resources.thinkingLabel);
      expect(stepTitle()).toBe(Resources.thinkingLabel);
    });

    it("streams a new step's title in from its first letter a little each frame, the way the reply's text comes", async () => {
      const make = detail(2, DetailKind.Command, "> make all", { tool: "Bash", title: "Build all targets" });
      render(running(ls));
      expect(stepTitle()).toBe("Listed the folder");

      await show(running(ls, make));
      const seen = [Required.of(stepTitle())];
      await frames(() => {
        const title = Required.of(stepTitle());
        if (title !== seen.at(-1))
          seen.push(title);
        return title === "Build all targets";
      });
      expect(seen[0]?.length).toBeLessThan("Build all targets".length);
      expect(seen.length).toBeGreaterThan(2);
      expect(seen.every((title, index) => "Build all targets".startsWith(title) && title.length > (index === 0 ? 0 : Required.of(seen[index - 1]).length))).toBe(true);
      expect(seen.at(-1)).toBe("Build all targets");
    });

    it("shows whole a step it showed before when that step is the latest again, and every new step under reduced motion", async () => {
      const build = detail(1, DetailKind.Command, "> build", { tool: "Bash", title: "Build the app", toolUseId: "t1" });
      const read = detail(2, DetailKind.Note, "Read: a", { tool: "Read", title: "Read a", toolUseId: "t2" });
      const readDone = detail(3, DetailKind.Note, "text", { toolUseId: "t2", isError: false });
      render(running());
      await show(running(build));
      await frames(() => stepTitle() === "Build the app");
      await show(running(build, read));
      await frames(() => stepTitle() === "Read a");

      await show(running(build, read, readDone));
      expect(stepTitle()).toBe("Build the app");

      await EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce");
      try {
        await Wait.until(() => expect(TestBed.inject(MotionPreferenceService).reduced()).toBe(true));
        await show(running(build, read, readDone, detail(4, DetailKind.Command, "> make all", { tool: "Bash", title: "Build all targets", toolUseId: "t4" })));
        expect(stepTitle()).toBe("Build all targets");
      }
      finally {
        await EmulatedMediaFixture.resetAsync();
      }
    });

    it("gives the open live step the same runs with each new version of the message", () => withTerminals(async () => {
      render(running(ls));
      await click(one(".step-live-toggle"));
      const read = (): readonly unknown[] => {
        const block: unknown = fixture.debugElement.query(By.css(".live-step-card")).componentInstance;
        return block instanceof ActivityBlockComponent ? [block.runBlocks(), block.runStates()] : [];
      };
      const first = read();
      await show(running(ls));

      expect(first).toEqual([new Map(), new Map()]);
      expect(read().map((t, i) => t === first[i])).toEqual([true, true]);
    }));

    it("has no row while its only step runs, then holds each finished step, and stays open above the latest step as steps join", async () => {
      const pwd = detail(3, DetailKind.Command, "> pwd", { tool: "Bash", title: "Check the working folder" });
      const titles = (): string[] => callTitles();
      render(running(ls));
      expect([element().querySelector(".run-toggle"), stepTitle()]).toEqual([null, "Listed the folder"]);

      await show(running(ls, edit));
      await frames(() => stepTitle() === "Edited a.ts");
      expect([textOf(".run-toggle .run-text"), one(".run-toggle").getAttribute("aria-expanded")]).toEqual(["Listed the folder", "false"]);
      await click(one(".run-toggle"));
      expect(stepTitle()).toBe("Edited a.ts");

      await show(running(ls, edit, pwd));
      await frames(() => stepTitle() === "Check the working folder");
      expect([textOf(".run-toggle .run-text"), one(".run-toggle").getAttribute("aria-expanded")]).toEqual(["Ran 1 command, edited 1 file", "true"]);
      expect(titles()).toEqual(["Listed the folder", "Edited a.ts"]);

      await click(one(".run-toggle"));
      expect(element().querySelector("nol-teamrun-activity-block")).toBeNull();
      expect(stepTitle()).toBe("Check the working folder");
    });

    it("keeps the line with the latest step while an earlier run and the live run are open", async () => {
      render(running(ls, detail(2, DetailKind.Text, "Now the edit."), detail(3, DetailKind.Command, "> pwd", { tool: "Bash", title: "Check the working folder" }),
        detail(4, DetailKind.Command, "> make all", { tool: "Bash", title: "Build all targets" })));
      await frames(() => stepTitle() === "Build all targets");
      const toggles = [...element().querySelectorAll<HTMLElement>(".run-toggle")];

      await click(toggles[0] ?? null);
      expect(toggles.map(t => t.getAttribute("aria-expanded"))).toEqual(["true", "false"]);
      expect([toggles.map(t => t.querySelector(".run-text")?.textContent), callTitles()]).toEqual([["Listed the folder", "Check the working folder"], []]);
      expect(stepTitle()).toBe("Build all targets");

      await click(toggles[1] ?? null);
      expect([toggles.map(t => t.getAttribute("aria-expanded")), stepTitle()]).toEqual([["true", "true"], "Build all targets"]);
    });

    it("sets the icon at its content's start edge, 1rem wide, centred on its title, under its name row, after its own dot, and the step inside, in rem", async () => {
      render(running(ls));
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const icon = box(".activity-step-glyph");

      expect(icon.left).toBeCloseTo(box(".nol-message-content").left, 1);
      expect(box(".activity-line .name-dot").bottom).toBeLessThanOrEqual(box(".nol-message-content").top + 0.5);
      expect(DotGap.ofRem(one(".live-mark"), icon.left)).toBeCloseTo(DotGap.rems, 2);
      expect(box(".activity-step-title").left).toBeGreaterThanOrEqual(icon.right - 0.5);
      expect(box(".activity-step").bottom).toBeLessThanOrEqual(Math.min(box(".nol-message-content").bottom, box(".nol-message-footer").top) + 0.5);
      expect(Math.abs(middleOf(icon) - middleOf(box(".activity-step-title")))).toBeLessThanOrEqual(1);
      expect(icon.width / rem).toBeCloseTo(1, 2);
    });

    it("draws the icon at the icon's size where the spinner's is another, in a step that opens and in one that doesn't", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      onTestFinished(() => AppearanceFixture.reset());
      const sizes = (selector: string): readonly number[] => {
        const icon = one(`${selector} .activity-step-glyph`);
        return [icon.getBoundingClientRect().width, Number.parseFloat(getComputedStyle(icon).fontSize)];
      };
      const icon = AppearanceFixture.measureLook("icon");
      render(running(ls));
      const opens = sizes(".step-live-toggle");
      fixture.destroy();
      render(running(detail(0, DetailKind.Reasoning, "Checking the build.")));
      const plain = sizes(".step-live-words");

      expect(icon).not.toBe(AppearanceFixture.measureLook("spinner"));
      for (const size of [...opens, ...plain])
        AppearanceFixture.expectPixels(size, icon);
    });

    it("keeps a long title on one line, cut with an ellipsis inside the reply, with the whole title still in the page", async () => {
      const long = "Check the build and its dependencies ".repeat(30).trimEnd();
      render(running(detail(1, DetailKind.Command, "make", { tool: "Bash", title: long })));
      const title = one(".activity-step-title");

      expect(title.textContent).toBe(long);
      expect(getComputedStyle(title).textOverflow).toBe("ellipsis");
      expect(title.scrollWidth).toBeGreaterThan(title.clientWidth);
      expect(box(".activity-step").height).toBeCloseTo(Number.parseFloat(getComputedStyle(title).lineHeight), 0);
      expect(box(".activity-step").right).toBeLessThanOrEqual(element().getBoundingClientRect().right + 0.5);
      expect(box(".activity-step-title").right).toBeLessThanOrEqual(box(".activity-step").right + 0.5);
    });
  });

  it("starts a working reply's line with the dot of running work, amber while it asks the person, hidden from assistive technology", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 1)));
    const working = [one(".activity-line .activity-dot").matches(".running-dot:not(.waiting)"), one(".activity-dot").getAttribute("aria-hidden"),
      one(".activity-dot").getBoundingClientRect().width, one(".activity-dot").getBoundingClientRect().height];

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval, steps.slice(0, 1)));
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

    expect(working).toEqual([true, "true", rem * 0.375, rem * 0.375]);
    expect(one(".activity-line .activity-dot").matches(".running-dot.waiting")).toBe(true);
  });

  it.each([true, false])("starts the words of a reply's own line at one place while it works and once it ends, with only the last text shown %s",
    async isLastTextOnly => {
    context.changeSetting(Resources.showLastTextOnlySetting, isLastTextOnly);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 2)));
    fixture.componentRef.setInput("replyRow", 0);
    await fixture.whenStable();
    const words = (): HTMLElement => one(".activity-line:not(.name-work) :is(.activity-text, .activity-label)");
    const started = words().getBoundingClientRect().left;
    const gaps = [...element().querySelectorAll<HTMLElement>(".activity-line:not(.name-work) .running-dot")].map(t => DotGap.ofRem(t, started));
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps.slice(0, 2)));

    expect([element().querySelectorAll(".running-dot").length, words().getBoundingClientRect().left]).toEqual([0, started]);
    expect(gaps).toHaveLength(isLastTextOnly ? 1 : 0);
    for (const gap of gaps)
      expect(gap).toBeCloseTo(DotGap.rems, 2);
  });

  it("keeps a working reply's line on its name row, shows its time once, shows its only step on its live line with the working dot while it runs and closed until asked after it ends, and runs its clock until it ends", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 1)));

    expect(textOf(".activity-label")).toBe("Working for 12s");
    expect([element().querySelector(".run-toggle"), element().querySelector("nol-teamrun-activity-block"), textOf(".activity-step-title")])
      .toEqual([null, null, "Listed the folder"]);
    const times = (time: string): number => Required.of(element().textContent).split(time).length - 1;
    expect(element().querySelectorAll(".activity-step .running-dot")).toHaveLength(1);
    expect(element().querySelectorAll(".running-dot")).toHaveLength(1);
    expect(times("12s")).toBe(1);

    clock.advance(2_000);
    fixture.detectChanges();
    expect(textOf(".activity-label")).toBe("Working for 14s");
    expect(times("14s")).toBe(1);
    expect(clock.running).toBe(1);
    expect(clock.intervals).toEqual([Resources.clockIntervalMilliseconds]);

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps.slice(0, 1)));
    expect(textOf(".activity-label")).toBe("Worked for 1s");
    expect(element().querySelector(".activity-dot")).toBeNull();
    expect([element().querySelector(".run-toggle")?.getAttribute("aria-expanded"), element().querySelector("nol-teamrun-activity-block")]).toEqual(["false", null]);
    await click(element().querySelector(".run-toggle"));
    expect(element().querySelectorAll("nol-teamrun-activity-block")).toHaveLength(1);
    expect([element().querySelector(".cancel"), footerEnd()]).toEqual([null, ["stats"]]);
    expect(clock.running).toBe(0);
  });

  it("opens only the folded run that holds the step the Sub-agents view names, leaving the run before it folded", async () => {
    const agent = new SubAgent("ta", "Explore", "Find where plans are stored", "Haiku 5.5", SubAgentStatus.Completed, false, 2, 1200);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Command, "> ls", { tool: "Bash" }), detail(1, DetailKind.Text, "Looking."),
      new MessageDetail(2, DetailKind.SubAgent, agent.description, agent.toJson(), SampleData.timestamp), detail(3, DetailKind.Text, "Done.")]));
    await Wait.until(() => expect(element().querySelectorAll(".run-toggle")).toHaveLength(2));
    const folded = [...element().querySelectorAll(".run-toggle")].map(t => t.getAttribute("aria-expanded"));

    fixture.componentRef.setInput("revealsStep", 2);
    fixture.componentRef.setInput("flashStart", new Date());
    await fixture.whenStable();
    fixture.detectChanges();

    expect(folded).toEqual(["false", "false"]);
    expect([...element().querySelectorAll(".run-toggle")].map(t => t.getAttribute("aria-expanded"))).toEqual(["false", "true"]);
    expect(element().querySelectorAll("nol-teamrun-activity-block")).toHaveLength(1);
    expect(one("nol-teamrun-activity-block").querySelector('[data-step="2"]')).not.toBeNull();
  });

  it("brings a step asked for into view where it stands: in its own row that doesn't open, and opened on the line of what the reply does now", async () => {
    const revealed: string[] = [];
    const rows: IRowReveal = { isReaderAtEnd: signal(true), moves: signal(0), revealAt: () => undefined, placeAt: () => undefined, revealPart: (index, part) => {
      if (part instanceof HTMLElement)
        revealed.push(`${index}:${part.dataset["step"]}`);
    }, holdPart: () => undefined };
    TestBed.configureTestingModule({ providers: [{ provide: ScrollReveal.rows, useValue: rows }] });
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Reasoning, "One idea."), detail(1, DetailKind.Text, "Done.")]));
    fixture.componentRef.setInput("revealsStep", 0);
    fixture.componentRef.setInput("flashStart", new Date());
    await Wait.until(() => expect(revealed).toEqual([`${SampleData.reply.sequence}:0`]));
    expect([textOf(".run-note"), element().querySelector("nol-teamrun-activity-block")]).toEqual(["One idea.", null]);

    fixture.destroy();
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Command, "> npm test", { tool: "Bash" })]));
    fixture.componentRef.setInput("revealsStep", 0);
    fixture.componentRef.setInput("flashStart", new Date());
    await Wait.until(() => expect(element().querySelectorAll(".live-step-card")).toHaveLength(1));
    expect([element().querySelector(".run-toggle"), one(".step-live-toggle").getAttribute("aria-expanded")]).toEqual([null, "true"]);
  });

  it("opens a working reply's latest thought when it is asked for while its line cuts it, and leaves it as it is while the line says it whole", async () => {
    const thought = "Checking how the build finds its settings before the tests start.";
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Reasoning, thought)]));
    fixture.componentRef.setInput("revealsStep", 0);
    fixture.componentRef.setInput("flashStart", new Date());
    await fixture.whenStable();
    expect([textOf(".activity-step-title"), element().querySelector(".step-live-toggle"), element().querySelector(".live-step-card")]).toEqual([thought, null, null]);

    fixture.destroy();
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Reasoning, thought)]));
    element().style.width = "12rem";
    await Wait.until(() => expect(element().querySelector(".step-live-toggle")).not.toBeNull());
    fixture.componentRef.setInput("revealsStep", 0);
    fixture.componentRef.setInput("flashStart", new Date());
    await Wait.until(() => expect(one(".step-live-toggle").getAttribute("aria-expanded")).toBe("true"));
    expect(element().querySelectorAll(".live-step-card")).toHaveLength(1);
  });

  it("keeps a step closed once the person closes it in its open run, when the next step starts", async () => {
    const ls = detail(0, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash", title: "Listed the folder" });
    const test = detail(1, DetailKind.Command, "> npm test", { tool: "Bash", title: "Run the tests" });
    const build = detail(2, DetailKind.Command, "> npm run build", { tool: "Bash", title: "Build the app" });
    const deploy = detail(3, DetailKind.Command, "> npm run deploy", { tool: "Bash", title: "Deploy the app" });
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [ls, test, build]));
    fixture.componentRef.setInput("revealsStep", 1);
    fixture.componentRef.setInput("flashStart", new Date());
    const rows = new CallRows(element(), CallRows.listed);
    await Wait.until(() => expect(rows.opened()).toEqual(["false", "true"]));
    fixture.componentRef.setInput("flashStart", null);
    await fixture.whenStable();

    await click(rows.toggle(1));
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [ls, test, build, deploy]));

    expect([one(".run-toggle").getAttribute("aria-expanded"), rows.opened()]).toEqual(["true", ["false", "false", "false"]]);
  });

  it("opens the list that holds a short thought asked for, and leaves the thought as it is, since its row says it whole", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Reasoning, "One idea."),
      detail(1, DetailKind.Command, "> ls", { tool: "Bash" }), detail(2, DetailKind.Text, "Done.")]));
    await Wait.until(() => expect(element().querySelectorAll(".run-toggle")).toHaveLength(1));
    fixture.componentRef.setInput("revealsStep", 0);
    fixture.componentRef.setInput("flashStart", new Date());
    await Wait.until(() => expect(one(".run-toggle").getAttribute("aria-expanded")).toBe("true"));
    await fixture.whenStable();

    expect([one('[data-step="0"] .call-row').getAttribute("aria-expanded"), textOf('[data-step="0"] .call-title')]).toEqual([null, "One idea."]);
  });

  it("leaves every run folded and every text in its place when a search hit's words are in one of a reply's texts", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "First a look."), detail(1, DetailKind.Command, "> ls", { tool: "Bash" }),
      detail(2, DetailKind.Text, "Done.")]));
    await Wait.until(() => expect(ReplyTexts.outsideSteps(element())).toEqual(["First a look.", "Done."]), MarkdownWait.coldImport);

    fixture.componentRef.setInput("revealsText", "first a look");
    fixture.componentRef.setInput("flashStart", new Date());
    await fixture.whenStable();
    fixture.detectChanges();

    expect([...element().querySelectorAll(".run-toggle")].map(t => t.getAttribute("aria-expanded"))).toEqual(["false"]);
    expect(element().querySelector("nol-teamrun-activity-block")).toBeNull();
    expect(ReplyTexts.outsideSteps(element())).toEqual(["First a look.", "Done."]);
  });

  it("opens Worked for when a search hit's words are in a text folded under it, and keeps it folded for words no text holds, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "First a look."), detail(1, DetailKind.Command, "> ls", { tool: "Bash" }),
      detail(2, DetailKind.Text, "Done.")]));
    await Wait.until(() => expect(ReplyTexts.outsideSteps(element())).toEqual(["Done."]), MarkdownWait.coldImport);

    fixture.componentRef.setInput("revealsText", "words no text holds");
    fixture.componentRef.setInput("flashStart", new Date());
    await fixture.whenStable();
    fixture.detectChanges();
    expect([one(".activity-toggle").getAttribute("aria-expanded"), element().querySelector("nol-teamrun-activity-block")]).toEqual(["false", null]);

    fixture.componentRef.setInput("revealsText", " FIRST a ");
    fixture.componentRef.setInput("flashStart", new Date(Date.now() + 1000));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(one(".activity-toggle").getAttribute("aria-expanded")).toBe("true");
    await Wait.until(() => expect(ReplyTexts.outsideSteps(element())).toEqual(["First a look.", "Done."]), MarkdownWait.coldImport);
  });

  it("keeps the open steps as they are when the Sub-agents view asks again for a sub-agent the activity already shows", async () => {
    const agent = new SubAgent("ta", "Explore", "Find where plans are stored", "Haiku 5.5", SubAgentStatus.Completed, false, 2, 1200);
    const remembered = vi.spyOn(store(), "rememberMessageControls");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Looking."),
      new MessageDetail(1, DetailKind.SubAgent, agent.description, agent.toJson(), SampleData.timestamp), detail(2, DetailKind.Text, "Done.")]));
    fixture.componentRef.setInput("revealsStep", 1);
    fixture.componentRef.setInput("flashStart", new Date());
    await fixture.whenStable();
    const controls = Required.of(remembered.mock.lastCall)[1];
    const open = controls.expansion.activity();

    fixture.componentRef.setInput("flashStart", new Date(Date.now() + 1000));
    await fixture.whenStable();

    expect([...open]).toEqual([1]);
    expect(controls.expansion.activity()).toBe(open);
  });

  it("streams a working reply's text under its Stop on its name row, holding back an emphasis still open", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "Checking the build **now")]));

    await Wait.until(() => expect(one("nol-markdown-view").innerText.trim()).toBe("Checking the build"), MarkdownWait.coldImport);
    expect(box(".name-work .cancel").bottom).toBeLessThanOrEqual(box("nol-markdown-view").top + 0.5);
  });

  for (const paced of [new PaceCase("", 0), new PaceCase(", also when each frame takes 80 ms, as on a loaded runner", 80)])
    it(`reveals a working reply's text at the streaming pace in the kit's bursts at least 48 ms apart, between batches six frames apart, never taking back what showed, and keeps its paragraphs' elements${paced.pace}`, async () => {
      const words = Array.from({ length: 80 }, (_, index) => `word${index}`).join(" ");
      const first = "The first paragraph.";
      const reply = (length: number): Message =>
        SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, `${first}\n\n${words.slice(0, length)}`)]);
      const arrivedOf = (length: number): number => first.length + words.slice(0, length).trimEnd().length;
      const visibleOf = (node: Node): string => [...node.childNodes]
        .map(t => t instanceof Text ? t.data : t instanceof HTMLElement && !t.hidden ? visibleOf(t) : "").join("");
      const hides = (name: string, range: AbstractRange): boolean =>
        !Object.isNull(range.startContainer.parentElement) && getComputedStyle(range.startContainer.parentElement, `::highlight(${name})`).color === "rgba(0, 0, 0, 0)";
      const shownOf = (view: HTMLElement): number => visibleOf(view).length - [...CSS.highlights.keys()]
        .flatMap(name => [...Required.of(CSS.highlights.get(name))].filter((t): t is Range => t instanceof Range && view.contains(t.startContainer) && hides(name, t)))
        .reduce((sum, t) => sum + t.toString().length, 0);
      render(reply(40));
      await Wait.until(() => expect(element().querySelectorAll("nol-markdown-view p")).toHaveLength(2), MarkdownWait.coldImport);
      const view = one("nol-markdown-view");
      const paragraphs = [...view.querySelectorAll("p")];
      const frames: SampledFrame[] = [];
      let rendered: number | undefined = arrivedOf(40);
      const sample = (time: number): void => {
        frames.push(new SampledFrame(time, shownOf(view), rendered));
        while (performance.now() < time + paced.loadedFrame)
          continue;
        frame = requestAnimationFrame(sample);
      };
      let frame = requestAnimationFrame(sample);

      try {
        const waitStart = performance.now();
        await Wait.until(() => expect(frames.length).toBeGreaterThanOrEqual(2), { timeout: FrameWait.hangGuard });
        expect(frames.slice(0, 2).map(t => t.shown), `The first two sampled frames show all ${arrivedOf(40)} arrived characters, as the kit shows a working reply's first text at once; `
          + `text ${JSON.stringify(visibleOf(view))}; highlights ${JSON.stringify([...CSS.highlights.keys()].map(name => [name, [...Required.of(CSS.highlights.get(name))].map(t => t.toString())]))}; `
          + `frames as [ms from the wait, shown, arrived] ${JSON.stringify(frames.map(t => [Math.round(t.time - waitStart), t.shown, t.arrived]))}`).toEqual([arrivedOf(40), arrivedOf(40)]);
        for (const length of [140, 240, 340]) {
          rendered = undefined;
          await show(reply(length));
          rendered = arrivedOf(length);
          const sampled = frames.length;
          await Wait.until(() => expect(frames.length).toBeGreaterThanOrEqual(sampled + 6), { timeout: FrameWait.hangGuard });
        }
        await Wait.until(() => expect(frames.at(-1)?.shown).toBe(frames.at(-1)?.arrived), { timeout: FrameWait.hangGuard });
      }
      finally {
        cancelAnimationFrame(frame);
      }

      const step = (left: number, elapsed: number): number => Math.min(left, Math.max(left * (1 - Math.exp(-elapsed / 250)), 40 * elapsed / 1_000));
      const burst = 48;
      const timeAt = (index: number): number => Required.of(frames[index]).time;
      const shownAt = (index: number): number => Required.of(frames[index]).shown;
      const lastBefore = (isOne: (sampled: SampledFrame, before: SampledFrame) => boolean): ((index: number) => number) => {
        let last = -1;
        const places = frames.map((sampled, index) => {
          const place = last;
          const before = frames[index - 1];
          if (!Object.isUndefined(before) && isOne(sampled, before))
            last = index;
          return place;
        });
        return index => Required.of(places[index]);
      };
      const lastShowing = lastBefore((sampled, before) => sampled.shown !== before.shown);
      const lastArrival = lastBefore((sampled, before) => sampled.arrived !== before.arrived);
      const batchStart = lastBefore((sampled, before) => sampled.arrived !== before.arrived && !Object.isUndefined(before.arrived));
      const sinceBase = (index: number, base: number): BurstSince[] =>
        [new BurstSince(base, timeAt(index) - timeAt(base)), new BurstSince(base, timeAt(index - 1) - timeAt(base - 1))];
      const sinceBursts = (index: number): BurstSince[] => [lastShowing(index), lastArrival(index), lastArrival(index) + 1]
        .filter(t => t > 0 && t < index).flatMap(t => sinceBase(index, t));
      const steady = frames.flatMap((sampled, index) => {
        const time = sampled.time;
        const shown = sampled.shown;
        const arrived = sampled.arrived;
        const before = frames[index - 1];
        if (index < 4 || Object.isUndefined(arrived) || frames.slice(index - 4, index).some(t => t.arrived !== arrived) || Object.isUndefined(before))
          return [];
        const fits = shown === before.shown
          ? shown === arrived || sinceBursts(index).some(t => t.elapsed < burst)
          : sinceBursts(index).some(t => Math.abs(shown - shownAt(t.base) - step(arrived - shownAt(t.base), t.elapsed)) <= 1);
        return [new SteadyFrame(time - before.time, fits ? "fits" : `frame ${index} showed ${shown - before.shown} of ${arrived - before.shown} left`)];
      });
      const steadyTime = steady.reduce((sum, t) => sum + t.elapsed, 0);
      const fast = frames.flatMap((sampled, index) => {
        const shown = sampled.shown;
        const arrived = sampled.arrived;
        const before = frames[index - 1];
        const base = lastShowing(index) > 0 ? lastShowing(index) : batchStart(index);
        return index < 2 || base < 1 || Object.isUndefined(before) || Object.isUndefined(arrived) || shown === before.shown
          || sinceBase(index, base).some(t => shown - shownAt(base) <= step(arrived - shownAt(base), t.elapsed) + 1) ? [] :
          [`frame ${index} showed ${shown - before.shown} of ${arrived - before.shown} left`];
      });
      const last = frames.findLastIndex(t => (t.arrived ?? t.shown) - t.shown >= 6);
      const ended = frames.findIndex((t, index) => index > last && t.shown === t.arrived);
      const changed = frames.findLastIndex((t, index) => index > 0 && index <= last && t.shown !== shownAt(index - 1));
      const start = changed > 0 ? changed : last;
      const lastFrame = frames[last];
      const endedFrame = frames[ended];

      expect(frames.every((t, index) => index === 0 || t.shown >= shownAt(index - 1))).toBe(true);
      expect(steadyTime, `${steady.length} steady frames over ${Math.round(steadyTime)} ms`).toBeGreaterThan(1_000 / 3);
      expect(steady.map(t => t.verdict).filter(t => t !== "fits")).toEqual([]);
      expect(fast).toEqual([]);
      if (Object.isUndefined(lastFrame) || Object.isUndefined(endedFrame))
        throw new PartReadError(`The reply never showed all it had: ${frames.length} frames, the last with 6 or more characters left at ${last}, all shown at ${ended}.`);
      const left = (lastFrame.arrived ?? lastFrame.shown) - lastFrame.shown;
      const tails = [0, 1].map(t => timeAt(ended - t) - timeAt(start - t));
      const gap = Math.max(...frames.slice(start - 1, ended + 1).map((t, index, all) => index === 0 ? 0 : t.time - Required.of(all[index - 1]).time));
      expect(tails.filter(t => t >= (left - 1) * 25 - 5 && t <= left * 25 + gap + burst + 5), `${left} characters took ${tails.join(" or ")} ms`)
        .not.toHaveLength(0);
      expect(view.querySelectorAll("p")[0]).toBe(paragraphs[0]);
      expect(view.querySelectorAll("p")[1]).toBe(paragraphs[1]);
      expect(view.querySelector("p:last-child")?.textContent).toBe(words.slice(0, 340).trimEnd());
    });

  it("leaves no block and no gap for a working reply's text that a background sub-agent's reply emptied, as if the reply never had it", async () => {
    const calls = [detail(1, DetailKind.Command, "> ls", { tool: "Bash" }), detail(3, DetailKind.Note, "read_agent", { tool: "read" })];
    const ends = [detail(0, DetailKind.Text, "Both sub-agents are running."), detail(4, DetailKind.Text, "Neither returned file contents.")];
    const measure = async (details: readonly MessageDetail[]): Promise<number[]> => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, details));
      await Wait.until(() => expect(element().textContent).toContain("Neither returned file contents."), MarkdownWait.coldImport);
      const host = element().getBoundingClientRect();
      return [host.height, ...[...element().querySelectorAll("nol-markdown-view")].map(t => t.getBoundingClientRect().top - host.top)];
    };

    const emptied = await measure([...ends.slice(0, 1), ...calls.slice(0, 1), detail(2, DetailKind.Text, ""), ...calls.slice(1), ...ends.slice(1)]);
    const without = await measure([...ends.slice(0, 1), ...calls, ...ends.slice(1)]);

    expect(emptied).toHaveLength(3);
    expect(without).toHaveLength(3);
    for (let index = 0; index < emptied.length; index++)
      expect(Math.abs(Required.of(emptied[index]) - (without[index] ?? Number.NaN))).toBeLessThan(0.5);
  });

  it("shows a running command on its live line as Running, then in one row once it ends, and marks a non-zero exit failed with its code at its row's end", async () => {
    context.changeSetting(Resources.openFailedStepsSetting, true);
    const command = (text: string, exitCode: number | null, status: string): MessageDetail =>
      detail(0, DetailKind.Command, text, { command: "npm test", cwd: "D:\\repo", exitCode, status });
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [command("$ npm test\n", null, "inProgress")]));
    await fixture.whenStable();
    expect([element().querySelector(".run-toggle"), element().querySelectorAll(".nol-tool-call").length, textOf(".activity-step .step-live-state")])
      .toEqual([null, 0, Resources.liveStepRunningLabel]);

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [command("$ npm test\nFailed to create unified exec process\n(exit -1)", -1, "failed"),
      detail(1, DetailKind.Text, "It can't start.")]));
    const rows = new CallRows(element());
    await Wait.until(() => expect(textOf(".run-toggle .run-ending")).toBe(`· ${Resources.workFailedWord} (exit code -1)`));

    expect([element().querySelectorAll(".calls > li").length, rows.rows().length, one(".run-toggle").getAttribute("aria-expanded")]).toEqual([1, 0, "true"]);
    expect(element().querySelector(".raw-output .nol-tool-call-error")?.getBoundingClientRect().height ?? 0).toBe(0);
  });

  it("opens a lone running step's output from its live line, under the line with no second row for the step, keeps its live status on the line, and closes it again", async () => {
    const command = detail(0, DetailKind.Command, "$ npm test\n", { command: "npm test", cwd: "D:\\repo", exitCode: null, status: "inProgress" });
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [command]));
    await fixture.whenStable();
    const toggle = one(".activity-step .step-live-toggle");
    expect([toggle.getAttribute("aria-expanded"), element().querySelector(".run-toggle")]).toEqual(["false", null]);

    await click(toggle);
    await Wait.until(() => expect(element().querySelectorAll(".live-step-card .call-body")).toHaveLength(1));
    expect([toggle.getAttribute("aria-expanded"), element().querySelectorAll(".calls > li").length, element().querySelectorAll(".live-step-card .call-row").length,
      element().querySelector(".step-move"), textOf(".activity-step .step-live-state")]).toEqual(["true", 1, 0, null, Resources.liveStepRunningLabel]);
    expect(box("nol-teamrun-activity-block").top).toBeGreaterThanOrEqual(box(".activity-step").bottom - 0.5);

    await click(toggle);
    expect([toggle.getAttribute("aria-expanded"), element().querySelector("nol-teamrun-activity-block")]).toEqual(["false", null]);
  });

  it.each([
    new FinishedStepCase("its reply ends", false, false, MessageStatus.Completed),
    new FinishedStepCase("its folded reply ends", true, false, MessageStatus.Completed),
    new FinishedStepCase("its folded reply ends after the person opened its steps", true, true, MessageStatus.Completed),
    new FinishedStepCase("its reply writes on", false, false, MessageStatus.Running, [detail(1, DetailKind.Text, "All tests pass.")]),
    new FinishedStepCase("its folded reply writes on", true, false, MessageStatus.Running, [detail(1, DetailKind.Text, "All tests pass.")])
  ])("lets go of a running step's output once the finished step replaces it as $name", async ({ isFolded, opens, status, later }) => {
    context.changeSetting(Resources.showLastTextOnlySetting, isFolded);
    const outputLength = 8_000_000;
    const step = (output: string, state: string, exitCode: number | null): MessageDetail =>
      detail(0, DetailKind.Command, ["$ npm test", output].join("\n"), { command: "npm test", cwd: "D:\\repo", exitCode, status: state });
    const usedAsync = async (): Promise<number> => {
      await cdp().send("HeapProfiler.collectGarbage");
      return (await cdp().send("Runtime.getHeapUsage")).usedSize;
    };
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [step("1 of 12 passed", "inProgress", null)]));
    await fixture.whenStable();
    const before = await usedAsync();

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [step("x".repeat(outputLength), "inProgress", null)]));
    expect(one(".step-live-toggle").getAttribute("aria-expanded")).toBe("false");
    expect(await usedAsync() - before, "the memory a running step's output takes").toBeGreaterThan(outputLength / 2);
    if (opens) {
      await click(one(".activity-toggle"));
      expect(one(".activity-toggle").getAttribute("aria-expanded")).toBe("true");
    }

    await show(SampleData.withStatus(SampleData.reply, status, [step("12 of 12 passed", "completed", 0), ...later]));
    await expect.poll(async () => await usedAsync() - before, { message: "the memory left once the step has finished", timeout: 5_000 })
      .toBeLessThan(outputLength / 2);
  });

  it("lets go of a running reply that had no steps yet, in a row under another reply, once it ran a step and ended", async () => {
    const showFirstAsync = async (): Promise<WeakRef<Message>> => {
      const first = SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "I'll run the tests.")]);
      render(first);
      fixture.componentRef.setInput("replyRow", 0);
      await show(first);
      return new WeakRef(first);
    };
    const first = await showFirstAsync();
    const step = detail(1, DetailKind.Command, "$ npm test\n12 of 12 passed", { command: "npm test", exitCode: 0, status: "completed" });

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "I'll run the tests."), step]));
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "I'll run the tests."), step]));

    await expect.poll(async () => {
      await cdp().send("HeapProfiler.collectGarbage");
      return Object.isUndefined(first.deref());
    }, { message: "whether the reply without steps is gone from memory", timeout: 5_000 }).toBe(true);
  });

  it("lets go of a running reply in a row that showed its work line and no longer does, once the reply ended", async () => {
    const step = detail(0, DetailKind.Command, "$ npm test\n12 of 12 passed", { command: "npm test", exitCode: 0, status: "completed" });
    const showFirstAsync = async (): Promise<WeakRef<Message>> => {
      const first = SampleData.withStatus(SampleData.reply, MessageStatus.Running, [step]);
      render(first);
      fixture.componentRef.setInput("replyRow", 0);
      await show(first);
      expect(element().querySelectorAll(".activity-label, .activity-text").length).toBeGreaterThan(0);
      fixture.componentRef.setInput("replyRow", null);
      await show(first);
      return new WeakRef(first);
    };
    const first = await showFirstAsync();

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [step, detail(1, DetailKind.Text, "All tests pass.")]));

    await expect.poll(async () => {
      await cdp().send("HeapProfiler.collectGarbage");
      return Object.isUndefined(first.deref());
    }, { message: "whether the running reply is gone from memory", timeout: 5_000 }).toBe(true);
  });

  it.each([
    { name: "keeps a cut open step's tooltip", kind: DetailKind.Command, tool: "Bash", text: "make",
      title: "Check the build and its dependencies ".repeat(30).trimEnd(), shown: true },
    { name: "keeps a short path's tooltip", kind: DetailKind.Note, tool: "Read", text: "Read: /work/trail-notes/notes.md",
      title: "Read /work/trail-notes/notes.md", line: "Read notes.md", shown: true },
    { name: "shows no tooltip on a whole open step", kind: DetailKind.Command, tool: "Bash", text: "make", title: "Check the build", shown: false }
  ])("$name", async ({ kind, tool, text, title, line = title, shown }) => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, kind, text, { tool, title, toolUseId: "t1" }),
      detail(1, DetailKind.Note, "Done", { toolUseId: "t1" })]));
    await fixture.whenStable();
    await Wait.typed(() => textOf(".activity-step-title"), line);
    const toggle = one(".activity-step .step-live-toggle");
    const tooltip = Required.of(getDebugNode(one(".activity-step-title"))).injector.get(TooltipDirective);
    await click(toggle);
    tooltip.show();

    expect([toggle.getAttribute("aria-expanded"), tooltip.isShown]).toEqual(["true", shown]);
    expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe(shown ? title : undefined);
    tooltip.hide();
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("keeps the command behind the activity chevron in %s", async mode => {
    AppearanceFixture.apply(undefined, mode);
    const command = "npm test -- --filter Parser";
    const step = detail(0, DetailKind.Command, `bash: ${command}`, { tool: "bash", shellCommand: command, toolUseId: "test" });
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [step]));
    await fixture.whenStable();
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    expect(textOf(".activity-step-title")).toBe("Running a command");
    expect(box(".activity-step-title").left).toBeGreaterThanOrEqual(box(".activity-step-glyph").right - 0.5);
    expect([box(".activity-step-glyph").width / rem, box(".activity-step").bottom <= box(".nol-message-content").bottom + 0.5]).toEqual([1, true]);
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [step,
      detail(1, DetailKind.Note, "3 tests passed", { toolUseId: "test", isError: false })]));
    expect(element().textContent).not.toContain(command);
    expect(textOf(".run-toggle .run-text")).toBe("Ran a command");
    await click(one(".run-toggle"));
    await Wait.until(() => expect(textOf(".nol-tool-call")).toContain(command), MarkdownWait.coldImport);
    expect(textOf(".nol-tool-call")).toContain("3 tests passed");
  });

  it.each(["bash", "run_command"])("marks an inline %s error failed and follows Open failed steps", async tool => {
    const failed = detail(0, DetailKind.Command, `${tool}: make`, { tool, shellCommand: "make", toolUseId: "t1", output: "Build failed", isError: true });
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [failed]));
    const opened = (): string | null => one(".run-toggle").getAttribute("aria-expanded");
    await Wait.until(() => expect(textOf(".run-toggle .run-ending")).toBe(`· ${Resources.workFailedWord}`));
    expect(opened()).toBe("false");

    context.changeSetting(Resources.openFailedStepsSetting, true);
    await Wait.until(() => expect(opened()).toBe("true"));
    expect(textOf(".nol-tool-call-output")).toBe("Build failed");

    await click(one(".run-toggle"));
    expect([opened(), element().querySelector("nol-teamrun-activity-block")]).toEqual(["false", null]);
  });

  it("folds a failed step with Failed at its row's end while Open failed steps is off, opens it in the reply already shown once the setting is on, and keeps a step opened or folded by hand", async () => {
    const failed = (sequence: number): MessageDetail => detail(sequence, DetailKind.Command, `$ npm test ${sequence}\n(exit 1)`, { command: `npm test ${sequence}`, cwd: "D:\\repo", exitCode: 1, status: "failed" });
    const rows = (): CallRows => new CallRows(element());
    const toggles = (): readonly HTMLElement[] => rows().toggles();
    const opened = (): boolean[] => rows().opened().map(t => t === "true");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [failed(0), failed(1), failed(2)]));
    await click(element().querySelector(".run-toggle"));
    await Wait.until(() => expect(rows().rows()).toHaveLength(3));
    const folded = [opened(), rows().endings().map(t => t.startsWith(Resources.workFailedWord)), element().querySelectorAll(".raw-output").length];

    await click(Required.of(toggles()[1]));
    await Wait.until(() => expect(opened()).toEqual([false, true, false]));
    context.changeSetting(Resources.openFailedStepsSetting, true);
    await Wait.until(() => expect(opened()).toEqual([true, true, true]));
    const errors = element().querySelectorAll(".raw-output").length;
    await click(Required.of(toggles()[2]));
    await Wait.until(() => expect(opened()).toEqual([true, true, false]));
    context.changeSetting(Resources.openFailedStepsSetting, false);
    await Wait.until(() => expect(opened()).toEqual([false, true, false]));

    expect(folded).toEqual([[false, false, false], [true, true, true], 0]);
    expect(errors).toBe(3);
  });

  it("shows a command its reply's stop cut off as stopped, not succeeded, at its row's end", async () => {
    const cut = [detail(0, DetailKind.Command, "$ npm test\n", { command: "npm test", cwd: "D:\\repo", exitCode: null, status: "inProgress" })];
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, cut));
    await fixture.whenStable();
    expect([element().querySelector(".run-toggle"), textOf(".activity-step .step-live-state")]).toEqual([null, Resources.liveStepRunningLabel]);

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled, cut));
    expect(element().querySelector(".activity-step")).toBeNull();
    await Wait.until(() => expect(textOf(".run-toggle .run-ending")).toBe(`· ${Resources.workStopped}`));
    const row = one(".run-toggle").getBoundingClientRect();
    const ending = one(".run-ending").getBoundingClientRect();

    expect([ending.left >= row.left, ending.right <= row.right + 0.5, Math.abs(middleOf(ending) - middleOf(row)) <= 1]).toEqual([true, true, true]);
  });

  it("says a command waits for permission on its live line, in the reply chip's words, with its output open under it and no second row, then Running once allowed, and marks its open output failed once denied", async () => {
    const command = (status: string): MessageDetail => detail(0, DetailKind.Command, "$ npm test\n", { command: "npm test", cwd: "D:\\repo", exitCode: null, status });
    render(SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval, [command("inProgress")]));
    await fixture.whenStable();
    expect([textOf(".activity-step .step-live-waiting"), element().querySelector(".activity-step .step-live-state")]).toEqual(["Waiting for permission", null]);
    await click(element().querySelector(".activity-step .step-live-toggle"));
    await Wait.until(() => expect(element().querySelectorAll(".live-step-card .call-body")).toHaveLength(1));

    expect(textOf(".nol-message-header .nol-chip")).toBe(textOf(".activity-step .step-live-waiting"));
    expect(element().querySelectorAll(".live-step-card .call-row")).toHaveLength(0);

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [command("inProgress")]));
    await Wait.until(() => expect(element().querySelector(".activity-step .step-live-waiting")).toBeNull());
    expect([textOf(".activity-step .step-live-state"), element().querySelectorAll(".live-step-card .call-body").length])
      .toEqual([Resources.liveStepRunningLabel, 1]);
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [command("failed")]));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-activity-block .call-body.titled-error")).toHaveLength(1));
    expect([element().querySelectorAll("nol-teamrun-activity-block").length, element().querySelectorAll(".call-row").length, one(".run-toggle").getAttribute("aria-expanded")])
      .toEqual([1, 0, "true"]);
  });

  it("shows a cancelled reply's stop as its status and not as a step, with steps and without", async () => {
    const cut = [detail(0, DetailKind.Command, "$ npm test\n", { command: "npm test", cwd: "D:\\repo", exitCode: null, status: "inProgress" }),
      detail(1, DetailKind.Note, "The reply was cancelled.")];
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled, cut));
    await Wait.until(() => expect(element().querySelector(".run-toggle")).not.toBeNull());
    Required.of(element().querySelector<HTMLButtonElement>(".run-toggle")).click();
    await Wait.until(() => expect(element().querySelectorAll(".calls > li")).toHaveLength(1));

    expect(textOf(".nol-message-header .nol-chip")).toBe("Cancelled");
    expect([textOf(".run-toggle .run-text"), textOf(".run-toggle .run-ending"), new CallRows(element()).titles()]).toEqual(["Ran a command", `· ${Resources.workStopped}`, []]);
    expect(element().textContent).not.toContain("The reply was cancelled.");

    for (const note of ["The reply was cancelled.", "Cancelled before this participant started."]) {
      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Cancelled, [detail(0, DetailKind.Note, note)]));
      expect(textOf(".nol-message-header .nol-chip")).toBe("Cancelled");
      expect(element().querySelector(".run-toggle")).toBeNull();
      expect(element().querySelector("nol-teamrun-activity-block")).toBeNull();
      expect(element().textContent).not.toContain(note);
    }
  });

  it("folds the text a reply had written before its last step when it was stopped, interrupted or failed, showing its line above the text after it and its error, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    const cut = [detail(0, DetailKind.Reasoning, "Weighing the answer."), detail(1, DetailKind.Text, "Here is half an answer"),
      detail(2, DetailKind.Command, "$ npm test\n", { command: "npm test", cwd: "D:\\repo", exitCode: null, status: "inProgress" }), detail(3, DetailKind.Text, "Then the rest")];

    const failure = detail(4, DetailKind.Error, "The provider stopped answering.");
    const cases: readonly CutReplyCase[] =
      [new CutReplyCase(MessageStatus.Cancelled, cut), new CutReplyCase(MessageStatus.Interrupted, cut), new CutReplyCase(MessageStatus.Failed, [...cut, failure])];
    const shown = (): string[] => [...element().querySelectorAll(".nol-markdown-view")].filter(t => Object.isNull(t.closest("nol-teamrun-activity-block")))
      .map(t => Required.of(t.textContent).trim());
    for (const cutCase of cases) {
      render(SampleData.withStatus(SampleData.reply, cutCase.status, cutCase.details));
      await Wait.until(() => expect(shown()).toEqual(["Then the rest"]), MarkdownWait.coldImport);
      const toggle = element().querySelector<HTMLButtonElement>(".activity-toggle");

      expect(toggle?.getAttribute("aria-expanded")).toBe("false");
      expect(box(".activity-toggle").bottom).toBeLessThanOrEqual(box(".nol-markdown-view").top);
      expect(element().textContent).not.toContain("half an answer");
      expect(Required.of(element().textContent).includes("The provider stopped answering.")).toBe(cutCase.status === MessageStatus.Failed);
      await click(toggle);
      await Wait.until(() => expect(shown()).toEqual(["Here is half an answer", "Then the rest"]), MarkdownWait.coldImport);
    }
  });

  it("keeps the text a stopped, interrupted or failed reply wrote before its last step in its place, the run after it folded on its own, then the text after it and its error", async () => {
    const cut = [detail(0, DetailKind.Reasoning, "Weighing the answer."), detail(1, DetailKind.Text, "Here is half an answer"),
      detail(2, DetailKind.Command, "$ npm test\n", { command: "npm test", cwd: "D:\\repo", exitCode: null, status: "inProgress" }), detail(3, DetailKind.Text, "Then the rest")];

    const failure = detail(4, DetailKind.Error, "The provider stopped answering.");
    const cases: readonly CutReplyCase[] =
      [new CutReplyCase(MessageStatus.Cancelled, cut), new CutReplyCase(MessageStatus.Interrupted, cut), new CutReplyCase(MessageStatus.Failed, [...cut, failure])];
    for (const cutCase of cases) {
      render(SampleData.withStatus(SampleData.reply, cutCase.status, cutCase.details));
      await Wait.until(() => expect(ReplyTexts.outsideSteps(element())).toEqual(["Here is half an answer", "Then the rest"]), MarkdownWait.coldImport);
      const toggles = [...element().querySelectorAll<HTMLElement>(".run-note, .run-toggle")];
      const texts = [...element().querySelectorAll(".nol-markdown-view")].map(t => t.getBoundingClientRect());

      expect(toggles.map(t => t.getAttribute("aria-expanded"))).toEqual([null, "false"]);
      expect(Required.of(texts[0]).top).toBeGreaterThanOrEqual(Required.of(toggles[0]).getBoundingClientRect().bottom - 0.5);
      expect(Required.of(toggles[1]).getBoundingClientRect().top).toBeGreaterThanOrEqual(Required.of(texts[0]).bottom - 0.5);
      expect(Required.of(texts[1]).top).toBeGreaterThanOrEqual(Required.of(toggles[1]).getBoundingClientRect().bottom - 0.5);
      expect(Required.of(element().textContent).includes("The provider stopped answering.")).toBe(cutCase.status === MessageStatus.Failed);
      await click(toggles[1] ?? null);
      await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-activity-block .calls > li")).toHaveLength(1));
      expect(ReplyTexts.outsideSteps(element())).toEqual(["Here is half an answer", "Then the rest"]);
    }
  });

  it("stops a working reply's clock while its part is hidden, and shows the time it has worked once shown again", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 1)));
    expect(clock.running).toBe(1);

    shown.set(false);
    fixture.detectChanges();
    expect(clock.running).toBe(0);
    clock.advance(5_000);

    shown.set(true);
    fixture.detectChanges();
    expect(clock.running).toBe(1);
    expect(textOf(".activity-label")).toBe("Working for 17s");
    expect(Required.of(element().textContent).split("17s").length - 1).toBe(1);
  });

  it("puts a working reply's Stop at the end of its name row as an icon button named Stop, alone, without a spinner after it, shows it without hover, and cancels the reply", async () => {
    const running = SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 2));
    context.answer(MethodName.MessageCancel, () => SampleData.withStatus(running, MessageStatus.Cancelled, steps.slice(0, 2)).toJson());
    render(running);
    await Wait.until(() => expect(element().querySelector("strong")).not.toBeNull(), MarkdownWait.coldImport);

    expect([one(".name-work").lastElementChild?.classList.contains("cancel"), element().querySelectorAll(".nol-message-footer-end > *").length]).toEqual([true, 0]);
    expect(element().querySelectorAll(".cancel")).toHaveLength(1);
    expect(box(".name-work .name-text").right).toBeLessThanOrEqual(box(".name-work .cancel").left + 0.5);
    expect([textOf(".name-work .cancel"), one(".name-work .cancel").getAttribute("aria-label")]).toEqual([Resources.stopGlyph, Resources.cancelReplyLabel]);
    await userEvent.unhover(Required.of(element().querySelector(".nol-message")));
    expect(document.querySelectorAll(".nol-message:is(:hover, :focus-within)")).toHaveLength(0);
    await Wait.until(() => expect(getComputedStyle(one(".name-work .cancel")).visibility).toBe("visible"));
    expect(Number.parseFloat(getComputedStyle(one(".name-work .cancel")).opacity)).toBe(1);

    await click(element().querySelector(".name-work .cancel"));
    await Wait.until(() => expect(context.parametersOf(MethodName.MessageCancel)).toEqual(new MessageIdParams(running.id).toJson()));
  });

  describe.each([
    new ThemeCase("light", ThemeMode.Light, "none"),
    new ThemeCase("dark", ThemeMode.Dark, "none"),
    new ThemeCase("forced colors", ThemeMode.Light, "active")
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    afterAll(() => EmulatedMediaFixture.resetAsync());

    const working = async (): Promise<Message> => {
      const running = SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 2));
      render(running);
      await Wait.until(() => expect(element().querySelector("strong")).not.toBeNull(), MarkdownWait.coldImport);
      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      return running;
    };

    it("says a reply is stopping from the first Enter on its Stop, which keeps its focus, box and place, asks once, and drops the word when the stop fails", async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const running = SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 2));
      let calls = 0;
      const held = new DeferredResponse();
      context.answer(MethodName.MessageListOpen, () => [running.toJson()]);
      context.answer(MethodName.MessageCancel, () => {
        calls += 1;
        return held.promise;
      });
      render(running);
      await Wait.until(() => expect(store().loaded()).toBe(true));
      fixture.detectChanges();
      const stop = (): HTMLButtonElement => PartReads.buttonOf(element().querySelector(".name-work .cancel"));
      await Wait.until(() => expect(element().querySelector("strong")).not.toBeNull(), MarkdownWait.coldImport);
      await frames(() => !Object.isNull(element().querySelector(".activity-step")));
      const before = [box(".name-work .cancel"), box(".activity-line")];

      stop().focus();
      await userEvent.keyboard("{Enter}");
      await Wait.until(() => expect(calls).toBe(1));
      fixture.detectChanges();
      await userEvent.keyboard("{Enter}");
      await fixture.whenStable();
      fixture.detectChanges();

      expect([textOf(".activity-label"), stop().getAttribute("aria-disabled"), stop().disabled, document.activeElement === stop(), calls])
        .toEqual(["Stopping…", "true", false, true, 1]);
      expect(stop().getAttribute("aria-label")).toBe(Resources.cancelReplyLabel);
      const afterStop = [box(".name-work .cancel"), box(".activity-line")];
      const edges: readonly (readonly ("left" | "top" | "width" | "height")[])[] = [["left", "top", "width", "height"], ["left", "top", "height"]];
      for (let index = 0; index < afterStop.length; index++) {
        const earlier = Required.of(before[index]);
        const after = Required.of(afterStop[index]);
        for (const edge of Required.of(edges[index]))
          AppearanceFixture.expectPixels(after[edge], earlier[edge]);
      }
      held.reject(new Error("The reply couldn't be stopped."));
      await Wait.until(() => expect(stop().getAttribute("aria-disabled")).toBeNull());
      fixture.detectChanges();
      expect([textOf(".activity-label"), document.activeElement === stop()]).toEqual(["Working for 12s", true]);
    });

    it("keeps a working reply's name row as tall while its Stop shows as once the reply has finished, with the default theme, and Stop an icon button's target centred on its work line", async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const running = await working();
      const row = box(".nol-message-header");
      const stop = box(".name-work .cancel");
      const line = box(".name-work .activity-label");

      await show(SampleData.withStatus(running, MessageStatus.Completed, steps.slice(0, 2)));
      await Wait.until(() => expect(element().querySelector(".cancel")).toBeNull());
      const finished = box(".nol-message-header");
      expect([row.height > 0, footerEnd()]).toEqual([true, ["stats"]]);
      AppearanceFixture.expectPixels(row.height, finished.height);
      AppearanceFixture.expectPixels(stop.height, AppearanceFixture.measureLook("icon-button-target"));
      expect(Math.abs(middleOf(stop) - middleOf(line))).toBeLessThanOrEqual(1);
    });

    it("shows a reply stopped at a usage limit as one 13 px stopped line in the error colour, space-1 under the answer from its start edge and space-2 above the part after it, with no glyph and no used-up line", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      const stopped = "Stopped: Claude · Work reached its usage limit. It resets at 18:00.";
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [detail(0, DetailKind.Text, "Reading upload-client.ts first."),
        detail(1, DetailKind.Error, stopped, { usedUp: true, usedUpUntil: new Date(clock.now() + 7_200_000).toISOString(), stopped: true }),
        detail(2, DetailKind.Text, "Picking up where it stopped.")]));
      await Wait.until(() => expect(textOf(".reply-stopped")).toBe(stopped));
      await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view").length).toBe(2), MarkdownWait.coldImport);
      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      const line = box(".reply-stopped");
      const answer = box(".nol-markdown-view");
      const after = Required.of([...element().querySelectorAll(".nol-markdown-view")].at(1)).getBoundingClientRect();
      const style = getComputedStyle(one(".reply-stopped"));
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = "var(--nol-error)";
      probe.style.fontSize = "var(--nol-text-message)";
      probe.style.lineHeight = "var(--nol-line-message)";

      expect([element().querySelector(".reply-error"), element().querySelector(".reply-error-glyph"), element().querySelector(".reply-error-used-up")])
        .toEqual([null, null, null]);
      expect([style.color, style.fontSize, style.lineHeight]).toEqual([getComputedStyle(probe).color, "13px", getComputedStyle(probe).lineHeight]);
      AppearanceFixture.expectPixels(line.left, answer.left);
      AppearanceFixture.expectPixels(line.top - answer.bottom, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(after.top - line.bottom, AppearanceFixture.measureLook("space-2"));
      probe.remove();
    });

    it("draws a working reply's Stop at the theme's icon-button-target, with the fixture theme", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      await working();
      AppearanceFixture.expectPixels(box(".name-work .cancel").height, AppearanceFixture.measureLook("icon-button-target"));
      AppearanceFixture.expectPixels(box(".name-work .cancel").width, AppearanceFixture.measureLook("icon-button-target"));
    });
  });

  it("shows a waiting reply's approval in the reply with its choices and no waiting chip above it, since the card says so, and resumes once it is answered", async () => {
    context.answer(MethodName.ApprovalDecide, () => SampleData.approval.withDecision("yes", decidedAt).toJson());
    await openConversation();
    render(awaiting());

    await Wait.until(() => expect(cards()).toHaveLength(1));
    expect([...element().querySelectorAll("[data-nol-option]")].map(t => t.textContent?.trim())).toEqual(["Approve", "Deny"]);
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();

    await click(element().querySelector<HTMLElement>("[data-nol-option=\"yes\"]"));
    await Wait.until(() => expect(element().querySelector("nol-teamrun-reply-approvals")).toBeNull());
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 3)));

    expect(context.count(MethodName.ApprovalDecide)).toBe(1);
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
    expect(element().querySelector(".name-work .cancel")).not.toBeNull();
  });

  it("says an open step waits for your answer on its live line once only questions wait, with no second row under it and no chip above the question that says it", async () => {
    const command = detail(0, DetailKind.Command, "$ npm test\n", { command: "npm test", cwd: "D:\\repo", exitCode: null, status: "inProgress" });
    await openConversation();
    render(SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval, [command]));
    await click(element().querySelector(".activity-step .step-live-toggle"));
    context.emit(EventName.ApprovalCreated, question().toJson());
    await Wait.until(() => expect(element().querySelector("nol-teamrun-question-card")).not.toBeNull());

    expect([textOf(".activity-step .step-live-waiting"), element().querySelectorAll(".live-step-card .call-row").length]).toEqual(["Waiting for permission", 0]);
    context.emit(EventName.ApprovalUpdated, SampleData.approval.withDecision("no", decidedAt).toJson());
    await Wait.until(() => expect(textOf(".activity-step .step-live-waiting")).toBe("Waiting for your answer"));
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
    expect(element().querySelectorAll(".live-step-card .call-row")).toHaveLength(0);
  });

  it("says only the open step of the sub-agent whose question waits is waiting for your answer", async () => {
    const agent = (sequence: number, name: string): MessageDetail[] => [
      detail(sequence, DetailKind.SubAgent, name, new SubAgent(`t${sequence}`, null, name, null, SubAgentStatus.Running, false).toJson()),
      new MessageDetail(sequence + 1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: `b${sequence}` }, SampleData.timestamp, sequence)];
    const asking = new Approval("q1", "m2", ApprovalKind.Question, "AskUserQuestion", "Which platform?", { subAgent: "One" }, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null, question().questions);
    const rows = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".calls > li")];
    await openConversation();
    render(SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval, [...agent(0, "One"), ...agent(2, "Two")]));
    context.emit(EventName.ApprovalUpdated, SampleData.approval.withDecision("no", decidedAt).toJson());
    context.emit(EventName.ApprovalCreated, asking.toJson());
    await Wait.until(() => expect(element().querySelector("nol-teamrun-question-card")).not.toBeNull());
    await click(element().querySelector(".run-toggle"));
    await click(element().querySelector(".step-live-toggle"));
    for (const row of rows().filter(u => u.querySelector(".call-row")?.getAttribute("aria-expanded") !== "true"))
      await click(row.querySelector(".call-row"));
    const statuses = rows()
      .map(row => [...row.querySelectorAll(":scope .nol-tool-call-children > nol-tool-call .nol-tool-call-ending")].map(t => t.textContent?.trim()));

    expect(statuses).toEqual([["· Waiting for your answer"], ["· Running"]]);
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
  });

  it("brings the chat's page forward from a Browser step's page, in the chat's project's workspace, and says so when it can't", async () => {
    await openConversation();
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Note, "mcp__teamrun__browser_click", { tool: "mcp__teamrun__browser_click", toolUseId: "tu-1", servedTool: "browser_click", servedInput: { ref: "e5" },
        page: { url: "https://shop.test/cart", title: "Cart" }, element: { role: "button", name: "Pay", isSecret: false } })
    ]));
    await click(element().querySelector(".run-toggle"));
    await click(element().querySelector(".calls > li > button.call-row"));
    const page = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>(".step-page");

    await click(page());
    await Wait.until(() => expect(context.ranCommands).toEqual([{ name: "browser.openPage", commandArguments: { profileKey: "p1", instance: "c1" } }]));
    vi.spyOn(context, "runCommandAsync").mockRejectedValueOnce(new Error("The Browser isn't installed."));
    await click(page());
    await Wait.until(() => expect(context.shownNotices().map(t => new ShownNotice(t.title, t.text, t.severity)))
      .toEqual([new ShownNotice("Couldn't open the page", Resources.chatPageNotShown, NotificationSeverity.Error)]));
    expect(Resources.chatPageNotShown).toBe("Couldn't bring the chat's page forward.");
  });

  it("shows a waiting reply's questions beside its request with no chip while they say it, its status once nothing is left to answer, and keeps them folded in the finished reply", async () => {
    const asking = question();
    await openConversation();
    render(awaiting());

    context.emit(EventName.ApprovalCreated, asking.toJson());
    await Wait.until(() => expect(element().querySelector("nol-teamrun-question-card")).not.toBeNull());
    expect(cards()).toHaveLength(1);
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
    context.emit(EventName.ApprovalUpdated, SampleData.approval.withDecision("no", decidedAt).toJson());
    await Wait.until(() => expect(cards()).toEqual([]));
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
    context.emit(EventName.ApprovalUpdated, asking.withDecision("yes", decidedAt, [new QuestionAnswer("platform", ["Web"], null)]).toJson());
    await Wait.until(() => expect(textOf(".nol-teamrun-question-card-reply")).toBe("Web"));
    expect(textOf(".nol-message-header .nol-chip")).toBe(Resources.awaitingApprovalLabel);
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps.slice(0, 3)));

    expect(cards()).toEqual([]);
    expect(textOf(".nol-teamrun-question-card-reply")).toBe("Web");
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
  });

  it("shows a late request or question in a finished reply by its card alone, with no waiting chip, and nothing once none waits", async () => {
    const asking = question();
    await openConversation();
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps.slice(0, 3)));

    await Wait.until(() => expect(cards()).toHaveLength(1));
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
    context.emit(EventName.ApprovalCreated, asking.toJson());
    context.emit(EventName.ApprovalUpdated, SampleData.approval.withDecision("no", decidedAt).toJson());
    await Wait.until(() => expect(element().querySelector("nol-teamrun-question-card")).not.toBeNull());
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
    context.emit(EventName.ApprovalUpdated, asking.withCancellation(decidedAt).toJson());
    await Wait.until(() => expect(textOf(".nol-teamrun-question-card-heading")).toContain("withdrawn"));
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
  });

  it("shows the reply's second request once the first is answered", async () => {
    await openConversation();
    render(awaiting());

    context.emit(EventName.ApprovalUpdated, SampleData.approval.withDecision("no", decidedAt).toJson());
    await Wait.until(() => expect(cards()).toEqual([]));
    context.emit(EventName.ApprovalCreated, request("ap2", "m2").toJson());

    await Wait.until(() => expect(cards()).toHaveLength(1));
    expect(textOf(".nol-permission-card-heading")).toBe("Use a tool");
    expect(textOf(".nol-permission-card-code")).toBe("read a file\nKind: tool");
  });

  it("marks a high-risk card by its risk alone, with no description line between its requester and its details", async () => {
    await openConversation();
    render(awaiting());
    context.emit(EventName.ApprovalUpdated, SampleData.approval.withDecision("no", decidedAt).toJson());
    await Wait.until(() => expect(cards()).toEqual([]));
    context.emit(EventName.ApprovalCreated, new Approval("ap2", "m2", ApprovalKind.Permission, "browser.click", "Click \"Choose Team\" on docs.example.com",
      { module: "browser", subject: "p1", risk: "High", details: [{ label: "Page", kind: "Text", value: "docs.example.com/pricing" }] }, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null).toJson());

    await Wait.until(() => expect(cards()).toHaveLength(1));
    const card = Required.of(cards()[0]);
    expect(card.querySelector(".nol-permission-card-risk")).not.toBeNull();
    expect(card.querySelector(".nol-permission-card-description")).toBeNull();
    expect(card.querySelector(".nol-permission-card-requester")?.nextElementSibling?.classList.contains("nol-permission-card-details")).toBe(true);
  });

  it("adds \"waiting for your answer\" after the title of only the step whose pending card asks, with two Browser steps open, and drops it once answered",
    async () => {
      const step = (sequence: number, ref: string, name: string): MessageDetail => detail(sequence, DetailKind.Note, "mcp__teamrun__browser_click", {
        tool: "mcp__teamrun__browser_click", toolUseId: `tu-${ref}`, servedTool: "browser_click", servedInput: { ref },
        page: { url: "https://docs.example.com/pricing", title: "Pricing" }, element: { role: "button", name, isSecret: false } });
      await openConversation();
      render(SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval, [step(0, "e5", "Choose Team"), step(1, "e7", "Cancel"),
        step(2, "e9", "Help")]));
      context.emit(EventName.ApprovalUpdated, SampleData.approval.withDecision("no", decidedAt).toJson());
      await Wait.until(() => expect(cards()).toEqual([]));
      const asked = new Approval("ap2", "m2", ApprovalKind.Permission, "browser.click", "Click \"Cancel\" on docs.example.com",
        { module: "browser", subject: "p1", risk: "Medium", details: [], servedTool: "browser_click", servedInput: { ref: "e7" } }, SampleData.approval.options,
        ApprovalStatus.Pending, null, SampleData.timestamp, null);
      context.emit(EventName.ApprovalCreated, asked.toJson());
      await Wait.until(() => expect(cards()).toHaveLength(1));
      await click(element().querySelector(".run-toggle"));
      const rows = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".calls > li")];
      const notes = (): (string | null)[] => rows().map(t => [...t.querySelectorAll(".call-title > span")].find(u => u.textContent?.includes("waiting for your answer"))?.textContent ?? null);

      await Wait.until(() => expect(callTitles()).toEqual(["Clicking \"Choose Team\"", "Clicking \"Cancel\""]));
      await Wait.until(() => expect(notes()).toEqual([null, " · waiting for your answer"]));
      const title = rows()[1]?.querySelector(".call-title")?.getBoundingClientRect();
      const note = [...rows()[1]?.querySelectorAll(".call-title > span") ?? []].find(t => t.textContent?.includes("waiting for your answer"))?.getBoundingClientRect();
      expect([!Object.isUndefined(note) && !Object.isUndefined(title) && note.left > title.left && note.right <= title.right + 0.5,
        !Object.isUndefined(note) && !Object.isUndefined(title) && note.top >= title.top - 0.5 && note.bottom <= title.bottom + 0.5]).toEqual([true, true]);

      context.emit(EventName.ApprovalUpdated, asked.withDecision("yes", decidedAt).toJson());
      await Wait.until(() => expect(cards()).toEqual([]));
      await Wait.until(() => expect(notes()).toEqual([null, null]));
    });

  it("removes the card of a reply stopped while it waits, and marks the reply stopped", async () => {
    const waiting = awaiting();
    context.answer(MethodName.MessageCancel, () => SampleData.withStatus(waiting, MessageStatus.Cancelled).toJson());
    await openConversation();
    render(waiting);
    await Wait.until(() => expect(cards()).toHaveLength(1));

    await click(element().querySelector(".name-work .cancel"));
    await Wait.until(() => expect(context.parametersOf(MethodName.MessageCancel)).toEqual(new MessageIdParams(waiting.id).toJson()));
    context.emit(EventName.ApprovalUpdated, SampleData.approval.withCancellation(decidedAt).toJson());
    await show(SampleData.withStatus(waiting, MessageStatus.Cancelled));

    await Wait.until(() => expect(element().querySelector("nol-teamrun-reply-approvals")).toBeNull());
    expect(textOf(".nol-message-header .nol-chip")).toBe("Cancelled");
    expect([element().querySelector(".cancel"), footerEnd()]).toEqual([null, ["stats"]]);
  });

  it("shows a chained teammate's approval in the teammate's own reply", async () => {
    await openConversation();
    const chained = new Message("m6", "c1", 5, MessageAuthor.Provider, "m2", MessageStatus.AwaitingApproval, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null, [], "alice", "Alice");
    render(chained);
    expect(cards()).toEqual([]);

    context.emit(EventName.ApprovalCreated, request("ap5", chained.id).toJson());

    await Wait.until(() => expect(cards()).toHaveLength(1));
    expect(textOf(".nol-permission-card-requester")).toBe("Alice, Teammate");
    expect(textOf(".nol-message-author")).toBe("Alice");
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
  });

  it("names an unnamed teammate's approval by its provider, as the reply's header does", async () => {
    await openConversation();
    const unnamed = new Message("m6", "c1", 5, MessageAuthor.Provider, "m2", MessageStatus.AwaitingApproval, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null, []);
    render(unnamed);

    context.emit(EventName.ApprovalCreated, request("ap5", unnamed.id).toJson());

    await Wait.until(() => expect(cards()).toHaveLength(1));
    expect([textOf(".nol-message-author"), textOf(".nol-permission-card-requester")]).toEqual(["Codex · Work", "Codex · Work, Teammate"]);
  });

  it("says a working reply is thinking, timed from its start, after its spinner on its name row, before its first step whatever its provider, and again while the store hears it think, in one place", async () => {
    const running = SampleData.reply;
    context.answer(MethodName.MessageListOpen, () => [running.toJson()]);
    render(running);
    await Wait.until(() => expect(store().loaded()).toBe(true));
    fixture.detectChanges();

    const spinner = (): DOMRect => box(".activity-line .activity-dot");
    expect(textOf(".activity-label")).toBe("Thinking… 12s");
    expect([Object.isNull(one(".activity-label").closest(".nol-message-header")), one(".activity-label").closest(".nol-message-footer")]).toEqual([false, null]);
    expect(element().querySelector(".run-toggle")).toBeNull();
    expect(spinner().left).toBeGreaterThanOrEqual(box(".nol-message-author").right - 0.5);
    expect(element().querySelector(".name-dot")).toBeNull();
    expect(DotGap.ofRem(one(".activity-dot"), box(".activity-label").left)).toBeCloseTo(DotGap.rems, 2);
    expect(Math.abs(middleOf(spinner()) - middleOf(box(".activity-label")))).toBeLessThanOrEqual(1);
    const before = [box(".activity-line"), box(".activity-label")];
    clock.advance(2_000);
    fixture.detectChanges();
    expect(textOf(".activity-label")).toBe("Thinking… 14s");

    await show(SampleData.withStatus(running, MessageStatus.Running, steps.slice(0, 1)));
    expect(textOf(".activity-label")).toBe("Working for 14s");
    const afterSteps = [box(".activity-line"), box(".activity-label")];
    for (let index = 0; index < afterSteps.length; index++) {
      const after = Required.of(afterSteps[index]);
      const earlier = Required.of(before[index]);
      expect(after.left).toBeCloseTo(earlier.left, 1);
      expect(after.height).toBeCloseTo(earlier.height, 1);
    }
    expect(box(".activity-line").bottom).toBeLessThanOrEqual(box(".nol-message-content").top + 0.5);
    expect(VisibleText.edgesOf(one(".activity-step-title")).capitals).toBeGreaterThanOrEqual(box(".nol-message-content").top - 0.5);
    expect([element().querySelectorAll(".name-dot").length, element().querySelectorAll(".running-dot").length, element().querySelectorAll(".live-mark").length]).toEqual([1, 1, 1]);

    context.emit(EventName.ReplyThinking, new MessageIdParams(running.id).toJson());
    await fixture.whenStable();
    fixture.detectChanges();
    expect(textOf(".activity-label")).toBe("Thinking… 14s");
  });

  it("says a working reply is saving a checkpoint, timed from its start, in its activity's place, until the checkpoint ends", async () => {
    const running = SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 1));
    context.answer(MethodName.MessageListOpen, () => [running.toJson()]);
    render(running);
    await Wait.until(() => expect(store().loaded()).toBe(true));
    fixture.detectChanges();
    const before = box(".activity-label");

    context.emit(EventName.ReplyCheckpointStarted, new MessageIdParams(running.id).toJson());
    await fixture.whenStable();
    fixture.detectChanges();
    const savingText = textOf(".activity-label");
    const savingBox = box(".activity-label");
    clock.advance(2_000);
    context.emit(EventName.ReplyCheckpointEnded, new MessageIdParams(running.id).toJson());
    await fixture.whenStable();
    fixture.detectChanges();

    expect([savingText, textOf(".activity-label")]).toEqual(["Saving a checkpoint… 12s", "Working for 14s"]);
    AppearanceFixture.expectPixels(savingBox.left, before.left);
    AppearanceFixture.expectPixels(savingBox.top, before.top);
  });

  it("says a working reply is compacting its context, timed from its start, in its activity's place over thinking, until the compaction ends", async () => {
    const running = SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 1));
    context.answer(MethodName.MessageListOpen, () => [running.toJson()]);
    render(running);
    await Wait.until(() => expect(store().loaded()).toBe(true));
    fixture.detectChanges();
    const before = box(".activity-label");

    context.emit(EventName.ReplyThinking, new MessageIdParams(running.id).toJson());
    context.emit(EventName.ReplyCompactionStarted, new MessageIdParams(running.id).toJson());
    await fixture.whenStable();
    fixture.detectChanges();
    const compactingText = textOf(".activity-label");
    const compactingBox = box(".activity-label");
    clock.advance(2_000);
    context.emit(EventName.ReplyCompactionEnded, new MessageIdParams(running.id).toJson());
    await fixture.whenStable();
    fixture.detectChanges();

    expect([compactingText, textOf(".activity-label")]).toEqual(["Compacting context… 12s", "Thinking… 14s"]);
    AppearanceFixture.expectPixels(compactingBox.left, before.left);
    AppearanceFixture.expectPixels(compactingBox.top, before.top);
  });

  it("says a compacting reply is stopping at once from its Stop, in the compaction's place", async () => {
    const running = SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 1));
    const held = new DeferredResponse();
    context.answer(MethodName.MessageListOpen, () => [running.toJson()]);
    context.answer(MethodName.MessageCancel, () => held.promise);
    render(running);
    await Wait.until(() => expect(store().loaded()).toBe(true));
    fixture.detectChanges();
    context.emit(EventName.ReplyCompactionStarted, new MessageIdParams(running.id).toJson());
    await fixture.whenStable();
    fixture.detectChanges();
    const compactingText = textOf(".activity-label");
    const compactingBox = box(".activity-label");

    await userEvent.click(Required.of(element().querySelector<HTMLButtonElement>(".name-work .cancel")));
    await fixture.whenStable();
    fixture.detectChanges();

    expect([compactingText, textOf(".activity-label")]).toEqual(["Compacting context… 12s", "Stopping…"]);
    const stoppingBox = box(".activity-label");
    AppearanceFixture.expectPixels(stoppingBox.left, compactingBox.left);
    AppearanceFixture.expectPixels(stoppingBox.top, compactingBox.top);
    held.resolve(null);
  });

  it("shows a working reply's newest thought as its latest line, and in its own row once a text or a step follows it", async () => {
    const thought = detail(0, DetailKind.Reasoning, "Weighing a temporary project. Then the build.\n\nChecking the build first. Then the tests.");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [thought]));

    expect([element().querySelector(".run-toggle"), textOf(".activity-step-title")]).toEqual([null, "Checking the build first."]);

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [thought, detail(1, DetailKind.Text, "Building now.")]));
    await frames(() => textOf(".run-toggle .run-text") === "Weighing a temporary project.");
    expect([textOf(".activity-step-title"), textOf(".run-toggle .run-text")]).toEqual([null, "Weighing a temporary project."]);

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [thought, detail(1, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash", title: "Listed the folder" })]));
    await frames(() => textOf(".activity-step-title") === "Listed the folder");
    expect(textOf(".run-toggle .run-text")).toBe("Weighing a temporary project.");
  });

  it("shows a reply's plan as a one-line card with its title and progress in its place among its answers, never as a step, and updates it in place", async () => {
    render(planReply(planned(PlanStepStatus.Pending, PlanStepStatus.Pending, PlanStepStatus.Pending)));
    await Wait.until(() => expect(element().textContent).toContain("Done."), MarkdownWait.coldImport);
    const card = element().querySelector("nol-teamrun-plan-card");
    const header = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header");
    const paragraph = (text: string): Element | undefined => [...element().querySelectorAll("p")].find(t => t.textContent?.trim() === text);
    const follows = (first: Element | null | undefined, second: Element | null | undefined): number =>
      Required.of(first).compareDocumentPosition(Required.of(second)) & Node.DOCUMENT_POSITION_FOLLOWING;

    expect(element().querySelectorAll("nol-teamrun-plan-card")).toHaveLength(1);
    expect([textOf("nol-teamrun-plan-card .title"), textOf("nol-teamrun-plan-card .progress"), header()?.getAttribute("aria-expanded")])
      .toEqual(["Plan", "0 of 3", "false"]);
    expect(element().querySelector("nol-plan")).toBeNull();
    expect(follows(card, paragraph("Done."))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(paragraph("Here's my plan."), card)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await show(planReply(planned(PlanStepStatus.Completed, PlanStepStatus.InProgress, PlanStepStatus.Pending)));
    expect(element().querySelector("nol-teamrun-plan-card")).toBe(card);
    expect(textOf("nol-teamrun-plan-card .progress")).toBe("1 of 3");
    await click(element().querySelector<HTMLButtonElement>(".run-toggle"));
    expect([textOf(".run-toggle .run-text"), callTitles(), element().querySelectorAll("nol-teamrun-activity-block").length]).toEqual(["Listed the folder", [], 1]);
    expect(element().querySelector("nol-teamrun-activity-block .step-text")).toBeNull();
    expect(follows(paragraph("Here's my plan."), card)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("offers Approve plan under the plan of the chat's last reply while its plan-first turn waits for approval, approves it once, and then says Approved", async () => {
    await planningChat();
    const followUp = new Message("m3", "c1", 2, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "Go ahead with the plan.")], null,
      SampleData.timestamp, null, SampleData.timestamp);
    const next = new Message("m4", "c1", 3, MessageAuthor.Provider, "m3", MessageStatus.Pending, [], SampleData.provenance, SampleData.timestamp, null, null);
    const answer = new DeferredResponse();
    context.answer(MethodName.MessageApprovePlan, () => answer.promise);
    render(awaitingPlan());
    await Wait.until(() => expect(approveButton()).not.toBeNull());

    expect([approveButton()?.textContent?.trim(), textOf("nol-teamrun-plan-card .progress"), approveButton()?.getAttribute("aria-disabled")])
      .toEqual([Resources.approvePlanLabel, null, null]);
    await click(approveButton());
    await click(approveButton());
    expect([context.count(MethodName.MessageApprovePlan), approveButton()?.getAttribute("aria-disabled")]).toEqual([1, "true"]);
    context.emit(EventName.MessageUpdated, awaitingPlan(true).toJson());
    answer.resolve(new MessageSendResult(followUp, [next]).toJson());
    await Wait.until(() => expect(store().messageIndexOf("c1").map(t => t.id)).toEqual(["m1", "m2", "m3", "m4"]));
    await show(awaitingPlan(true));

    expect([context.parametersOf(MethodName.MessageApprovePlan), approveButton(), textOf("nol-teamrun-plan-card .progress")])
      .toEqual([new MessageIdParams("m2").toJson(), null, Resources.planApproved]);
  });

  it.each([
    new PlanFirstCase("its chat's Plan first is off", false, false),
    new PlanFirstCase("a later message follows it", true, true)
  ])("offers no Approve plan on a plan-first reply's open plan once $state", async ({ planFirst, later }) => {
    const after = new Message("m3", "c1", 2, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "Shorter, please.")], null,
      SampleData.timestamp, null, SampleData.timestamp);
    await planningChat(planFirst, [SampleData.userMessage, awaitingPlan(), ...later ? [after] : []]);
    render(awaitingPlan());
    await Wait.until(() => expect(textOf("nol-teamrun-plan-card .title")).not.toBeNull());

    expect(approveButton()).toBeNull();
  });

  it("says why a plan couldn't be approved, and offers Approve plan again", async () => {
    await planningChat();
    context.fail(MethodName.MessageApprovePlan, "The reply has no plan waiting for approval.");
    render(awaitingPlan());
    await Wait.until(() => expect(approveButton()).not.toBeNull());

    await click(approveButton());

    await Wait.until(() => expect(context.noticeText()).toContain("The reply has no plan waiting for approval."));
    expect([context.shownNotices().at(-1)?.title, approveButton()?.getAttribute("aria-disabled")])
      .toEqual([Resources.chatActionTitles[ChatAction.ApprovePlan], null]);
  });

  it("opens a plan waiting for approval by itself, folds and opens it again on its header without approving it, Approve plan and the chevron staying put",
    async () => {
      await planningChat();
      render(awaitingPlan());
      await Wait.until(() => expect(approveButton()).not.toBeNull());
      const header = (): HTMLButtonElement => Required.of(element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header"));
      const chevronGap = (): number => header().getBoundingClientRect().right - Required.of(header().querySelector(".chevron")).getBoundingClientRect().right;
      const inset = AppearanceFixture.measureLook("space-3");
      expect(header().getAttribute("aria-expanded")).toBe("true");
      AppearanceFixture.expectPixels(chevronGap(), inset);

      await click(header());
      expect([header().getAttribute("aria-expanded"), approveButton()?.textContent?.trim(), element().querySelector("nol-teamrun-plan-card .body")])
        .toEqual(["false", Resources.approvePlanLabel, null]);
      AppearanceFixture.expectPixels(chevronGap(), inset);
      await click(header());
      expect([header().getAttribute("aria-expanded"), approveButton()?.textContent?.trim(), context.count(MethodName.MessageApprovePlan)])
        .toEqual(["true", Resources.approvePlanLabel, 0]);
    });

  it("offers Move to background on the live line of a running command its provider offered to move, at the line's end before its Running state, moves it once, offers it on an older running command once its row is open, which moves that one once too, and offers none on another step or provider",
    async () => {
      const claude = new ProviderKind("claude", "Claude Code", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
      const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null,
        SampleData.abilities({ [ProviderAbility.MoveCommand]: AbilityCell.cannot("it has no request to move one") }));
      context.answer(MethodName.ProviderKindList, () => [codex.toJson(), claude.toJson(), new ProviderKind("grok", "Grok", true).toJson()]);
      await Wait.until(() => expect(store().kinds().map(t => t.id)).toEqual(["codex", "claude", "grok"]));
      const answer = new DeferredResponse();
      context.answer(MethodName.MessageCommandMove, () => answer.promise);
      const build = detail(0, DetailKind.Command, "> npm run build", { tool: "Bash", toolUseId: "tool-1", movable: true });
      const reply = (kind: string, status: MessageStatus, details: readonly MessageDetail[]): Message =>
        new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", status, details,
          new Provenance("a1", new RequestedSettings(kind, null, null), new ObservedSettings(kind, null, null, null), "s1", false),
          SampleData.timestamp, SampleData.timestamp, null);
      const move = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>(".activity-step .step-move-live");
      const open = async (shown: Message): Promise<void> => {
        await show(shown);
        await frames(() => !Object.isNull(element().querySelector(".activity-step-title")));
      };
      context.changeSetting(Resources.showLastTextOnlySetting, true);

      const placed = (): boolean[] => {
        const line = box(".activity-step");
        const button = Required.of(move()).getBoundingClientRect();
        return [button.left >= box(".activity-step-title").right - 0.5, button.right <= line.right + 0.5, Math.abs(middleOf(button) - middleOf(line)) <= 1];
      };
      render(reply("claude", MessageStatus.Running, [build]));
      await open(reply("claude", MessageStatus.Running, [build]));
      expect([move()?.textContent?.trim(), element().querySelectorAll(".step-move-live, .step-move").length])
        .toEqual([Resources.moveToBackgroundLabel, 1]);
      const wide = placed();
      element().style.width = "240px";
      expect([wide, placed()]).toEqual([[true, true, true], [true, true, true]]);
      element().style.width = "";
      await click(move());
      await click(move());

      expect([context.count(MethodName.MessageCommandMove), context.parametersOf(MethodName.MessageCommandMove), move()?.getAttribute("aria-disabled")])
        .toEqual([1, new CommandMoveParams("m2", 0).toJson(), "true"]);
      answer.resolve(reply("claude", MessageStatus.Running, [build]).toJson());
      await Wait.until(() => expect(move()?.getAttribute("aria-disabled")).toBeNull());

      const both = reply("claude", MessageStatus.Running, [build, detail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "tool-2" })]);
      await open(both);
      await click(element().querySelector<HTMLButtonElement>(".activity-toggle"));
      await click(element().querySelector<HTMLButtonElement>(".run-toggle"));
      await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-activity-block .step-move")).toHaveLength(1));
      expect(move()).toBeNull();
      const older = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>("nol-teamrun-activity-block .step-move");
      const moved = new DeferredResponse();
      context.answer(MethodName.MessageCommandMove, () => moved.promise);
      await click(older());
      await click(older());

      expect([context.count(MethodName.MessageCommandMove), context.parametersOf(MethodName.MessageCommandMove), older()?.getAttribute("aria-disabled")])
        .toEqual([2, new CommandMoveParams("m2", 0).toJson(), "true"]);
      moved.resolve(both.toJson());
      await Wait.until(() => expect(older()?.getAttribute("aria-disabled")).toBeNull());

      await click(element().querySelector<HTMLButtonElement>(".activity-toggle"));
      const shown: (HTMLButtonElement | null)[] = [];
      for (const kind of ["codex", "grok", "copilot"]) {
        await open(reply(kind, MessageStatus.Running, [build]));
        shown.push(move());
      }
      await open(reply("claude", MessageStatus.Running, [detail(0, DetailKind.FileChange, "Edit: D:\\repo\\a.ts",
        { tool: "Edit", input: { file_path: "D:\\repo\\a.ts", old_string: "a", new_string: "b" } })]));
      shown.push(move());
      await open(reply("claude", MessageStatus.Running, [detail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "tool-2" })]));
      shown.push(move());
      expect(shown).toEqual([null, null, null, null, null]);
    });

  it("says why a command couldn't move to the background, and offers Move to background again", async () => {
    const claude = new ProviderKind("claude", "Claude Code", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
    context.answer(MethodName.ProviderKindList, () => [claude.toJson()]);
    await Wait.until(() => expect(store().kinds().map(t => t.id)).toEqual(["claude"]));
    context.fail(MethodName.MessageCommandMove, "The command already ended.");
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    const build = detail(0, DetailKind.Command, "> npm run build", { tool: "Bash", toolUseId: "tool-1", movable: true });
    render(new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Running, [build],
      new Provenance("a1", new RequestedSettings("claude", null, null), new ObservedSettings("claude", null, null, null), "s1", false),
      SampleData.timestamp, SampleData.timestamp, null));
    const move = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>(".activity-step .step-move-live");
    await frames(() => !Object.isNull(move()));

    await click(move());

    await Wait.until(() => expect(context.noticeText()).toContain("The command already ended."));
    expect([context.shownNotices().at(-1)?.title, move()?.getAttribute("aria-disabled")]).toEqual([Resources.chatActionTitles[ChatAction.MoveCommand], null]);
  });

  it("opens a reply's plan in its block, its text then its checklist, selects that reply's plan without opening the Plans view, and closes it again", async () => {
    const text = detail(4, DetailKind.Plan, "Move the cache", new ReplyPlan([], null, "## Move the cache\n\nRead it first.").toJson());
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "Here's my plan."), text,
      planned(PlanStepStatus.Completed, PlanStepStatus.InProgress, PlanStepStatus.Pending), detail(3, DetailKind.Text, "Done.")]);
    render(reply);
    await Wait.until(() => expect(element().textContent).toContain("Done."), MarkdownWait.coldImport);
    const header = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header");
    const paragraph = (value: string): Element | undefined => [...element().querySelectorAll("p")].find(t => t.textContent?.trim() === value);
    const follows = (first: Element | null | undefined, second: Element | null | undefined): number =>
      Required.of(first).compareDocumentPosition(Required.of(second)) & Node.DOCUMENT_POSITION_FOLLOWING;
    const shown = (): string[] => [...element().querySelectorAll("nol-plan .nol-plan-text")].map(t => Required.of(t.textContent).trim());

    expect([textOf("nol-teamrun-plan-card .title"), textOf("nol-teamrun-plan-card .progress")]).toEqual(["Plan", "1 of 3"]);
    expect(paragraph("Read it first.")).toBeUndefined();
    expect([store().planFocus(), context.shownViews]).toEqual([null, []]);

    await click(header());
    await Wait.until(() => expect(paragraph("Read it first.")).toBeDefined(), MarkdownWait.coldImport);
    const card = element().querySelector("nol-teamrun-plan-card");
    const plan = element().querySelector("nol-plan");
    expect(header()?.getAttribute("aria-expanded")).toBe("true");
    expect(shown()).toEqual(["Read the code", "Fixing the bug", "Run the tests"]);
    expect([follows(card, paragraph("Read it first.")), follows(paragraph("Read it first."), plan), follows(plan, paragraph("Done."))])
      .toEqual([Node.DOCUMENT_POSITION_FOLLOWING, Node.DOCUMENT_POSITION_FOLLOWING, Node.DOCUMENT_POSITION_FOLLOWING]);
    const focus = store().planFocus();
    expect([focus?.conversationId, focus?.messageId, focus?.sequence]).toEqual([reply.chatId, reply.id, reply.sequence]);
    expect(context.shownViews).toEqual([]);

    await click(header());
    expect([header()?.getAttribute("aria-expanded"), element().querySelector("nol-plan"), paragraph("Read it first.")]).toEqual(["false", null, undefined]);
    expect([store().planFocus(), context.shownViews]).toEqual([focus, []]);
  });

  it("shows the step its reply left in progress as not done, with no spinner and its own text, once the reply ends in any way", async () => {
    const running = planReply(planned(PlanStepStatus.Completed, PlanStepStatus.InProgress, PlanStepStatus.Pending));
    render(running);
    await Wait.until(() => expect(element().textContent).toContain("Done."), MarkdownWait.coldImport);
    await click(element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header"));
    await Wait.until(() => expect(element().querySelector("nol-plan")).not.toBeNull());
    const steps = (): PlanStepShown[] => [...element().querySelectorAll("nol-plan .nol-plan-step")]
      .map(t => new PlanStepShown(Required.of(one(".nol-plan-text", t).textContent).trim(), !Object.isNull(t.querySelector(".nol-plan-spinner"))));
    const marker = (index: number): DOMRect => {
      const found = element().querySelectorAll("nol-plan .nol-plan-marker")[index];
      if (Object.isUndefined(found))
        throw new PartReadError(`The plan shows no step marker ${index}.`);
      return found.getBoundingClientRect();
    };

    expect(steps()).toEqual([new PlanStepShown("Read the code", false), new PlanStepShown("Fixing the bug", true), new PlanStepShown("Run the tests", false)]);

    for (const status of [MessageStatus.Completed, MessageStatus.Failed, MessageStatus.Cancelled, MessageStatus.Interrupted]) {
      await show(SampleData.withStatus(running, status));
      expect([status, steps(), textOf("nol-teamrun-plan-card .progress")]).toEqual([status,
        [new PlanStepShown("Read the code", false), new PlanStepShown("Fix the bug", false), new PlanStepShown("Run the tests", false)], "1 of 3"]);
      const ended = marker(1);
      const pending = marker(2);
      AppearanceFixture.expectPixels(ended.left, pending.left);
      AppearanceFixture.expectPixels(ended.width, pending.width);
      AppearanceFixture.expectPixels(ended.height, pending.height);
    }
  });

  it("opens a plan with only a checklist to its checklist, and one with only text to its text, without progress in its card", async () => {
    render(planReply(planned(PlanStepStatus.Completed, PlanStepStatus.Pending)));
    await Wait.until(() => expect(element().textContent).toContain("Done."), MarkdownWait.coldImport);
    const header = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header");
    const markdown = element().querySelectorAll(".nol-markdown-view").length;
    await click(header());
    await Wait.until(() => expect(element().querySelectorAll("nol-plan .nol-plan-text")).toHaveLength(2));
    expect(element().querySelectorAll(".nol-markdown-view")).toHaveLength(markdown);

    render(SampleData.withStatus(new Message("m7", "c1", 7, MessageAuthor.Provider, "m1", MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null), MessageStatus.Completed, [detail(0, DetailKind.Plan, "Ship it", new ReplyPlan([], null, "# Ship it\n\nThen tell me.").toJson())]));
    await Wait.until(() => expect(textOf("nol-teamrun-plan-card .title")).toBe("Plan"), MarkdownWait.coldImport);
    expect(element().querySelector("nol-teamrun-plan-card .progress")).toBeNull();
    await click(header());
    await Wait.until(() => expect([...element().querySelectorAll("p")].map(t => t.textContent?.trim())).toContain("Then tell me."), MarkdownWait.coldImport);
    expect(element().querySelector("nol-plan")).toBeNull();
  });

  it("heads a plan whose text starts with its own heading Plan, an underlined one or a lone hash mark included, and one without a heading with its first line, a list item or a rule after a blank line included", async () => {
    const texted = (text: string): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
      [detail(0, DetailKind.Plan, "Plan", new ReplyPlan([], null, text).toJson())]);
    const title = (): string | null => textOf("nol-teamrun-plan-card .title");
    render(texted("## Move the cache\n\nRead it first."));
    await Wait.until(() => expect(title()).not.toBeNull(), MarkdownWait.coldImport);

    expect(title()).toBe("Plan");
    await show(texted("\n   # Ship it\nThen tell me."));
    expect(title()).toBe("Plan");
    await show(texted("Move the cache first.\n\nThen tell me."));
    expect(title()).toBe("Move the cache first.");
    await show(texted("#cache stays where it is."));
    expect(title()).toBe("#cache stays where it is.");
    for (const heading of ["Move the cache\n==============\n\nRead it first.", "Move the cache\r\n---\r\nRead it first.", "  Move the cache\n   ===  ", "#", "##\nRead it first."]) {
      await show(texted(heading));
      expect(title()).toBe("Plan");
    }
    for (const titled of [new PlanTitleCase("Move the cache\n\n---\nRead it first.", "Move the cache"), new PlanTitleCase("Move the cache\n- - -", "Move the cache"),
      new PlanTitleCase("- Read the code\n---", "- Read the code"), new PlanTitleCase("1. Read the code\n===", "1. Read the code"), new PlanTitleCase("Move the cache\n= Read it first.", "Move the cache")]) {
      await show(texted(titled.text));
      expect(title()).toBe(titled.first);
    }
  });

  it("shows no plan card for a plan without text or steps, or one it can't read", async () => {
    render(planReply(planned()));
    await Wait.until(() => expect(element().textContent).toContain("Done."), MarkdownWait.coldImport);
    expect(element().querySelector("nol-teamrun-plan-card")).toBeNull();
    await show(planReply(detail(1, DetailKind.Plan, "Plan", { steps: "Read the code" })));
    expect(element().querySelector("nol-teamrun-plan-card")).toBeNull();
    expect(element().textContent).toContain("Done.");
  });

  it("writes the times of a limit's notes in the person's format, follows a change of it, and keeps the words of a note stored without them", async () => {
    TimeFormatService.register(context);
    const day = new Date(SampleData.timestamp);
    const stopped = "Stopped: Claude · Work reached its usage limit. Every Sustain entry is out: Work resets at 18:05, Spare on Oct 12 at 09:00.";
    const times = [{ start: stopped.indexOf("at 18:05"), text: "at 18:05", at: new Date(new Date(day).setHours(18, 5, 0, 0)).toISOString() },
      { start: stopped.indexOf("on Oct 12"), text: "on Oct 12 at 09:00", at: new Date(day.getFullYear(), 9, 12, 9, 0).toISOString() }];
    const old = "Stopped: Claude · Work reached its usage limit. It resets at 18:00.";
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [detail(0, DetailKind.Error, stopped, { stopped: true, times }), detail(1, DetailKind.Error, old, { stopped: true }),
      detail(2, DetailKind.Error, "Back at 18:05.", { times: [{ start: 5, text: "at 18:05", at: times[0]?.at ?? null }] })]));
    const shown = (): (string | undefined)[] => [...element().querySelectorAll(".reply-stopped, .reply-error-text")].map(t => t.textContent?.trim());
    const line = (words: string): string => `Stopped: Claude · Work reached its usage limit. Every Sustain entry is out: ${words}`;

    await Wait.until(() => expect(shown()).toEqual([line("Work resets at 6:05 PM, Spare on Oct 12, 9:00 AM."), old, "Back at 6:05 PM."]));
    context.changeSetting("desktop.timeFormat", "HH:mm");
    context.changeSetting("desktop.dateTimeFormat", "d MMM yyyy, HH:mm");

    await Wait.until(() => expect(shown()).toEqual([line("Work resets at 18:05, Spare on 12 Oct, 09:00."), old, "Back at 18:05."]));
  });

  for (const clock of Clock.all)
    it(`copies a limit's note with its time as the chat shows it, with ${clock.name}`, async () => {
      TimeFormatService.register(context);
      clock.choose(context);
      const limit = "Stopped: Claude · Work reached its usage limit. It resets at 18:05.";
      const at = new Date(new Date(SampleData.timestamp).setHours(18, 5, 0, 0)).toISOString();
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [detail(0, DetailKind.Text, "Read the client."),
        detail(1, DetailKind.Error, limit, { stopped: true, times: [{ start: limit.indexOf("at 18:05"), text: "at 18:05", at }] })]));
      await fixture.whenStable();
      const writer = clipboard();

      await click(Required.of(element().querySelector<HTMLButtonElement>(".nol-message-copy")));

      await Wait.until(() => expect(writer.texts).toEqual([`Read the client.\n\nStopped: Claude · Work reached its usage limit. It resets at ${clock.pick("18:05", "6:05 PM")}.`]));
    });

  it("shows a failed reply's error in its place in the error colour with no Failed chip above it and no retry it cannot offer, says Failed only with no error, and marks stopped replies", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [detail(0, DetailKind.Text, "Partial."), detail(1, DetailKind.Error, "The provider refused.")]));
    await Wait.until(() => expect(element().textContent).toContain("Partial."));

    const probe = element().appendChild(document.createElement("span"));
    probe.style.color = "var(--nol-error)";
    expect(textOf(".reply-error-text")).toBe("The provider refused.");
    expect(textOf(".reply-error-glyph")).toBe("error");
    expect(getComputedStyle(one(".reply-error")).color).toBe(getComputedStyle(probe).color);
    expect(getComputedStyle(probe).color).not.toBe(getComputedStyle(element()).color);
    expect(box(".reply-error-glyph").right).toBeLessThanOrEqual(box(".reply-error-text").left);
    expect(element().querySelectorAll(".nol-markdown-view")).toHaveLength(1);
    expect(element().querySelector(".nol-message-header .nol-chip")).toBeNull();
    expect(element().querySelector(".nol-message-error, .nol-message-retry, .nol-message-status")).toBeNull();
    probe.remove();

    const marks: StatusMark[] = [];
    for (const status of [MessageStatus.Pending, MessageStatus.AwaitingApproval, MessageStatus.Cancelled, MessageStatus.Interrupted, MessageStatus.Failed]) {
      await show(SampleData.withStatus(SampleData.reply, status, []));
      const chip = element().querySelector(".nol-message-header .nol-chip");
      marks.push(new StatusMark(status, chip?.textContent?.trim() ?? null, chip?.classList.contains("nol-chip-failed") ?? null));
    }
    expect(marks).toEqual([
      new StatusMark(MessageStatus.Pending, null, null), new StatusMark(MessageStatus.AwaitingApproval, "Waiting for permission", false), new StatusMark(MessageStatus.Cancelled, "Cancelled", false),
      new StatusMark(MessageStatus.Interrupted, "Interrupted", false), new StatusMark(MessageStatus.Failed, "Failed", true)
    ]);
    expect(element().querySelector(".activity-label")).toBeNull();
  });

  it("names the provider and its reset above the error of a reply that failed while its plan was used up, on its own line at the error's edge", async () => {
    const until = new Date(clock.now() + 7_200_000).toISOString();
    const failed = (payload: Record<string, unknown> | null): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Failed,
      [detail(0, DetailKind.Error, "The provider's turn failed: You've hit your limit.", payload)]);
    const notes = (): string[] => [...element().querySelectorAll(".reply-error-used-up")].map(t => Required.of(t.textContent).trim());
    render(failed(null));
    await Wait.until(() => expect(textOf(".nol-message-author")).toBe("Codex · Work"));
    const plain = notes();
    await show(failed({ action: ReplyAction.ChooseModel, usedUp: false }));
    const notUsedUp = notes();
    await show(failed({ usedUp: true, usedUpUntil: null }));
    const unknown = notes();
    await show(failed({ usedUp: true, usedUpUntil: until }));
    const texts = [...element().querySelectorAll(".reply-error-text")];
    const space = AppearanceFixture.measureLook("space-2");

    expect([plain, notUsedUp]).toEqual([[], []]);
    expect(unknown).toEqual([Resources.formatUsedUpTurn("Codex · Work", Resources.usedUpLabel)]);
    expect(notes()).toEqual([Resources.formatUsedUpTurn("Codex · Work", TestBed.inject(UsageFormatterService).usedUpState(until))]);
    expect(notes()[0]).toMatch(/^Codex · Work: used up, back [^.]+\.$/);
    expect(texts.map(t => Required.of(t.textContent).trim())).toEqual([notes()[0], "The provider's turn failed: You've hit your limit."]);
    const first = Required.of(texts[0]).getBoundingClientRect();
    const second = Required.of(texts[1]).getBoundingClientRect();
    expect(first.left).toBeCloseTo(second.left, 1);
    expect(second.top - first.bottom).toBeCloseTo(space, 1);
    expect(first.right).toBeLessThanOrEqual(box(".reply-error").right);

    await show(failed({ usedUp: true, usedUpUntil: new Date(clock.now() - 3_600_000).toISOString() }));
    expect(notes()[0]).toMatch(/^Codex · Work: was used up until [^.]+[.]$/);
  });

  it("names the limit pool of the reply's model above its error where the provider's limits hold for groups of models", async () => {
    const limitPools = [new LimitPool("other", "Other", "gpt-other"), new LimitPool("rest", "Rest", String.empty)].map(t => t.toJson());
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools }]);

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed,
      [detail(0, DetailKind.Error, "The limit is reached.", { usedUp: true, usedUpUntil: null })]));

    await Wait.until(() => expect(textOf(".reply-error-used-up")).toBe("Codex \u00B7 Work \u00B7 Rest: used up."));
  });

  it("says once that a reply failed for its model, in its red error, with no model button and no Failed chip", async () => {
    const unavailable = detail(1, DetailKind.Error, "Grok doesn't offer the model grok-4.7.", { action: ReplyAction.ChooseModel });
    render(new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Failed, [unavailable], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, SampleData.timestamp, [], null, null));
    await fixture.whenStable();

    expect([textOf(".reply-error-text"), element().querySelectorAll(".reply-error").length, element().querySelector(".reply-error button"),
      element().querySelector(".nol-message-header .nol-chip")]).toEqual(["Grok doesn't offer the model grok-4.7.", 1, null, null]);
  });

  describe("a reply that failed because TeamRun's database is damaged", () => {
    const madeAt = "2026-12-23T08:00:00.000Z";
    const show = (payload: Record<string, unknown> | null = { action: ReplyAction.RestoreBackup }): void =>
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [detail(1, DetailKind.Error, "TeamRun's database is damaged.", payload)]));
    const shownAsync = (): Promise<void> => Wait.until(() => expect(textOf(".restore-backup")).toBe("Restore the backup"));

    it("offers the newest checked backup under the error, and asks to restore it", async () => {
      context.answer(MethodName.RestorableBackupRead, () => madeAt);
      const run = vi.spyOn(context, "runCommandAsync").mockResolvedValue(null);
      show();
      await shownAsync();
      expect(box(".restore-backup").left).toBeCloseTo(box(".reply-error-text").left, 1);
      expect(box(".restore-backup").top).toBeGreaterThanOrEqual(box(".reply-error-text").bottom);

      await click(element().querySelector(".restore-backup"));

      await Wait.until(() => expect(run.mock.calls).toEqual([["desktop.restoreDatabase", { module: "teamrun", backupMadeAt: madeAt }]]));
      expect([element().querySelector(".reply-restore-problem"), element().querySelector(".restore-backup")]).toEqual([null, expect.any(HTMLElement)]);
    });

    it("says that the backup is gone when it went away before the press, in the button's place and with the focus", async () => {
      context.answer(MethodName.RestorableBackupRead, () => madeAt);
      const run = vi.spyOn(context, "runCommandAsync");
      show();
      await shownAsync();
      context.answer(MethodName.RestorableBackupRead, () => null);

      await click(element().querySelector(".restore-backup"));

      await Wait.until(() => expect(textOf(".reply-restore-problem")).toBe("The backup isn't there any more."));
      await Wait.until(() => expect(document.activeElement).toBe(element().querySelector(".reply-restore-problem")));
      expect([element().querySelector(".restore-backup"), run.mock.calls]).toEqual([null, []]);
    });

    it("asks again when the runtime restarted, so neither a button nor a word about a lost backup stays from the run before", async () => {
      context.answer(MethodName.RestorableBackupRead, () => madeAt);
      show();
      await shownAsync();
      context.answer(MethodName.RestorableBackupRead, () => null);

      EngineResync.request(context);

      await Wait.until(() => expect(element().querySelector(".restore-backup")).toBeNull());
      expect(element().querySelector(".reply-restore-problem")).toBeNull();
    });

    it("offers the backup again once a later run finds it, and drops an earlier run's late answer", async () => {
      context.answer(MethodName.RestorableBackupRead, () => madeAt);
      show();
      await shownAsync();
      context.answer(MethodName.RestorableBackupRead, () => null);
      await click(element().querySelector(".restore-backup"));
      await Wait.until(() => expect(textOf(".reply-restore-problem")).toBe("The backup isn't there any more."));
      const late = new DeferredResponse();
      context.answer(MethodName.RestorableBackupRead, () => late.promise);
      context.emit(EventName.StateResyncRequested, null);
      context.answer(MethodName.RestorableBackupRead, () => madeAt);

      context.emit(EventName.StateResyncRequested, null);
      await shownAsync();
      late.resolve(null);
      await ReplyHistoryHost.settleAsync();
      await fixture.whenStable();

      expect([element().querySelector(".reply-restore-problem"), textOf(".restore-backup")]).toEqual([null, "Restore the backup"]);
    });

    it("rings that line only after a press by keyboard, in the kit's focus colour, and leaves the red to the error above it", async () => {
      AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
      const pressAsync = async (press: (button: HTMLElement) => Promise<void>): Promise<CSSStyleDeclaration> => {
        context.answer(MethodName.RestorableBackupRead, () => madeAt);
        show();
        await shownAsync();
        context.answer(MethodName.RestorableBackupRead, () => null);
        await press(Required.of(element().querySelector<HTMLElement>(".restore-backup")));
        await Wait.until(() => expect(document.activeElement).toBe(Required.of(element().querySelector(".reply-restore-problem"))));
        return getComputedStyle(Required.of(element().querySelector(".reply-restore-problem")));
      };

      const clicked = await pressAsync(t => userEvent.click(t));
      expect(clicked.outlineStyle).toBe("none");
      expect(clicked.color).not.toBe(getComputedStyle(Required.of(element().querySelector(".reply-error"))).color);
      fixture.destroy();

      const pressed = await pressAsync(async t => {
        t.focus();
        await userEvent.keyboard("{Enter}");
      });
      const probe = document.createElement("span");
      probe.style.color = "var(--nol-accent)";
      element().append(probe);
      expect([pressed.outlineStyle, pressed.outlineColor, pressed.outlineOffset]).toEqual(["solid", getComputedStyle(probe).color, "2px"]);
      probe.remove();
    });

    it("says why it couldn't ask, keeps the button, and drops that on the next press", async () => {
      context.answer(MethodName.RestorableBackupRead, () => madeAt);
      const run = vi.spyOn(context, "runCommandAsync").mockRejectedValueOnce(new Error("The runtime is gone.")).mockRejectedValueOnce("Closed.").mockResolvedValue(null);
      show();
      await shownAsync();
      for (const problem of ["The runtime is gone.", "Closed."]) {
        await click(element().querySelector(".restore-backup"));
        await Wait.until(() => expect(textOf(".reply-restore-problem")).toBe(problem));
      }
      await click(element().querySelector(".restore-backup"));

      await Wait.until(() => expect([run.mock.calls.length, element().querySelector(".reply-restore-problem")]).toEqual([3, null]));
    });

    it("offers nothing without a checked backup, when the search fails, or when the reply failed for another reason", async () => {
      context.answer(MethodName.RestorableBackupRead, () => null);
      show();
      await Wait.until(() => expect(context.count(MethodName.RestorableBackupRead)).toBe(1));
      await fixture.whenStable();
      expect(element().querySelector(".restore-backup")).toBeNull();

      context.fail(MethodName.RestorableBackupRead, "The folder can't be read.");
      show();
      await Wait.until(() => expect(context.count(MethodName.RestorableBackupRead)).toBe(2));
      await fixture.whenStable();
      expect(element().querySelector(".restore-backup")).toBeNull();

      context.answer(MethodName.RestorableBackupRead, () => madeAt);
      show(null);
      await fixture.whenStable();
      expect([element().querySelector(".restore-backup"), context.count(MethodName.RestorableBackupRead)]).toEqual([null, 2]);
    });
  });

  it("offers Providers under the error of a reply whose provider needs a sign-in, until the provider is signed in", async () => {
    const refused = detail(1, DetailKind.Error, "Codex isn't signed in. Choose Providers to connect one.", { action: ReplyAction.SignIn });
    context.answer(MethodName.ProviderList, () => [SampleData.provider.withCheck(AuthStatus.Expired, null, "1.0", SampleData.timestamp, null).toJson()]);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [refused]));
    expect(element().querySelector(".show-providers")).toBeNull();
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await Wait.until(() => expect(textOf(".show-providers")).toBe(Resources.providersTitle));
    expect(box(".show-providers").left).toBeCloseTo(box(".reply-error-text").left, 1);
    expect(box(".show-providers").top).toBeGreaterThanOrEqual(box(".reply-error-text").bottom);

    await click(element().querySelector(".show-providers"));
    expect(context.openedDocuments.at(-1)).toMatchObject({ name: Resources.providersDocumentName, instance: Resources.providersDocumentInstance });

    context.emit(EventName.ProviderUpdated, SampleData.provider.toJson());
    await Wait.until(() => expect(element().querySelector(".show-providers")).toBeNull());
  });

  it("offers Start a new session under the error of a reply that failed again in its teammate's session, and resets that teammate's session", async () => {
    context.answer(MethodName.ChatSessionReset, () => SampleData.userMessage.toJson());
    const again = detail(1, DetailKind.Error, "The provider's turn failed again in the session its last reply failed in: Internal error",
      { action: ReplyAction.NewSession, nativeSessionId: "s1" });
    const unnamed = detail(1, DetailKind.Error, "The provider's turn failed again in the session its last reply failed in: Internal error",
      { action: ReplyAction.NewSession });
    const failed = (error: MessageDetail, teammateId: string | null): Message => new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Failed,
      [error], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], teammateId,
      Object.isNull(teammateId) ? null : "Alice");
    render(failed(detail(1, DetailKind.Error, "The provider's turn failed: Internal error"), "alice"));
    expect(element().querySelector(".start-new-session")).toBeNull();

    await show(failed(again, "alice"));
    expect(textOf(".start-new-session")).toBe(Resources.startNewSessionLabel);
    expect(element().querySelector(".choose-model")).toBeNull();
    expect(box(".start-new-session").left).toBeCloseTo(box(".reply-error-text").left, 1);
    expect(box(".start-new-session").top).toBeGreaterThanOrEqual(box(".reply-error-text").bottom);
    await click(element().querySelector(".start-new-session"));
    await Wait.until(() => expect(SessionResets.sentOf(context)).toEqual(["c1/alice"]));
    expect(SessionResets.sessionsOf(context)).toEqual(["s1"]);

    await show(failed(unnamed, null));
    await click(element().querySelector(".start-new-session"));
    await Wait.until(() => expect(SessionResets.sentOf(context)).toEqual(["c1/alice", "c1/default"]));
    expect(SessionResets.sessionsOf(context)).toEqual(["s1", null]);
  });

  it("hides Start a new session on a failed reply once a later reply, even one that recorded no session or model, or a reset follows it", async () => {
    const again = detail(1, DetailKind.Error, "The provider's turn failed again in the session its last reply failed in: Internal error",
      { action: ReplyAction.NewSession, nativeSessionId: "s1" });
    const failed = (teammateId: string | null): Message => new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Failed,
      [again], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], teammateId,
      Object.isNull(teammateId) ? null : "Alice");
    render(failed("alice"));
    expect(element().querySelector(".start-new-session")).not.toBeNull();

    const unrecorded = new Provenance("a1", new RequestedSettings("codex", null, null), new ObservedSettings(null, null, null, null), null, false);
    context.emit(EventName.MessageCreated, new Message("m9", "c1", 9, MessageAuthor.Provider, "m1", MessageStatus.Failed, [], unrecorded,
      SampleData.timestamp, null, SampleData.timestamp, [], "alice", "Alice").toJson());
    await Wait.until(() => expect(element().querySelector(".start-new-session")).toBeNull());

    await show(failed(null));
    expect(element().querySelector(".start-new-session")).not.toBeNull();
    context.emit(EventName.MessageCreated, new Message("m10", "c1", 10, MessageAuthor.TeamRun, null, MessageStatus.Completed,
      [SessionResets.note(SessionResets.payload({ teammateId: null }))], null, SampleData.timestamp, null, SampleData.timestamp).toJson());
    await Wait.until(() => expect(element().querySelector(".start-new-session")).toBeNull());
  });

  it("names a teammate's reply by the teammate and TeamRun's own messages as TeamRun", async () => {
    render(new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Completed, [], SampleData.provenance, SampleData.timestamp, SampleData.timestamp,
      SampleData.timestamp, [], "t1", "Reviewer"));
    expect(textOf(".nol-message-author")).toBe("Reviewer");
    expect(textOf(".nol-message-avatar")).toBe("R");

    await show(new Message("m8", "c1", 7, MessageAuthor.Provider, "m1", MessageStatus.Completed, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, SampleData.timestamp, [], "t2", "Code Reviewer"));
    expect(textOf(".nol-message-author")).toBe("Code Reviewer");
    expect(textOf(".nol-message-avatar")).toBe("CR");

    await show(new Message("m7", "c1", 6, MessageAuthor.TeamRun, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "Rewound.")], null, SampleData.timestamp, null,
      SampleData.timestamp));
    expect(textOf(".nol-message-author")).toBe("TeamRun");
    expect(element().textContent).toContain("Rewound.");
    expect(element().querySelector(".run-toggle, .activity-label")).toBeNull();
  });

  it("draws a default teammate's send as its replies are, under its provider's name, and never marks a sender's own name", async () => {
    context.changeSetting(Resources.otherChatMessagesSetting, "Open");
    new TeammateFixture(context);
    await Wait.until(() => expect(store().teammates().length).toBeGreaterThan(1));
    const look = (): AuthorLook => {
      const avatar = one(".nol-message-avatar");
      return new AuthorLook(Required.of(textOf(".nol-message-author")), Required.of(avatar.textContent).trim(), avatar.className,
        avatar.style.getPropertyValue("--nol-avatar-fill"));
    };
    const marked = (): string[] => [...element().querySelectorAll(".nol-markdown-mention")].map(t => Required.of(t.textContent).trim());
    const sent = (sender: MessageSender): Message => new Message("m9", "c1", 8, MessageAuthor.User, null, MessageStatus.Completed,
      [detail(0, DetailKind.Text, "@Bob asks @Alice to look.")], null, SampleData.timestamp, null, SampleData.timestamp, [], null, null, [], sender);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, []));
    const reply = look();

    await show(sent(new MessageSender("c2", null, "Codex")));
    await Wait.until(() => expect(marked()).toEqual(["@Bob", "@Alice"]), MarkdownWait.coldImport);
    expect(look()).toEqual(new AuthorLook("Codex", reply.letter, reply.className, reply.fill));
    expect(reply.author).toBe("Codex · Work");
    await show(sent(new MessageSender("c2", "bob", "Bob")));
    await Wait.until(() => expect(marked()).toEqual(["@Alice"]));
    expect(textOf(".nol-message-avatar")).toBe("B");
  });

  it("names an automation's message by the automation, with the automations' icon, and not as the person's own words", async () => {
    const sender = new MessageSender("c1", null, "Morning check", false, false, new SenderAutomation("x1", "claude", "ask", 1));
    render(new Message("m9", "c1", 8, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "Look at what is new.")], null,
      SampleData.timestamp, null, SampleData.timestamp, [], null, null, [], sender));
    await Wait.until(() => expect(textOf(".nol-message-author")).toBe("Morning check"));

    expect(one(".nol-message-avatar").querySelector("img")?.getAttribute("src")).toBe(Resources.automationAvatar);
    expect(MessageHeaders.isOwnWords(new Message("m9", "c1", 8, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null,
      SampleData.timestamp, [], null, null, [], sender))).toBe(false);
  });

  it("names a message a teammate sent from another chat by the teammate, not the person, with its chain's note, and opens its chat by its place", async () => {
    const note = "The chain stopped after 4 hand-offs. You can change this limit in Settings › TeamRun. Mention a teammate to go on.";
    const header = (): string[] => new ReplyHeader(element()).texts();
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(sentFrom("c1", [detail(0, DetailKind.Text, "What changed?"), detail(1, DetailKind.Note, note, { source: "handOff" })]));

    expect(header()).toEqual(["Code Reviewer", "from First"]);
    expect(textOf(".hand-off-note")).toBe(note);
    await click(one("button.sender-place"));
    expect(context.openedDocuments.at(-1)).toMatchObject({ name: Resources.conversationDocumentName, instance: "c1", title: "First" });

    await show(sentFrom("c-gone"));
    expect(header()).toEqual(["Code Reviewer", Resources.senderChatGone]);
    expect(element().querySelector("button.sender-place")).toBeNull();
    expect(element().querySelector(".hand-off-note")).toBeNull();
  });

  it("previews the sender's chat on a click on its place and keeps the tab on a double-click or with Ctrl or Cmd and Enter", async () => {
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(sentFrom("c1"));
    const place = one("button.sender-place");

    expect(await new ChatNameWalk(context).openAsync(place)).toEqual([ChatNameWalk.previews, ["c1"]]);
    expect(place.getAttribute("aria-keyshortcuts")).toBe(KeepShortcut.current());
  });

  it("previews a chat a text links to on a click and keeps the tab on a double-click or with Ctrl or Cmd and Enter", async () => {
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, `See [the chat](${Resources.chatLinkPrefix}c1).`)]));
    await Wait.until(() => expect(element().querySelector("a.nol-markdown-link")).not.toBeNull(), MarkdownWait.coldImport);

    expect(await new ChatNameWalk(context).openAsync(one("a.nol-markdown-link"))).toEqual([ChatNameWalk.previews, ["c1"]]);
  });

  it.each([
    new OrganizationPlaceCase("its own teammate, by its department", "org-bob", "bob", [], [], "· Operations"),
    new OrganizationPlaceCase("its own teammate in no department, by the organization's name", "org-alice", "alice", [], [], "· My organization"),
    new OrganizationPlaceCase("another teammate, by its title", "org-alice", "bob", [], [], "from Organization · Alice"),
    new OrganizationPlaceCase("its default teammate, by its title", "org-bob", null, [], [], "from Organization · Bob"),
    new OrganizationPlaceCase("its teammate no longer in the organization, without its title", "org-offline", "offline", [], [], "· Organization"),
    new OrganizationPlaceCase("its teammate in an organization that isn't listed, without its title", "org-elsewhere", "bob", [], [], "· Organization"),
    new OrganizationPlaceCase("its teammate and a title the person gave it, by that title", "org-renamed", "bob", [], [], "from Bob's desk")
  ])("names an Organization chat a message came from with $shown, and opens that chat from its place", async ({ chatId, teammateId, label }) => {
    OrganizationChats.answer(context, [OrganizationChats.renamed]);
    await Wait.until(() => expect([store().loaded(), OrganizationCatalog.of(context).listed()]).toEqual([true, true]));
    render(new Message("m9", "c2", 8, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "What changed?")], null, SampleData.timestamp, null,
      SampleData.timestamp, [], null, null, [], new MessageSender(chatId, teammateId, "Bob")));

    await Wait.until(() => expect(textOf(".sender-place")).toBe(label));
    await click(one("button.sender-place"));
    expect(context.openedDocuments.at(-1)).toMatchObject({ name: Resources.conversationDocumentName, instance: chatId });
  });

  it.each(["Folded", "Open"])("shows a message a teammate sent to its own chat open, with no chat line or chevron, with Messages from other chats set to %s",
    async setting => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      context.changeSetting(Resources.otherChatMessagesSetting, setting);

      render(sentFrom("c2"));
      await Wait.until(() => expect(element().textContent).toContain("What changed?"), MarkdownWait.coldImport);

      expect([new ReplyHeader(element()).texts(), element().querySelector(".sender-fold"), element().querySelector(".sender-place")])
        .toEqual([["Code Reviewer"], null, null]);
    });

  it("folds only the answer delivered to the sender, opens its Markdown and links to the sender's department", async () => {
    OrganizationChats.answer(context);
    await Wait.until(() => expect([store().loaded(), OrganizationCatalog.of(context).listed()]).toEqual([true, true]));
    const answer = detail(1, DetailKind.Text, "All **done**.", { replyTo: new MessageSender("org-bob", "bob", "Bob").toJson() });
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Checking."), answer]));
    await Wait.until(() => expect(element().textContent).toContain("Checking."), MarkdownWait.coldImport);
    expect([textOf(".sent-toggle"), textOf(".sent-chat"), textOf(".sent-chevron"), element().textContent?.includes("done")])
      .toEqual(["Reply to Bob", "· Operations", Resources.collapsedIcon, false]);
    await click(one(".sent-toggle"));
    await Wait.until(() => expect(textOf(".sent-text strong")).toBe("done"));
    expect(one(".sent-toggle").getAttribute("aria-expanded")).toBe("true");
    await click(one(".sent-chevron"));
    expect(element().querySelector(".sent-text")).toBeNull();
    fixture.componentRef.setInput("revealsText", "done");
    fixture.componentRef.setInput("flashStart", new Date());
    await Wait.until(() => expect(textOf(".sent-text strong")).toBe("done"));
    await click(one(".sent-chat"));
    expect(context.openedDocuments.at(-1)).toMatchObject({ name: Resources.conversationDocumentName, instance: "org-bob" });
  });

  it("keeps an answer inline until delivery supplies a readable sender", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Done.", { replyTo: {} })]));
    await Wait.until(() => expect(textOf(".nol-markdown-view")).toBe("Done."), MarkdownWait.coldImport);
    expect(element().querySelector(".sent-line")).toBeNull();
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Text, "Done.", { replyTo: new MessageSender("c1", null, "Codex").toJson() })
    ]));
    expect([textOf(".sent-toggle"), element().querySelector(".nol-markdown-view")]).toEqual(["Reply to Codex", null]);
  });

  it.each([true, false])("keeps the returned answer in its Reply to line and names the send before it in its work, with last text only set to %s", async lastOnly => {
    await Wait.until(() => expect(store().loaded()).toBe(true));
    context.changeSetting(Resources.showLastTextOnlySetting, lastOnly);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Text, "Final.", { replyTo: new MessageSender("c1", null, "Codex").toJson() }),
      SendSteps.call(1, "teamrun_send_message", { chat_id: "c1", text: "Check it" }),
      SendSteps.answer(2, 1, JSON.stringify(SendSteps.result("c1", [], ["Bob"]).toJson()))
    ]));
    await Wait.until(() => expect([...element().querySelectorAll(".sent-toggle")].map(t => t.textContent?.trim())).toEqual(["Reply to Codex"]));
    expect(lastOnly ? textOf(".name-work .name-text") : textOf(".run-note")).toBe(lastOnly ? "Worked for 1s · 1 message to Bob" : "To Bob · Check it");
    expect(element().querySelectorAll(".run-note")).toHaveLength(lastOnly ? 0 : 1);
    expect(element().textContent).not.toContain("Final.");
    await click(one(".sent-toggle"));
    await Wait.until(() => expect(textOf(".sent-text")).toBe("Final."), MarkdownWait.coldImport);
  });

  it("shows a message the reply sent to another chat where it was sent, as its run's line naming whom it went to, which opens to the message", async () => {
    await Wait.until(() => expect(store().loaded()).toBe(true));
    const result = JSON.stringify(SendSteps.result("c1", [], ["Bob"]).toJson());
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Text, "Sending it on."),
      SendSteps.call(1, "teamrun_send_message", { chat_id: "c1", text: `@Bob check the release. ${"It must pass on every system. ".repeat(20)}` }),
      SendSteps.answer(2, 1, result),
      detail(3, DetailKind.Text, "Sent.")
    ]));
    await Wait.until(() => expect(textOf(".run-toggle .run-text")).toMatch(/^To Bob · check the release\./u));
    await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view")).toHaveLength(2), MarkdownWait.coldImport);
    const order = [...element().querySelectorAll(".nol-markdown-view, .run-toggle .run-text")].map(t => t.textContent?.trim().slice(0, 14));

    expect([order, element().querySelector("nol-teamrun-sent-message"), element().querySelector(".call-thought")]).toEqual([["Sending it on.", "To Bob · check", "Sent."], null, null]);
    await click(one(".run-toggle"));
    await Wait.until(() => expect(textOf(".call-thought")).toContain("It must pass on every system."), MarkdownWait.coldImport);
    expect([textOf(".run-toggle .run-text"), element().querySelector(".call-row")]).toEqual(["To Bob", null]);
  });

  it.each([
    { send: "a denied send", status: MessageStatus.Completed,
      answer: [detail(2, DetailKind.Note, "Denied by the TeamRun user.", { toolUseId: "tu-1", isError: true, denied: true })] },
    { send: "a failed send", status: MessageStatus.Completed, answer: [detail(2, DetailKind.Note, "No chat c9.", { toolUseId: "tu-1", isError: true })] },
    { send: "a send waiting for the person's answer", status: MessageStatus.AwaitingApproval, answer: [] },
    { send: "a send still running", status: MessageStatus.Running, answer: [] }
  ])("shows no sent line for $send", async ({ status, answer }) => {
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(SampleData.withStatus(SampleData.reply, status, [
      detail(0, DetailKind.Text, "Sending it on."),
      SendSteps.call(1, "teamrun_send_message", { chat_id: "c1", text: "@Bob check the release" }),
      ...answer
    ]));

    await Wait.until(() => expect(element().querySelector(".run-toggle, .activity-step-title")).not.toBeNull());

    expect([element().querySelector("nol-teamrun-sent-message"), element().querySelector(".sent-line")]).toEqual([null, null]);
  });

  it("shows a message a finished reply couldn't send as an error naming whom it was for, once, and none once it ran or was sent again", async () => {
    const call = SendSteps.call(1, "teamrun_send_message", { chat_id: "c9", text: "@Bob check the release" });
    const failed = detail(2, DetailKind.Note, "No chat c9.", { toolUseId: "tu-1", isError: true });
    const again = SendSteps.call(3, "teamrun_send_message", { chat_id: "c9", text: "@Bob check the release" });
    const sent = SendSteps.answer(4, 3, JSON.stringify(SendSteps.result("c9", [], ["Bob"]).toJson()));
    const errors: (readonly (string | undefined)[])[] = [];
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "Sending it on."), call, failed]));
    await Wait.until(() => expect(element().querySelector(".run-toggle, .activity-step-title, .activity-toggle")).not.toBeNull());
    errors.push([...element().querySelectorAll(".reply-error-text")].map(t => t.textContent?.trim()));
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Sending it on."), call, failed, again,
      detail(4, DetailKind.Note, "No chat c9.", { toolUseId: "tu-3", isError: true })]));
    await Wait.until(() => expect(element().querySelectorAll(".reply-error-text")).toHaveLength(1));
    errors.push([...element().querySelectorAll(".reply-error-text")].map(t => t.textContent?.trim()));
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
      [detail(0, DetailKind.Text, "Sending it on."), call, failed, again, sent]));
    await Wait.until(() => expect(textOf(".run-toggle .run-text")).toContain("1 message to Bob"));
    errors.push([...element().querySelectorAll(".reply-error-text")].map(t => t.textContent?.trim()));

    expect(errors).toEqual([[], ["Couldn't send a message to Bob"], []]);
  });

  it.each([
    { case: "fixed and sent to the same chat", chatId: "c9", errors: [] },
    { case: "fixed and sent to another chat", chatId: "c8", errors: ["Couldn't send a message to Bob"] }
  ])("shows a send whose input didn't fit, then $case, as $errors, and keeps the failed step", async ({ chatId, errors }) => {
    const call = SendSteps.call(1, "teamrun_send_message", { chat_id: "c9", text: "@Bob check the release", wake: "yes" });
    const failed = detail(2, DetailKind.Note, "Input didn't fit the tool's schema.", { toolUseId: "tu-1", isError: true });
    const again = SendSteps.call(3, "teamrun_send_message", { chat_id: chatId, text: "@Bob please check the release" });
    const sent = SendSteps.answer(4, 3, JSON.stringify(SendSteps.result(chatId, [], ["Bob"]).toJson()));
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Sending it on."), call, failed, again, sent]));
    await Wait.until(() => expect(textOf(".run-toggle .run-text")).toContain("1 message to Bob"));
    await click(one(".run-toggle"));
    await Wait.until(() => expect([...element().querySelectorAll(".call-title")].map(t => t.textContent?.trim()).join(" | ")).toContain("Couldn't send a message"));

    expect([...element().querySelectorAll(".reply-error-text")].map(t => t.textContent?.trim())).toEqual(errors);
  });

  it("shows a message it couldn't send to one chat although the same text went to another, and one error for each chat it couldn't reach", async () => {
    const text = "@Bob check the release";
    const sent = [SendSteps.call(1, "teamrun_send_message", { chat_id: "c1", text }),
      SendSteps.answer(2, 1, JSON.stringify(SendSteps.result("c1", [], ["Bob"]).toJson()))];
    const failed = [SendSteps.call(3, "teamrun_send_message", { chat_id: "c9", text }),
      detail(4, DetailKind.Note, "No chat c9.", { toolUseId: "tu-3", isError: true })];
    const other = [SendSteps.call(5, "teamrun_send_message", { chat_id: "c8", text }),
      detail(6, DetailKind.Note, "No chat c8.", { toolUseId: "tu-5", isError: true })];
    const errors: number[] = [];
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Sending it on."), ...sent, ...failed]));
    await Wait.until(() => expect(element().querySelectorAll(".reply-error-text")).toHaveLength(1));
    errors.push(element().querySelectorAll(".reply-error-text").length);
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Sending it on."), ...sent, ...failed, ...other]));
    await Wait.until(() => expect(element().querySelectorAll(".reply-error-text")).toHaveLength(2));
    errors.push(element().querySelectorAll(".reply-error-text").length);

    expect([errors, [...element().querySelectorAll(".reply-error-text")].map(t => t.textContent?.trim())])
      .toEqual([[1, 2], ["Couldn't send a message to Bob", "Couldn't send a message to Bob"]]);
  });

  it("names the teammates a message goes to in the running step's line, and follows a renamed one, but not in a step that ended without saying whom", async () => {
    const bob = (name: string): JsonValue => new Teammate("bob", name, null, "a1", Harness.Provider, null, null, "t", "t").toJson();
    const call = SendSteps.call(1, "teamrun_message_report", { teammate_id: "bob", text: "Check the release" });
    const failed = detail(2, DetailKind.Note, "No chat c1.", { toolUseId: "tu-1", isError: true });
    const rename = async (name: string): Promise<void> => {
      context.answer(MethodName.TeammateList, () => [bob(name)]);
      context.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(store().teammates().map(t => t.name)).toEqual([name]));
      fixture.detectChanges();
    };
    const titles = (selector: string): readonly (string | undefined)[] => [...element().querySelectorAll(selector)].map(t => t.textContent?.trim());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [call]));

    await rename("Bob");
    await Wait.typed(() => titles(".activity-step-title").join(), "Sending a message to Bob");
    await rename("Robert");
    await Wait.typed(() => titles(".activity-step-title").join(), "Sending a message to Robert");

    context.changeSetting(Resources.showLastTextOnlySetting, true);
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [call, failed]));
    await Wait.until(() => expect(titles(".reply-error-text")).toEqual(["Couldn't send a message to Robert"]));
    await click(one(".activity-toggle"));
    await click(one(".run-toggle"));
    await Wait.until(() => expect(titles(".run-text")).toEqual(["Couldn't send a message"]));
  });

  it("names a message from outside TeamRun by its quoted label, marks it Outside and links no chat, even one with the sender's chat id", async () => {
    const header = (): string[] => new ReplyHeader(element()).texts();
    await Wait.until(() => expect(store().loaded()).toBe(true));

    render(new Message("m9", "c1", 8, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "@Bob what changed?")], null,
      SampleData.timestamp, null, SampleData.timestamp, [], null, null, [], new MessageSender("c1", null, "Codex on alpha", true)));

    expect(header()).toEqual(["\"Codex on alpha\"", "from outside TeamRun", "Outside"]);
    expect([element().querySelector(".sender-fold"), element().textContent?.includes("what changed?")]).toEqual([null, true]);
    expect(element().querySelector(".sender-outside")?.textContent?.trim()).toBe("from outside TeamRun");
    HeaderChipLook.expectAsTime(element());
  });

  it("opens a reply that a background task's end started with no mark, and keeps the mark out of its Activity", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Note, "Started when the background task `npm test` ended.", { source: "wake", taskId: "t1", command: "npm test" }),
      detail(1, DetailKind.Command, "> npm test\nok", { tool: "Bash" }),
      detail(2, DetailKind.Text, "The tests passed.")
    ]));

    expect([element().querySelector(".wake-note"), element().textContent?.includes("Started when")]).toEqual([null, false]);
    await click(element().querySelector(".run-toggle"));
    await Wait.until(() => expect(element().querySelector("nol-teamrun-activity-block")).not.toBeNull());
    expect(element().querySelector("nol-teamrun-activity-block")?.textContent).not.toContain("Started when");

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" })]));
    expect([element().querySelector(".wake-note"), element().textContent?.includes("Started when")]).toEqual([null, false]);
  });

  it("opens a reply that a chat's wake brought replies to with no wake row, as the replies show as their own messages, and one whose replies all failed with a closed row that names the chat and opens it, with no ID", async () => {
    const failed = [{ name: "Carol", status: MessageStatus.Failed, text: null }];
    const woken = (chatId: string, replies: readonly JsonObject[]): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Note, `Received a message from "First".`, { source: "wakeReceived", wakeChatId: chatId, wakeReplies: replies }),
      detail(1, DetailKind.Command, "> npm test\nok", { tool: "Bash" }),
      detail(2, DetailKind.Text, "Thanks.")
    ]);
    const line = (): HTMLElement => one("nol-teamrun-wake-line");
    const shown = (): string => [Required.of(line().textContent), ...[line(), ...line().querySelectorAll("*")].flatMap(t => [...t.attributes].map(u => u.value))].join(" ");
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(woken("c1", [{ name: "Bob", status: MessageStatus.Completed, text: "The login fix is in." }, ...failed]));
    await Wait.until(() => expect(element().textContent).toContain("Thanks."), MarkdownWait.coldImport);

    expect([element().querySelector("nol-teamrun-wake-line"), element().textContent?.includes("The login fix is in.")]).toEqual([null, false]);
    await click(one(".run-toggle"));
    await Wait.until(() => expect(element().querySelector("nol-teamrun-activity-block")).not.toBeNull());
    expect(element().querySelector("nol-teamrun-activity-block")?.textContent).not.toContain("Received");

    await show(woken("c1", failed));
    expect([textOf(".wake-toggle"), textOf(".wake-chat"), one(".wake-toggle").getAttribute("aria-expanded")]).toEqual(["Carol", "from First", "false"]);
    await click(one(".wake-toggle"));
    expect([...element().querySelectorAll(".wake-reply-heading, .wake-reply-text")].map(t => t.textContent?.trim())).toEqual(["Carol · Failed"]);
    expect(shown()).not.toMatch(/\bc1\b|teamrun_list_messages/);
    await click(one(".wake-chat"));
    expect(context.openedDocuments.at(-1)).toMatchObject({ name: Resources.conversationDocumentName, instance: "c1", title: "First" });

    await show(woken("c-gone", failed));
    expect([textOf(".wake-toggle"), textOf(".wake-chat-gone"), element().querySelector(".wake-chat")]).toEqual(["Carol", "from a deleted chat", null]);
    expect(shown()).not.toContain("c-gone");
  });

  it("leaves Copy out of a reply with no text, as one that failed before it wrote anything, its stats button in Copy's place on its name row and its work line in place",
    async () => {
      const command = detail(0, DetailKind.Command, "> npm test\nok", { tool: "Bash" });
      const replies = [
        SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [command, detail(1, DetailKind.Text, "Done.")]),
        SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [command])
      ];
      const copies: boolean[] = [];
      const works: number[][] = [];
      const firsts: number[][] = [];
      for (const reply of replies) {
        render(reply);
        await fixture.whenStable();
        fixture.detectChanges();
        const row = one("nol-message").getBoundingClientRect();
        const work = one(".name-work").getBoundingClientRect();
        const first = one(".nol-message-footer button").getBoundingClientRect();
        copies.push(element().querySelector(".nol-message-copy") !== null);
        works.push([work.left - row.left, work.top - row.top]);
        firsts.push([first.left - row.left, first.top - row.top]);
      }

      expect(copies).toEqual([true, false]);
      expect(one(".nol-message-footer button").classList.contains("stats-button")).toBe(true);
      expect(works[1]).toEqual(works[0]);
      expect(firsts[1]).toEqual(firsts[0]);
    });

  it("says a session that couldn't be resumed as a note about the chat, above the reply, and keeps it out of its Activity", async () => {
    const note = "The native session could not be resumed, so a fresh one was started: Invalid params";
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Note, note, { source: "resume" }),
      detail(1, DetailKind.Command, "> npm test\nok", { tool: "Bash" }),
      detail(2, DetailKind.Text, "Hi again.")
    ]));

    expect(textOf(".resume-note")).toBe(note);
    await click(element().querySelector(".run-toggle"));
    await Wait.until(() => expect(element().querySelector("nol-teamrun-activity-block")).not.toBeNull());
    expect(element().querySelector("nol-teamrun-activity-block")?.textContent).not.toContain("could not be resumed");

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Note, note), detail(1, DetailKind.Text, "Hi again.")]));
    expect(element().querySelector(".resume-note")).toBeNull();
  });

  it("says above the reply to the message that brought the chat back from the archive who sent it, and above no other reply, where the reply's text begins and with room around it", async () => {
    const back = (messageId: string): JsonObject => SampleData.conversation.withArchive(null, new ChatReturn(messageId, "Reviewer")).toJson();
    AppearanceFixture.apply();
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "The names are in.")]));
    context.answer(MethodName.ChatUnarchive, () => back("another"));
    await store().unarchiveConversation(SampleData.conversation.id);
    await fixture.whenStable();
    const other = element().querySelector(".return-note");
    context.answer(MethodName.ChatUnarchive, () => back(Required.of(SampleData.reply.inReplyTo)));
    await store().unarchiveConversation(SampleData.conversation.id);

    await Wait.until(() => expect(textOf(".return-note")).toBe("Back from the archive: Reviewer sent a message here"));
    expect(other).toBeNull();
    await Wait.until(() => expect(element().querySelector(".nol-markdown-paragraph")).not.toBeNull(), MarkdownWait.coldImport);
    const [said, text] = [box(".return-note"), box(".nol-markdown-paragraph")];
    const start = Number.parseFloat(getComputedStyle(one(".return-note")).paddingInlineStart);
    AppearanceFixture.expectPixels(said.left + start, text.left);
    expect(text.top - said.bottom).toBeGreaterThanOrEqual(12);
  });

  it("says each Sustain move as a note above the reply, in order, led by its glyph, and keeps the notes out of its Activity", async () => {
    const moved = "Moved to Codex, Spare, gpt-5 because Work reached its usage limit; new session with a handover";
    const allOut = "No Sustain entry is left: Codex, Work resets at 18:00, Codex, Spare hasn't said when it resets.";
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [
      detail(0, DetailKind.Note, moved, { source: "sustain" }),
      detail(1, DetailKind.Command, "> npm test\nok", { tool: "Bash" }),
      detail(2, DetailKind.Text, "Half done."),
      detail(3, DetailKind.Note, allOut, { source: "sustain", stopped: true })
    ]));

    expect([...element().querySelectorAll(".sustain-note-text")].map(t => t.textContent)).toEqual([moved, allOut]);
    expect([...element().querySelectorAll(".sustain-note-glyph")].map(t => [t.textContent, t.getAttribute("aria-hidden")]))
      .toEqual([[Resources.usageHandedOffGlyph, "true"], [Resources.usageStoppedGlyph, "true"]]);
    await click(element().querySelector(".run-toggle"));
    await Wait.until(() => expect(element().querySelector("nol-teamrun-activity-block")).not.toBeNull());
    expect(element().querySelector("nol-teamrun-activity-block")?.textContent).not.toContain("Sustain");
    expect(element().querySelector("nol-teamrun-activity-block")?.textContent).not.toContain("Moved to");

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Note, moved), detail(1, DetailKind.Text, "Hi again.")]));
    expect(element().querySelector(".sustain-note")).toBeNull();
  });

  it("opens what a move's handover carried from Show handover after its note, closes it from Hide handover, and leaves a note without one as its line", async () => {
    const moved = "Moved to Codex, Spare, gpt-5 because Work reached its usage limit; new session with a handover.";
    const returned = "Moved to Codex, Work, gpt-5 because its usage reset";
    const allOut = "No Sustain entry is left: Codex, Work resets at 18:00.";
    const carried = ["Bob's first message, the original request", "Messages 4 to 9 whole", "Left out: messages 2 to 3", "The message this answers"];
    const reads = "Codex reads what was left out with list-messages, as it reads any chat.";
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [
      detail(0, DetailKind.Note, moved, { source: "sustain", handover: "Bob's chat so far", carried, reads }),
      detail(1, DetailKind.Note, returned, { source: "sustain" }),
      detail(2, DetailKind.Note, allOut, { source: "sustain", stopped: true, carried, reads }),
      detail(3, DetailKind.Text, "Half done.")
    ]));
    const toggles = (): HTMLButtonElement[] => [...element().querySelectorAll<HTMLButtonElement>(".sustain-handover-toggle")];

    expect([...element().querySelectorAll(".sustain-note-text")].map(t => t.textContent))
      .toEqual([`${moved} ${Resources.sustainShowHandover}`, returned, allOut]);
    expect(toggles().map(t => [t.textContent, t.getAttribute("aria-expanded"), t.closest(".sustain-note-text") === element().querySelector(".sustain-note-text")]))
      .toEqual([[Resources.sustainShowHandover, "false", true]]);
    expect(element().querySelector(".sustain-handover")).toBeNull();

    await click(Required.of(toggles()[0]));
    const shown = one(".sustain-handover");
    expect([shown.getAttribute("role"), shown.getAttribute("aria-label")]).toEqual(["region", Resources.sustainHandoverLabel]);
    expect(one(".sustain-handover-heading", shown).textContent).toBe(Resources.sustainHandoverHeading);
    expect([...shown.querySelectorAll("li.sustain-handover-part")].map(t => t.textContent)).toEqual(carried);
    expect(one(".sustain-handover-reads", shown).textContent).toBe(reads);
    expect([toggles()[0]?.textContent, toggles()[0]?.getAttribute("aria-expanded")]).toEqual([Resources.sustainHideHandover, "true"]);

    await click(Required.of(toggles()[0]));
    expect(element().querySelector(".sustain-handover")).toBeNull();
    expect([toggles()[0]?.textContent, toggles()[0]?.getAttribute("aria-expanded")]).toEqual([Resources.sustainShowHandover, "false"]);
  });

  it("opens a handover that left nothing out without the line on reading what was left out", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Failed, [
      detail(0, DetailKind.Note, "Moved to Codex, Spare because Work reached its usage limit; new session with a handover.",
        { source: "sustain", handover: "Bob's chat so far", carried: ["Messages 1 to 9 whole"] }),
      detail(1, DetailKind.Text, "Half done.")
    ]));

    await click(element().querySelector<HTMLButtonElement>(".sustain-handover-toggle"));
    expect([...element().querySelectorAll(".sustain-handover-part")].map(t => t.textContent)).toEqual(["Messages 1 to 9 whole"]);
    expect(element().querySelector(".sustain-handover-reads")).toBeNull();
  });

  it("shows the error details and the activity of TeamRun's own messages, as of a teammate's reply", async () => {
    render(new Message("m8", "c1", 7, MessageAuthor.TeamRun, null, MessageStatus.Failed, [...steps.slice(0, 1),
      detail(1, DetailKind.Error, "The files could not be restored.")], null, SampleData.timestamp, null, SampleData.timestamp));

    expect(textOf(".reply-error-text")).toBe("The files could not be restored.");
    await click(element().querySelector(".run-toggle"));
    expect([textOf(".run-toggle .run-text"), element().querySelectorAll("nol-teamrun-activity-block").length]).toEqual(["Listed the folder", 1]);
  });

  it("ends a finished reply with a stats button that shows its tokens in and out, and drops the separate tokens and time line and, with no steps, its Worked for line", async () => {
    render(measured(MessageStatus.Completed, everyFigure));
    await fixture.whenStable();
    const button = one(statsSelector);

    expect([button.textContent?.trim(), button.getAttribute("aria-label"), button.getAttribute("aria-haspopup"), button.getAttribute("aria-expanded")])
      .toEqual(["260K in · 1.5K out", "Stats: 260K in · 1.5K out", "dialog", "false"]);
    expect(button.closest(".nol-message-footer-end")?.previousElementSibling?.classList).toContain("nol-message-actions");
    expect(element().querySelectorAll(".reply-stats, .nol-teamrun-reply-stats")).toHaveLength(0);
    expect(element().querySelector(".activity-line")).toBeNull();
    expect(statRows(await openStats())).toContainEqual(new StatRow("row", "Time worked", "1m 5s"));
  });

  it("lists every figure the provider reported in the panel, the cache and new input under tokens in and reasoning under tokens out", async () => {
    render(measured(MessageStatus.Completed, everyFigure));
    await fixture.whenStable();
    const view = await openStats();

    expect([view.getAttribute("role"), view.getAttribute("aria-label"), statsButton()?.getAttribute("aria-expanded"), view.querySelector(".stats-note")])
      .toEqual(["dialog", "Reply stats", "true", null]);
    expect(statRows(view)).toEqual([new StatRow("row", "Tokens in", "260,000"), new StatRow("part", "From cache", "200,000"),
      new StatRow("part", "Written to cache", "10,000"), new StatRow("part", "New", "50,000"), new StatRow("row", "Tokens out", "1,500"),
      new StatRow("part", "Reasoning", "600"), new StatRow("row", "Cost", "$0.02"), new StatRow("row", "Context", "42% of 200,000 tokens"),
      new StatRow("row", "Time worked", "1m 5s"), new StatRow("row", "Model", "gpt-5 · high")]);
  });

  it("leaves new input out for Grok, whose input count may not hold its cache counts", async () => {
    render(measured(MessageStatus.Completed, new ReplyUsage(1_000, 10, null, null, 400), "grok"));
    await fixture.whenStable();

    expect(statRows(await openStats())).toEqual([new StatRow("row", "Tokens in", "1,000"), new StatRow("part", "From cache", "400"),
      new StatRow("row", "Tokens out", "10"), new StatRow("row", "Time worked", "1m 5s"), new StatRow("row", "Model", "gpt-5 · high")]);
  });

  it("shows a reply's context percentage on its button when it reports only context, and says in the panel that no tokens were reported", async () => {
    render(measured(MessageStatus.Completed, new ReplyUsage(null, null, null, new ContextUsage(84_000, 200_000, null))));
    await fixture.whenStable();

    expect(statsButton()?.textContent?.trim()).toBe("42% context");
    const view = await openStats();
    expect([view.querySelector(".stats-note")?.textContent?.trim(), statRows(view)]).toEqual([Resources.noTokensReportedText,
      [new StatRow("row", "Context", "42% of 200,000 tokens"), new StatRow("row", "Time worked", "1m 5s"), new StatRow("row", "Model", "gpt-5 · high")]]);
  });

  it("shows an icon-only stats button when nothing is reported, whose panel still says so, and no button while a reply works or for a person", async () => {
    render(measured(MessageStatus.Completed, null));
    await fixture.whenStable();
    const button = one(statsSelector);

    expect([button.textContent?.trim(), button.getAttribute("aria-label"), button.querySelector(".material-symbols-rounded")?.textContent?.trim()])
      .toEqual([Resources.statsGlyph, Resources.showStatsLabel, Resources.statsGlyph]);
    const view = await openStats();
    expect([view.querySelector(".stats-note")?.textContent?.trim(), statRows(view)]).toEqual([Resources.noTokensReportedText,
      [new StatRow("row", "Time worked", "1m 5s"), new StatRow("row", "Model", "gpt-5 · high")]]);
    fixture.destroy();

    render(measured(MessageStatus.Running, everyFigure));
    await fixture.whenStable();
    expect(statsButton()).toBeNull();
    await show(SampleData.userMessage);
    expect(element().querySelector(".stats-button")).toBeNull();
  });

  it("shows a failed reply's icon-only stats button when it reports only a cost, whose panel says no tokens were reported and lists the cost", async () => {
    render(measured(MessageStatus.Failed, new ReplyUsage(null, null, 0.0213, null)));
    await fixture.whenStable();

    expect([statsButton()?.textContent?.trim(), statsButton()?.getAttribute("aria-label")]).toEqual([Resources.statsGlyph, Resources.showStatsLabel]);
    const view = await openStats();
    expect([view.querySelector(".stats-note")?.textContent?.trim(), statRows(view)]).toEqual([Resources.noTokensReportedText,
      [new StatRow("row", "Cost", "$0.02"), new StatRow("row", "Time worked", "1m 5s"), new StatRow("row", "Model", "gpt-5 · high")]]);
  });

  it.each([MessageStatus.Cancelled, MessageStatus.Interrupted])("ends a %s reply with its stats button and opens its panel", async status => {
    render(measured(status, everyFigure));
    await fixture.whenStable();

    expect(statsButton()?.textContent?.trim()).toBe("260K in · 1.5K out");
    expect(statRows(await openStats())[0]).toEqual(new StatRow("row", "Tokens in", "260,000"));
  });

  it("names a reply's provider and default model in its author's tooltip as its provider does", async () => {
    const copilot = new ProviderKind("copilot", "GitHub Copilot", true, false, "Auto");
    context.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), copilot.toJson()]);
    await Wait.until(() => expect(store().kinds().map(t => t.id)).toEqual(["codex", "copilot"]));
    const reply = (kind: string): Message => new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Cancelled, [],
      new Provenance(null, new RequestedSettings(kind, null, "medium"), new ObservedSettings(null, null, null, null), null, false),
      SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    const description = (): string | null => messageView().authorDescription();

    render(reply("copilot"));
    expect(description()).toBe("GitHub Copilot · Auto · medium");

    render(reply("codex"));
    expect(description()).toBe("Codex · medium");
  });

  it("names a reply's model in its author's tooltip and its stats by the display name of its provider's model list once that list is loaded", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", [], true, null, true)]));
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed));
    const description = (): string | null => messageView().authorDescription();
    const before = description();

    await store().modelCatalogs.load("codex", "a1");

    await Wait.until(() => expect(description()).toBe("Codex · GPT-5 · high"));
    expect(before).toBe("Codex · gpt-5 · high");
  });

  it("puts a reply's state in its header after its author, its provider, model and effort in the tooltip of its author's name and avatar, and greys an unavailable teammate", async () => {
    const teammates = new TeammateFixture(context);
    const reply = (teammate: Teammate): Message => new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Cancelled, [], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], teammate.id, teammate.name);
    await Wait.until(() => expect(store().teammates()).toHaveLength(3));
    render(reply(teammates.alice));
    const avatar = (): HTMLElement | null => element().querySelector<HTMLElement>(".nol-message-avatar");

    expect(new ReplyHeader(element()).texts()).toEqual(["Alice", "Cancelled"]);
    expect(messageView().authorDescription()).toBe("Codex · gpt-5 · high");
    expect(box(".nol-message-author").left).toBeGreaterThan(box(".nol-message-avatar").right);
    expect(Math.abs(middleOf(box(".nol-message-header .nol-chip")) - middleOf(box(".nol-message-author")))).toBeLessThanOrEqual(1);
    expect(element().querySelector(".nol-avatar-unavailable, .nol-message-author-unavailable")).toBeNull();

    await show(reply(teammates.unavailable));
    expect(textOf(".nol-message-author")).toBe("Offline");
    expect(avatar()?.classList.contains("nol-avatar-unavailable")).toBe(true);
    expect(element().querySelector(".nol-message-author-unavailable")).not.toBeNull();
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("shows only a teammate's name in its reply's header for every provider, once when it is the provider's name, its state chip after its time and the room Copy and the stats button keep there, in a header as tall as an unnamed reply's, in %s", async mode => {
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    const kinds = [new ProviderKind("codex", "Codex", true), new ProviderKind("claude", "Claude Code", true), new ProviderKind("copilot", "GitHub Copilot", true),
      new ProviderKind("cursor", "Cursor", true), new ProviderKind("grok", "Grok", true), new ProviderKind("opencode", "OpenCode", true),
      new ProviderKind("antigravity", "Antigravity", true), new ProviderKind("pi", "Pi", true), new ProviderKind("muse", "Muse Code", true), new ProviderKind("acp-kiro", "Kiro", true)];
    const teammates = new TeammateFixture(context);
    context.answer(MethodName.ProviderKindList, () => kinds.map(t => t.toJson()));
    await Wait.until(() => expect([store().kinds().length, store().teammates().length]).toEqual([kinds.length, 3]));
    render(ReplyHeader.providerReply("codex", null, null));
    const header = new ReplyHeader(element());
    const unnamed = header.height();
    const unnamedHeader = header.texts();
    const shown: string[][] = [];
    const described: (string | null)[] = [];
    for (const kind of kinds) {
      await show(ReplyHeader.providerReply(kind.id, teammates.alice.id, teammates.alice.name));
      shown.push(header.texts());
      described.push(messageView().authorDescription());
      AppearanceFixture.expectPixels(header.height(), unnamed);
      header.expectChipGap();
    }
    await show(ReplyHeader.providerReply("codex", teammates.alice.id, "Codex"));

    expect(unnamedHeader).toEqual(["Codex", "Cancelled"]);
    expect(shown).toEqual(kinds.map(() => ["Alice", "Cancelled"]));
    expect(described).toEqual(kinds.map(t => `${t.displayName} · gpt-5 · high`));
    expect([header.texts(), header.text()?.split("Codex").length]).toEqual([["Codex", "Cancelled"], 2]);
    header.expectChipGap();
  });

  it("names the provider a reply ran on in its author's tooltip, after its provider is removed or its teammate moves to another", async () => {
    const teammates = new TeammateFixture(context);
    await Wait.until(() => expect(store().teammates()).toHaveLength(3));
    render(new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Completed, [],
      new Provenance("removed", new RequestedSettings("claude", null, null), new ObservedSettings("claude", null, null, "1.0"), "s1", false),
      SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], teammates.alice.id, teammates.alice.name));

    expect([textOf(".nol-message-author"), messageView().authorDescription()]).toEqual(["Alice", "Claude Code"]);
  });

  it("shows a reply's model and effort under its teammate's name in the kit's tooltip, a space-2 gap above the name or the avatar and centred on it, on hover over either and on the name's focus, its state chip after its time and the room Copy and the stats button keep there", async () => {
    const teammates = new TeammateFixture(context);
    await Wait.until(() => expect(store().teammates()).toHaveLength(3));
    render(new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Cancelled, [], SampleData.provenance, SampleData.timestamp, SampleData.timestamp,
      SampleData.timestamp, [], teammates.alice.id, teammates.alice.name));
    element().style.setProperty("padding", "10rem 12rem");
    const gap = AppearanceFixture.measureLook("space-2");
    const tooltipAsync = async (anchor: HTMLElement): Promise<(string | undefined)[]> => Wait.until(() => {
      const parts = [...document.querySelectorAll(".cdk-overlay-container nol-tooltip :is(.nol-tooltip-title, .nol-tooltip-description)")].map(t => t.textContent?.trim());
      const pane = one(".cdk-overlay-container .nol-tooltip-pane", document).getBoundingClientRect();
      const host = anchor.getBoundingClientRect();
      expect(parts).toHaveLength(2);
      AppearanceFixture.expectPixels(host.top - pane.bottom, gap);
      AppearanceFixture.expectPixels(pane.left + pane.width / 2, host.left + host.width / 2);
      return parts;
    });
    const hiddenAsync = async (): Promise<void> => Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
    const shown = (selector: string): HTMLElement => {
      const found = element().querySelector<HTMLElement>(selector);
      if (Object.isNull(found))
        throw new PartReadError(`Nothing matches ${selector}.`);
      return found;
    };
    const shownParts = await Wait.until(() => {
      expect(shown(".nol-message-author").tabIndex).toBe(0);
      return [shown(".nol-message-author"), shown(".nol-message-avatar")];
    });
    const name = Required.of(shownParts[0]);
    const avatar = Required.of(shownParts[1]);

    await userEvent.hover(name);
    const overName = await tooltipAsync(name);
    await userEvent.unhover(name);
    await hiddenAsync();
    await userEvent.hover(avatar);
    const overAvatar = await tooltipAsync(avatar);
    await userEvent.unhover(avatar);
    await hiddenAsync();
    TestBed.inject(FocusMonitor).focusVia(name, "keyboard");
    const focused = await tooltipAsync(name);

    const headerText = element().querySelector(".nol-message-header")?.textContent ?? String.empty;
    expect([overName, overAvatar, focused, document.activeElement === name, name.tabIndex, headerText.includes("gpt-5"), headerText.includes("Codex")])
      .toEqual([["Alice", "Codex · gpt-5 · high"], ["Alice", "Codex · gpt-5 · high"], ["Alice", "Codex · gpt-5 · high"], true, 0, false, false]);
    new ReplyHeader(element()).expectChipGap();
  });

  it("paints each teammate's avatar in the teammate's own colour, as the Explorer does, and no avatar beside the person's own message", async () => {
    const paint = (): string => one(".nol-message-avatar").style.getPropertyValue("--nol-avatar-fill");
    const avatar = TestBed.createComponent(AvatarComponent);
    avatar.componentRef.setInput("name", "Reviewer");
    const kitPaint = (teammateId: string): string => {
      avatar.componentRef.setInput("colorKey", teammateId);
      avatar.detectChanges();
      return hostOf(avatar).style.getPropertyValue("--nol-avatar-fill");
    };
    const reply = (id: string, teammateId: string, name: string): Message => new Message(id, "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Completed, [],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], teammateId, name);
    render(reply("m6", "t1", "Reviewer"));
    const first = paint();

    await show(reply("m7", "t2", "Writer"));
    const second = paint();
    await show(new Message("m8", "c1", 6, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "Thanks.")], null, SampleData.timestamp,
      null, SampleData.timestamp));

    expect(first).not.toBe(second);
    expect([first, second]).toEqual([kitPaint("t1"), kitPaint("t2")]);
    expect(element().querySelectorAll(".nol-message-avatar")).toHaveLength(0);
  });

  it("draws a reply's avatar with the letter and colours the members row and the composer give its teammate, the Default's for a Default reply", async () => {
    const teammates = new TeammateFixture(context);
    await Wait.until(() => expect(store().teammates()).toHaveLength(3));
    const look = (avatar: HTMLElement | null): AvatarLook => {
      const found = Required.of(avatar);
      return new AvatarLook(Required.of(found.textContent).trim(), found.style.getPropertyValue("--nol-avatar-fill"), found.style.getPropertyValue("--nol-avatar-letter"));
    };
    const member = TestBed.createComponent(TeammateAvatarComponent);
    member.componentRef.setInput("teammate", null);
    const memberLook = (teammate: Teammate | null): AvatarLook => {
      member.componentRef.setInput("teammate", teammate);
      member.detectChanges();
      return look(hostOf(member).querySelector("nol-avatar"));
    };
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, []));
    const byDefault = look(element().querySelector(".nol-message-avatar"));

    await show(new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Completed, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, SampleData.timestamp, [], teammates.alice.id, teammates.alice.name));
    const byAlice = look(element().querySelector(".nol-message-avatar"));

    expect(textOf(".nol-message-author")).toBe("Alice");
    expect([byDefault, byAlice]).toEqual([memberLook(null), memberLook(teammates.alice)]);
    expect([byDefault.letter, byAlice.letter]).toEqual(["D", "A"]);
    expect(byDefault.fill).not.toBe(byAlice.fill);
  });

  it("marks the teammates a teammate's reply mentions as it marks them in the person's message", async () => {
    const teammates = new TeammateFixture(context);
    const text = [detail(0, DetailKind.Text, "Over to @Bob, then @Alice")];
    const marks = (): (string | null)[] => [...element().querySelectorAll(".nol-markdown-mention")].map(t => t.textContent);
    await Wait.until(() => expect(store().teammates()).toHaveLength(3));
    render(new Message("m6", "c1", 5, MessageAuthor.Provider, "m1", MessageStatus.Completed, text, SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], teammates.alice.id, teammates.alice.name));
    await Wait.until(() => expect(marks()).toEqual(["@Bob", "@Alice"]));

    await show(new Message("m7", "c1", 6, MessageAuthor.User, null, MessageStatus.Completed, text, null, SampleData.timestamp, null, SampleData.timestamp));
    await Wait.until(() => expect(element().querySelector(".nol-message-bubble")).not.toBeNull());
    await Wait.until(() => expect(marks()).toEqual(["@Bob", "@Alice"]));
  });

  it("keeps a working reply's newest text in its live step line with no block of its own, each new text or step taking its place in turn, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    const text = detail(0, DetailKind.Text, "First a look.");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [text]));
    await frames(() => textOf(".activity-step-title") === "First a look.");
    const line = box(".activity-step");
    expect([ReplyTexts.outsideSteps(element()), textOf(".activity-step-title")]).toEqual([[], "First a look."]);

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [text, detail(1, DetailKind.Text, "Then a check.")]));
    await frames(() => textOf(".activity-step-title") === "Then a check.");
    expect(ReplyTexts.outsideSteps(element())).toEqual([]);
    AppearanceFixture.expectPixels(box(".activity-step").top, line.top);
    AppearanceFixture.expectPixels(box(".activity-step").height, line.height);

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [text, detail(1, DetailKind.Text, "Then a check."), detail(2, DetailKind.Command, "> ls", { tool: "Bash", title: "Listed the folder" })]));
    await frames(() => textOf(".activity-step-title") === "Listed the folder");
    expect(ReplyTexts.outsideSteps(element())).toEqual([]);
    AppearanceFixture.expectPixels(box(".activity-step").top, line.top);
    AppearanceFixture.expectPixels(box(".activity-step").height, line.height);
  });

  it.each([MessageStatus.Cancelled, MessageStatus.Interrupted, MessageStatus.Failed])(
    "keeps a working reply's texts in its live step line until it ends as %s, then shows the text after its last step under its Worked for line at its top and keeps the narration before it folded, with only a reply's last text shown", async status => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      const details = [detail(0, DetailKind.Text, "First a look."), detail(1, DetailKind.Command, "> ls", { tool: "Bash" }), detail(2, DetailKind.Text, "Then the rest.")];
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, details));
      await frames(() => textOf(".activity-step-title") === "Then the rest.");
      expect(ReplyTexts.outsideSteps(element())).toEqual([]);

      await show(SampleData.withStatus(SampleData.reply, status, status === MessageStatus.Failed ? [...details, detail(3, DetailKind.Error, "The provider failed.")] : details));
      await Wait.until(() => expect(textOf(".name-text")).toMatch(/^Worked for/u));

      await Wait.until(() => expect(ReplyTexts.outsideSteps(element())).toEqual(["Then the rest."]), MarkdownWait.coldImport);
      expect(element().textContent).not.toContain("First a look.");
      expect(box(".activity-toggle").bottom).toBeLessThanOrEqual(box(".nol-markdown-view").top + 0.5);
      expect(element().querySelector(".nol-message-footer .activity-line")).toBeNull();
      expect(Required.of(element().textContent).includes("The provider failed.")).toBe(status === MessageStatus.Failed);
      await click(element().querySelector<HTMLButtonElement>(".activity-toggle"));
      await Wait.until(() => expect(ReplyTexts.outsideSteps(element())).toEqual(["First a look.", "Then the rest."]), MarkdownWait.coldImport);
    });

  it("copies a whole reply, its errors and the narration folded with its steps included, in order as markdown under Copy message, and a person's message as the kit does, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Text, "Building **first**."),
      detail(1, DetailKind.Command, "> npm run build", { tool: "Bash", toolUseId: "t1" }),
      detail(2, DetailKind.Error, "The build failed: `a.ts`."),
      detail(3, DetailKind.Command, "> npm run build", { tool: "Bash", toolUseId: "t2" }),
      detail(4, DetailKind.Text, " "),
      detail(5, DetailKind.Text, "Fixed:\n\n- `a.ts`")
    ]));
    await fixture.whenStable();
    const writer = clipboard();

    expect(element().textContent).not.toContain("Building");
    expect(one(".nol-message-copy").getAttribute("aria-label")).toBe("Copy message");
    await click(one(".nol-message-copy"));
    await Wait.until(() => expect(writer.texts).toEqual(["Building **first**.\n\nThe build failed: `a.ts`.\n\nFixed:\n\n- `a.ts`"]));

    render(SampleData.userMessage);
    await fixture.whenStable();
    await click(one(".nol-message-copy"));
    await Wait.until(() => expect(writer.texts).toEqual([writer.texts[0], "hello"]));
  });

  it.each([
    new StepTextCase("claude", "claude-opus-5", { tool: "Bash", toolUseId: "t1" }, { tool: "Bash", toolUseId: "t3" }),
    new StepTextCase("codex", "gpt-5", { command: "ls", cwd: "D:\\repo", exitCode: 0, status: "completed" },
      { command: "npm test", cwd: "D:\\repo", exitCode: 0, status: "completed" }),
    new StepTextCase("grok", "grok-4", { toolCallId: "call-1", status: "completed", files: [], tool: "execute" },
      { toolCallId: "call-3", status: "completed", files: [], tool: "execute" }),
    new StepTextCase("pi", "model-1", { tool: "bash", input: { command: "ls" }, toolUseId: "call-1", output: "file.txt", isError: false },
      { tool: "bash", input: { command: "npm test" }, toolUseId: "call-3", output: "passed", isError: false }),
    ...["copilot", "cursor", "opencode", "antigravity", "muse", "my-agent"].map(provider => new StepTextCase(provider, "model-1",
      { toolCallId: "call-1", kind: "execute", status: "completed", rawInput: { command: "ls" }, files: [], tool: "execute" },
      { toolCallId: "call-3", kind: "execute", status: "completed", rawInput: { command: "npm test" }, files: [], tool: "execute" }))
  ])("keeps $provider's text between its steps in its place, each run of steps folded on its own line, while it works, once it ends and when it is reopened", async ({ provider, model, look, check }) => {
    const reply = (status: MessageStatus, id: string = "m2"): Message => SampleData.withStatus(new Message(id, "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Running, [
      detail(0, DetailKind.Text, "First a look."), detail(1, DetailKind.Command, "> ls", look), detail(2, DetailKind.Text, "Then a check."),
      detail(3, DetailKind.Command, "> npm test", check), detail(4, DetailKind.Text, "Done.")
    ], new Provenance("a1", new RequestedSettings(provider, model, null), new ObservedSettings(provider, model, null, "1.0"), "s1", false),
    SampleData.timestamp, SampleData.timestamp, null), status);
    const replyTexts = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".nol-markdown-view")].filter(t => Object.isNull(t.closest("nol-teamrun-activity-block")));
    const rows = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>("nol-teamrun-activity-block .calls > li")];
    const expectFolded = async (): Promise<void> => {
      await Wait.until(() => expect(replyTexts().map(t => t.textContent?.trim())).toEqual(["First a look.", "Then a check.", "Done."]), MarkdownWait.coldImport);
      expect(element().querySelector(".nol-message-interim")).toBeNull();
      expect(textOf(".activity-label")).toBe("Worked for 1s");
      const toggles = [...element().querySelectorAll<HTMLElement>(".run-toggle")];
      const placed = [replyTexts()[0], toggles[0], replyTexts()[1], toggles[1], replyTexts()[2]].map(t => Required.of(t).getBoundingClientRect());
      expect(toggles.map(t => [t.querySelector(".run-text")?.textContent?.trim(), t.getAttribute("aria-expanded")]))
        .toEqual([["Ran a command", "false"], ["Ran a command", "false"]]);
      expect(placed.slice(1).every((t, index) => t.top >= Required.of(placed[index]).bottom - 0.5)).toBe(true);
      expect(placed.every(t => Math.abs(t.left - Required.of(placed[0]).left) <= 0.5)).toBe(true);
      expect(rows()).toEqual([]);
      for (const toggle of toggles)
        await click(toggle);
      await Wait.until(() => expect(rows().map(t => [t.querySelector(".call-row"), t.querySelectorAll(".call-body").length])).toEqual([[null, 1], [null, 1]]));
      expect(element().querySelector("nol-teamrun-activity-block .step-text")).toBeNull();
      expect(element().querySelectorAll("nol-teamrun-activity-block")).toHaveLength(2);
      expect(replyTexts().map(t => t.textContent?.trim())).toEqual(["First a look.", "Then a check.", "Done."]);
    };
    render(reply(MessageStatus.Running));

    await Wait.until(() => expect(replyTexts().map(t => t.textContent?.trim())).toEqual(["First a look.", "Then a check.", "Done."]), MarkdownWait.coldImport);
    expect(replyTexts().map(t => t.classList.contains("nol-message-interim"))).toEqual([false, false, false]);
    const stepTitle = provider === "claude" ? "Running a command" : null;
    await frames(() => textOf(".activity-step-title") === stepTitle);
    expect(textOf(".activity-step-title")).toBe(stepTitle);

    await show(reply(MessageStatus.Completed));
    await expectFolded();

    render(reply(MessageStatus.Completed, "m3"));
    await expectFolded();
  });

  it("keeps a working reply's newest text at one left edge with no bar from its first word, and in its place once a step follows it", async () => {
    const text = detail(0, DetailKind.Text, "First a look.");
    const running = (...details: MessageDetail[]): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Running, details);
    const start = (): number => {
      const range = document.createRange();
      range.selectNodeContents(one(".nol-markdown-view"));
      return range.getBoundingClientRect().left;
    };
    const bar = (): number => parseFloat(getComputedStyle(one(".nol-markdown-view")).borderInlineStartWidth);
    render(running(text));
    await Wait.until(() => expect(textOf(".nol-markdown-view")).toBe("First a look."), MarkdownWait.coldImport);
    const before = start();
    expect(bar()).toBe(0);

    await show(running(text, detail(1, DetailKind.Text, "Then a check.")));
    expect(bar()).toBe(0);
    AppearanceFixture.expectPixels(start(), before);

    await show(running(text, detail(1, DetailKind.Command, "> ls", { tool: "Bash", title: "Listed the folder" })));
    await frames(() => textOf(".activity-step-title") === "Listed the folder");
    expect(textOf(".activity-step-title")).toBe("Listed the folder");
    expect([...element().querySelectorAll(".nol-markdown-view")].map(t => t.textContent?.trim())).toEqual(["First a look."]);
    AppearanceFixture.expectPixels(start(), before);
    expect(box(".activity-step").top).toBeGreaterThanOrEqual(box(".nol-markdown-view").bottom - 0.5);
  });

  it.each([MessageStatus.Cancelled, MessageStatus.Interrupted, MessageStatus.Failed])(
    "keeps a working reply's narration in its place once it ends as %s, the run after it folded and the text after the run, with its Worked for line on its name row above them", async status => {
      const details = [detail(0, DetailKind.Text, "First a look."), detail(1, DetailKind.Command, "> ls", { tool: "Bash", title: "Listed the folder" }), detail(2, DetailKind.Text, "Then the rest.")];
      const shown = (): string[] => [...element().querySelectorAll(".nol-markdown-view")].filter(t => Object.isNull(t.closest("nol-teamrun-activity-block")))
        .map(t => Required.of(t.textContent).trim());
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, details));
      await Wait.until(() => expect(shown()).toEqual(["First a look.", "Then the rest."]), MarkdownWait.coldImport);
      await frames(() => textOf(".activity-step-title") === "Listed the folder");
      const place = new ReplyLinePlace(element);
      const working = place.topsTo("Then the rest.");

      await show(SampleData.withStatus(SampleData.reply, status, status === MessageStatus.Failed ? [...details, detail(3, DetailKind.Error, "The provider failed.")] : details));
      await Wait.until(() => expect(textOf(".activity-label")).toMatch(/^Worked for/u));

      expect(shown()).toEqual(["First a look.", "Then the rest."]);
      const ended = place.topsTo("Then the rest.");
      AppearanceFixture.expectPixels(ended.firstText, working.firstText);
      AppearanceFixture.expectPixels(ended.run, working.run);
      AppearanceFixture.expectPixels(ended.lastText, working.lastText);
      expect([place.isOnNameRow(), element().querySelector(".nol-message-footer .activity-line")]).toEqual([true, null]);
      expect(Required.of(element().textContent).includes("The provider failed.")).toBe(status === MessageStatus.Failed);
      await click(element().querySelector<HTMLButtonElement>(".run-toggle"));
      await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-activity-block .call-body")).toHaveLength(1));
      expect([textOf(".run-toggle .run-text"), callTitles()]).toEqual(["Listed the folder", []]);
      expect(element().querySelector("nol-teamrun-activity-block .step-text")).toBeNull();
    });

  it("copies every text and error of a reply in order as markdown under Copy message, the narration between its steps too, and a person's message as the kit does", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Text, "Building **first**."),
      detail(1, DetailKind.Command, "> npm run build", { tool: "Bash", toolUseId: "t1" }),
      detail(2, DetailKind.Error, "The build failed: `a.ts`."),
      detail(3, DetailKind.Command, "> npm run build", { tool: "Bash", toolUseId: "t2" }),
      detail(4, DetailKind.Text, " "),
      detail(5, DetailKind.Text, "Fixed:\n\n- `a.ts`")
    ]));
    await fixture.whenStable();
    const writer = clipboard();
    const copy = (): HTMLButtonElement => Required.of(element().querySelector<HTMLButtonElement>(".nol-message-copy"));

    expect(copy().getAttribute("aria-label")).toBe("Copy message");
    await click(copy());
    await Wait.until(() => expect(writer.texts).toEqual(["Building **first**.\n\nThe build failed: `a.ts`.\n\nFixed:\n\n- `a.ts`"]));

    render(SampleData.userMessage);
    await fixture.whenStable();
    await click(copy());
    await Wait.until(() => expect(writer.texts).toEqual([writer.texts[0], "hello"]));
  });

  describe("the focus once a card is decided", () => {
    let article: HTMLElement | null = null;
    const at = (minute: number): string => `2026-09-10T08:0${minute}:00.000Z`;
    const tool = (id: string, createdAt: string = SampleData.timestamp): Approval => new Approval(id, "m2", ApprovalKind.Tool, "tool", `read ${id}`, null,
      SampleData.approval.options, ApprovalStatus.Pending, null, createdAt, null);
    const answerOrSkip = [new ApprovalOption(Resources.answerOptionId, "Answer", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption(Resources.skipOptionId, "Skip", ApprovalOutcome.Denied, ApprovalScope.Once)];
    const asking = (id: string, createdAt: string = SampleData.timestamp): Approval => new Approval(id, "m2", ApprovalKind.Question, "AskUserQuestion",
      "Which platform?", null, answerOrSkip, ApprovalStatus.Pending, null, createdAt, null, question().questions);
    const said = (sequence: number, text: string, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, text, null, at(minute));
    const cardOf = (id: string): HTMLElement | null => element().querySelector<HTMLElement>(`[data-nol-teamrun-approval="${id}"]`);
    const one = <T extends Element>(root: ParentNode, selector: string): T => {
      const found = root.querySelector<T>(selector);
      if (Object.isNull(found))
        throw new PartReadError(`Nothing matches ${selector}.`);
      return found;
    };
    const shownCard = (id: string): HTMLElement => one<HTMLElement>(element(), `[data-nol-teamrun-approval="${id}"]`);
    const firstChoice = (id: string): HTMLInputElement | null => cardOf(id)?.querySelector<HTMLInputElement>("input[type='radio']") ?? null;
    const groups = (): number => element().querySelectorAll("nol-teamrun-reply-approvals").length;
    const decideFrom = (approvals: readonly Approval[]): void => {
      context.answer(MethodName.ApprovalDecide, parameters => {
        const { approvalId, optionId } = ApprovalDecideParams.fromJson(parameters);
        const decided = approvals.find(t => t.id === approvalId);
        if (Object.isUndefined(decided))
          throw new PartReadError(`No approval ${approvalId} to decide.`);
        return decided.withDecision(optionId, decidedAt).toJson();
      });
    };
    const showWith = async (message: Message, approvals: readonly Approval[]): Promise<void> => {
      context.answer(MethodName.ApprovalList, () => approvals.map(t => t.toJson()));
      await Wait.until(() => expect(store().loaded()).toBe(true));
      await store().selectConversation("c1");
      await Wait.until(() => expect(store().approvalsOf("m2")).toHaveLength(approvals.length));
      render(message);
      await Wait.until(() => expect(element().querySelector("[data-nol-teamrun-approval]")).not.toBeNull());
      article = document.body.appendChild(document.createElement("div"));
      article.setAttribute("role", "article");
      article.tabIndex = -1;
      article.append(element());
    };
    const choose = async (id: string, optionId: string): Promise<void> => {
      const button = one<HTMLButtonElement>(shownCard(id), `[data-nol-option="${optionId}"]`);
      button.focus();
      await click(button);
      await Wait.until(() => expect(cardOf(id)).toBeNull());
    };

    afterEach(() => {
      article?.remove();
      article = null;
    });

    it("moves the focus from Answer to the reply once the questions are answered, and keeps the card with its answers", async () => {
      const answer = new DeferredResponse();
      context.answer(MethodName.ApprovalDecide, () => answer.promise);
      await showWith(awaiting(), [asking("q1")]);
      const submit = (): HTMLButtonElement => one<HTMLButtonElement>(shownCard("q1"), ".nol-teamrun-question-card-submit");

      await click(firstChoice("q1"));
      submit().focus();
      await click(submit());
      await Wait.until(() => expect(submit().getAttribute("aria-busy")).toBe("true"));
      expect(document.activeElement).toBe(submit());
      answer.resolve(asking("q1").withDecision(Resources.answerOptionId, decidedAt, [new QuestionAnswer("platform", ["Web"], null)]).toJson());

      await Wait.until(() => expect(document.activeElement).toBe(article));
      expect(cardOf("q1")?.querySelector(".nol-teamrun-question-card-reply")?.textContent?.trim()).toBe("Web");
    });

    it("moves the focus from Skip to the reply once the questions are skipped", async () => {
      context.answer(MethodName.ApprovalDecide, () => asking("q1").withDecision(Resources.skipOptionId, decidedAt).toJson());
      await showWith(awaiting(), [asking("q1")]);
      const skip = one<HTMLButtonElement>(shownCard("q1"), ".nol-teamrun-question-card-skip");

      skip.focus();
      await click(skip);

      await Wait.until(() => expect(document.activeElement).toBe(article));
      expect(cardOf("q1")).not.toBeNull();
    });

    it("moves the focus from a decided card to the next one, then to the one before it, and to the reply once none is left", async () => {
      const approvals = [SampleData.approval, tool("ap2"), tool("ap3")];
      decideFrom(approvals);
      await showWith(awaiting(), approvals);

      expect(cards().map(t => t.getAttribute("data-nol-teamrun-approval"))).toEqual(["ap1", "ap2", "ap3"]);
      await choose("ap2", "yes");
      await Wait.until(() => expect(document.activeElement).toBe(cardOf("ap3")));
      await choose("ap3", "no");
      await Wait.until(() => expect(document.activeElement).toBe(cardOf("ap1")));
      await choose("ap1", "yes");

      await Wait.until(() => expect(document.activeElement).toBe(article));
      expect(context.count(MethodName.ApprovalDecide)).toBe(3);
    });

    it("moves the focus from a decided card to the next question card's first enabled control, as the card itself takes none", async () => {
      decideFrom([SampleData.approval]);
      await showWith(awaiting(), [SampleData.approval, asking("q1")]);

      await choose("ap1", "yes");

      await Wait.until(() => expect(document.activeElement).toBe(firstChoice("q1")));
      expect(cardOf("q1")?.hasAttribute("tabindex")).toBe(false);
    });

    it("moves the focus to a question card's Answer button while its answer is still sending, as its choices are disabled then", async () => {
      const held = new DeferredResponse();
      context.answer(MethodName.ApprovalDecide, t => ApprovalDecideParams.fromJson(t).approvalId === "q1" ? held.promise
        : SampleData.approval.withDecision("yes", decidedAt).toJson());
      await showWith(awaiting(), [SampleData.approval, asking("q1")]);
      void store().decide("q1", Resources.skipOptionId);
      await Wait.until(() => expect(firstChoice("q1")?.getAttribute("aria-disabled")).toBe("true"));

      await choose("ap1", "yes");

      const answer = [...shownCard("q1").querySelectorAll("button")].find(t => t.textContent?.trim() === Resources.questionAnswerLabel);
      await Wait.until(() => expect(document.activeElement).toBe(answer));
      expect(answer?.getAttribute("aria-disabled")).toBe("true");
      held.resolve(asking("q1").withDecision(Resources.skipOptionId, decidedAt).toJson());
    });

    it("leaves the focus on another control of the same message when the card it left is decided in another window", async () => {
      await showWith(awaiting(), [SampleData.approval]);
      const elsewhere = element().appendChild(document.createElement("button"));
      shownCard("ap1").focus();
      expect(document.activeElement).toBe(cardOf("ap1"));
      elsewhere.focus();

      context.emit(EventName.ApprovalUpdated, SampleData.approval.withDecision("yes", decidedAt).toJson());
      await Wait.until(() => expect(cardOf("ap1")).toBeNull());
      await fixture.whenStable();

      expect(document.activeElement).toBe(elsewhere);
    });

    it("leaves the focus on the page when the card it left by a click on a blank area is decided in another window", async () => {
      await showWith(awaiting(), [SampleData.approval]);
      shownCard("ap1").focus();
      expect(document.activeElement).toBe(cardOf("ap1"));
      shownCard("ap1").blur();
      expect(document.activeElement).toBe(document.body);

      context.emit(EventName.ApprovalUpdated, SampleData.approval.withDecision("yes", decidedAt).toJson());
      await Wait.until(() => expect(cardOf("ap1")).toBeNull());
      await fixture.whenStable();

      expect(document.activeElement).toBe(document.body);
    });

    it("moves the focus to a later group's waiting card when the decided card was the only one in its group, which goes", async () => {
      const early = tool("ap2", at(2));
      decideFrom([early]);
      await showWith(SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval, [said(0, "First.", 1), said(1, "Then.", 3)]),
        [early, asking("q1", at(4))]);
      expect(groups()).toBe(2);

      await choose("ap2", "yes");

      await Wait.until(() => expect(document.activeElement).toBe(firstChoice("q1")));
      expect(groups()).toBe(1);
    });

    it("moves the focus to a later group's waiting card when an answered question stays in the decided card's group", async () => {
      const early = tool("ap2", at(2));
      const answered = asking("q1", at(2)).withDecision(Resources.answerOptionId, decidedAt, [new QuestionAnswer("platform", ["Web"], null)]);
      decideFrom([early]);
      await showWith(SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval, [said(0, "First.", 1), said(1, "Then.", 3)]),
        [early, answered, tool("ap3", at(4))]);
      expect(groups()).toBe(2);

      await choose("ap2", "yes");

      await Wait.until(() => expect(document.activeElement).toBe(cardOf("ap3")));
      expect([groups(), Object.isNull(cardOf("q1"))]).toEqual([2, false]);
    });

    it("keeps a waiting card and its chosen answer when a later part moves its group up from the reply's end", async () => {
      const first = said(0, "First.", 1);
      await showWith(SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval, [first]), [asking("q1", at(2))]);
      const card = shownCard("q1");
      one<HTMLInputElement>(card, "input[type='radio']").click();
      await fixture.whenStable();
      expect(firstChoice("q1")?.checked).toBe(true);

      await show(SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval, [first, said(1, "Meanwhile, more.", 3)]));
      const later = (): DOMRect => Required.of([...element().querySelectorAll("p")].find(t => t.textContent?.trim() === "Meanwhile, more.")).getBoundingClientRect();
      await Wait.until(() => expect(later().height).toBeGreaterThan(0), MarkdownWait.coldImport);

      expect(cardOf("q1")).toBe(card);
      expect([card.isConnected, firstChoice("q1")?.checked]).toEqual([true, true]);
      expect(card.getBoundingClientRect().bottom).toBeLessThan(later().top);
    });
  });

  describe("a chat's id in a reply", () => {
    const id = "0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f";
    const unknown = "0192e4f0-7c1a-7b2e-9d3f-000000000000";
    const text = `Astra messaged me from chat ${id}, not ${unknown}.`;
    const replyWith = (status: MessageStatus, said: string): Message => SampleData.withStatus(SampleData.reply, status, [detail(0, DetailKind.Text, said)]);
    const links = (): string[] => [...element().querySelectorAll("a.nol-markdown-link")].map(t => Required.of(t.textContent).trim());

    beforeEach(async () => {
      const release = new Chat(id, null, "Release plan", SampleData.timestamp, SampleData.timestamp);
      context
        .answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? [release.toJson()] : [SampleData.conversation.toJson()]);
      await Wait.until(() => expect(store().loaded()).toBe(true));
    });

    it("shows a known chat's id as a link titled with the chat's name that opens the chat, while Copy keeps the raw id", async () => {
      render(replyWith(MessageStatus.Completed, text));
      await Wait.until(() => expect(links()).toEqual(["Release plan"]), MarkdownWait.coldImport);
      const writer = clipboard();

      expect(textOf(".nol-markdown-view")).toBe(`Astra messaged me from chat Release plan, not ${unknown}.`);
      await click(element().querySelector<HTMLElement>("a.nol-markdown-link"));
      expect(context.openedDocuments.at(-1)).toMatchObject({ name: Resources.conversationDocumentName, instance: id, title: "Release plan" });
      expect(context.links).toEqual([]);
      await click(element().querySelector<HTMLElement>(".nol-message-copy"));
      await Wait.until(() => expect(writer.texts).toEqual([text]));
    });

    it("keeps an id at a streaming reply's end as text until more of the reply follows it, and links it once the reply ends", async () => {
      render(replyWith(MessageStatus.Running, `from chat ${id.slice(0, 20)}`));
      await Wait.until(() => expect(textOf(".nol-markdown-view")).toBe(`from chat ${id.slice(0, 20)}`), MarkdownWait.coldImport);
      await show(replyWith(MessageStatus.Running, `from chat ${id}`));
      await frames(() => textOf(".nol-markdown-view") === `from chat ${id}`);
      expect([textOf(".nol-markdown-view"), links()]).toEqual([`from chat ${id}`, []]);

      await show(replyWith(MessageStatus.Running, `from chat ${id} and`));
      await frames(() => links().includes("Release plan"));
      expect(links()).toEqual(["Release plan"]);
      await show(replyWith(MessageStatus.Completed, `from chat ${id}`));
      await frames(() => textOf(".nol-markdown-view") === "from chat Release plan");
      expect(textOf(".nol-markdown-view")).toBe("from chat Release plan");
    });

    it("links a known chat's id in a finished sub-agent's result by the chat's title, and leaves an unknown one as written", async () => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.SubAgent, "Explore the parser", new SubAgent("ta", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Completed, false, 3, 1200).toJson()),
        detail(1, DetailKind.Note, `Asked from chat ${id}, not ${unknown}.`, { toolUseId: "ta" })
      ]));
      await click(element().querySelector(".run-toggle"));
      await click(element().querySelector(".calls > li > button.call-row"));
      await Wait.until(() => expect(element().querySelector(".sub-agent-output a.nol-markdown-link")).not.toBeNull(), MarkdownWait.coldImport);

      expect(textOf(".sub-agent-output p:last-child")).toBe(`Asked from chat Release plan, not ${unknown}.`);
    });

    it("follows the chat's rename after the reply shows, and shows the raw id once the chat is deleted", async () => {
      context
        .answer(MethodName.ChatRename, t => new Chat(id, null, ChatRenameParams.fromJson(t).title, SampleData.timestamp, SampleData.timestamp).toJson());
      render(replyWith(MessageStatus.Completed, text));
      await Wait.until(() => expect(links()).toEqual(["Release plan"]), MarkdownWait.coldImport);

      await store().renameConversation(id, "Ship plan");
      await Wait.until(() => expect(links()).toEqual(["Ship plan"]));
      context.emit(EventName.ChatDeleted, new ChatIdParams(id).toJson());
      await Wait.until(() => expect(textOf(".nol-markdown-view")).toBe(text));
      expect(links()).toEqual([]);
    });

    it("opens the tab of a chat the window doesn't hold from its teamrun-chat link, so that the tab says whether it was deleted", async () => {
      render(replyWith(MessageStatus.Completed, `See [the gone chat](teamrun-chat:${unknown}).`));
      await Wait.until(() => expect(links()).toEqual(["the gone chat"]), MarkdownWait.coldImport);
      const opened = context.openedDocuments.length;

      await click(element().querySelector<HTMLElement>("a.nol-markdown-link"));
      expect(context.openedDocuments.slice(opened)).toEqual([
        { name: Resources.conversationDocumentName, instance: unknown, title: Resources.untitledConversation, options: { breadcrumb: [] } }]);
      expect(context.links).toEqual([]);
    });
  });

  it("offers Rewind to here before Copy in the footer under the person's own bubble, and rewinds from it in its dialog", async () => {
    context.answer(MethodName.ChatRewind, () => new ChatRewindResult(SampleData.conversation, ["m1", "m2"], 2, true).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    render(SampleData.userMessage);

    expect([...element().querySelectorAll(".nol-message-actions button")].map(t => t.classList.contains("nol-teamrun-rewind"))).toEqual([true, false]);
    expect(element().querySelector(".nol-teamrun-rewind")?.getAttribute("aria-label")).toBe(Resources.rewindLabel);
    expect(textOf(".nol-teamrun-rewind .nol-icon-button-glyph")).toBe(Resources.rewindGlyph);
    expect(box(".nol-teamrun-rewind").right).toBeLessThanOrEqual(box(".nol-message-copy").left);
    expect(box(".nol-message-copy").top).toBeGreaterThanOrEqual(box(".nol-message-content").bottom - 0.5);
    expect(element().querySelector(".nol-message-footer .nol-teamrun-rewind")).not.toBeNull();

    await click(element().querySelector(".nol-teamrun-rewind"));
    expect(document.querySelector(".nol-dialog-title")?.textContent).toBe(Resources.rewindTitle);
    await Wait.until(() => expect(document.activeElement).toBe(document.querySelector(".nol-teamrun-confirm")));

    document.querySelector<HTMLButtonElement>(".nol-teamrun-confirm")?.click();
    await Wait.until(() => expect(document.querySelector(".nol-dialog-title")).toBeNull());

    expect(context.parametersOf(MethodName.ChatRewind)).toEqual(new ChatRewindParams("c1", "m1", true).toJson());
    expect(store().history()?.held).toEqual([]);
  });

  it("leaves the conversation as it was when the Rewind dialog closes without rewinding", async () => {
    render(SampleData.userMessage);

    await click(element().querySelector(".nol-teamrun-rewind"));
    document.querySelector<HTMLButtonElement>(".nol-teamrun-cancel")?.click();
    await Wait.until(() => expect(document.querySelector(".nol-dialog-title")).toBeNull());

    expect(context.count(MethodName.ChatRewind)).toBe(0);
  });

  it.each([
    new RewindCase("a reply", SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Done.")])),
    new RewindCase("TeamRun's own message", new Message("m7", "c1", 6, MessageAuthor.TeamRun, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "Moved.")], null,
      SampleData.timestamp, null, SampleData.timestamp))
  ])("offers no Rewind on $kind", ({ message }) => {
    render(message);

    expect(element().querySelector(".nol-teamrun-rewind")).toBeNull();
    expect(element().querySelector(".nol-message-copy")).not.toBeNull();
  });

  it("shows one card per page a reply showed or edited, one part gap after its text, the latest step's page for each, and none for a failed show", async () => {
    const first = SamplePages.page("p1", "Onboarding options");
    const second = SamplePages.page("p1", "Onboarding options", 2);
    const checklist = SamplePages.page("p2", "Launch checklist");
    context.answerModule(SamplePages.list, () => [second.toJson(), checklist.toJson()]);
    const paged = [
      detail(0, DetailKind.Note, "Show a page", { tool: "mcp__teamrun__teamrun_show_page", toolUseId: "u1", input: { path: "options.html", title: "Onboarding options" } }),
      detail(1, DetailKind.Note, JSON.stringify(first.toJson()), { toolUseId: "u1" }),
      detail(2, DetailKind.Note, "Edit a page", { tool: "mcp__teamrun__teamrun_edit_page", toolUseId: "u2", input: { page_id: "p1", base_version: 1 } }),
      detail(3, DetailKind.Note, JSON.stringify(second.toJson()), { toolUseId: "u2" }),
      detail(4, DetailKind.Note, "Show a page", { tool: "mcp__teamrun__teamrun_show_page", toolUseId: "u3", input: { path: "big.html", title: "Big" } }),
      detail(5, DetailKind.Note, "The page is too large.", { toolUseId: "u3", isError: true }),
      detail(6, DetailKind.Note, `MCP tool teamrun/teamrun_show_page\n${JSON.stringify(checklist.toJson())}`, { server: "teamrun", tool: "teamrun_show_page", status: "completed" }),
      detail(7, DetailKind.Text, "Here are three options, each kept to one screen.")
    ];

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, paged));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-page-card .title")).toHaveLength(2));

    const cards = [...element().querySelectorAll<HTMLElement>("nol-teamrun-page-card")];
    const text = [...element().querySelectorAll<HTMLElement>(".nol-markdown-view")].at(-1);
    expect(cards.map(t => [t.querySelector(".title")?.textContent?.trim(), [...t.querySelectorAll(".meta:not(.hidden)")].map(u => u.textContent?.trim()).join(" · ")]))
      .toEqual([["Onboarding options", "v2 · Made by Opus · just now"], ["Launch checklist", "v1 · Made by Opus · just now"]]);
    expect(cards.map(t => Object.isUndefined(text) ? null : text.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING))
      .toEqual([Node.DOCUMENT_POSITION_FOLLOWING, Node.DOCUMENT_POSITION_FOLLOWING]);
    const firstCard = Required.of(cards[0]).getBoundingClientRect();
    AppearanceFixture.expectPixels(firstCard.top - Required.of(text).getBoundingClientRect().bottom, partGap());
    AppearanceFixture.expectPixels(Required.of(cards[1]).getBoundingClientRect().top - firstCard.bottom, AppearanceFixture.measureLook("space-2"));
  });

  it("shows a running edit's page on its card while the reply's edit runs, and the edited page once it ends", async () => {
    const page = SamplePages.page("p1", "Onboarding options");
    context.answerModule(SamplePages.list, () => [page.toJson()]);
    const call = detail(0, DetailKind.Note, "Edit a page", { tool: "mcp__teamrun__teamrun_edit_page", toolUseId: "u1", input: { page_id: "p1", base_version: 1 } });

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [call]));
    const meta = (): string => [...element().querySelectorAll("nol-teamrun-page-card .meta:not(.hidden)")].map(t => t.textContent?.trim()).join(" · ");
    await Wait.until(() => expect(meta()).toBe("v1 · Made by Opus · just now"));
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
      [call, detail(1, DetailKind.Note, JSON.stringify(SamplePages.page("p1", "Onboarding options", 2).toJson()), { toolUseId: "u1" })]));

    await Wait.until(() => expect(meta()).toBe("v2 · Made by Opus · just now"));
  });

  it("keeps a page's maker and editor on its line in a zoomed reply, with a space on each side of every dot", async () => {
    const page = SamplePages.page("p1", "Trail visitors this week", 2, 0, SamplePages.sol);
    context.answerModule(SamplePages.list, () => [page.toJson()]);
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Note, "Show a page", { tool: "mcp__teamrun__teamrun_show_page", toolUseId: "u1", input: { path: "visitors.html", title: page.title } }),
      detail(1, DetailKind.Note, JSON.stringify(page.toJson()), { toolUseId: "u1" }),
      detail(2, DetailKind.Text, "Both trails had more visitors than last week.")
    ]));
    element().style.zoom = "2";
    element().style.width = "426px";
    const meta = (): string => [...element().querySelectorAll("nol-teamrun-page-card .meta:not(.hidden)")].map(t => t.textContent?.trim()).join(" · ");
    await Wait.until(() => expect(element().querySelector("nol-teamrun-page-card .age")).not.toBeNull());
    await frames(() => meta() === "v2 · Made by Opus · Edited by Sol · just now");
    const card = Required.of(element().querySelector<HTMLElement>("nol-teamrun-page-card"));

    expect(meta()).toBe("v2 · Made by Opus · Edited by Sol · just now");
    expect([".people", ".age"].map(t => getComputedStyle(Required.of(card.querySelector(t)), "::before").content)).toEqual(["\" · \"", "\" · \""]);
    element().style.zoom = String.empty;
  });

  it("shows no one editing a page once the running reply's edit of it failed", async () => {
    const page = SamplePages.page("p1", "Onboarding options");
    const checklist = SamplePages.page("p2", "Launch checklist");
    context.answerModule(SamplePages.list, () => [page.toJson(), checklist.toJson()]);
    const paged = [
      detail(0, DetailKind.Note, "Edit a page", { tool: "mcp__teamrun__teamrun_edit_page", toolUseId: "u1", input: { page_id: "p1", base_version: 0 } }),
      detail(1, DetailKind.Note, "The page has a newer version, v1.", { toolUseId: "u1", isError: true }),
      detail(2, DetailKind.Note, "Show a page", { tool: "mcp__teamrun__teamrun_show_page", toolUseId: "u2", input: { path: "checklist.html", title: "Launch checklist" } }),
      detail(3, DetailKind.Note, JSON.stringify(checklist.toJson()), { toolUseId: "u2" })
    ];

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, paged));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-page-card .title")).toHaveLength(1));

    expect([[...element().querySelectorAll("nol-teamrun-page-card .title")].map(t => t.textContent?.trim()), element().querySelectorAll("nol-teamrun-page-card nol-spinner").length])
      .toEqual([["Launch checklist"], 0]);
  });

  it("shows the images a finished reply wrote in its project after the files it edited, side by side three quarters of a rem apart, each opening in the viewer among them", async () => {
    const loads = ImageLoads.of(ImageViewerService.of(context, TestBed.inject(ImageViewerService.clipboard)));
    const canvas = document.createElement("canvas");
    canvas.width = 30;
    canvas.height = 20;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("chart.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage], false, false).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const wrote = [
      detail(0, DetailKind.FileChange, "Wrote the charts", { changes: [{ path: "D:\\repo\\out\\chart.png", kind: "add" }, { path: "D:\\repo\\old.png", kind: "delete" },
        { path: "D:\\repo\\a.ts", kind: "update" }, { path: "D:\\repo\\out\\graph.png", kind: "add" }, { path: "D:\\elsewhere\\x.png", kind: "add" }] }),
      detail(1, DetailKind.Text, "Saved D:\\repo\\out\\graph.png and D:\\elsewhere\\x.png, beside D:\\repo\\out\\earlier.png.")
    ];

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, wrote));
    expect(element().querySelector("nol-teamrun-image-preview")).toBeNull();
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, wrote));
    await loads.settledAsync(2, "The two written images' loads");
    fixture.detectChanges();
    expect(element().querySelectorAll(".nol-teamrun-image-frame")).toHaveLength(2);

    const previews = [...element().querySelectorAll<HTMLElement>("nol-teamrun-image-preview")];
    const files = element().querySelector("nol-teamrun-edited-files");
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    expect(previews.map(t => t.querySelector(".nol-teamrun-image-frame")?.getAttribute("aria-label"))).toEqual(["chart.png", "graph.png"]);
    const chartPreview = Required.of(previews[0]);
    const graphPreview = Required.of(previews[1]);
    expect(Object.isNull(files) ? null : files.compareDocumentPosition(chartPreview) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect((chartPreview.getBoundingClientRect().top - Required.of(files).getBoundingClientRect().bottom) / rem).toBeCloseTo(1.25, 1);
    expect((graphPreview.getBoundingClientRect().left - chartPreview.getBoundingClientRect().right) / rem).toBeCloseTo(0.75, 1);
    AppearanceFixture.expectPixels(graphPreview.getBoundingClientRect().top, chartPreview.getBoundingClientRect().top);
    expect(context.count(MethodName.WrittenImageRead)).toBe(2);
    expect(context.parametersOf(MethodName.WrittenImageRead))
      .toEqual(new WrittenImageReadParams("c1", SampleData.reply.id, "D:\\repo\\out\\chart.png").toJson());

    Required.of(graphPreview.querySelector<HTMLButtonElement>(".nol-teamrun-image-frame")).click();
    await fixture.whenStable();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer .nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("graph.png"));
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull());
  });

  it("leaves out a written picture's caption only when the reply's last paragraph links that one picture, and keeps it for another file, the same name elsewhere or a second picture", async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 30;
    canvas.height = 20;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("chart.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage], false, false).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const chart = { path: "D:\\repo\\out\\chart.png", kind: "add" };
    const wrote = (text: string, ...changes: object[]): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
      [detail(0, DetailKind.FileChange, "Wrote the chart", { changes }), detail(1, DetailKind.Text, `I drew it.\n\n${text}`)]);
    const captions = (): (string | undefined)[] => [...element().querySelectorAll("nol-teamrun-image-preview")]
      .map(t => t.querySelector(".nol-teamrun-image-caption")?.textContent?.trim());

    const captionsOf = async (message: Message, pictures: number): Promise<(string | undefined)[]> => {
      render(message);
      await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-image-frame")).toHaveLength(pictures), MarkdownWait.coldImport);
      return captions();
    };

    const shown = [
      await captionsOf(wrote("Here is [the chart](out/chart.png).", chart), 1),
      await captionsOf(wrote("Here is [the graph](out/graph.png).", chart), 1),
      await captionsOf(wrote("Here is [the old chart](old/chart.png).", chart), 1),
      await captionsOf(wrote("Here is `chart.png`, next to (chart.png).", chart), 1),
      await captionsOf(wrote("Here is `out/chart.png`.", chart), 1),
      await captionsOf(wrote("Here is [the chart](out/chart.png).", chart, { path: "D:\\repo\\out\\graph.png", kind: "add" }), 2)
    ];

    expect(shown).toEqual([[undefined], ["chart.png"], ["chart.png"], ["chart.png"], [undefined], ["chart.png", "graph.png"]]);
  });

  it("says only that a written picture's preview failed when the last paragraph links that picture, and names it and where it was looked for when it links another with its name", async () => {
    context.refuse(MethodName.WrittenImageRead, ErrorCode.NotFound, "No image file.", "D:\\repo\\out\\chart.png");
    context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage], false, false).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const wrote = (text: string): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
      [detail(0, DetailKind.FileChange, "Wrote the chart", { changes: [{ path: "D:\\repo\\out\\chart.png", kind: "add" }] }), detail(1, DetailKind.Text, `I drew it.\n\n${text}`)]);
    const failureOf = async (text: string, failure: string): Promise<string | undefined> => {
      render(wrote(text));
      await Wait.until(() => expect(element().querySelector(".nol-teamrun-image-failed")?.textContent?.trim()).toBe(failure), MarkdownWait.coldImport);
      return element().querySelector(".nol-teamrun-image-caption")?.textContent;
    };

    const linked = await failureOf("Here is [the chart](out/chart.png).", Resources.previewLoadFailed);
    const other = await failureOf("Here is [the old chart](old/chart.png).", Resources.formatImageLoadFailedAt("chart.png", ["D:\\repo\\out\\chart.png"]));

    expect([linked, other]).toEqual([undefined, undefined]);
  });

  it("shows each image a reply generated in its place among the answers, column-wide up to 24rem, each opening in the viewer among them", async () => {
    const loads = ImageLoads.of(ImageViewerService.of(context, TestBed.inject(ImageViewerService.clipboard)));
    const png = (width: number, height: number): string => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const url = canvas.toDataURL("image/png");
      return url.slice(url.indexOf(",") + 1);
    };
    const stored = "D:\\data\\images\\reply-1.png";
    const contents = new Map<string, string>().set(stored, png(600, 600)).set("D:\\repo\\out\\moon.png", png(2000, 500));
    context.answer(MethodName.WrittenImageRead, parameters => {
      const path = WrittenImageReadParams.fromJson(parameters).path;
      const data = contents.get(path);
      if (Object.isUndefined(data))
        throw new CodedError("The image file is gone or changed.", ErrorCode.NotFound);
      return new AttachmentContent(path.slice(path.lastIndexOf("\\") + 1), "image/png", 4, data).toJson();
    });
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const generated = [
      detail(0, DetailKind.Text, "Here is the sun."),
      detail(1, DetailKind.Note, "Generated image (completed): C:\\Users\\me\\.codex\\generated_images\\sun.png",
        { itemType: "imageGeneration", status: "completed", savedPath: "C:\\Users\\me\\.codex\\generated_images\\sun.png", storedPath: stored, imageData: null,
          mediaType: "image/png" }),
      detail(2, DetailKind.Text, "And the moon, saved in the project."),
      detail(3, DetailKind.Note, "Generated image (completed): D:\\repo\\out\\moon.png",
        { itemType: "imageGeneration", status: "completed", savedPath: "D:\\repo\\out\\moon.png", imageData: null, mediaType: null }),
      detail(4, DetailKind.Note, "Generated image (completed): D:\\repo\\out\\gone.png",
        { itemType: "imageGeneration", status: "completed", savedPath: "D:\\repo\\out\\gone.png", imageData: null, mediaType: null }),
      detail(5, DetailKind.Note, "Generated image (failed): not saved", { itemType: "imageGeneration", status: "failed", savedPath: null, imageData: null, mediaType: null }),
      detail(6, DetailKind.Text, "Done.")
    ];

    const texts = ["Here is the sun.", "And the moon, saved in the project.", "Done."];
    const shownBlocks = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>("nol-teamrun-image-preview, .reply-image-missing, p")]
      .filter(t => t.localName === "nol-teamrun-image-preview" || t.classList.contains("reply-image-missing")
        || Object.isNull(t.closest("nol-teamrun-image-preview")) && texts.includes(Required.of(t.textContent).trim()));

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, generated));
    element().style.display = "block";
    element().style.width = "40rem";
    await Wait.until(() => expect(shownBlocks()).toHaveLength(7), MarkdownWait.coldImport);
    await loads.settledAsync(3, "The generated images' loads");
    fixture.detectChanges();
    expect(element().querySelectorAll(".nol-teamrun-image-frame img")).toHaveLength(2);
    expect(element().querySelector(".nol-teamrun-image-failed")).not.toBeNull();

    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const blocks = shownBlocks();
    const names = blocks.map(t => t.querySelector(".nol-teamrun-image-frame")?.getAttribute("aria-label") ?? t.querySelector(".reply-error-text")?.textContent?.trim()
      ?? t.textContent?.trim());
    const rects = blocks.map(t => t.getBoundingClientRect());
    const sunText = Required.of(rects[0]);
    const sun = Required.of(rects[1]);
    const moonText = Required.of(rects[2]);
    const moon = Required.of(rects[3]);
    const gone = Required.of(rects[4]);
    const failed = Required.of(rects[5]);
    const done = Required.of(rects[6]);
    const column = sun.width;
    const frame = (index: number): DOMRect => Required.of(Required.of(blocks[index]).querySelector(".nol-teamrun-image-frame")).getBoundingClientRect();
    expect(names).toEqual(["Here is the sun.", "sun.png", "And the moon, saved in the project.", "moon.png", Resources.formatImageLoadFailed("gone.png"),
      Resources.imageGenerationFailed, "Done."]);
    expect([frame(1).width, frame(1).height, frame(3).width, frame(3).height].map(t => t / rem))
      .toEqual([24, 24, column / rem, column / 4 / rem].map(t => expect.closeTo(t, 1)));
    expect(column / rem).toBeGreaterThan(30);
    const caption = VisibleText.edgesOf(Required.of(Required.of(blocks[1]).querySelector<HTMLElement>(".nol-teamrun-image-caption")));
    const moonWords = VisibleText.edgesOf(Required.of(blocks[2]));
    expect([sun.top - sunText.bottom, moonWords.capitals - caption.baseline, moon.top - moonText.bottom, done.top - failed.bottom].map(t => t / rem))
      .toEqual([1.25, 1.25, 1.25, 1.25].map(t => expect.closeTo(t, 1)));
    expect(failed.top).toBeGreaterThan(gone.bottom);
    expect((Required.of(Required.of(blocks[5]).querySelector(".reply-error-glyph")).getBoundingClientRect().left - sunText.left) / rem).toBeCloseTo(0, 1);
    expect(context.requests.filter(t => t.method === "teamrun.writtenImageRead").map(t => WrittenImageReadParams.fromJson(t.parameters).path).sort())
      .toEqual(["D:\\data\\images\\reply-1.png", "D:\\repo\\out\\gone.png", "D:\\repo\\out\\moon.png"]);

    Required.of(Required.of(blocks[1]).querySelector<HTMLButtonElement>(".nol-teamrun-image-frame")).click();
    await fixture.whenStable();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer .nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("sun.png"));
    Required.of(document.querySelector<HTMLButtonElement>(`nol-teamrun-image-viewer button[aria-label="${Resources.nextImageLabel}"]`)).click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer .nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("moon.png"));
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull());
  });

  it("shows a failed generated image in its place with Codex's reason under it, and says a finished one of an unknown format or over the size cap couldn't be shown",
    async () => {
      const image = (sequence: number, status: string, failure: Record<string, unknown> | null = null): MessageDetail => detail(sequence, DetailKind.Note,
        "Generated image: not saved", { itemType: "imageGeneration", status, savedPath: null, revisedPrompt: null, failure, imageData: null, mediaType: null });
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Text, "Here it is."),
        image(1, "failed", { type: "usageLimitExceeded", limitId: "images", resetsAt: 1761500000 }),
        image(2, "completed"),
        image(3, "completed"),
        detail(4, DetailKind.Text, "Done.")
      ]));
      await Wait.until(() => expect(element().querySelectorAll(".reply-image-missing")).toHaveLength(3));

      const missing = [...element().querySelectorAll<HTMLElement>(".reply-image-missing")];
      const failed = Required.of(missing[0]);
      const unknownFormat = Required.of(missing[1]);
      const overCap = Required.of(missing[2]);
      const lines = (block: HTMLElement): string[] => [...block.querySelectorAll(".reply-error-text")].map(t => Required.of(t.textContent).trim());
      expect([lines(failed), lines(unknownFormat), lines(overCap)])
        .toEqual([[Resources.imageGenerationFailed, Resources.imageLimitReached], [Resources.imageNotShown], [Resources.imageNotShown]]);
      const errorRects = [...failed.querySelectorAll(".reply-error-text")].map(t => t.getBoundingClientRect());
      const heading = Required.of(errorRects[0]);
      const reason = Required.of(errorRects[1]);
      expect(reason.left).toBeCloseTo(heading.left, 1);
      expect(reason.top).toBeGreaterThanOrEqual(heading.bottom);
      expect(Required.of(failed.querySelector(".reply-error-glyph")).getBoundingClientRect().right).toBeLessThanOrEqual(heading.left);
      expect(element().querySelector("nol-teamrun-image-preview")).toBeNull();
    });

  it("shows a failed Grok image in its place with Grok's message under it, wrapped within the reply", async () => {
    const message = "Image generation failed with HTTP 422 Unprocessable Entity: Failed to deserialize the JSON body into the target type: aspect_ratio: "
      + "unknown variant `7:1`, expected one of `1:1`, `3:4`, `4:3`, `9:16`, `16:9`, `2:3`, `3:2`, `9:19.5`, `19.5:9`, `9:20`, `20:9`, `1";
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Text, "Drawing it."),
      detail(1, DetailKind.Note, "Generated image: not saved", { itemType: "imageGeneration", status: "failed", savedPath: null, revisedPrompt: null,
        failure: { error: "tool_execution_failed", message }, imageData: null, mediaType: null }),
      detail(2, DetailKind.Text, "It failed.")
    ]));
    element().style.display = "block";
    element().style.width = "40rem";
    await Wait.until(() => expect(element().textContent).toContain("It failed."), MarkdownWait.coldImport);
    await Wait.until(() => expect(element().querySelectorAll(".reply-image-missing")).toHaveLength(1));

    const failed = Required.of(element().querySelector<HTMLElement>(".reply-image-missing"));
    const errorTexts = [...failed.querySelectorAll<HTMLElement>(".reply-error-text")];
    const heading = errorTexts[0];
    const reason = errorTexts[1];
    expect([heading?.textContent?.trim(), reason?.textContent?.trim()]).toEqual([Resources.imageGenerationFailed, message]);
    const shownText = Required.of(element().textContent);
    expect(shownText.indexOf("Drawing it.")).toBeLessThan(shownText.indexOf(message));
    expect(shownText.indexOf(message)).toBeLessThan(shownText.indexOf("It failed."));
    const reasonText = Required.of(reason);
    const top = Required.of(heading).getBoundingClientRect();
    const bottom = reasonText.getBoundingClientRect();
    expect(bottom.left).toBeCloseTo(top.left, 1);
    expect(bottom.top).toBeGreaterThanOrEqual(top.bottom);
    expect(bottom.height).toBeGreaterThan(top.height);
    expect(bottom.right).toBeLessThanOrEqual(failed.getBoundingClientRect().right + 0.5);
    expect(reasonText.scrollWidth).toBeLessThanOrEqual(reasonText.clientWidth);
  });

  it("keeps the source of its text's links while the reply is written, so the text already read isn't read again", async () => {
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const written = (text: string): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, text)]);
    render(written("The parser is in [parser.ts](src/parser.ts)"));
    const source = messageView().references();

    await show(written("The parser is in [parser.ts](src/parser.ts) and has two parts."));

    expect(source).not.toBeNull();
    expect(messageView().references()).toBe(source);
  });

  it("keeps the names its text marks and its runs while the reply is written, so the blocks already drawn aren't checked again, and takes a name once the text gives it", async () => {
    new TeammateFixture(context);
    await withTerminals(async () => {
      await Wait.until(() => expect(store().teammates().length).toBeGreaterThan(1));
      const written = (text: string): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, text)]);
      render(written("I hand this to @Bob"));
      const read = (): readonly unknown[] => [messageView().mentions(), messageView().shellRunStates(), messageView().shellRunOutputs()];
      const first = read();

      await show(written("I hand this to @Bob and wait."));
      const next = read();
      await show(written("I hand this to @Bob and wait. @Alice"));

      expect(messageView().mentions().map(t => t.name).sort()).toEqual(["Alice", "Bob"]);
      expect(next.map((t, i) => t === first[i])).toEqual([true, true, true]);
      expect(first[0]).toEqual([expect.objectContaining({ name: "Bob" })]);
    });
  });

  it("takes a new source of its text's links when the chat moves to another project or its folders change, and keeps that one for the next words", async () => {
    const moved = SampleData.conversation.withProjectId("p2", SampleData.timestamp);
    context.answer(MethodName.ProjectList, () => [SampleData.listed(SampleData.project), SampleData.listed(SampleData.otherProject)])
      .answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson())
      .answer(MethodName.ChatMove, () => moved.toJson())
      .answer(MethodName.ChatFolderAdd, () => moved.withExtraFolders(["E:\\first"], SampleData.timestamp).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const written = (text: string): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, text)]);
    render(written("The parser"));
    const first = messageView().references();
    await store().moveConversation("c1", "p2");
    await show(written("The parser is"));
    const inProject = messageView().references();
    await store().addFolder("c1", "E:\\first");
    await show(written("The parser is in"));
    const withFolder = messageView().references();

    await show(written("The parser is in two parts."));

    expect([first, inProject, withFolder]).not.toContain(null);
    expect(new Set([first, inProject, withFolder]).size).toBe(3);
    expect(messageView().references()).toBe(withFolder);
  });

  it("looks for a linked file again once the reply ends, so a file it wrote after naming it is found", async () => {
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const details = [detail(0, DetailKind.Text, "I write [notes.md](notes.md).")];
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, details));
    const missing = messageView().references()?.find("notes.md", "notes.md");
    await store().readLinkedFileAsync("c1", "D:\\repo\\notes.md");
    context.answer(MethodName.LinkedFileRead, u => new LinkedFile("notes.md", "repo", "# Notes", "2026-12-09T15:30:00.000Z",
      LinkedFileReadParams.fromJson(u).path).toJson());

    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, details));
    const written = messageView().references()?.find("notes.md", "notes.md");
    await Wait.until(() => expect(written?.()?.title).toBe("notes.md"));

    expect(missing?.()).toBeNull();
  });

  it("names no part of a text after a :has(), which would make the browser style the whole text again with each word a reply adds", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Done.")]));
    await fixture.whenStable();
    const partsOf = (list: string): string[] => {
      const parts = [String.empty];
      let depth = 0;
      for (const letter of list) {
        depth += letter === "(" ? 1 : letter === ")" ? -1 : 0;
        if (letter === "," && depth === 0)
          parts.push(String.empty);
        else
          parts.push(`${parts.pop()}${letter}`);
      }
      return parts.map(t => t.trim());
    };
    const afterHas = (selector: string): string => {
      let depth = 0;
      for (let at = 0, from = selector.indexOf(":has("); from >= 0 && at < selector.length; at++) {
        depth += selector[at] === "(" ? 1 : selector[at] === ")" ? -1 : 0;
        if (at > from && depth === 0 && /[\s>+~]/.test(selector.charAt(at)))
          return selector.slice(at);
      }
      return String.empty;
    };
    const selectors = StyleSelectors.naming("nol-message").flatMap(partsOf);

    expect(selectors.filter(t => afterHas(t) !== String.empty).length).toBeGreaterThan(0);
    expect(selectors.filter(t => /\.nol-markdown-(paragraph|heading|list|item|quote|plain|table)|\bt[dh]\b/.test(afterHas(t)))).toEqual([]);
  });

  it("names the part in each rule that asks for a part's place among the others, since a rule for any element there styles the whole reply again with each new note", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Done.")]));
    await fixture.whenStable();
    const selectors = StyleSelectors.naming("nol-message");

    expect(selectors.filter(t => t.includes("nol-teamrun-column") && t.includes("~")).length).toBeGreaterThan(0);
    expect(selectors.filter(t => /[~+]\s*\*/.test(t)), "A rule that ends in ~ * or + * makes the browser style the whole reply again with each part put before another: name the part's class instead of *.").toEqual([]);
  });

  it("shows nothing in a running reply for an image still being generated", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "Drawing."),
      detail(1, DetailKind.Note, "Generated image: not saved", { itemType: "imageGeneration", status: "inProgress", savedPath: null, imageData: null, mediaType: null })]));
    await Wait.until(() => expect(element().textContent).toContain("Drawing."));

    expect([element().querySelector(".reply-image-missing"), element().querySelector("nol-teamrun-image-preview")]).toEqual([null, null]);
  });

  it("puts the part gap from a picture of a reply's Markdown, standing alone between texts, to the text under it", async () => {
    const loads = ImageLoads.of(ImageViewerService.of(context, TestBed.inject(ImageViewerService.clipboard)));
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 90;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.WrittenImageRead, () =>
      new AttachmentContent("chart.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const drew = [
      detail(0, DetailKind.FileChange, "Wrote the chart", { changes: [{ path: "D:\\repo\\out\\chart.png", kind: "add" }] }),
      detail(1, DetailKind.Text, "Visitors rose:\n\n![the chart](out/chart.png)\n\nThe parking lot filled by nine.")
    ];

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, drew));
    await Wait.until(() => expect(element().querySelectorAll(".markdown-image.markdown-image-alone")).toHaveLength(1), MarkdownWait.coldImport);
    await loads.settledAsync(1, "The chart's load");
    fixture.detectChanges();
    await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-image-frame img")).toHaveLength(1));
    const frame = Required.of(element().querySelector(".nol-teamrun-image-frame")).getBoundingClientRect();
    const after = VisibleText.edgesOf(Required.of([...element().querySelectorAll<HTMLElement>(".nol-markdown-paragraph")].at(-1)));

    expect(after.capitals - frame.bottom).toBeCloseTo(AppearanceFixture.measureLook("space-4") + AppearanceFixture.measureLook("space-1"), 0);
  });

  it("gives the part gap under a picture by its own paragraph: not inline in a text, a table cell's text or a heading, though the same file stands alone, and alone with a title", async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 20;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("map.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const drew = [
      detail(0, DetailKind.FileChange, "Wrote the map", { changes: [{ path: "D:\\repo\\out\\map.png", kind: "add" }] }),
      detail(1, DetailKind.Text, "See ![map](out/map.png) here.\n\n![map](out/map.png)\n\n![map](out/map.png \"Route\")\n\n"
        + "| ![map](out/map.png) | See ![map](out/map.png) |\n| --- | --- |\n\n## ![map](out/map.png)\n\nThe end.")
    ];

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, drew));
    await Wait.until(() => expect(element().querySelectorAll(".markdown-image")).toHaveLength(6), MarkdownWait.coldImport);
    fixture.detectChanges();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);

    expect([...element().querySelectorAll<HTMLElement>(".markdown-image")].map(t => [t.classList.contains("markdown-image-alone"),
      t.classList.contains("markdown-image-cell"), parseFloat(getComputedStyle(t).marginBottom) / rem]))
      .toEqual([[false, false, 0.75], [true, false, 0.25], [true, false, 0.25], [false, true, 0], [false, false, 0.75], [false, false, 0.75]]);
  });

  it("puts a picture that is a table cell's only content inside the cell's padding alone, with no margin or space under its baseline", async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 20;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("map.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.FileChange, "Wrote the map", { changes: [{ path: "D:\\repo\\out\\map.png", kind: "add" }] }),
      detail(1, DetailKind.Text, "| ![map](out/map.png) |\n| --- |")]));
    await Wait.until(() => expect(element().querySelectorAll(".markdown-image-cell .nol-teamrun-image-frame img")).toHaveLength(1), MarkdownWait.coldImport);
    fixture.detectChanges();
    const frame = Required.of(element().querySelector(".nol-teamrun-image-frame"));
    const cell = Required.of(frame.closest("th, td"));
    const [box, room, look] = [frame.getBoundingClientRect(), cell.getBoundingClientRect(), getComputedStyle(cell)];
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);

    expect([box.top - room.top - parseFloat(look.borderTopWidth), room.bottom - parseFloat(look.borderBottomWidth) - box.bottom,
      box.left - room.left - parseFloat(look.borderLeftWidth)].map(t => t / rem)).toEqual([0.25, 0.25, 0.5].map(t => expect.closeTo(t, 1)));
  });

  it("takes the part gap under a picture back when text comes beside it in the same paragraph, as when the rest of a long answer arrives", async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 20;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("map.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const drawn = (words: string): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
      [detail(0, DetailKind.FileChange, "Wrote the map", { changes: [{ path: "D:\\repo\\out\\map.png", kind: "add" }] }), detail(1, DetailKind.Text, words)]);
    const picture = (): HTMLElement | null => element().querySelector<HTMLElement>(".markdown-image");
    render(drawn("![map](out/map.png)"));
    await Wait.until(() => expect(picture()?.classList.contains("markdown-image-alone")).toBe(true), MarkdownWait.coldImport);
    const first = picture();

    await show(drawn("![map](out/map.png) in the park"));
    await Wait.until(() => expect(element().querySelector(".nol-markdown-paragraph")?.textContent).toContain("in the park"));
    await Wait.until(() => expect(picture()?.classList.contains("markdown-image-alone")).toBe(false));

    expect(picture()).toBe(first);
  });

  it("draws each image a finished reply's Markdown takes from its project in its place in the text, opening in the viewer among them, and the alt text of any other", async () => {
    context.changeSetting(Resources.otherChatMessagesSetting, "Open");
    const loads = ImageLoads.of(ImageViewerService.of(context, TestBed.inject(ImageViewerService.clipboard)));
    const png = (width: number, height: number): string => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const url = canvas.toDataURL("image/png");
      return url.slice(url.indexOf(",") + 1);
    };
    const contents = new Map<string, string>().set("D:\\repo\\out/chart.png", png(48, 32)).set("D:\\repo\\out/b c.png", png(30, 20));
    context.answer(MethodName.WrittenImageRead, parameters => {
      const path = WrittenImageReadParams.fromJson(parameters).path;
      const data = contents.get(path);
      if (Object.isUndefined(data))
        throw new CodedError("The image file is gone or changed.", ErrorCode.NotFound);
      return new AttachmentContent(path.slice(path.lastIndexOf("/") + 1), "image/png", 4, data).toJson();
    });
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const drew = [
      detail(0, DetailKind.FileChange, "Wrote the chart", { changes: [{ path: "D:\\repo\\out\\chart.png", kind: "add" }] }),
      detail(1, DetailKind.Text, "Here is ![the chart](out/chart.png) beside ![the other](./out/b%20c.png).\n\nNot ![web](https://example.com/a.png), "
        + "![data](data:text/plain;base64,AAAA), ![script](javascript:alert(1)), ![up](../x.png), ![notes](notes.md) or ![gone](out/gone.png).")
    ];
    const images = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".nol-markdown-image")];
    const alts = ["the chart", "the other", "web", "data", "script", "up", "notes", "gone"];

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, drew));
    await Wait.until(() => expect(images()[0]?.textContent?.trim()).toBe(alts[0]), MarkdownWait.coldImport);
    expect(element().querySelector("nol-teamrun-image-preview")).toBeNull();
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, drew));
    await Wait.until(() => expect(images()).toHaveLength(alts.length));
    await loads.settledAsync(3, "The project images' loads");
    fixture.detectChanges();
    expect(element().querySelectorAll(".nol-teamrun-image-frame img")).toHaveLength(2);
    expect(element().querySelector(".nol-teamrun-image-fallback")).not.toBeNull();

    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const frames = [...element().querySelectorAll<HTMLElement>(".nol-teamrun-image-frame")];
    const chartFrame = Required.of(frames[0]);
    const chart = chartFrame.getBoundingClientRect();
    const paragraph = Required.of(chartFrame.closest("p"));
    expect(frames.map(t => t.getAttribute("aria-label"))).toEqual(["chart.png", "b c.png"]);
    expect(frames.map(t => t.closest(".nol-markdown-image"))).toEqual(images().slice(0, 2));
    expect(images().map(t => Object.isNull(t.querySelector(".nol-teamrun-image-frame")) ? t.textContent?.trim() : null))
      .toEqual([null, null, ...alts.slice(2)]);
    expect(element().querySelectorAll(".nol-teamrun-image-failed, .written-images nol-teamrun-image-preview, .nol-teamrun-image-caption")).toHaveLength(0);
    expect(paragraph.textContent).toContain("Here is");
    expect([chart.width, chart.height].map(t => t / rem)).toEqual([48, 32].map(t => expect.closeTo(t / rem, 1)));
    expect((chart.left - paragraph.getBoundingClientRect().left) / rem).toBeGreaterThan(2);
    expect(context.requests.filter(t => t.method === "teamrun.writtenImageRead").map(t => WrittenImageReadParams.fromJson(t.parameters).path).sort())
      .toEqual(["D:\\repo\\out/b c.png", "D:\\repo\\out/chart.png", "D:\\repo\\out/gone.png"]);
    expect(context.parametersOf(MethodName.WrittenImageRead)).toEqual(expect.objectContaining({ chatId: "c1", messageId: SampleData.reply.id }));

    chartFrame.click();
    await fixture.whenStable();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer .nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("chart.png"));
    Required.of(document.querySelector<HTMLButtonElement>(`nol-teamrun-image-viewer button[aria-label="${Resources.nextImageLabel}"]`)).click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer .nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("b c.png"));
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull());

    const reads = context.count(MethodName.WrittenImageRead);
    render(sentFrom("c1", [detail(0, DetailKind.Text, "See ![my chart](out/chart.png).")]));
    await Wait.until(() => expect(images().map(t => t.textContent?.trim())).toEqual(["my chart"]), MarkdownWait.coldImport);
    expect(element().querySelector("nol-teamrun-image-preview")).toBeNull();
    expect(context.count(MethodName.WrittenImageRead)).toBe(reads);
  });

  it("draws a finished reply's Markdown image from the chat's scratch folder and an extra folder, and says in its place that one anywhere else is outside the chat's folders, without reading it", async () => {
    const extended = new Chat("c1", "p1", "First", SampleData.timestamp, SampleData.timestamp).withExtraFolders(["E:\\clone"], SampleData.timestamp);
    const loads = ImageLoads.of(ImageViewerService.of(context, TestBed.inject(ImageViewerService.clipboard)));
    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 32;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [extended.toJson()] : []);
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("shot.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    context.fail(MethodName.DataFolderRead, "The runtime is gone.");
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const images = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".nol-markdown-image")];
    const texts = (): (string | undefined)[] => images().map(t => t.textContent?.trim());
    const drew = [detail(0, DetailKind.Text, "![far](<C:/temp/my chart.png>) ![up](../x.png) ![scratch](C:/data/scratch/c1/shot.png) "
      + "![extra](E:/clone/out/shot.png) "
      + "![other](C:/data/scratch/c2/shot.png) ![web](https://example.com/a.png) ![notes](C:/temp/notes.md)")];

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, drew));
    await Wait.until(() => expect(texts()).toEqual(["far", "up", "scratch", "extra", "other", "web", "notes"]), MarkdownWait.coldImport);
    expect([context.count(MethodName.DataFolderRead), context.count(MethodName.WrittenImageRead)]).toEqual([0, 0]);
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, drew));
    await Wait.until(() => expect(context.count(MethodName.DataFolderRead)).toBe(1));
    await loads.settledAsync(1, "The extra folder's image's load");
    fixture.detectChanges();
    expect([texts()[0], texts()[2], element().querySelectorAll(".image-outside").length]).toEqual(["far", "scratch", 0]);

    context.answer(MethodName.DataFolderRead, () => new DataFolder("C:\\data", "C:\\data\\teamrun.sqlite", "C:\\Users\\ada").toJson());
    await store().learnDataFolder();
    await store().learnDataFolder();
    fixture.detectChanges();
    await loads.settledAsync(2, "The scratch folder's image's load");
    fixture.detectChanges();

    expect(context.count(MethodName.DataFolderRead)).toBe(2);
    const lines = [...element().querySelectorAll<HTMLElement>(".image-outside")];
    expect(lines.map(t => t.firstChild?.textContent?.trim())).toEqual(["my chart.png", "x.png", "shot.png"].map(t => Resources.formatImageOutside(t)));
    expect(lines.map(t => t.querySelector(".image-outside-alt")?.textContent)).toEqual(["far", "up", "other"].map(t => Resources.formatImageDescribed(t)));
    expect([texts()[5], texts()[6]]).toEqual(["web", "notes"]);
    expect([...element().querySelectorAll(".nol-teamrun-image-frame")].map(t => images().findIndex(u => u.contains(t)))).toEqual([2, 3]);
    const reads = context.requests.filter(t => t.method === "teamrun.writtenImageRead").map(t => WrittenImageReadParams.fromJson(t.parameters).path);
    expect([...new Set(reads)].sort())
      .toEqual(["C:/data/scratch/c1/shot.png", "E:/clone/out/shot.png"]);

    render(sentFrom("c1", [detail(0, DetailKind.Text, "See ![my chart](C:/temp/a.png).")]));
    await Wait.until(() => expect(texts()).toEqual(["my chart"]), MarkdownWait.coldImport);
  });

  it("draws a picture whose address leads through parent folders into one of the chat's folders, and moves nothing as the line for one outside replaces its description", async () => {
    const extended = new Chat("c1", "p1", "First", SampleData.timestamp, SampleData.timestamp).withExtraFolders(["D:\\clone"], SampleData.timestamp);
    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 32;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [extended.toJson()] : []);
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("a.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    context.fail(MethodName.DataFolderRead, "The runtime is gone.");
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
      [detail(0, DetailKind.Text, "![far](C:/temp/b.png)\n\n![extra](../clone/a.png)\n\n![main](out/../a.png)\n\nThe end.")]));
    await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-image-frame img")).toHaveLength(2), MarkdownWait.coldImport);
    const before = Required.of([...element().querySelectorAll("p")].at(-1)).getBoundingClientRect().top;

    context.answer(MethodName.DataFolderRead, () => new DataFolder("C:\\data", "C:\\data\\teamrun.sqlite", "C:\\Users\\ada").toJson());
    await store().learnDataFolder();
    fixture.detectChanges();

    expect(element().querySelectorAll(".image-outside")).toHaveLength(1);
    expect(Math.abs(Required.of([...element().querySelectorAll("p")].at(-1)).getBoundingClientRect().top - before)).toBeLessThan(0.5);
    const reads = context.requests.filter(t => t.method === "teamrun.writtenImageRead").map(t => WrittenImageReadParams.fromJson(t.parameters).path);
    expect([...new Set(reads)].sort()).toEqual(["D:\\clone\\a.png", "D:\\repo\\a.png"]);
  });

  it("wraps the line for a picture outside the chat's folders within the reply however long its file's name is, and keeps its description for a screen reader alone", async () => {
    const name = `${"a-very-long-picture-name-".repeat(12)}end.png`;
    context.answer(MethodName.DataFolderRead, () => new DataFolder("C:\\data", "C:\\data\\teamrun.sqlite", "C:\\Users\\ada").toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
      [detail(0, DetailKind.Text, `See ![The visitors by day, with one bar for each](C:/temp/${name}) and ![](C:/temp/b.png).`)]));
    element().style.display = "block";
    element().style.width = "20rem";
    await Wait.until(() => expect(element().querySelectorAll(".image-outside")).toHaveLength(2), MarkdownWait.coldImport);
    const lines = [...element().querySelectorAll<HTMLElement>(".image-outside")];
    const line = Required.of(lines[0]);
    const alt = Required.of(line.querySelector<HTMLElement>(".image-outside-alt"));
    const text = document.createRange();
    text.selectNode(Required.of(line.firstChild));

    expect(line.textContent).toContain(Resources.formatImageOutside(name));
    expect(text.getClientRects().length).toBeGreaterThan(2);
    expect(Math.max(...[...text.getClientRects()].map(t => t.right))).toBeLessThanOrEqual(element().getBoundingClientRect().right + 0.5);
    expect(element().scrollWidth).toBeLessThanOrEqual(element().clientWidth);
    expect([alt.textContent, alt.offsetWidth, alt.offsetHeight, getComputedStyle(alt).visibility, alt.closest("[aria-hidden='true'], [hidden]")])
      .toEqual([Resources.formatImageDescribed("The visitors by day, with one bar for each"), 1, 1, "visible", null]);
    expect(lines.map(t => t.querySelectorAll(".image-outside-alt").length)).toEqual([1, 0]);
  });

  it("names a folder's path with the data folder's own separator", () => {
    expect([Resources.formatScratchFolder("/data", "c1"), Resources.formatScratchFolder("C:\\data", "c1")])
      .toEqual(["/data/scratch/c1", "C:\\data\\scratch\\c1"]);
    expect(Resources.formatImageOutside("chart.png")).toBe("chart.png isn't shown: it's outside this chat's folders.");
    expect(Resources.formatImageDescribed("the chart")).toBe("The picture's description: the chart");
  });

  it("draws a finished reply's Markdown image from a data URL in any chat, column-wide up to 24rem, opening in the viewer, and shows a web image as a link it never fetches, opened by a click or a middle click", async () => {
    const loads = ImageLoads.of(ImageViewerService.of(context, TestBed.inject(ImageViewerService.clipboard)));
    context.answer(MethodName.ProjectList, () => []);
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 300;
    const png = canvas.toDataURL("image/png");
    const svg = `data:image/svg+xml;base64,${btoa("<svg xmlns='http://www.w3.org/2000/svg' width='300' height='900'><rect width='300' height='900'/></svg>")}`;
    const text = `A ![wide](${png}) chart, ![tall](${svg}), ![web](https://example.com/a.png), ![](https://example.com/b.png), ![html](data:text/html;base64,PGI+) `
      + `and ![again](${png}).`;
    const images = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".nol-markdown-image")];
    const links = (): HTMLAnchorElement[] => [...element().querySelectorAll<HTMLAnchorElement>(".nol-markdown-image a.nol-markdown-link")];
    await Wait.until(() => expect(store().loaded()).toBe(true));

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, text)]));
    await Wait.until(() => expect(images()).toHaveLength(6), MarkdownWait.coldImport);
    expect(element().querySelector("nol-teamrun-image-preview")).toBeNull();
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, text)]));
    await loads.settledAsync(3, "The data URL images' loads");
    fixture.detectChanges();
    expect(element().querySelectorAll(".nol-teamrun-image-frame img")).toHaveLength(3);

    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const frames = [...element().querySelectorAll<HTMLElement>(".nol-teamrun-image-frame")];
    const wideFrame = Required.of(frames[0]);
    const paragraph = Required.of(wideFrame.closest("p")).getBoundingClientRect();
    const wide = wideFrame.getBoundingClientRect();
    const tall = Required.of(frames[1]).getBoundingClientRect();
    expect(store().selectedProject()).toBeNull();
    expect(frames.map(t => t.closest(".nol-markdown-image"))).toEqual([images()[0], images()[1], images()[5]]);
    expect(wide.width).toBeCloseTo(Math.min(600, paragraph.width), 0);
    expect(wide.width / wide.height).toBeCloseTo(2, 1);
    expect(wide.height).toBeLessThanOrEqual(24 * rem + 0.5);
    expect(wide.right).toBeLessThanOrEqual(paragraph.right + 0.5);
    expect([tall.width / rem, tall.height / rem]).toEqual([expect.closeTo(8, 1), expect.closeTo(24, 1)]);
    expect(images().map(t => Object.isNull(t.querySelector(".nol-teamrun-image-frame, a")) ? t.textContent?.trim() : null))
      .toEqual([null, null, null, null, "html", null]);
    expect(links().map(t => [t.textContent?.trim(), t.getAttribute("href")])).toEqual([["web", "https://example.com/a.png"],
      ["https://example.com/b.png", "https://example.com/b.png"]]);
    expect(element().querySelectorAll(".nol-markdown-image img:not([src^='data:'])")).toHaveLength(0);
    expect(performance.getEntriesByType("resource").filter(t => t.name.startsWith("https://example.com"))).toEqual([]);
    expect(context.count(MethodName.WrittenImageRead)).toBe(0);

    await click(Required.of(links()[0]));
    Required.of(links()[1]).dispatchEvent(new MouseEvent("auxclick", { button: 2, bubbles: true, cancelable: true }));
    const middle = new MouseEvent("auxclick", { button: 1, bubbles: true, cancelable: true });
    Required.of(links()[1]).dispatchEvent(middle);
    expect([context.links, context.linkGestures])
      .toEqual([["https://example.com/a.png", "https://example.com/b.png"], [LinkGesture.Plain, LinkGesture.Middle]]);
    expect(middle.defaultPrevented).toBe(true);
    wideFrame.click();
    await fixture.whenStable();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer .nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("Image"));
    expect(document.querySelector<HTMLButtonElement>(`nol-teamrun-image-viewer button[aria-label="${Resources.nextImageLabel}"]`)?.disabled).toBe(false);
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull());
  });

  it("opens a finished reply's link to an image of its project in the viewer among its images, opens any other file of its project with the system's default app, shows an image outside it in its folder, and says why a relative path out of it isn't opened", async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 30;
    canvas.height = 20;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.WrittenImageRead, parameters => {
      const path = WrittenImageReadParams.fromJson(parameters).path;
      return new AttachmentContent(path.slice(path.lastIndexOf("/") + 1), "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson();
    });
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const linked = [detail(0, DetailKind.Text, "See [the chart](out/chart.png), [the other](<out/b c.png>), [the code](src/a.ts:42), [the notes](./docs/notes.md#L3-L5), "
      + "[up](../x.ts), [the drive](D:/elsewhere/y.png) and [the docs](https://example.com/docs).")];
    const links = (): HTMLAnchorElement[] => [...element().querySelectorAll<HTMLAnchorElement>("a.nol-markdown-link")];
    const link = (text: string): HTMLAnchorElement => Required.of(links().find(t => ShownText.of(t) === text));
    const shownName = (): string | null => document.querySelector("nol-teamrun-image-viewer .nol-teamrun-image-viewer-name")?.textContent?.trim() ?? null;

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, linked));
    await Wait.until(() => expect(links().map(t => ShownText.of(t))).toEqual(["the chart", "the other", "the code", "the notes", "up", "the drive", "the docs"]),
      MarkdownWait.coldImport);
    expect(links().map(t => !Object.isNull(t.querySelector("nol-file-badge")))).toEqual([true, true, true, true, true, true, false]);
    link("the chart").focus();
    await userEvent.keyboard("{Enter}");
    await fixture.whenStable();
    await Wait.until(() => expect(shownName()).toBe("chart.png"));
    await Wait.until(() => expect(document.activeElement?.closest("nol-teamrun-image-dialog")).not.toBeNull());
    Required.of(document.querySelector<HTMLButtonElement>(`nol-teamrun-image-viewer button[aria-label="${Resources.nextImageLabel}"]`)).click();
    await Wait.until(() => expect(shownName()).toBe("b c.png"));
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull());
    expect(document.activeElement).toBe(link("the chart"));
    expect(context.requests.filter(t => t.method === "teamrun.writtenImageRead").map(t => WrittenImageReadParams.fromJson(t.parameters).path).sort())
      .toEqual(["D:\\repo\\out/b c.png", "D:\\repo\\out/chart.png"]);

    for (const text of ["the code", "the notes", "up", "the drive", "the docs"])
      await click(link(text));
    await Wait.until(() => expect([context.shownInFolder, context.openedFiles]).toEqual([["D:/elsewhere/y.png"], ["D:\\repo\\src/a.ts", "D:\\repo\\docs/notes.md"]]));
    expect(context.links).toEqual(["https://example.com/docs"]);
    expect(context.openedDocuments).toEqual([]);
    expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull();
    expect(context.shownNotices().map(t => new ShownNotice(t.title, t.text, t.severity)))
      .toEqual([new ShownNotice("Couldn't open the file", Resources.formatLinkedFileRefused("x.ts"), NotificationSeverity.Error)]);
    expect(Resources.formatLinkedFileRefused("x.ts"))
      .toBe("x.ts wasn't opened: a reply's link opens a file in the chat's folder, or elsewhere on this computer by its full path.");
  });

  const stored = "D:/data/attachments/c1/0192f3a4-7b1c-7cde-8f00-5d6e7f809a1b.txt";
  const program = "D:/data/attachments/c1/0192f3a4-7b1c-7cde-8f00-5d6e7f809a1c.exe";
  const refused = "the file's kind isn't opened.";
  const unreadable = "no file can be read at the path.";
  const attached = async (name: string, saved: string): Promise<HTMLButtonElement> => {
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    render(new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "See the file.")], null,
      SampleData.timestamp, null, SampleData.timestamp, [new MessageAttachment(name, "application/octet-stream", 2048, saved)]));
    await Wait.until(() => expect(element().querySelector(".attached-file")).not.toBeNull(), MarkdownWait.coldImport);
    return PartReads.buttonOf(element().querySelector(".attached-file"));
  };
  for (const file of [
    new AttachedFileCase("opens a message's attached file with the system's default app when its button is clicked", "notes.txt", stored, null, null, true, [], null),
    new AttachedFileCase("shows an attached program in its folder rather than running it", "setup.exe", program, refused, null, true, [program], null),
    new AttachedFileCase("tells that an attached file is gone, rather than failing, once the system can neither open it nor show it and Core no longer has it", "notes.txt", stored,
      unreadable, unreadable, false, [stored], new ShownNotice("Couldn't open the attached file", "notes.txt is no longer in TeamRun's data folder.", NotificationSeverity.Info)),
    new AttachedFileCase("reports an attached file the system won't open that its folder could not show while Core still has it", "notes.txt", stored, refused, unreadable, true, [stored],
      new ShownNotice("Couldn't show the file in its folder", "notes.txt could not be shown in its folder.", NotificationSeverity.Error)),
    new AttachedFileCase("reports an attached file its folder could not show when Core can't say whether it still has it", "notes.txt", stored, refused, unreadable, null, [stored],
      new ShownNotice("Couldn't show the file in its folder", "notes.txt could not be shown in its folder.", NotificationSeverity.Error))
  ])
    it(file.title, async () => {
      context.openFileFailure = file.openFailure;
      context.showInFolderFailure = file.folderFailure;
      const exists = file.exists;
      if (Object.isNull(exists))
        context.fail(MethodName.AttachmentExists, "Core stopped.");
      else
        context
          .answer(MethodName.AttachmentExists, t => JSON.stringify(t) === JSON.stringify(new AttachmentReadParams("c1", file.saved).toJson()) ? exists : null);
      const button = await attached(file.name, file.saved);

      await click(button);

      await Wait.until(() => expect([context.openedFiles, context.shownInFolder]).toEqual([[file.saved], file.shown]));
      await Wait.until(() => expect(context.shownNotices().map(t => new ShownNotice(t.title, t.text, t.severity))).toEqual(Object.isNull(file.notice) ? [] : [file.notice]));
    });

  it("posts nothing for an attached file it can neither open nor show once its chat is deleted while Core is asked, and Core no longer finds it", async () => {
    context.openFileFailure = unreadable;
    context.showInFolderFailure = unreadable;
    let asked = 0;
    context.answer(MethodName.AttachmentExists, () => {
      asked++;
      context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
      throw new RefusedError("No chat c1.", ErrorCode.NotFound, "c1");
    });
    const button = await attached("notes.txt", stored);
    const decided = vi.spyOn(store(), "isDeleted");

    await click(button);
    await Wait.until(() => expect([asked, context.shownInFolder, decided.mock.results.map(t => t.value)]).toEqual([1, [stored], [true]]));
    await fixture.whenStable();

    expect(context.shownNotices()).toEqual([]);
  });

  it("shows an attached file's name and the full path it was saved at in its tooltip and as its description, keeping its name as the button's name", async () => {
    const button = await attached("notes.txt", stored);
    const tip = Resources.formatAttachedFileTip("notes.txt", stored);

    await userEvent.hover(button);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe(tip));
    const described = Required.of(button.getAttribute("aria-describedby")).split(" ").map(t => document.getElementById(t)?.textContent?.trim());
    await userEvent.unhover(button);

    expect(described).toContain(tip);
    expect(button.getAttribute("aria-label")).toBeNull();
    expect(button.querySelector(".attached-file-name")?.textContent?.trim()).toBe("notes.txt");
    expect(button.textContent).not.toContain(stored);
  });

  it("opens an attached file from the keyboard with Enter and with Space", async () => {
    const button = await attached("notes.txt", stored);

    button.focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(context.openedFiles).toEqual([stored]));
    await userEvent.keyboard(" ");

    await Wait.until(() => expect(context.openedFiles).toEqual([stored, stored]));
    expect(document.activeElement).toBe(button);
    expect(context.shownNotices()).toEqual([]);
  });

  it("stacks a message's attached files one per line in order, each its own button with its size, a long name cut with an ellipsis that leaves its extension and the size whole, and named in full on hover and focus", async () => {
    const long = `${"a-very-long-report-name-".repeat(12)}final.txt`;
    const saved = "D:/data/attachments/c1/0192f3a4-7b1c-7cde-8f00-5d6e7f809a1d.txt";
    render(new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "See the files.")], null,
      SampleData.timestamp, null, SampleData.timestamp, [new MessageAttachment("notes.txt", "text/plain", 2048, stored),
        new MessageAttachment(long, "text/plain", 1536, saved)]));
    await Wait.until(() => expect(element().querySelectorAll(".attached-file")).toHaveLength(2), MarkdownWait.coldImport);
    const [first, second] = [...element().querySelectorAll<HTMLButtonElement>(".attached-file")].map(t => Required.of(t));
    const stem = Required.of(second?.querySelector<HTMLElement>(".attached-file-stem"));
    const extension = Required.of(second?.querySelector<HTMLElement>(".attached-file-extension"));
    const size = Required.of(second?.querySelector<HTMLElement>(".attached-file-size"));
    const tip = (): string | undefined => document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim();

    expect([first, second].map(t => [t?.querySelector(".attached-file-name")?.textContent?.trim(), t?.querySelector(".attached-file-size")?.textContent?.trim()]))
      .toEqual([["notes.txt", "2 KB"], [long, "1.5 KB"]]);
    expect(Required.of(second).getBoundingClientRect().top).toBeGreaterThanOrEqual(Required.of(first).getBoundingClientRect().bottom - 1);
    expect([getComputedStyle(stem).textOverflow, stem.scrollWidth > stem.clientWidth, extension.textContent, extension.scrollWidth <= extension.clientWidth,
      size.scrollWidth <= size.clientWidth]).toEqual(["ellipsis", true, ".txt", true, true]);
    expect(extension.getBoundingClientRect().right).toBeLessThanOrEqual(size.getBoundingClientRect().left);
    await userEvent.hover(Required.of(second));
    await Wait.until(() => expect(tip()).toBe(Resources.formatAttachedFileTip(long, saved)));
    await userEvent.unhover(Required.of(second));
    await Wait.until(() => expect(tip()).toBeUndefined());
    expect(size.getBoundingClientRect().right).toBeLessThanOrEqual(Required.of(second).getBoundingClientRect().right + 1);
    Required.of(first).focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(second);
    await Wait.until(() => expect(tip()).toBe(Resources.formatAttachedFileTip(long, saved)));
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(context.openedFiles).toEqual([saved]));
  });

  it("cuts an attached file's suffix too long for a narrow chat with an ellipsis that ends before its size, and keeps a short one whole", async () => {
    const long = `build.${"0123456789abcdef".repeat(3)}`;
    render(new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "See the files.")], null,
      SampleData.timestamp, null, SampleData.timestamp, [new MessageAttachment("notes.txt", "text/plain", 2048, stored),
        new MessageAttachment(long, "application/octet-stream", 1536, stored)]));
    element().style.width = "200px";
    await Wait.until(() => expect(element().querySelectorAll(".attached-file")).toHaveLength(2), MarkdownWait.coldImport);
    const [first, second] = [...element().querySelectorAll<HTMLButtonElement>(".attached-file")].map(t => Required.of(t));
    const part = (button: HTMLButtonElement | undefined, name: string): HTMLElement => Required.of(button?.querySelector<HTMLElement>(`.attached-file-${name}`));
    const name = part(second, "name");
    const extension = part(second, "extension");
    const size = part(second, "size");
    const short = part(first, "extension");

    expect([extension.textContent, getComputedStyle(extension).textOverflow, extension.scrollWidth > extension.clientWidth, size.scrollWidth <= size.clientWidth,
      short.textContent, short.scrollWidth <= short.clientWidth]).toEqual([`.${"0123456789abcdef".repeat(3)}`, "ellipsis", true, true, ".txt", true]);
    expect(extension.getBoundingClientRect().right).toBeLessThanOrEqual(name.getBoundingClientRect().right + 0.5);
    expect(name.getBoundingClientRect().right).toBeLessThanOrEqual(size.getBoundingClientRect().left);
    expect(size.getBoundingClientRect().right).toBeLessThanOrEqual(Required.of(second).getBoundingClientRect().right + 1);
  });

  const linkedFile ="D:\\repo\\docs/notes.md";
  for (const linked of [
    new LinkedFileCase("opens a file a reply links to with the system's default app", null, null, [linkedFile], [], null),
    new LinkedFileCase("shows a file a reply links to that the system won't open in its folder", "The file's kind isn't opened.", null, [linkedFile], [linkedFile], null),
    new LinkedFileCase("reports a file a reply links to that the system won't open and its folder could not show", "The file's kind isn't opened.", "The file is gone.", [linkedFile],
      [linkedFile], "notes.md could not be opened or shown in its folder; it may have been moved or deleted.")
  ])
    it(linked.name, async () => {
      context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
      context.openFileFailure = linked.openFailure;
      context.showInFolderFailure = linked.folderFailure;
      await Wait.until(() => expect(store().loaded()).toBe(true));
      await store().selectConversation("c1");
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "See [the notes](docs/notes.md#L3).")]));
      await Wait.until(() => expect(element().querySelector("a.nol-markdown-link")).not.toBeNull(), MarkdownWait.coldImport);

      await click(element().querySelector<HTMLElement>("a.nol-markdown-link"));

      await Wait.until(() => expect([context.openedFiles, context.shownInFolder, context.noticeText()]).toEqual([linked.opened, linked.shown, linked.error]));
      expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull();
    });

  it("posts nothing for a file a reply links to that it can neither open nor show once its chat is deleted while its folder is asked", async () => {
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    context.openFileFailure = "The file's kind isn't opened.";
    const shown = vi.spyOn(context, "showInFolderAsync").mockImplementation(() => {
      context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
      return Promise.reject(new Error("The file is gone."));
    });
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "See [the notes](docs/notes.md#L3).")]));
    await Wait.until(() => expect(element().querySelector("a.nol-markdown-link")).not.toBeNull(), MarkdownWait.coldImport);
    const decided = vi.spyOn(store(), "isDeleted");

    await click(element().querySelector<HTMLElement>("a.nol-markdown-link"));
    await Wait.until(() => expect([context.openedFiles, shown.mock.calls, decided.mock.results.map(t => t.value)]).toEqual([[linkedFile], [[linkedFile]], [true]]));
    await fixture.whenStable();

    expect(context.shownNotices()).toEqual([]);
  });

  const saved = "C:/Users/a/Pictures/portrait.png";
  const setup = "C:/Users/a/Downloads/setup.exe";
  const script = "/home/a/bin/clean.sh";
  const neverOpened = "only documents and text files open, such as .pdf, .docx, .txt or .md; any other file, a program or a script included, never opens.";
  for (const outside of [
    new OutsideLinkCase("shows an image a reply links to outside its project, by a slash before its drive, in its folder, never opening it though the system could", `/${saved}`,
      null, null, [], [saved], null),
    new OutsideLinkCase("shows a program a reply links to outside its project in its folder, never running it", setup, neverOpened, null, [setup], [setup], null),
    new OutsideLinkCase("shows a script a reply links to outside its project in its folder, never running it", script, neverOpened, null, [script], [script], null),
    new OutsideLinkCase("tells that an image a reply links to outside its project could not be shown in its folder", `/${saved}`, null,
      "No file can be read at the path.", [], [saved],
      new ShownNotice("Couldn't open the file", "portrait.png could not be opened or shown in its folder; it may have been moved or deleted.", NotificationSeverity.Error)),
    new OutsideLinkCase("tells that a file a reply links to outside its project could not be opened or shown once the system can do neither", setup, neverOpened,
      "No file can be read at the path.", [setup], [setup],
      new ShownNotice("Couldn't open the file", "setup.exe could not be opened or shown in its folder; it may have been moved or deleted.", NotificationSeverity.Error))
  ])
    it(outside.name, async () => {
      context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
      context.openFileFailure = outside.openFailure;
      context.showInFolderFailure = outside.folderFailure;
      await Wait.until(() => expect(store().loaded()).toBe(true));
      await store().selectConversation("c1");
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, `Done. [The file](${outside.target})`)]));
      await Wait.until(() => expect(element().querySelector("a.nol-markdown-link nol-file-badge")).not.toBeNull(), MarkdownWait.coldImport);

      await click(element().querySelector<HTMLElement>("a.nol-markdown-link"));

      await Wait.until(() => expect([context.openedFiles, context.shownInFolder]).toEqual([outside.opened, outside.shown]));
      await Wait.until(() => expect(context.shownNotices().map(t => new ShownNotice(t.title, t.text, t.severity))).toEqual(Object.isNull(outside.notice) ? [] : [outside.notice]));
      expect(context.requests.filter(t => t.method === "teamrun.writtenImageRead")).toEqual([]);
      expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull();
    });

  it("tells a POSIX project's files from a sibling folder's whose name differs only in case, opening only the project's image in the viewer", async () => {
    const canvas = document.createElement("canvas");
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.ProjectList, () => [SampleData.listed(new Project("p1", "app", "/home/a/app", SampleData.timestamp))]);
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("chart.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    const links = (): HTMLAnchorElement[] => [...element().querySelectorAll<HTMLAnchorElement>("a.nol-markdown-link")];
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text,
      "See [sibling](/home/a/App/notes.txt), [upper](/HOME/A/APP/x.txt), [own](/home/a/app/notes.txt), [relative](OUT/y.txt), "
      + "[sibling chart](/home/a/App/chart.png) and [own chart](/home/a/app/chart.png).")]));
    await Wait.until(() => expect(links()).toHaveLength(6), MarkdownWait.coldImport);
    for (const link of links())
      await click(link);

    expect(store().selectedProject()?.rootPath).toBe("/home/a/app");
    await Wait.until(() => expect(context.openedFiles).toEqual(["/home/a/App/notes.txt", "/HOME/A/APP/x.txt", "/home/a/app/notes.txt", "/home/a/app/OUT/y.txt"]));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-image-viewer .nol-teamrun-image-viewer-name")?.textContent?.trim()).toBe("chart.png"));
    expect([...new Set(context.requests.filter(t => t.method === "teamrun.writtenImageRead").map(t => WrittenImageReadParams.fromJson(t.parameters).path))])
      .toEqual(["/home/a/app/chart.png"]);
    expect(context.shownInFolder).toEqual(["/home/a/App/chart.png"]);
    expect(context.noticeText()).toBeNull();
  });

  it("opens only a reply's links to a file by its absolute path when no project is open, and says why the others aren't opened, by their decoded name or a folder's whole path", async () => {
    context.answer(MethodName.ProjectList, () => []);
    const links = (): HTMLAnchorElement[] => [...element().querySelectorAll<HTMLAnchorElement>("a.nol-markdown-link")];
    await Wait.until(() => expect(store().loaded()).toBe(true));

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text,
      "See [the chart](out/chart.png), [the code](src/a.ts), [the other](<out/b c.png>), [the folder](out/docs/) and [the notes](/home/a/notes.md:3).")]));
    await Wait.until(() => expect(links()).toHaveLength(5), MarkdownWait.coldImport);
    for (const link of links())
      await click(link);
    expect(store().selectedProject()).toBeNull();
    await Wait.until(() => expect(context.openedFiles).toEqual(["/home/a/notes.md"]));
    expect([context.openedDocuments, context.shownInFolder, document.querySelector("nol-teamrun-image-viewer")]).toEqual([[], [], null]);
    expect(context.shownNotices().map(t => t.text)).toEqual(["chart.png", "a.ts", "b c.png", "out/docs/"].map(t => Resources.formatLinkedFileRefused(t)));
  });

  it("shows a folder a reply links to in the file manager without asking to open it as a file, asking once for a folder and again for a path that wasn't one", async () => {
    const folder = "D:\\repo\\icon-preview";
    const notes = "D:\\repo\\docs/notes.md";
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    context.answer(MethodName.LinkedFolderList, t => new LinkedPaths(LinkedPaths.fromJson(t).paths.filter(u => u === folder)).toJson());
    const link = (text: string): HTMLAnchorElement | undefined => [...element().querySelectorAll<HTMLAnchorElement>("a.nol-markdown-link")]
      .find(t => ShownText.of(t) === text);
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text,
      "See [the previews](icon-preview), [the notes](docs/notes.md) and [the outside](../outside.md).")]));
    await Wait.until(() => expect(link("the notes")).toBeDefined(), MarkdownWait.coldImport);
    await Wait.until(() => expect(link("the previews")?.querySelector(".nol-file-badge-glyph")?.textContent).toBe("folder"));

    for (const text of ["the previews", "the notes", "the previews"])
      await click(Required.of(link(text)));

    await Wait.until(() => expect([context.shownInFolder, context.openedFiles]).toEqual([[folder, folder], [notes]]));
    expect(context.requests.filter(t => t.method === "teamrun.linkedFolderList").map(t => LinkedPaths.fromJson(t.parameters).paths))
      .toEqual([[folder, notes], [notes]]);
    expect(link("the notes")?.querySelector(".nol-file-badge-glyph")?.textContent).not.toBe("folder");
  });

  it("asks whether a linked path is a folder only for paths in the chat's folder, and for any other path only when it is clicked", async () => {
    const inside = "D:\\repo\\icon-preview";
    const outside = "D:/Users/a/Downloads/report";
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    context.answer(MethodName.LinkedFolderList, t => new LinkedPaths(LinkedPaths.fromJson(t).paths.filter(u => u === inside || u === outside)).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text,
      `See [the previews](icon-preview) and [the report](${outside}).`)]));
    await Wait.until(() => expect(element().querySelectorAll("a.nol-markdown-link")).toHaveLength(2), MarkdownWait.coldImport);
    await Wait.until(() => expect(element().querySelector("a.nol-markdown-link .nol-file-badge-glyph")?.textContent).toBe("folder"));
    const askedOnShow = context.requests.filter(t => t.method === "teamrun.linkedFolderList").map(t => LinkedPaths.fromJson(t.parameters).paths);

    await click(Required.of([...element().querySelectorAll<HTMLAnchorElement>("a.nol-markdown-link")].find(t => ShownText.of(t) === "the report")));

    await Wait.until(() => expect(context.shownInFolder).toEqual([outside]));
    expect(askedOnShow).toEqual([[inside]]);
    expect(context.requests.filter(t => t.method === "teamrun.linkedFolderList").map(t => LinkedFolderListParams.fromJson(t.parameters).toJson()))
      .toEqual([{ chatId: "c1", paths: [inside], clicked: false }, { chatId: "c1", paths: [outside], clicked: true }]);
    expect(context.openedFiles).toEqual([]);
  });

  it("opens a folder link as a file, as before, when it can't be told a folder, and asks again at the next click", async () => {
    const folder = "D:\\repo\\icon-preview";
    let asked = 0;
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    context.answer(MethodName.LinkedFolderList, t => {
      asked++;
      if (asked < 3)
        throw new RuntimeRequestException(FailureCode.Unavailable, "The runtime is restarting.");
      return LinkedPaths.fromJson(t).toJson();
    });
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "See [the previews](icon-preview).")]));
    await Wait.until(() => expect(element().querySelector("a.nol-markdown-link")).not.toBeNull(), MarkdownWait.coldImport);
    await Wait.until(() => expect(asked).toBe(1));

    await click(element().querySelector<HTMLElement>("a.nol-markdown-link"));
    await Wait.until(() => expect([context.openedFiles, context.shownInFolder]).toEqual([[folder], []]));
    await click(element().querySelector<HTMLElement>("a.nol-markdown-link"));

    await Wait.until(() => expect([context.openedFiles, context.shownInFolder, asked]).toEqual([[folder], [folder], 3]));
    expect(context.noticeText()).toBeNull();
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("draws a linked folder's mark in %s in the place and size of a file's badge", async mode => {
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    const folder = "D:\\repo\\icon-preview";
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    context.answer(MethodName.LinkedFolderList, t => new LinkedPaths(LinkedPaths.fromJson(t).paths.filter(u => u === folder)).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "[the previews](icon-preview)\n\n[the notes](docs/notes.md)")]));
    await Wait.until(() => expect(element().querySelectorAll("a.nol-markdown-link nol-file-badge")).toHaveLength(2), MarkdownWait.coldImport);
    await Wait.until(() => expect(element().querySelector("a.nol-markdown-link .nol-file-badge-glyph")?.textContent).toBe("folder"));

    const measure = (index: number): BadgeBox => {
      const link = Required.of(element().querySelectorAll<HTMLElement>("a.nol-markdown-link")[index]);
      const badge = one("nol-file-badge", link).getBoundingClientRect();
      return new BadgeBox(badge.left - link.getBoundingClientRect().left, badge.width, badge.height);
    };
    const marked = measure(0);
    const plain = measure(1);

    expect(marked.width).toBeGreaterThan(0);
    expect([marked.width, marked.height]).toEqual([plain.width, plain.height]);
    expect(marked.inset).toBeCloseTo(plain.inset, 1);
  });

  it("marks the folders of a reply's latest paths, never those of an answer that came after the paths changed", async () => {
    const early = "D:\\repo\\early";
    const late = "D:\\repo\\late";
    let release: () => void = () => undefined;
    let asked = 0;
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    context.answer(MethodName.LinkedFolderList, t => ++asked === 1
      ? new Promise<JsonValue>(resolve => release = () => resolve(new LinkedPaths([early]).toJson())) : LinkedPaths.fromJson(t).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "See [early](early).")]));
    await Wait.until(() => expect(asked).toBe(1), MarkdownWait.coldImport);
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "See [late](late).")]));
    await Wait.until(() => expect(asked).toBe(2));
    await Wait.until(() => expect(element().querySelectorAll(".nol-file-badge-glyph")).toHaveLength(1));
    const marked = (): string[] => [...element().querySelectorAll<HTMLAnchorElement>("a.nol-markdown-link")]
      .filter(t => t.querySelector(".nol-file-badge-glyph")?.textContent === "folder").map(t => ShownText.of(t));

    await Wait.until(() => expect(marked()).toEqual(["late"]));

    release();
    await store().linkedFoldersAsync(SampleData.reply.chatId, [early]);
    await fixture.whenStable();

    expect(marked()).toEqual(["late"]);
    expect(context.requests.filter(t => t.method === "teamrun.linkedFolderList").map(t => LinkedPaths.fromJson(t.parameters).paths)).toEqual([[early], [late]]);
  });

  it("opens a file a reply of a chat without a project links to from that chat's own folder", async () => {
    const scratch = new Chat("c5", null, "Scratch", SampleData.timestamp, SampleData.timestamp, false, null, null, false, "/data/chats/c5");
    context.answer(MethodName.ProjectList, () => [])
      .answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? [scratch.toJson()] : [])
      .answer(MethodName.MessagePage, () => new MessagePage([], false, false, 0).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c5");

    const reply = new Message("m6", "c5", 1, MessageAuthor.Provider, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "See [the notes](out/notes.txt).")],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    render(reply);
    await Wait.until(() => expect(element().querySelector("a.nol-markdown-link")).not.toBeNull(), MarkdownWait.coldImport);
    await click(element().querySelector<HTMLElement>("a.nol-markdown-link"));

    await Wait.until(() => expect([store().selectedProject(), context.openedFiles, context.shownInFolder]).toEqual([null, ["/data/chats/c5/out/notes.txt"], []]));
    expect(context.noticeText()).toBeNull();
  });

  it("opens a reply's linked image in a tab when the setting says so, and shows a person's paths as text", async () => {
    context.changeSetting(Resources.otherChatMessagesSetting, "Open");
    context.changeSetting(Resources.imageOpenModeSetting, ImageOpenMode.Tab);
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    const linked = [detail(0, DetailKind.Text, "See [the chart](out/chart.png) and [the code](src/a.ts).")];
    const links = (): HTMLAnchorElement[] => [...element().querySelectorAll<HTMLAnchorElement>("a.nol-markdown-link")];
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, linked));
    await Wait.until(() => expect(links()).toHaveLength(2), MarkdownWait.coldImport);
    await click(Required.of(links()[0]));
    expect(context.openedDocuments.map(t => [t.name, t.title])).toEqual([[Resources.imageDocumentName, "chart.png"]]);
    expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull();

    render(sentFrom("c1", linked));
    await Wait.until(() => expect(element().textContent).toContain("See the chart and the code."), MarkdownWait.coldImport);
    expect(links()).toHaveLength(0);
  });

  it("shows inline no image a finished reply changed only through a command, such as a checkout, or only named, and keeps them in its files card", async () => {
    context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage], false, false).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const changes = [{ path: "D:\\repo\\clone\\icon.png", kind: "update", diff: "" }, { path: "D:\\repo\\clone\\logo.svg", kind: "add", diff: "" }];
    const checkout = [
      detail(0, DetailKind.Command, "$ git -C clone checkout main", { tool: "Bash", toolUseId: "t1" }),
      detail(1, DetailKind.Note, "Copied D:\\repo\\out\\third.png.", { toolUseId: "t1", isError: false }),
      detail(2, DetailKind.FileChange, "Changed files", { files: changes.map(t => t.path), status: "completed", source: "workingTree", changes }),
      detail(3, DetailKind.Note, "The checkpoint wasn't taken.", { source: "workingTree", changesNote: true, partialEvidence: true }),
      detail(4, DetailKind.Text, "Switched the clone to main.")
    ];

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, checkout));
    await Wait.until(() => expect(element().querySelector(".nol-markdown-view")?.textContent?.trim()).toBe("Switched the clone to main."), MarkdownWait.coldImport);
    fixture.detectChanges();

    expect([element().querySelector("nol-teamrun-edited-files") !== null, element().querySelectorAll("nol-teamrun-image-preview, .written-images").length,
      context.count(MethodName.WrittenImageRead)]).toEqual([true, 0, 0]);
  });

  it("shows inline at most a few of the images a finished reply wrote with its own tools", async () => {
    const loads = ImageLoads.of(ImageViewerService.of(context, TestBed.inject(ImageViewerService.clipboard)));
    const canvas = document.createElement("canvas");
    canvas.width = 30;
    canvas.height = 20;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("chart.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage], false, false).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const names = ["a", "b", "c", "d", "e", "f"].map(t => `${t}.svg`);
    const wrote = names.map((t, i) => detail(i, DetailKind.FileChange, `Wrote ${t}`, { tool: "Write", input: { file_path: `D:\\repo\\out\\${t}`, content: "<svg/>" } }));

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, wrote));
    await loads.settledAsync(Resources.maximumShownImages, "The shown images' loads");
    fixture.detectChanges();

    expect([...element().querySelectorAll(".written-images .nol-teamrun-image-frame")].map(t => t.getAttribute("aria-label")))
      .toEqual(names.slice(0, Resources.maximumShownImages));
    expect(context.count(MethodName.WrittenImageRead)).toBe(Resources.maximumShownImages);
  });

  it("shows a cut reply's answer, which it copies, under a line that reads its earlier steps until whole, and a working one as it streams", async () => {
    const answer = new MessageDetail(0, DetailKind.Text, "The first part", null, SampleData.timestamp, null);
    const finished = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [answer]);

    render(finished.withDetails([answer], true));
    const writer = clipboard();
    await frames(() => !Object.isNull(element().querySelector(".reading-rest-note")));
    const cut = [textOf(".reading-rest-note"), String(element().textContent).includes("The first part")];
    await click(one(".nol-message-copy"));
    await show(finished);
    await frames(() => Object.isNull(element().querySelector(".reading-rest-note")));
    const whole = String(element().textContent).includes("The first part");
    await show(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [answer]).withDetails([answer], true));
    await frames(() => String(element().textContent).includes("The first part"));

    expect([...cut, writer.texts.some(t => t.includes("The first part")), whole, textOf(".reading-rest-note")])
      .toEqual([Resources.readingRestNote, true, true, true, null]);
  });

  it("shows a cut reply whose earlier steps failed to read as a line that says so, with a Retry that asks the store to read them again", async () => {
    const clip = new ContentClip(ContentClip.pathOf(["text"]), 30);
    const answer = new MessageDetail(0, DetailKind.Text, "The first part", null, SampleData.timestamp, null, [clip]);
    const cut = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [answer]).withDetails([answer], true);
    vi.spyOn(store(), "hasUnreadRest").mockReturnValue(true);
    const retried = vi.spyOn(store(), "retryRest").mockReturnValue();

    render(cut);
    await frames(() => !Object.isNull(element().querySelector(".reading-rest-retry")));
    const shown = [textOf(".reading-rest-note .nol-teamrun-note-line-text"), textOf(".reading-rest-retry")];
    await click(one(".reading-rest-retry"));

    expect([...shown, retried.mock.calls.map(t => t[0].id)]).toEqual([Resources.unreadRestNote, Resources.retryLabel, [cut.id]]);
  });

  it("keeps out a reply's written images when no project is open", async () => {
    const wrote = [detail(0, DetailKind.FileChange, "Wrote", { changes: [{ path: "D:\\repo\\chart.png", kind: "add" }] })];

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, wrote));
    expect(element().querySelector("nol-teamrun-edited-files")).not.toBeNull();
    expect(element().querySelector("nol-teamrun-image-preview")).toBeNull();
    expect(context.count(MethodName.WrittenImageRead)).toBe(0);
  });

  it("keeps the reader's choices in the store's message index, so a row made again shows them, with paths relative to the project", async () => {
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Note, "Read: D:\\repo\\a.ts", { tool: "Read", title: "Read D:\\repo\\a.ts", toolUseId: "r1" }),
      detail(1, DetailKind.Note, "const a = 1;", { toolUseId: "r1" })]);
    context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, reply], false, false).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    await Wait.until(() => expect(store().history()?.held).toHaveLength(2));

    render(reply);
    await click(element().querySelector(".run-toggle"));
    expect([...store().messageIndex().find(t => t.id === reply.id)?.controls?.runs() ?? []]).toEqual([[0, RunChoice.Opened]]);
    expect(textOf(".run-toggle .run-text")).toBe("Read .\\a.ts");

    fixture.destroy();
    render(reply);
    expect(element().querySelector(".run-toggle")?.getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps a question card's picks and typed text in the store's message index, so a row made again shows them", async () => {
    const reply = awaiting();
    const asking = new Approval("q1", "m2", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null, [new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false),
        new ApprovalQuestion("name", "Name", "Which name?", [], false, true, false)]);
    context.answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, reply], false, false).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    await Wait.until(() => expect(store().history()?.held).toHaveLength(2));
    render(reply);
    context.emit(EventName.ApprovalCreated, asking.toJson());
    await Wait.until(() => expect(element().querySelector("nol-teamrun-question-card")).not.toBeNull());
    const choice = (): HTMLInputElement | null => element().querySelector<HTMLInputElement>("nol-teamrun-question-card .nol-choice-row input");
    const typed = (): HTMLInputElement | null => element().querySelector<HTMLInputElement>(".nol-teamrun-question-other");

    await click(choice());
    Object.assign(one(".nol-teamrun-question-other"), { value: "Atlas" }).dispatchEvent(new Event("input"));
    await fixture.whenStable();
    fixture.destroy();
    render(reply);
    await Wait.until(() => expect(element().querySelector("nol-teamrun-question-card")).not.toBeNull());

    expect([choice()?.checked, typed()?.value]).toEqual([true, "Atlas"]);
    expect(store().messageIndex().find(t => t.id === reply.id)?.controls?.draftOf("q1")?.texts().get("name")).toBe("Atlas");
  });

  it("offers no Run on a reply's shell code block in a window without chat terminals, and ignores a Run that comes anyway", async () => {
    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "```bash\nls\n```")]));
    await Wait.until(() => expect(element().querySelector(".nol-code-block-copy")).not.toBeNull(), MarkdownWait.coldImport);

    expect(element().querySelector(".nol-code-block-run")).toBeNull();
    messageView().shellRun.emit(new ShellRun("ls", "bash"));
    await fixture.whenStable();
    expect(context.shownNotices(Resources.chatActionFailedNotice)).toEqual([]);
  });

  it("offers no Run on a shell code block of a reply still being written, and offers it once the reply is complete", async () => {
    const terminals = ChatTerminals.provide(context, store(), { runAsync: () => Promise.resolve("session-1") });
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      const blocks = [detail(0, DetailKind.Text, "Run this:\n\n```bash\nnpm test\n```\n\nAnd then")];
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, blocks));
      await Wait.until(() => expect(element().querySelector(".nol-code-block-copy")).not.toBeNull(), MarkdownWait.coldImport);

      expect(element().querySelector(".nol-code-block-run")).toBeNull();
      fixture.destroy();
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, blocks));
      await Wait.until(() => expect(element().querySelector(".nol-code-block-run")).not.toBeNull(), MarkdownWait.coldImport);
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("hands Run and Copy exactly the code a block shows, with no line break or indentation, for a block at the reply's start and one after text", async () => {
    const runs: unknown[][] = [];
    const terminals = ChatTerminals.provide(context, store(), { runAsync: (...parts) => {
      runs.push(parts);
      return Promise.resolve("session-1");
    } });
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      const writer = clipboard();
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "```bash\nls\n```\n\nThen:\n\n```powershell\nGet-ChildItem\n```")]));
      await Wait.until(() => expect(element().querySelectorAll(".nol-code-block-run")).toHaveLength(2), MarkdownWait.coldImport);
      const shown = [...element().querySelectorAll(".nol-code-block-body code")].map(t => t.textContent);
      const runButtons = [...element().querySelectorAll<HTMLElement>(".nol-code-block-run")];
      const copyButtons = [...element().querySelectorAll<HTMLElement>(".nol-code-block-copy")];
      const firstRun = runButtons[0];
      const secondRun = runButtons[1];
      const firstCopy = copyButtons[0];
      const secondCopy = copyButtons[1];

      await click(Required.of(firstRun));
      await click(Required.of(secondRun));
      await click(Required.of(firstCopy));
      await click(Required.of(secondCopy));

      expect(shown).toEqual(["ls", "Get-ChildItem"]);
      await Wait.until(() => expect(runs.map(t => t[1])).toEqual(shown));
      await Wait.until(() => expect(writer.texts).toEqual(shown));
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("offers Run on a shell code block in text folded under Worked for only where the reply's own text offers it, runs it in the chat's terminal, and marks a teammate it names, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    new TeammateFixture(context);
    await Wait.until(() => expect(store().teammates()).toHaveLength(3));
    const reply = (id: string): Message => SampleData.withStatus(new Message(id, "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Running, [
      detail(0, DetailKind.Text, "Over to @Bob.\n\n```bash\nnpm test\n```"), detail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "t1" }), detail(2, DetailKind.Text, "Done.")
    ], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed);
    const open = async (): Promise<void> => {
      await click(element().querySelector(".activity-toggle"));
      await Wait.until(() => expect(element().querySelector(".nol-markdown-view .nol-code-block-copy")).not.toBeNull(), MarkdownWait.coldImport);
    };
    render(reply("m6"));
    await open();

    expect([...element().querySelectorAll(".nol-markdown-view .nol-markdown-mention")].map(t => t.textContent?.trim())).toEqual(["@Bob"]);
    expect(element().querySelector(".nol-code-block-run")).toBeNull();
    fixture.destroy();

    const runs: unknown[][] = [];
    const terminals = ChatTerminals.provide(context, store(), { runAsync: (...parts) => {
      runs.push(parts);
      return Promise.resolve("session-1");
    } });
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(reply("m7"));
      await open();
      await Wait.until(() => expect(element().querySelector(".nol-markdown-view .nol-code-block-run")).not.toBeNull());

      expect(element().querySelectorAll(".nol-code-block-run")).toHaveLength(1);
      await click(element().querySelector(".nol-markdown-view .nol-code-block-run"));
      await Wait.until(() => expect(runs).toEqual([["teamrun.chat/c1", "npm test", "D:\\repo", [TerminalShellKind.Bash]]]));
      expect(context.shownNotices(Resources.chatActionFailedNotice)).toEqual([]);
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("offers Run on a shell code block in the text a reply wrote before a step only where the reply's own text offers it, runs it in the chat's terminal, and marks a teammate it names", async () => {
    new TeammateFixture(context);
    await Wait.until(() => expect(store().teammates()).toHaveLength(3));
    const replies = ["m6", "m7"].map(t => SampleData.withStatus(new Message(t, "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Running, [
      detail(0, DetailKind.Text, "Over to @Bob.\n\n```bash\nnpm test\n```"), detail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "t1" }), detail(2, DetailKind.Text, "Done.")
    ], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed));
    render(Required.of(replies[0]));
    await Wait.until(() => expect(element().querySelector(".nol-markdown-view .nol-code-block-copy")).not.toBeNull(), MarkdownWait.coldImport);

    expect([...element().querySelectorAll(".nol-markdown-view .nol-markdown-mention")].map(t => t.textContent?.trim())).toEqual(["@Bob"]);
    expect(element().querySelector(".nol-code-block-run")).toBeNull();
    fixture.destroy();

    const runs: unknown[][] = [];
    const terminals = ChatTerminals.provide(context, store(), { runAsync: (...parts) => {
      runs.push(parts);
      return Promise.resolve("session-1");
    } });
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(Required.of(replies[1]));
      await Wait.until(() => expect(element().querySelector(".nol-markdown-view .nol-code-block-copy")).not.toBeNull(), MarkdownWait.coldImport);
      await Wait.until(() => expect(element().querySelector(".nol-markdown-view .nol-code-block-run")).not.toBeNull());

      expect(element().querySelectorAll(".nol-code-block-run")).toHaveLength(1);
      await click(element().querySelector(".nol-markdown-view .nol-code-block-run"));
      await Wait.until(() => expect(runs).toEqual([["teamrun.chat/c1", "npm test", "D:\\repo", [TerminalShellKind.Bash]]]));
      expect(context.shownNotices(Resources.chatActionFailedNotice)).toEqual([]);
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("draws the chat's inline terminal under the block of its latest Run in a reply's text, across the block's width, and moves it under the next Run's block", async () => {
    const fakes = new FakeInlineTerminals();
    const starter = new FakeRunStarter();
    starter.sessions = ["session-1", "session-1"];
    const runs = starter.runs;
    const terminals = ChatTerminals.provide(context, store(), null, () => new InlineTerminals(starter, (sessionId, _injector, rows) => fakes.open(sessionId, rows)));
    const rect = (target: Element | null | undefined): DOMRect => Required.of(target).getBoundingClientRect();
    const blocks = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>("nol-code-block")];
    const hosts = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>("nol-teamrun-inline-terminal")];
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      const text = "First:\n\n```bash\nls\n```\n\nThen:\n\n```bash\npwd\n```\n\nDone.";
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, text)]));
      await Wait.until(() => expect(element().querySelectorAll(".nol-code-block-run")).toHaveLength(2), MarkdownWait.coldImport);

      await click(Required.of(element().querySelectorAll<HTMLElement>(".nol-code-block-run")[1]));
      await Wait.until(() => expect(hosts()).toHaveLength(1));
      await Wait.until(() => expect(fakes.opened).toHaveLength(1));
      fakes.opened[0]?.element.style.setProperty("height", "48px");
      fixture.detectChanges();
      const underSecond = hosts()[0];

      expect([runs, fakes.opened.map(t => [t.sessionId, t.maximumRows]), underSecond?.querySelector(".live")?.firstElementChild === fakes.opened[0]?.element])
        .toEqual([[["teamrun.chat/c1", "pwd", "D:\\repo", [TerminalShellKind.Bash], null, null]], [["session-1", 15]], true]);
      expect(rect(underSecond).top).toBeGreaterThanOrEqual(rect(blocks()[1]).bottom);
      AppearanceFixture.expectPixels(rect(underSecond).left, rect(blocks()[1]).left);
      AppearanceFixture.expectPixels(rect(underSecond).right, rect(blocks()[1]).right);
      const edge = getComputedStyle(Required.of(underSecond?.querySelector(".live")));
      AppearanceFixture.expectPixels(rect(underSecond).height, 48 + Number.parseFloat(edge.borderTopWidth) + Number.parseFloat(edge.borderBottomWidth));

      await click(Required.of(element().querySelectorAll<HTMLElement>(".nol-code-block-run")[0]));
      await Wait.until(() => expect(rect(hosts()[0]).bottom).toBeLessThanOrEqual(rect(blocks()[1]).top));

      expect([hosts().length, hosts()[0]?.querySelector(".live")?.firstElementChild === fakes.opened[0]?.element, fakes.opened.length, runs.length])
        .toEqual([1, true, 1, 2]);
      expect(rect(hosts()[0]).top).toBeGreaterThanOrEqual(rect(blocks()[0]).bottom);
      fixture.destroy();
      render(SampleData.withStatus(new Message("m9", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Running, [detail(0, DetailKind.Text, text)],
        SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed));
      await Wait.until(() => expect(element().querySelectorAll(".nol-code-block-run")).toHaveLength(2), MarkdownWait.coldImport);
      expect(hosts()).toEqual([]);
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("takes Ctrl+` inside the chat's inline terminal to the chat's message box, and leaves it, and every other key there, to the window elsewhere", async () => {
    const fakes = new FakeInlineTerminals();
    const starter = new FakeRunStarter();
    starter.sessions = ["session-1"];
    const terminals = ChatTerminals.provide(context, store(), null, () => new InlineTerminals(starter, (sessionId, _injector, rows) => fakes.open(sessionId, rows)));
    const focused: string[] = [];
    const removeComposer = CommandTargetsService.of(context).provideComposer("c1", () => focused.push("c1"));
    const reached: string[] = [];
    const windowKey = (event: KeyboardEvent): void => {
      if (!event.defaultPrevented)
        reached.push(`${event.shiftKey ? "Ctrl+Shift+" : event.ctrlKey ? "Ctrl+" : ""}${event.code}`);
    };
    const press = (target: Element | null | undefined, init: KeyboardEventInit): boolean =>
      Required.of(target).dispatchEvent(new KeyboardEvent("keydown", { key: "`", code: "Backquote", bubbles: true, cancelable: true, ...init }));
    document.addEventListener("keydown", windowKey);
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Run:\n\n```bash\nls\n```")]));
      await Wait.until(() => expect(element().querySelectorAll(".nol-code-block-run")).toHaveLength(1), MarkdownWait.coldImport);
      await click(element().querySelector(".nol-code-block-run"));
      await Wait.until(() => expect(fakes.opened).toHaveLength(1));
      const screen = fakes.opened[0]?.element;

      const taken = press(screen, { ctrlKey: true });
      const others = [press(screen, { ctrlKey: true, shiftKey: true }), press(screen, {}), press(screen, { ctrlKey: true, code: "KeyC", key: "c" })];
      const elsewhere = press(element().querySelector("nol-code-block"), { ctrlKey: true });

      expect([taken, others, elsewhere, focused, reached]).toEqual([false, [true, true, true], true, ["c1"],
        ["Ctrl+Shift+Backquote", "Backquote", "Ctrl+KeyC", "Ctrl+Backquote"]]);
    }
    finally {
      document.removeEventListener("keydown", windowKey);
      removeComposer();
      await terminals.removeAsync();
    }
  });

  it("names a Run in a reply's text running while its commands run, Run again once they end, and the block of an earlier Run Run again", async () => {
    const fakes = new FakeInlineTerminals();
    const starter = new FakeRunStarter();
    let end: (value: TerminalRunEnd) => void = () => undefined;
    starter.ends.set("run-1", new Promise<TerminalRunEnd>(resolve => {
      end = resolve;
    }));
    starter.sessions = ["session-1", "session-1"];
    const terminals = ChatTerminals.provide(context, store(), null, () => new InlineTerminals(starter, (sessionId, _injector, rows) => fakes.open(sessionId, rows)));
    const labels = (): (string | null)[] => [...element().querySelectorAll<HTMLElement>(".nol-code-block-run")].filter(t => Object.isNull(t.closest("nol-teamrun-inline-terminal")))
      .map(t => t.getAttribute("aria-label"));
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "First:\n\n```bash\nnpm test\n```\n\nThen:\n\n```bash\nls\n```")]));
      await Wait.until(() => expect(labels()).toHaveLength(2), MarkdownWait.coldImport);

      await click(Required.of(element().querySelectorAll<HTMLElement>(".nol-code-block-run")[0]));
      await Wait.until(() => expect(labels()).toEqual(["Run bash command (running)", "Run bash command"]));
      end(new TerminalRunEnd("Command", 0));
      await Wait.until(() => expect(labels()).toEqual(["Run bash command again", "Run bash command"]));
      await click(Required.of(element().querySelectorAll<HTMLElement>(".nol-code-block-run")[1]));
      await Wait.until(() => expect(labels()).toEqual(["Run bash command again", "Run bash command again"]));
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("keeps an earlier Run's output under its block, in a code block across the block's width, once the next Run moves the terminal under another block", async () => {
    const fakes = new FakeInlineTerminals();
    const starter = new FakeRunStarter();
    starter.sessions = ["session-1", "session-1"];
    starter.outputs.set("run-1", FakeRunStarter.outputOf("$ pwd", "/repo"));
    const terminals = ChatTerminals.provide(context, store(), null, () => new InlineTerminals(starter, (sessionId, _injector, rows) => fakes.open(sessionId, rows)));
    const rect = (target: Element | null | undefined): DOMRect => Required.of(target).getBoundingClientRect();
    const blocks = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>("nol-code-block")].filter(t => Object.isNull(t.closest("nol-teamrun-inline-terminal")));
    const hosts = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>("nol-teamrun-inline-terminal")];
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "First:\n\n```bash\nls\n```\n\nThen:\n\n```bash\npwd\n```")]));
      await Wait.until(() => expect(element().querySelectorAll(".nol-code-block-run")).toHaveLength(2), MarkdownWait.coldImport);

      await click(Required.of(element().querySelectorAll<HTMLElement>(".nol-code-block-run")[1]));
      await Wait.until(() => expect(fakes.opened).toHaveLength(1));
      await click(Required.of(element().querySelectorAll<HTMLElement>(".nol-code-block-run")[0]));
      await Wait.until(() => expect(hosts()).toHaveLength(2));
      const shownHosts = hosts();
      const live = shownHosts[0];
      const kept = shownHosts[1];
      const output = kept?.querySelector<HTMLElement>("nol-code-block.output");

      expect([live?.querySelector(".live")?.firstElementChild === fakes.opened[0]?.element, kept?.querySelector(".live")?.childElementCount,
        output?.querySelector(".nol-code-block-body code")?.textContent, output?.querySelector(".nol-code-block-run"), starter.reads]).toEqual([true, 0, "$ pwd\n/repo", null, ["run-1"]]);
      expect(rect(live).top).toBeGreaterThanOrEqual(rect(blocks()[0]).bottom);
      expect(rect(output).top).toBeGreaterThanOrEqual(rect(blocks()[1]).bottom);
      AppearanceFixture.expectPixels(rect(output).left, rect(blocks()[1]).left);
      AppearanceFixture.expectPixels(rect(output).right, rect(blocks()[1]).right);
      AppearanceFixture.expectPixels(rect(kept).height, rect(output).height);
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("asks under a Run's block while the chat's terminal is busy, its two choices on one line under the question across the block's width, and Stop it and run interrupts and runs there", async () => {
    const fakes = new FakeInlineTerminals();
    const starter = new FakeRunStarter();
    starter.sessions = ["session-1", new TerminalRunNotTypedException("session-1", TerminalRunOutcome.Busy), "session-1"];
    const terminals = ChatTerminals.provide(context, store(), null, () => new InlineTerminals(starter, (sessionId, _injector, rows) => fakes.open(sessionId, rows)));
    const rect = (target: Element | null | undefined): DOMRect => Required.of(target).getBoundingClientRect();
    const runButtons = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".nol-code-block-run")];
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "First:\n\n```bash\nnpm start\n```\n\nThen:\n\n```bash\nls\n```")]));
      await Wait.until(() => expect(runButtons()).toHaveLength(2), MarkdownWait.coldImport);
      const second = runButtons()[1]?.closest("nol-code-block");

      await click(Required.of(runButtons()[0]));
      await Wait.until(() => expect(fakes.opened).toHaveLength(1));
      await click(Required.of(runButtons()[1]));
      await Wait.until(() => expect(element().querySelector(".busy")).not.toBeNull());
      const busy = element().querySelector<HTMLElement>(".busy");
      const busyParts = [".busy-text", ".busy-stop", ".busy-new"].map(t => busy?.querySelector<HTMLElement>(t));
      const question = busyParts[0];
      const stop = busyParts[1];
      const inNew = busyParts[2];

      expect([busy?.getAttribute("role"), busy?.getAttribute("aria-label"), question?.textContent?.trim(), stop?.textContent?.trim(), inNew?.textContent?.trim()])
        .toEqual(["group", Resources.shellRunBusy, Resources.shellRunBusy, Resources.shellRunStop, Resources.shellRunNewTerminal]);
      expect(rect(busy).top).toBeGreaterThanOrEqual(rect(second).bottom);
      AppearanceFixture.expectPixels(rect(question).left, rect(second).left);
      AppearanceFixture.expectPixels(rect(stop).left, rect(second).left);
      AppearanceFixture.expectPixels(rect(stop).top, rect(inNew).top);
      expect(rect(stop).top).toBeGreaterThanOrEqual(rect(question).bottom);
      expect(rect(inNew).left).toBeGreaterThan(rect(stop).right);
      expect(rect(inNew).right).toBeLessThanOrEqual(rect(second).right);
      expect(rect(fakes.opened[0]?.element).bottom).toBeLessThanOrEqual(rect(second).top);

      await click(Required.of(stop));
      await Wait.until(() => expect(element().querySelector(".busy")).toBeNull());

      expect(starter.runs.map(t => [t[1], t[4], t[5]])).toEqual([["npm start", null, null], ["ls", "session-1", TerminalRunBusy.Refuse],
        ["ls", "session-1", TerminalRunBusy.Interrupt]]);
      expect(rect(fakes.opened[0]?.element).top).toBeGreaterThanOrEqual(rect(second).bottom);
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("gives the chat's inline terminal under a Run's block the rows that fill half the history's height, as the history or the terminal resizes", async () => {
    const fakes = new FakeInlineTerminals();
    const starter = new FakeRunStarter();
    starter.sessions = ["session-1"];
    const terminals = ChatTerminals.provide(context, store(), null, () => new InlineTerminals(starter, (sessionId, _injector, rows) => fakes.open(sessionId, rows)));
    const view = document.body.appendChild(document.createElement("div"));
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "```bash\nls\n```")]));
      view.classList.add("nol-virtual-list-viewport");
      view.style.cssText = "height: 200px; overflow: auto";
      view.append(element());
      await Wait.until(() => expect(element().querySelector(".nol-code-block-run")).not.toBeNull(), MarkdownWait.coldImport);

      await click(element().querySelector<HTMLElement>(".nol-code-block-run"));
      await Wait.until(() => expect(fakes.opened).toHaveLength(1));
      fakes.opened[0]?.rowHeight.set(20);
      fakes.opened[0]?.element.style.setProperty("height", "20px");
      await Wait.until(() => expect(fakes.opened[0]?.events.at(-1)).toBe("rows 8"));
      view.style.height = "400px";

      await Wait.until(() => expect(fakes.opened[0]?.events.at(-1)).toBe("rows 10"));
    }
    finally {
      view.remove();
      await terminals.removeAsync();
    }
  });

  it("draws the chat's inline terminal under the block of its latest Run in a text folded under Worked for, and under no other text's, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    const fakes = new FakeInlineTerminals();
    const starter = new FakeRunStarter();
    starter.sessions = ["session-1"];
    const terminals = ChatTerminals.provide(context, store(), null, () => new InlineTerminals(starter, (sessionId, _injector, rows) => fakes.open(sessionId, rows)));
    const steps = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".nol-markdown-view")];
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(new Message("m8", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Running, [
        detail(0, DetailKind.Text, "```bash\nnpm test\n```"), detail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "t1" }),
        detail(2, DetailKind.Text, "```bash\nnpm run lint\n```"), detail(3, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "t2" }), detail(4, DetailKind.Text, "Done.")
      ], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed));
      await click(element().querySelector(".activity-toggle"));
      await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view .nol-code-block-run")).toHaveLength(2), MarkdownWait.coldImport);

      const lint = (): HTMLElement | undefined => steps().find(t => t.textContent?.includes("npm run lint") === true);
      await click(one(".nol-code-block-run", Required.of(lint())));
      await Wait.until(() => expect(fakes.opened).toHaveLength(1));

      expect(element().querySelectorAll("nol-teamrun-inline-terminal")).toHaveLength(1);
      expect(lint()?.querySelector("nol-teamrun-inline-terminal .live")?.firstElementChild).toBe(fakes.opened[0]?.element);
      await Wait.until(() => expect(lint()?.querySelector(".nol-code-block-run")?.getAttribute("aria-label")).toBe("Run bash command again"));
      expect(steps().find(t => t.textContent?.includes("npm test") === true)?.querySelector(".nol-code-block-run")?.getAttribute("aria-label"))
        .toBe("Run bash command");
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("starts one run in the chat's terminal from a Run in a running reply's text opened from its live line, and draws the terminal under that block, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    const fakes = new FakeInlineTerminals();
    const starter = new FakeRunStarter();
    starter.sessions = ["session-1"];
    const terminals = ChatTerminals.provide(context, store(), null, () => new InlineTerminals(starter, (sessionId, _injector, rows) => fakes.open(sessionId, rows)));
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "Run it:\n\n```bash\nnpm test\n```\n\nThen wait.")]));
      await click(element().querySelector(".activity-step .step-live-toggle"));
      await Wait.until(() => expect(element().querySelectorAll(".live-step-card .nol-code-block-run")).toHaveLength(1), MarkdownWait.coldImport);

      await click(element().querySelector(".live-step-card .nol-code-block-run"));
      await Wait.until(() => expect(fakes.opened).toHaveLength(1));

      expect(starter.runs).toEqual([["teamrun.chat/c1", "npm test", "D:\\repo", [TerminalShellKind.Bash], null, null]]);
      expect(element().querySelector(".live-step-card nol-teamrun-inline-terminal .live")?.firstElementChild).toBe(fakes.opened[0]?.element);
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("shows a project image in text folded under Worked for as the reply's image preview, framed at its size inside the text, with the images' spacing, with only a reply's last text shown", async () => {
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 32;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("chart.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");
    const space = (step: number): number => AppearanceFixture.measureLook(`space-${step}`);
    const rect = (target: Element | null): DOMRect => Required.of(target).getBoundingClientRect();
    const part = (selector: string): HTMLElement | null => element().querySelector<HTMLElement>(selector);

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Text, "Here is ![the chart](out/chart.png) inline."), detail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "t1" }), detail(2, DetailKind.Text, "Done.")
    ]));
    await click(part(".activity-toggle"));
    await Wait.until(() => expect(part(".nol-markdown-view .nol-teamrun-image-frame img")).not.toBeNull(), MarkdownWait.coldImport);
    fixture.detectChanges();
    const text = Required.of(part(".nol-markdown-view"));
    const style = getComputedStyle(text);
    const paragraph = Required.of(text.querySelector("p"));
    const holder = Required.of(text.querySelector(".nol-markdown-image"));
    const preview = Required.of(holder.querySelector("nol-teamrun-image-preview"));
    const frame = Required.of(holder.querySelector(".nol-teamrun-image-frame"));

    expect(element().querySelectorAll(".nol-markdown-image")).toHaveLength(1);
    expect(paragraph.textContent).toContain("Here is");
    expect(getComputedStyle(holder).display).toBe("inline-block");
    AppearanceFixture.expectPixels(rect(preview).top - rect(holder).top, space(3));
    AppearanceFixture.expectPixels(rect(holder).bottom - rect(preview).bottom, space(3));
    AppearanceFixture.expectPixels(rect(frame).width, 48);
    AppearanceFixture.expectPixels(rect(frame).height, 32);
    AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(frame).borderTopWidth), AppearanceFixture.measureLook("border-width"));
    expect(rect(frame).left).toBeGreaterThan(rect(paragraph).left);
    expect(rect(paragraph).left)
      .toBeGreaterThanOrEqual(rect(text).left + Number.parseFloat(style.borderInlineStartWidth) + Number.parseFloat(style.paddingInlineStart) - 0.5);
    expect(rect(frame).right).toBeLessThanOrEqual(rect(text).right + 0.5);
    expect(rect(holder).top).toBeGreaterThanOrEqual(rect(text).top - 0.5);
    expect(rect(holder).bottom).toBeLessThanOrEqual(rect(text).bottom + 0.5);
  });

  it("draws the chat's inline terminal under the block of its latest Run in the texts a reply wrote between its steps, and under no other text's", async () => {
    const fakes = new FakeInlineTerminals();
    const starter = new FakeRunStarter();
    starter.sessions = ["session-1"];
    const terminals = ChatTerminals.provide(context, store(), null, () => new InlineTerminals(starter, (sessionId, _injector, rows) => fakes.open(sessionId, rows)));
    try {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(new Message("m8", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Running, [
        detail(0, DetailKind.Text, "```bash\nnpm test\n```"), detail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "t1" }),
        detail(2, DetailKind.Text, "```bash\nnpm run lint\n```"), detail(3, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "t2" }), detail(4, DetailKind.Text, "Done.")
      ], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed));
      await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view .nol-code-block-run")).toHaveLength(2), MarkdownWait.coldImport);

      await click(one(".nol-code-block-run", Required.of(ReplyTexts.holding(element(), "npm run lint"))));
      await Wait.until(() => expect(fakes.opened).toHaveLength(1));

      expect(element().querySelectorAll("nol-teamrun-inline-terminal")).toHaveLength(1);
      expect(ReplyTexts.holding(element(), "npm run lint")?.querySelector("nol-teamrun-inline-terminal .live")?.firstElementChild)
        .toBe(fakes.opened[0]?.element);
      await Wait.until(() => expect(ReplyTexts.holding(element(), "npm run lint")?.querySelector(".nol-code-block-run")?.getAttribute("aria-label")).toBe("Run bash command again"));
      expect(ReplyTexts.holding(element(), "npm test")?.querySelector(".nol-code-block-run")?.getAttribute("aria-label")).toBe("Run bash command");
    }
    finally {
      await terminals.removeAsync();
    }
  });

  it("shows a project image in the text a reply wrote before a step as the reply's image preview, framed at its size inside the text, with the images' spacing", async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 32;
    const url = canvas.toDataURL("image/png");
    context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("chart.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson());
    context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
    await Wait.until(() => expect(store().loaded()).toBe(true));
    await store().selectConversation("c1");

    render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      detail(0, DetailKind.Text, "Here is ![the chart](out/chart.png) inline."), detail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "t1" }), detail(2, DetailKind.Text, "Done.")
    ]));
    await Wait.until(() => expect(element().querySelector(".nol-markdown-view .nol-teamrun-image-frame img")).not.toBeNull(), MarkdownWait.coldImport);
    fixture.detectChanges();
    const text = Required.of(element().querySelector<HTMLElement>(".nol-markdown-view"));
    const style = getComputedStyle(text);
    const paragraph = Required.of(text.querySelector("p"));
    const holder = Required.of(text.querySelector(".nol-markdown-image"));
    const preview = Required.of(holder.querySelector("nol-teamrun-image-preview"));
    const frame = Required.of(holder.querySelector(".nol-teamrun-image-frame"));

    expect(element().querySelectorAll(".nol-markdown-image")).toHaveLength(1);
    expect(paragraph.textContent).toContain("Here is");
    expect(getComputedStyle(holder).display).toBe("inline-block");
    AppearanceFixture.expectPixels(preview.getBoundingClientRect().top - holder.getBoundingClientRect().top, AppearanceFixture.measureLook("space-3"));
    AppearanceFixture.expectPixels(holder.getBoundingClientRect().bottom - preview.getBoundingClientRect().bottom, AppearanceFixture.measureLook("space-3"));
    AppearanceFixture.expectPixels(frame.getBoundingClientRect().width, 48);
    AppearanceFixture.expectPixels(frame.getBoundingClientRect().height, 32);
    AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(frame).borderTopWidth), AppearanceFixture.measureLook("border-width"));
    expect(frame.getBoundingClientRect().left).toBeGreaterThan(paragraph.getBoundingClientRect().left);
    expect(paragraph.getBoundingClientRect().left)
      .toBeGreaterThanOrEqual(text.getBoundingClientRect().left + Number.parseFloat(style.borderInlineStartWidth) + Number.parseFloat(style.paddingInlineStart) - 0.5);
    expect(frame.getBoundingClientRect().right).toBeLessThanOrEqual(text.getBoundingClientRect().right + 0.5);
    expect(holder.getBoundingClientRect().top).toBeGreaterThanOrEqual(text.getBoundingClientRect().top - 0.5);
    expect(holder.getBoundingClientRect().bottom).toBeLessThanOrEqual(text.getBoundingClientRect().bottom + 0.5);
  });

  describe.each(ThemeCase.every)("in $look", ({ mode, forcedColors }) => {
    const note = "The chain stopped after 4 hand-offs. You can change this limit in Settings › TeamRun. Mention a teammate to go on.";
    const textStart = (view: Element): number => {
      const range = document.createRange();
      range.selectNodeContents(view.querySelector("p") ?? view);
      return range.getBoundingClientRect().left;
    };
    const noteLook = (view: Element): string[] => {
      const probe = element().appendChild(document.createElement("span"));
      probe.style.fontSize = "var(--nol-text-label)";
      probe.style.lineHeight = "var(--nol-line-label)";
      probe.style.color = "var(--nol-text-muted)";
      const expected = [getComputedStyle(probe).fontSize, getComputedStyle(probe).lineHeight, getComputedStyle(probe).color];
      probe.remove();
      const style = getComputedStyle(view);
      return [style.fontSize, style.lineHeight, forcedColors === "active" ? expected[2] ?? String.empty : style.borderInlineStartColor, ...expected];
    };

    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("sets the latest step's line in the muted text colour, with no border, its icon at its content's start edge, inside its content, and the Working line on its name row", () => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(1, DetailKind.Command, "> ls", { tool: "Bash" })]));
      const line = one(".activity-step");
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = "var(--nol-text-muted)";
      const muted = getComputedStyle(probe).color;
      probe.remove();

      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      expect(getComputedStyle(line).color).toBe(muted);
      expect(getComputedStyle(line).borderTopWidth).toBe("0px");
      expect(box(".activity-step-glyph").left).toBeCloseTo(box(".nol-message-content").left, 1);
      expect(box(".activity-step-title").left).toBeGreaterThanOrEqual(box(".activity-step-glyph").right - 0.5);
      expect([Object.isNull(one(".activity-line").closest(".nol-message-header")), one(".activity-line").closest(".nol-message-footer")]).toEqual([false, null]);
      expect((box(".nol-message-content").bottom - box(".activity-step").bottom) / rem).toBeGreaterThanOrEqual(-0.5 / rem);
    });

    it("offers Run on a reply's shell code block before Copy, on the toolbar's row and spacing, never on the person's own, and runs it in the chat's terminal", async () => {
      const runs: unknown[][] = [];
      const terminals = ChatTerminals.provide(context, store(), { runAsync: (...parts) => {
        runs.push(parts);
        return Promise.resolve("session-1");
      } });
      try {
        await Wait.until(() => expect(store().loaded()).toBe(true));
        const text = "Run this:\n\n```bash\nnpm test\n```";
        render(new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, text)], null, SampleData.timestamp, null,
          SampleData.timestamp));
        await Wait.until(() => expect(element().querySelector(".nol-code-block-copy")).not.toBeNull(), MarkdownWait.coldImport);
        const personRuns = element().querySelectorAll(".nol-code-block-run").length;
        fixture.destroy();
        render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, text)]));
        await Wait.until(() => expect(element().querySelector(".nol-code-block-run")).not.toBeNull(), MarkdownWait.coldImport);
        const toolbar = [".nol-code-block-wrap", ".nol-code-block-run", ".nol-code-block-copy"].map(t => box(t));
        const wrap = Required.of(toolbar[0]);
        const run = Required.of(toolbar[1]);
        const copy = Required.of(toolbar[2]);
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);

        expect(personRuns).toBe(0);
        expect(run.width).toBeGreaterThan(0);
        expect(run.left).toBeGreaterThanOrEqual(wrap.right);
        expect(copy.left).toBeGreaterThanOrEqual(run.right);
        expect(Math.abs((copy.left - run.right) - (run.left - wrap.right)) / rem).toBeLessThan(0.02);
        expect(Math.abs(middleOf(run) - middleOf(copy)) / rem).toBeLessThan(0.02);
        expect(Math.abs(run.height - copy.height) / rem).toBeLessThan(0.02);
        await click(element().querySelector(".nol-code-block-run"));
        await Wait.until(() => expect(runs).toEqual([["teamrun.chat/c1", "npm test", "D:\\repo", [TerminalShellKind.Bash]]]));
        expect(context.shownNotices(Resources.chatActionFailedNotice)).toEqual([]);
      }
      finally {
        await terminals.removeAsync();
      }
    });

    it("counts a reply's running background tasks in a chip at its header's end, after its state, centred on the time, and drops it once none runs", async () => {
      const task = (id: string, messageId: string, status: BackgroundTaskStatus): BackgroundTask =>
        new BackgroundTask(id, "c1", messageId, "codex", `run ${id}`, status, null, SampleData.timestamp, status === BackgroundTaskStatus.Running ? null : SampleData.timestamp, "");
      const tasks = [task("t1", "m2", BackgroundTaskStatus.Running), task("t2", "m2", BackgroundTaskStatus.Running), task("t3", "m2", BackgroundTaskStatus.Completed),
        task("t4", "m9", BackgroundTaskStatus.Running)];
      context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks));
      const store = BackgroundTaskStoreService.of(context);
      store.watch("c1");
      await Wait.until(() => expect(store.tasksOf("c1")).toHaveLength(4));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.AwaitingApproval));
      const chips = (): string[] => [...element().querySelectorAll(".nol-message-header .nol-chip")].map(t => Required.of(t.textContent).trim());

      expect(chips()).toEqual([Resources.awaitingApprovalLabel, "2 tasks running"]);
      const chipRects = [...element().querySelectorAll<HTMLElement>(".nol-message-header .nol-chip")].map(t => t.getBoundingClientRect());
      const state = Required.of(chipRects[0]);
      const running = Required.of(chipRects[1]);
      expect(state.right).toBeLessThan(running.left);
      AppearanceFixture.expectPixels(running.right, box(".nol-message-header").right);
      AppearanceFixture.expectPixels(Math.abs(middleOf(running) - middleOf(box(".nol-message-time"))), 0);
      expect(getComputedStyle(Required.of(element().querySelector(".nol-teamrun-running-tasks"))).height)
        .toBe(getComputedStyle(Required.of(element().querySelector(".nol-message-header .nol-chip"))).height);

      context.emit(EventName.BackgroundTaskUpdated, Required.of(tasks[0]).withEnd(BackgroundTaskStatus.Stopped, null, SampleData.timestamp).toJson());
      await fixture.whenStable();
      fixture.detectChanges();
      expect(chips()).toEqual([Resources.awaitingApprovalLabel, "1 task running"]);
      const lone = Required.of(element().querySelector<HTMLElement>(".running-work"));
      lone.focus();
      await userEvent.keyboard("{Shift}");
      await Wait.until(() => expect([Required.of(lone.closest(".nol-chip")), lone].map(t => getComputedStyle(t).outlineStyle)).toEqual(["solid", "none"]));
      expect(getComputedStyle(lone, "::after").outlineStyle).toBe("none");
      context.emit(EventName.BackgroundTaskUpdated, Required.of(tasks[1]).withEnd(BackgroundTaskStatus.Completed, 0, SampleData.timestamp).toJson());
      await fixture.whenStable();
      fixture.detectChanges();
      expect(chips()).toEqual([Resources.awaitingApprovalLabel]);
    });

    it("shows a reply's plan at its text's width as a raised card like its files card, with no stroke or glyph, its title, progress and chevron 0.5rem apart on a code header's height three quarters of a rem inside, folded to its header alone", async () => {
      const title = `${"Move the cache to the new store ".repeat(8)}now`;
      const text = detail(4, DetailKind.Plan, title, new ReplyPlan([], null, title).toJson());
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "Here's my plan."), text,
        planned(PlanStepStatus.Completed, PlanStepStatus.InProgress, PlanStepStatus.Pending), detail(3, DetailKind.Text, "Done.")]));
      await Wait.until(() => expect(element().textContent).toContain("Done."), MarkdownWait.coldImport);
      const rect = (target: Element | null | undefined): DOMRect => Required.of(target).getBoundingClientRect();
      const style = (target: Element | null | undefined): CSSStyleDeclaration => getComputedStyle(Required.of(target));
      const paragraph = [...element().querySelectorAll("p")].find(t => t.textContent?.trim() === "Here's my plan.");
      const view = paragraph?.closest(".nol-markdown-view");
      const card = element().querySelector("nol-teamrun-plan-card");
      const header = element().querySelector("nol-teamrun-plan-card .header");
      const headerParts = ["title", "progress", "chevron"].map(t => element().querySelector(`nol-teamrun-plan-card .${t}`));
      const name = headerParts[0];
      const progress = headerParts[1];
      const chevron = headerParts[2];
      const space = AppearanceFixture.measureLook("space-2");
      const inset = AppearanceFixture.measureLook("space-3");
      const probe = element().appendChild(document.createElement("span"));
      probe.style.cssText = "background-color: var(--nol-raised); border-radius: var(--nol-radius-medium)";
      const raised = [getComputedStyle(probe).backgroundColor, getComputedStyle(probe).borderTopLeftRadius];
      probe.remove();

      expect([element().querySelector("nol-teamrun-plan-card .glyph"), style(card).borderTopWidth, style(header).backgroundColor.endsWith(", 0)")])
        .toEqual([null, "0px", true]);
      if (forcedColors === "none")
        expect([style(card).backgroundColor, style(card).borderTopLeftRadius, style(card).outlineStyle]).toEqual([...raised, "none"]);
      else
        expect([style(card).outlineStyle, Number.parseFloat(style(card).outlineWidth) > 0, Number.parseFloat(style(card).outlineOffset) + Number.parseFloat(style(card).outlineWidth)])
          .toEqual(["solid", true, 0]);
      AppearanceFixture.expectPixels(rect(header).height, AppearanceFixture.measureLook("code-header-height"));
      AppearanceFixture.expectPixels(rect(card).height, rect(header).height);
      expect(element().querySelector("nol-teamrun-plan-card .body")).toBeNull();
      AppearanceFixture.expectPixels(rect(card).left, rect(view).left);
      AppearanceFixture.expectPixels(rect(card).right, rect(view).right);
      AppearanceFixture.expectPixels(rect(name).left - rect(card).left, inset);
      AppearanceFixture.expectPixels(rect(card).right - rect(chevron).right, inset);
      AppearanceFixture.expectPixels(rect(progress).left - rect(name).right, space);
      AppearanceFixture.expectPixels(rect(chevron).left - rect(progress).right, space);
      const titleView = Required.of(name);
      expect(titleView.scrollWidth).toBeGreaterThan(titleView.clientWidth);
      AppearanceFixture.expectPixels(middleOf(rect(progress)), middleOf(rect(name)));
      AppearanceFixture.expectPixels(middleOf(rect(chevron)), middleOf(rect(header)));
    });

    it("puts Approve plan in a row under the plan's header with no rule, the button three quarters of a rem inside and half a rem above the card's end, at the plan text's start once it opens", async () => {
      await planningChat();
      render(awaitingPlan());
      await Wait.until(() => expect(approveButton()).not.toBeNull());
      const rect = (target: Element | null | undefined): DOMRect => Required.of(target).getBoundingClientRect();
      const style = (target: Element | null | undefined): CSSStyleDeclaration => {
        if (Object.isNullOrUndefined(target))
          throw new PartReadError("The plan card has no such part.");
        return getComputedStyle(target);
      };
      const cardParts = ["nol-teamrun-plan-card", "nol-teamrun-plan-card .header", "nol-teamrun-plan-card .actions"].map(t => element().querySelector(t));
      const card = cardParts[0];
      const header = cardParts[1];
      const actions = cardParts[2];
      const space2 = AppearanceFixture.measureLook("space-2");
      const space3 = AppearanceFixture.measureLook("space-3");

      expect(header?.getAttribute("aria-expanded")).toBe("true");
      await click(element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header"));
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .body")).toBeNull());
      AppearanceFixture.expectPixels(rect(actions).top, rect(header).bottom);
      expect(style(actions).borderTopWidth).toBe("0px");
      AppearanceFixture.expectPixels(rect(approveButton()).top, rect(actions).top);
      AppearanceFixture.expectPixels(rect(approveButton()).left - rect(card).left, space3);
      AppearanceFixture.expectPixels(rect(card).bottom, rect(approveButton()).bottom + space2);
      await click(element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header"));
      const body = element().querySelector("nol-teamrun-plan-card .body");
      const text = (): Element | undefined => [...element().querySelectorAll("nol-teamrun-plan-card .body p")].find(t => t.textContent?.trim() === "Tidy the cache first.");
      await Wait.until(() => expect(text()).toBeDefined(), MarkdownWait.coldImport);
      const markdown = text()?.closest(".nol-markdown-view");
      AppearanceFixture.expectPixels(rect(actions).top, rect(body).bottom);
      AppearanceFixture.expectPixels(rect(approveButton()).left, rect(markdown).left);
      expect(rect(approveButton()).right).toBeLessThanOrEqual(rect(markdown).right + 0.5);
    });

    it("says Not approved in a refused plan's header where its progress sits, muted, 0.5rem from its title and chevron and centred on its title", async () => {
      const text = detail(4, DetailKind.Plan, "Move the cache", new ReplyPlan([], null, "Move the cache", true).toJson());
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "Here's my plan."), text,
        planned(PlanStepStatus.Completed, PlanStepStatus.Pending), detail(3, DetailKind.Text, "Done.")]));
      await Wait.until(() => expect(element().textContent).toContain("Done."), MarkdownWait.coldImport);
      const rect = (target: Element | null | undefined): DOMRect => Required.of(target).getBoundingClientRect();
      const headerParts = ["title", "progress", "chevron"].map(t => element().querySelector(`nol-teamrun-plan-card .${t}`));
      const name = headerParts[0];
      const progress = headerParts[1];
      const chevron = headerParts[2];
      const space = AppearanceFixture.measureLook("space-2");
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = "var(--nol-text-muted)";
      const muted = getComputedStyle(probe).color;
      probe.remove();

      expect([name?.textContent?.trim(), progress?.textContent?.trim()]).toEqual(["Move the cache", Resources.planNotApproved]);
      AppearanceFixture.expectPixels(rect(chevron).left - rect(progress).right, space);
      expect(rect(progress).left - rect(name).right).toBeGreaterThanOrEqual(space - 0.5);
      AppearanceFixture.expectPixels(middleOf(rect(progress)), middleOf(rect(name)));
      expect(getComputedStyle(Required.of(progress)).color).toBe(muted);
      if (forcedColors === "none")
        expect(muted).not.toBe(getComputedStyle(Required.of(name)).color);
    });

    it("opens a reply's plan inside its card under its header with no rule, titled Plan, its text then its checklist 0.5rem apart, three quarters of a rem inside the card", async () => {
      const text = detail(4, DetailKind.Plan, "Move the cache", new ReplyPlan([], null, "Move the cache first.").toJson());
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "Here's my plan."), text,
        planned(PlanStepStatus.Completed, PlanStepStatus.InProgress, PlanStepStatus.Pending), detail(3, DetailKind.Text, "Done.")]));
      await Wait.until(() => expect(element().textContent).toContain("Done."), MarkdownWait.coldImport);
      await click(element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header"));
      const rect = (target: Element | null | undefined): DOMRect => Required.of(target).getBoundingClientRect();
      const style = (target: Element | null | undefined): CSSStyleDeclaration => getComputedStyle(Required.of(target));
      const paragraph = (value: string): Element | undefined => [...element().querySelectorAll("p")].find(t => t.textContent?.trim() === value);
      await Wait.until(() => expect(paragraph("Move the cache first.")).toBeDefined(), MarkdownWait.coldImport);
      const card = element().querySelector("nol-teamrun-plan-card");
      const header = element().querySelector("nol-teamrun-plan-card .header");
      const body = element().querySelector("nol-teamrun-plan-card .body");
      const markdown = paragraph("Move the cache first.")?.closest(".nol-markdown-view");
      const plan = element().querySelector("nol-teamrun-plan-card nol-plan");
      const space1 = AppearanceFixture.measureLook("space-1");
      const space3 = AppearanceFixture.measureLook("space-3");

      expect([element().querySelector("nol-teamrun-plan-card .title")?.textContent?.trim(), style(body).borderTopWidth, style(header).borderBottomWidth])
        .toEqual([Resources.planTitle, "0px", "0px"]);
      AppearanceFixture.expectPixels(rect(body).top, rect(header).bottom);
      AppearanceFixture.expectPixels(rect(markdown).top, rect(header).bottom + space1);
      AppearanceFixture.expectPixels(rect(markdown).left, rect(card).left + space3);
      AppearanceFixture.expectPixels(rect(plan).left, rect(markdown).left);
      expect([style(plan).borderTopWidth, style(plan).borderLeftWidth, style(plan).paddingTop, style(plan).paddingLeft]).toEqual(["0px", "0px", "0px", "0px"]);
      AppearanceFixture.expectPixels(rect(plan?.querySelector(".nol-plan-step")).left, rect(markdown).left);
      AppearanceFixture.expectPixels(rect(plan).right, rect(card).right - space3);
      expect(rect(plan).top - rect(paragraph("Move the cache first.")).bottom).toBeGreaterThanOrEqual(AppearanceFixture.measureLook("space-2") - 0.5);
      AppearanceFixture.expectPixels(rect(card).bottom, rect(plan).bottom + space3);
    });

    it("keeps a reply's plan header's title, progress and chevron, and its height, where they are as the plan opens and closes, the title saying Plan while it is open", async () => {
      const text = detail(4, DetailKind.Plan, "Move the cache", new ReplyPlan([], null, "Move the cache first.").toJson());
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [detail(0, DetailKind.Text, "Here's my plan."), text,
        planned(PlanStepStatus.Completed, PlanStepStatus.InProgress, PlanStepStatus.Pending), detail(3, DetailKind.Text, "Done.")]));
      await Wait.until(() => expect(element().textContent).toContain("Done."), MarkdownWait.coldImport);
      const header = (): HTMLButtonElement => Required.of(element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header"));
      const title = (): string | undefined => element().querySelector("nol-teamrun-plan-card .title")?.textContent?.trim();
      const boxes = (): number[][] => {
        const card = Required.of(element().querySelector("nol-teamrun-plan-card")).getBoundingClientRect();
        return [header(), ...["title", "progress", "chevron"].map(t => Required.of(element().querySelector(`nol-teamrun-plan-card .${t}`)))]
          .map(t => t.getBoundingClientRect()).map(t => [t.left - card.left, t.top - card.top, t.width, t.height]);
      };
      const expectBoxes = (actual: number[][], expected: number[][]): void => actual.forEach((t, i) => t.forEach((u, j) => AppearanceFixture.expectPixels(u, Required.of(Required.of(expected[i])[j]))));
      const closed = boxes();

      expect(title()).toBe("Move the cache first.");
      await click(header());
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card nol-plan")).not.toBeNull(), MarkdownWait.coldImport);
      expect([header().getAttribute("aria-expanded"), title()]).toEqual(["true", Resources.planTitle]);
      expectBoxes(boxes(), closed);
      await click(header());

      expect([element().querySelector("nol-teamrun-plan-card .body"), title()]).toEqual([null, "Move the cache first."]);
      expectBoxes(boxes(), closed);
    });

    it("says where Core looked in the chat's folders for a Markdown image none of them has, in place of its alt text, once its load fails", async () => {
      context.refuse(MethodName.WrittenImageRead, ErrorCode.NotFound, "No image file.", "D:\\repo\\out\\chart.png", "C:\\data\\images\\chart.png");
      context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
      await Wait.until(() => expect(store().loaded()).toBe(true));
      await store().selectConversation("c1");
      const part = (selector: string): HTMLElement | null => element().querySelector<HTMLElement>(selector);

      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Here is ![the chart](out/chart.png) inline.")]));

      await Wait.until(() => expect(part(".nol-teamrun-image-failed")?.textContent?.trim())
        .toBe(Resources.formatImageLoadFailedAt("chart.png", ["D:\\repo\\out\\chart.png"])), MarkdownWait.coldImport);
      expect(part(".nol-teamrun-image-fallback")).toBeNull();
    });

    it("sets a reply's Markdown image inline in its line, 0.75rem above and below, at its own size in a frame of the border's width, with its alt text in its place while it loads", async () => {
      const loads = ImageLoads.of(ImageViewerService.of(context, TestBed.inject(ImageViewerService.clipboard)));
      const canvas = document.createElement("canvas");
      canvas.width = 48;
      canvas.height = 32;
      const url = canvas.toDataURL("image/png");
      let release: () => void = () => undefined;
      context.answer(MethodName.WrittenImageRead, () => new Promise(resolve =>
        release = () => resolve(new AttachmentContent("chart.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson())));
      context.answer(MethodName.MessagePage, () => new MessagePage([SampleData.userMessage], false, false, 1).toJson());
      await Wait.until(() => expect(store().loaded()).toBe(true));
      await store().selectConversation("c1");
      const space = (step: number): number => AppearanceFixture.measureLook(`space-${step}`);
      const rect = (target: Element | null): DOMRect => Required.of(target).getBoundingClientRect();
      const part = (selector: string): HTMLElement | null => element().querySelector<HTMLElement>(selector);

      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
        [detail(0, DetailKind.Text, "Here is ![the chart](out/chart.png) inline.\n\nAnd the next paragraph.")]));
      await Wait.until(() => expect(part(".nol-teamrun-image-fallback")?.textContent?.trim()).toBe("the chart"), MarkdownWait.coldImport);
      const paragraph = Required.of(Required.of(part(".nol-markdown-image")).closest("p"));
      const loading = Required.of(part(".nol-teamrun-image-fallback"));
      expect(context.count(MethodName.WrittenImageRead)).toBe(1);
      expect(part(".nol-teamrun-image-frame")).toBeNull();
      expect(paragraph.textContent?.replace(/\s+/g, " ").trim()).toBe("Here is the chart inline.");
      expect([getComputedStyle(loading).color, getComputedStyle(loading).fontSize])
        .toEqual([getComputedStyle(paragraph).color, getComputedStyle(paragraph).fontSize]);
      expect(rect(loading).left).toBeGreaterThan(rect(paragraph).left);
      expect(rect(loading).bottom).toBeLessThanOrEqual(rect(paragraph).bottom + 0.5);

      release();
      await loads.settledAsync(1, "The chart's load");
      fixture.detectChanges();
      expect(part(".nol-teamrun-image-frame img")).not.toBeNull();
      const holder = Required.of(part(".nol-markdown-image"));
      const preview = Required.of(holder.querySelector("nol-teamrun-image-preview"));
      const frame = Required.of(holder.querySelector(".nol-teamrun-image-frame"));
      const next = Required.of([...element().querySelectorAll("p")].find(t => t.textContent?.trim() === "And the next paragraph."));

      expect(getComputedStyle(holder).display).toBe("inline-block");
      AppearanceFixture.expectPixels(rect(preview).top - rect(holder).top, space(3));
      AppearanceFixture.expectPixels(rect(holder).bottom - rect(preview).bottom, space(3));
      AppearanceFixture.expectPixels(rect(frame).width, 48);
      AppearanceFixture.expectPixels(rect(frame).height, 32);
      AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(frame).borderTopWidth), AppearanceFixture.measureLook("border-width"));
      expect(rect(frame).left).toBeGreaterThan(rect(paragraph).left);
      expect(rect(holder).top).toBeGreaterThanOrEqual(rect(paragraph).top - 0.5);
      expect(rect(holder).bottom).toBeLessThanOrEqual(rect(paragraph).bottom + 0.5);
      expect(rect(next).top).toBeGreaterThanOrEqual(rect(paragraph).bottom);
      expect(part(".nol-teamrun-image-caption")).toBeNull();
      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
    });

    it("draws a reply's file link in its line like its web link, at the text's size, in the link colour", async () => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      await store().selectConversation("c1");
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
        [detail(0, DetailKind.Text, "See [the code](src/a.ts:42) and [the docs](https://example.com/docs) here.")]));
      const links = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>("a.nol-markdown-link")];
      await Wait.until(() => expect(links()).toHaveLength(2), MarkdownWait.coldImport);
      const shownLinks = links();
      const code = Required.of(shownLinks[0]);
      const docs = Required.of(shownLinks[1]);
      const paragraph = Required.of(code.closest("p"));
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = forcedColors === "active" ? "LinkText" : "var(--nol-link)";
      const look = (view: Element): string[] =>
        ["color", "text-decoration-line", "font-size", "line-height", "font-family", "font-weight", "cursor"].map(t => getComputedStyle(view).getPropertyValue(t));

      try {
        expect(ShownText.of(code)).toBe("the code");
        expect([code.querySelector("nol-file-badge")?.getAttribute("aria-hidden"), docs.querySelector("nol-file-badge")]).toEqual(["true", null]);
        expect(look(code)).toEqual(look(docs));
        expect(getComputedStyle(code).color).toBe(getComputedStyle(probe).color);
        expect(getComputedStyle(code).fontSize).toBe(getComputedStyle(paragraph).fontSize);
        AppearanceFixture.expectPixels(code.getBoundingClientRect().height, docs.getBoundingClientRect().height);
        expect(Math.abs(middleOf(code.getBoundingClientRect()) - middleOf(docs.getBoundingClientRect()))).toBeLessThanOrEqual(0.5);
        expect(code.getBoundingClientRect().left).toBeGreaterThan(paragraph.getBoundingClientRect().left);
        expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      }
      finally {
        probe.remove();
      }
    });

    it("puts the sending chat's place in a sent message's name line one space-1 after its time, centred, in the header's muted colour", async () => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(sentFrom("c1"));
      const place = one(".sender-place");
      const author = one(".nol-message-author");
      const time = one(".nol-message-header .nol-message-time");
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = forcedColors === "active" ? "LinkText" : "var(--nol-text-muted)";

      try {
        expect(place.textContent?.trim()).toBe("from First");
        AppearanceFixture.expectPixels(place.getBoundingClientRect().left - time.getBoundingClientRect().right, AppearanceFixture.measureLook("space-1"));
        expect(Math.abs(middleOf(place.getBoundingClientRect()) - middleOf(author.getBoundingClientRect()))).toBeLessThanOrEqual(1);
        expect(getComputedStyle(place).color).toBe(getComputedStyle(probe).color);
        expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      }
      finally {
        probe.remove();
      }
    });

    it("opens a Reply to line's text in its line's muted colour and size, 1.5 times that size high, and underlines no place on hover", async () => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      const answer = detail(1, DetailKind.Text, "All **done**.", { replyTo: new MessageSender("c1", "t1", "Code Reviewer").toJson() });
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Checking."), answer]));
      await Wait.until(() => expect(element().querySelector(".sent-chevron")).not.toBeNull(), MarkdownWait.coldImport);
      const line = getComputedStyle(one(".sent-line"));
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = forcedColors === "active" ? "CanvasText" : "var(--nol-link)";
      const hoverColor = getComputedStyle(probe).color;
      probe.remove();
      const looks = async (link: HTMLElement): Promise<readonly string[]> => {
        const paragraph = await Wait.until(() => one(".sent-text p"));
        const style = getComputedStyle(paragraph);
        const resting = getComputedStyle(link).color;
        await userEvent.hover(link);
        const hovered = [getComputedStyle(link).textDecorationLine, getComputedStyle(link).color];
        await userEvent.unhover(link);
        return [style.color, style.fontSize, style.lineHeight, ...hovered, resting === Required.of(hovered[1]) ? "same" : "changed"];
      };
      const expected = [line.color, line.fontSize, `${1.5 * Number.parseFloat(line.fontSize)}px`, "none", hoverColor, "changed"];
      await click(one(".sent-toggle"));
      const reply = await looks(one(".sent-chat"));

      expect(reply).toEqual(expected);
      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
    });

    it("sets a reply's folded Reply to line one text gap under the folded line of the steps before it, neither attached", async () => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Command, "> ls", { tool: "Bash" }),
        SendSteps.call(1, "teamrun_send_message", { chat_id: "c1", text: "@Bob check the release" }),
        SendSteps.answer(2, 1, JSON.stringify(SendSteps.result("c1", [], ["Bob"]).toJson())),
        detail(3, DetailKind.Text, "Checked.", { replyTo: new MessageSender("c1", null, "Codex").toJson() })
      ]));
      await Wait.until(() => expect(element().querySelectorAll(".sent-line")).toHaveLength(1));
      const lines = (): HTMLElement[] => [one(".run-toggle"), one(".sent-line")];
      const attached = (): boolean[] => lines().map(t => Required.of(t.closest(".nol-message-part")).classList.contains("nol-message-part-attached"));
      const [step, reply] = lines().map(t => t.getBoundingClientRect());

      AppearanceFixture.expectPixels(Required.of(reply).top - Required.of(step).bottom, textGap() - 2 * lineTrim());
      expect([element().querySelectorAll(".run-toggle").length, attached()]).toEqual([1, [false, false]]);
    });

    it("starts a Reply to line's opened text one paragraph gap below its line", async () => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      const text = "First.\n\nSecond.";
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Text, text, { replyTo: new MessageSender("c1", null, "Codex").toJson() }),
        SendSteps.call(1, "teamrun_send_message", { chat_id: "c1", text }),
        SendSteps.answer(2, 1, JSON.stringify(SendSteps.result("c1", [], ["Bob"]).toJson()))
      ]));
      await Wait.until(() => expect(element().querySelectorAll(".sent-toggle")).toHaveLength(1));
      const gaps = async (line: HTMLElement, region: number): Promise<readonly number[]> => {
        const paragraphs = await Wait.until(() => {
          const shown = [...element().querySelectorAll<HTMLElement>(".sent-text")].at(region)?.querySelectorAll<HTMLElement>("p") ?? [];
          expect(shown).toHaveLength(2);
          return [...shown].map(t => t.getBoundingClientRect());
        }, MarkdownWait.coldImport);
        const lineHeight = Number.parseFloat(getComputedStyle(line).lineHeight);
        const lineBottom = middleOf(line.getBoundingClientRect()) + lineHeight / 2;
        return [Required.of(paragraphs[0]).top - lineBottom, Required.of(paragraphs[1]).top - Required.of(paragraphs[0]).bottom];
      };
      await click(one(".sent-toggle"));
      const [lineGap, paragraphGap] = await gaps(one(".sent-toggle"), 0);

      AppearanceFixture.expectPixels(Number(lineGap), Number(paragraphGap));
      AppearanceFixture.expectPixels(Number(paragraphGap), AppearanceFixture.measureLook("space-2"));
      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
    });

    it("puts a Reply to line's chevron glyph one header gap after the chat's place, centred on its line, in the muted colour, an icon button's target that takes the text colour on hover with no fill", async () => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Text, "Checked.", { replyTo: new MessageSender("c1", null, "Bob").toJson() })
      ]));
      await Wait.until(() => expect(element().querySelector(".sent-chevron")).not.toBeNull());
      const place = one(".sent-chat").getBoundingClientRect();
      const chevron = one(".sent-chevron");
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = forcedColors === "active" ? "ButtonText" : "var(--nol-text-muted)";
      probe.style.backgroundColor = "var(--nol-text)";
      const resting = getComputedStyle(chevron).backgroundColor;
      const [target, icon] = [AppearanceFixture.measureLook("icon-button-target"), AppearanceFixture.measureLook("icon")];

      try {
        AppearanceFixture.expectPixels(chevron.getBoundingClientRect().left + (target - icon) / 2 + icon / 4 - place.right, AppearanceFixture.measureLook("space-2"));
        expect(Math.abs(middleOf(chevron.getBoundingClientRect()) - middleOf(place))).toBeLessThanOrEqual(1);
        AppearanceFixture.expectPixels(chevron.getBoundingClientRect().width, AppearanceFixture.measureLook("icon-button-target"));
        AppearanceFixture.expectPixels(chevron.getBoundingClientRect().height, AppearanceFixture.measureLook("icon-button-target"));
        expect([getComputedStyle(chevron).cursor, getComputedStyle(chevron).color]).toEqual(["pointer", getComputedStyle(probe).color]);
        await userEvent.hover(chevron);
        const hovered = getComputedStyle(chevron);
        expect([hovered.backgroundColor === resting, forcedColors === "active" || hovered.color === getComputedStyle(probe).backgroundColor]).toEqual([true, true]);
      }
      finally {
        await userEvent.unhover(chevron);
        probe.remove();
      }
    });

    it.each([
      { sender: new MessageSender("org-bob", "bob", "Bob"), place: "· Operations" },
      { sender: new MessageSender("c1", "alice", "Alice"), place: "in First" }
    ])("shows a returned answer's Reply to line $place alone, its place one space-1 after its name, with the message it answers named in its run's line", async ({ sender, place }) => {
      OrganizationChats.answer(context);
      await Wait.until(() => expect([store().loaded(), OrganizationCatalog.of(context).listed()]).toEqual([true, true]));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        SendSteps.call(0, "teamrun_send_message", { chat_id: sender.chatId, text: "Check this" }),
        SendSteps.answer(1, 0, JSON.stringify(SendSteps.result(sender.chatId, [], [sender.name]).toJson())),
        detail(2, DetailKind.Text, "Checked.", { replyTo: sender.toJson() })
      ]));
      await Wait.until(() => expect([...element().querySelectorAll(".sent-toggle")].map(t => t.textContent?.trim())).toEqual([`Reply to ${sender.name}`]));
      expect([...element().querySelectorAll(".sent-chat")].map(t => t.textContent?.trim())).toEqual([place]);
      expect(textOf(".run-note")).toBe(`To ${sender.name} · Check this`);
      const look = HeaderLook.of(one(".sent-toggle"), one(".sent-chat"), one(".sent-chevron"));

      expect(look.gap).toBe(Math.round(AppearanceFixture.measureLook("space-1")));
      expect(one(".sent-line").getBoundingClientRect().height).toBeGreaterThan(0);
    });

    it("draws a chat's wake's line in the label size, its names and its chat's name muted as its chevron, the chat's one space-1 on, as a returned answer's Reply to line in a reply", async () => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Text, "Sent.", { replyTo: new MessageSender("c1", null, "Bob").toJson() })
      ]));
      await Wait.until(() => expect(element().querySelector(".sent-chat")).not.toBeNull());
      const sent = HeaderLook.of(one(".sent-toggle"), one(".sent-chat"), one(".sent-chevron"));
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = forcedColors === "active" ? "LinkText" : "var(--nol-text-muted)";
      probe.style.fontSize = "var(--nol-text-label)";
      const size = getComputedStyle(probe).fontSize;
      const link = getComputedStyle(probe).color;
      probe.remove();

      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Note, "Received.", { source: "wakeReceived", wakeChatId: "c1", wakeReplies: [{ name: "Bob", status: MessageStatus.Failed, text: null }] }),
        detail(1, DetailKind.Text, "Thanks.")
      ]));

      expect(HeaderLook.of(one(".wake-toggle"), one(".wake-chat"), one(".wake-chevron"))).toEqual(sent);
      expect([sent.gap, sent.nameSize, sent.linkSize, sent.linkColor, sent.nameColor]).toEqual([Math.round(AppearanceFixture.measureLook("space-1")), size, size, link, sent.chevronColor]);
    });

    it("puts a waiting reply's approval one part gap after the files it edited and above its footer, at the reply's full width, the files' header across their card and their rows just inside its edge", async () => {
      await openConversation();
      render(awaiting());
      await Wait.until(() => expect(cards()).toHaveLength(1));
      const files = box("nol-teamrun-edited-files");
      const approvals = box("nol-teamrun-reply-approvals");
      const content = box(".nol-message-content");

      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      expect(approvals.height).toBeGreaterThan(0);
      expect(approvals.top - files.bottom).toBeGreaterThan(0);
      AppearanceFixture.expectPixels(approvals.top - files.bottom, partGap());
      expect(approvals.bottom).toBeLessThanOrEqual(box(".nol-message-content").bottom + 0.5);
      AppearanceFixture.expectPixels(approvals.left, content.left);
      AppearanceFixture.expectPixels(approvals.width, content.width);
      AppearanceFixture.expectPixels(Required.of(cards()[0]).getBoundingClientRect().width, approvals.width);
      await click(element().querySelector("nol-teamrun-edited-files button.header"));
      const stroke = Number.parseFloat(getComputedStyle(Required.of(element().querySelector("nol-teamrun-edited-files"))).borderTopWidth);
      for (const [row, inset] of [[box("nol-teamrun-edited-files .header"), 0], [box("nol-teamrun-edited-files .file"), AppearanceFixture.measureLook("space-1")]] as const) {
        AppearanceFixture.expectPixels(row.left, files.left + stroke + inset);
        AppearanceFixture.expectPixels(row.right, files.right - stroke - inset);
      }
    });

    it("keeps a reply's answered question where it was asked, below the text before it and above the plan and text that came after it", async () => {
      const at = (minute: number): string => `2026-09-10T08:0${minute}:00.000Z`;
      const timed = (sequence: number, kind: DetailKind, text: string, minute: number, payload: JsonValue = null): MessageDetail =>
        new MessageDetail(sequence, kind, text, payload, at(minute));
      const asked = new Approval("q1", "m2", ApprovalKind.Question, "AskUserQuestion", "Which platform?", null, SampleData.approval.options, ApprovalStatus.Pending,
        null, at(2), null, question().questions);
      const first = timed(0, DetailKind.Text, "Let me ask first.", 1);
      const paragraph = (value: string): DOMRect => Required.of([...element().querySelectorAll("p")].find(t => t.textContent?.trim() === value)).getBoundingClientRect();
      await openConversation();
      context.emit(EventName.ApprovalUpdated, SampleData.approval.withDecision("no", decidedAt).toJson());
      await Wait.until(() => expect(store().pendingApprovals()).toEqual([]));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, [first]));
      context.emit(EventName.ApprovalCreated, asked.toJson());
      await Wait.until(() => expect(element().querySelector("nol-teamrun-question-card")).not.toBeNull(), MarkdownWait.coldImport);
      context.emit(EventName.ApprovalUpdated, asked.withDecision("yes", at(2), [new QuestionAnswer("platform", ["Web"], null)]).toJson());
      await Wait.until(() => expect(textOf(".nol-teamrun-question-card-reply")).toBe("Web"));
      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [first,
        timed(1, DetailKind.Plan, "Plan", 3, new ReplyPlan([], null, "## Ship it\n\nThen tell me.").toJson()), timed(2, DetailKind.Text, "Approve it when ready.", 4)]));
      await Wait.until(() => expect(paragraph("Approve it when ready.").height).toBeGreaterThan(0), MarkdownWait.coldImport);
      const before = paragraph("Let me ask first.");
      const card = box("nol-teamrun-question-card");
      const plan = box("nol-teamrun-plan-card");
      const after = paragraph("Approve it when ready.");

      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      expect([before.height, card.height, plan.height].every(t => t > 0)).toBe(true);
      expect(card.top).toBeGreaterThan(before.bottom);
      expect(plan.top).toBeGreaterThan(card.bottom);
      expect(after.top).toBeGreaterThan(plan.bottom);
      expect(element().querySelectorAll("nol-teamrun-reply-approvals")).toHaveLength(1);
    });

    it("keeps a reply's line on its name row while it works, its spinner after the name, opens its steps and texts at its content's start, moving nothing above them, and keeps its line in the same place, its steps still under it, once it ends, with only a reply's last text shown, its latest step's letters starting where the last text's capitals will", async () => {
      context.changeSetting(Resources.showLastTextOnlySetting, true);
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 2)));
      await frames(() => textOf(".activity-step-title") === "Here is the answer.");
      await Wait.until(() => expect(textOf(".nol-message-author")).toBe("Codex · Work"));
      const line = (): DOMRect => box(".activity-line");
      const header = box(".nol-message-header");
      const content = box(".nol-message-content");
      const start = line();

      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      expect([start.top >= header.top - 0.5, start.bottom <= content.top + 0.5]).toEqual([true, true]);
      expect(box(".activity-line .activity-dot").left).toBeGreaterThanOrEqual(box(".nol-message-author").right - 0.5);
      expect(DotGap.ofRem(one(".activity-line .activity-dot"), box(".activity-toggle").left)).toBeCloseTo(DotGap.rems, 2);
      const dotOffset = Math.abs(middleOf(box(".activity-line .activity-dot")) - middleOf(box(".activity-toggle")));
      const title = VisibleText.edgesOf(one(".activity-step-title"));
      expect(Math.abs(title.capitals - box(".nol-message-content").top)).toBeLessThanOrEqual(0.5);

      await click(element().querySelector(".activity-toggle"));
      await Wait.until(() => expect(ReplyTexts.outsideSteps(element())).toEqual(["Here is the answer."]), MarkdownWait.coldImport);
      const opened = box(".run-toggle");
      AppearanceFixture.expectPixels(line().top, start.top);
      AppearanceFixture.expectPixels(box(".nol-message-header").top, header.top);
      expect(middleOf(opened)).toBeGreaterThan(box(".nol-message-content").top);
      expect(opened.top - header.bottom).toBeLessThanOrEqual(AppearanceFixture.measureLook("space-4"));
      AppearanceFixture.expectPixels(opened.left, content.left);
      expect(box(".nol-markdown-view").top).toBeGreaterThanOrEqual(opened.bottom - 0.5);
      await click(one(".run-toggle"));
      expect([textOf(".run-toggle .run-text"), element().querySelectorAll("nol-teamrun-activity-block").length]).toEqual(["Listed the folder", 1]);

      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps.slice(0, 2)));
      expect([textOf(".run-toggle .run-text"), element().querySelectorAll("nol-teamrun-activity-block").length]).toEqual(["Listed the folder", 1]);
      expect(element().querySelector(".nol-message-footer .activity-line")).toBeNull();
      AppearanceFixture.expectPixels(line().top, start.top);
      AppearanceFixture.expectPixels(line().left, start.left);
      expect(textOf(".name-text")).toBe("Worked for 1s");
      expect(element().querySelector(".activity-dot")).toBeNull();
      expect(box("nol-teamrun-activity-block").top).toBeGreaterThanOrEqual(line().bottom - 0.5);
      expect(dotOffset).toBeLessThanOrEqual(1);
    });

    it("keeps a reply's line on its name row above its text and its live step while it works and once it ends, its dot before the live step while working, and opens a run's steps right under the run's line, moving nothing above them", async () => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 3)));
      await Wait.until(() => expect(element().querySelector("strong")).not.toBeNull(), MarkdownWait.coldImport);
      const header = box(".nol-message-header");
      const start = box(".activity-line");
      const run = box(".run-toggle");

      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
      expect(run.top).toBeGreaterThanOrEqual(header.bottom - 0.5);
      expect(run.top - header.bottom).toBeLessThanOrEqual(AppearanceFixture.measureLook("space-4"));
      expect([Object.isNull(one(".activity-line").closest(".nol-message-header")), one(".activity-line").closest(".nol-message-footer")]).toEqual([false, null]);
      expect(start.bottom).toBeLessThanOrEqual(run.top + 0.5);
      expect(DotGap.ofRem(one(".live-mark"), box(".activity-step-glyph").left)).toBeCloseTo(DotGap.rems, 2);
      expect(Math.abs(middleOf(box(".live-mark")) - middleOf(box(".activity-step-title")))).toBeLessThanOrEqual(1);
      expect(box(".nol-message-content").bottom).toBeGreaterThanOrEqual(box(".activity-step").bottom - 0.5);

      await click(element().querySelector(".run-toggle"));
      const opened = box("nol-teamrun-activity-block");
      AppearanceFixture.expectPixels(box(".run-toggle").top, run.top);
      AppearanceFixture.expectPixels(box(".nol-message-header").top, header.top);
      expect(opened.top).toBeGreaterThanOrEqual(box(".run-toggle").bottom - 0.5);
      expect(opened.top - box(".run-toggle").bottom).toBeLessThanOrEqual(AppearanceFixture.measureLook("space-4"));
      AppearanceFixture.expectPixels(opened.left, run.left);
      AppearanceFixture.expectPixels(box(".activity-line").top, start.top);
      expect(box("strong").top).toBeGreaterThanOrEqual(opened.bottom);
      expect(element().querySelector(".activity-step")).not.toBeNull();
      const toggled = box(".run-toggle").bottom;

      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps.slice(0, 3)));
      AppearanceFixture.expectPixels(box(".activity-line").top, start.top);
      expect([element().querySelector(".nol-message-footer .activity-line"), Object.isNull(one(".activity-line").closest(".nol-message-header"))]).toEqual([null, false]);
      expect(textOf(".activity-label")).toBe("Worked for 1s");
      expect(element().querySelector(".activity-dot")).toBeNull();
      AppearanceFixture.expectPixels(box("nol-teamrun-activity-block").top - box(".run-toggle").bottom, opened.top - toggled);
    });

    it("shows the note that a hand-off chain stopped as its own muted line after the reply, in the label size set in by 0.75rem with no bar, from its start edge, outside the reply and its Activity", async () => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Text, "@Bob yours"), detail(1, DetailKind.Note, note, { source: "handOff" })
      ]));
      await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view")).toHaveLength(1));
      const answer = Required.of(element().querySelector(".nol-markdown-view"));
      const reply = Required.of(element().querySelector("nol-message"));
      const line = element().querySelector(".hand-off-note");
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = "var(--nol-text-muted)";

      expect([answer.textContent?.trim(), line?.textContent?.trim()]).toEqual(["@Bob yours", note]);
      expect(reply.contains(line)).toBe(false);
      const shownLine = Required.of(line);
      expect(shownLine.getBoundingClientRect().top).toBeGreaterThanOrEqual(reply.getBoundingClientRect().bottom);
      AppearanceFixture.expectPixels(shownLine.getBoundingClientRect().left, answer.getBoundingClientRect().left);
      AppearanceFixture.expectPixels(textStart(shownLine) - textStart(answer), AppearanceFixture.measureLook("space-3"));
      expect(getComputedStyle(shownLine).borderInlineStartWidth).toBe("0px");
      expect(getComputedStyle(shownLine).color).toBe(getComputedStyle(probe).color);
      const shownLook = noteLook(shownLine);
      expect(shownLook.slice(0, 3)).toEqual(shownLook.slice(3));
      expect(element().querySelector(".run-toggle")).toBeNull();
      probe.remove();
    });

    it("shows a resume note as the reply's first muted line, below its header and its Activity line, above its answer, in the label size set in by 0.75rem with no bar, from its start edge", async () => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Note, "The native session could not be resumed, so a fresh one was started: Invalid params", { source: "resume" }),
        detail(1, DetailKind.Command, "> npm test\nok", { tool: "Bash" }),
        detail(2, DetailKind.Text, "Hi again.")
      ]));
      await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view")).toHaveLength(1));
      const answer = Required.of(element().querySelector(".nol-markdown-view"));
      const reply = Required.of(element().querySelector("nol-message"));
      const header = Required.of(element().querySelector(".nol-message-header")).getBoundingClientRect();
      const toggle = Required.of(element().querySelector(".activity-label")).getBoundingClientRect();
      const line = Required.of(element().querySelector(".resume-note"));
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = "var(--nol-text-muted)";
      const mark = line.getBoundingClientRect();

      expect(reply.contains(line)).toBe(true);
      expect(mark.height).toBeGreaterThan(0);
      expect(mark.top).toBeGreaterThanOrEqual(header.bottom);
      expect(toggle.bottom).toBeLessThanOrEqual(mark.top + 0.5);
      expect(answer.getBoundingClientRect().top).toBeGreaterThan(mark.bottom);
      AppearanceFixture.expectPixels(mark.left, answer.getBoundingClientRect().left);
      AppearanceFixture.expectPixels(textStart(line) - textStart(answer), AppearanceFixture.measureLook("space-3"));
      expect(getComputedStyle(line).borderInlineStartWidth).toBe("0px");
      expect(getComputedStyle(line).color).toBe(getComputedStyle(probe).color);
      const shownLook = noteLook(line);
      expect(shownLook.slice(0, 3)).toEqual(shownLook.slice(3));
      probe.remove();
    });

    it("shows a Sustain move note as the reply's first muted line at the label size, led by its glyph a small gap before its text from the answer's start edge, with no bar", async () => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Note, "Moved to Codex, Spare because Work reached its usage limit; new session with a handover", { source: "sustain" }),
        detail(1, DetailKind.Command, "> npm test\nok", { tool: "Bash" }),
        detail(2, DetailKind.Text, "Hi again.")
      ]));
      await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view")).toHaveLength(1));
      const answer = one(".nol-markdown-view");
      const reply = one("nol-message");
      const header = box(".nol-message-header");
      const toggle = box(".activity-label");
      const line = one(".sustain-note");
      const glyph = box(".sustain-note-glyph");
      const text = one(".sustain-note-text");
      const probe = element().appendChild(document.createElement("span"));
      probe.style.color = "var(--nol-text-muted)";
      probe.style.fontSize = "var(--nol-text-label)";
      probe.style.lineHeight = "var(--nol-line-label)";
      const look = (view: Element): string[] => [getComputedStyle(view).color, getComputedStyle(view).fontSize, getComputedStyle(view).lineHeight];
      const mark = line.getBoundingClientRect();

      expect(reply.contains(line)).toBe(true);
      expect(mark.top).toBeGreaterThanOrEqual(header.bottom);
      expect(toggle.bottom).toBeLessThanOrEqual(mark.top + 0.5);
      expect(answer.getBoundingClientRect().top).toBeGreaterThan(mark.bottom);
      AppearanceFixture.expectPixels(glyph.left, answer.getBoundingClientRect().left);
      AppearanceFixture.expectPixels(glyph.width, AppearanceFixture.measureLook("icon"));
      AppearanceFixture.expectPixels(glyph.top, mark.top);
      AppearanceFixture.expectPixels(textStart(text) - glyph.right, AppearanceFixture.measureLook("space-2"));
      AppearanceFixture.expectPixels(text.getBoundingClientRect().top, mark.top);
      expect(getComputedStyle(line).borderInlineStartWidth).toBe("0px");
      expect(look(text)).toEqual(look(probe));
      probe.remove();
    });

    it("draws Show handover in the link colour right after the note's text, and opened, the handover as a raised box under the note's text, its heading strong, its parts with the summary's line one under another and its closing line muted", async () => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Note, "Moved to Codex, Spare because Work reached its usage limit; new session with a handover.",
          { source: "sustain", handover: "Bob's chat so far", carried: ["Bob's first message, the original request",
            "Claude's last compaction summary, covering messages 1 to 3", "Messages 4 to 9 whole"],
            reads: "Codex reads what was left out with list-messages, as it reads any chat." }),
        detail(1, DetailKind.Command, "> npm test\nok", { tool: "Bash" }),
        detail(2, DetailKind.Text, "Hi again.")
      ]));
      await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view")).toHaveLength(1));
      const answer = one(".nol-markdown-view");
      const line = one(".sustain-note");
      const glyph = box(".sustain-note-glyph");
      const text = one(".sustain-note-text");
      const button = one(".sustain-handover-toggle");
      const probe = element().appendChild(document.createElement("div"));
      probe.style.color = forcedColors === "active" ? "LinkText" : "var(--nol-link)";
      probe.style.backgroundColor = "var(--nol-raised)";
      const words = document.createRange();
      words.setStart(text, 0);
      words.setEnd(text, 1);
      const start = answer.getBoundingClientRect().left;

      AppearanceFixture.expectPixels(glyph.left, start);
      AppearanceFixture.expectPixels(textStart(text) - glyph.right, AppearanceFixture.measureLook("space-2"));
      expect(button.getBoundingClientRect().left).toBeGreaterThan(words.getBoundingClientRect().left);
      expect(button.getBoundingClientRect().top).toBeGreaterThanOrEqual(line.getBoundingClientRect().top - 0.5);
      expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(line.getBoundingClientRect().bottom + 0.5);
      expect([getComputedStyle(button).color, getComputedStyle(button).fontSize, getComputedStyle(button).borderTopWidth])
        .toEqual([getComputedStyle(probe).color, getComputedStyle(text).fontSize, "0px"]);

      await click(button);
      const handover = one(".sustain-handover");
      const shown = handover.getBoundingClientRect();
      const style = getComputedStyle(handover);
      const heading = one(".sustain-handover-heading", handover);
      const parts = [...handover.querySelectorAll(".sustain-handover-part")].map(t => t.getBoundingClientRect());
      const reads = one(".sustain-handover-reads", handover);
      const tone = (name: string): string => {
        probe.style.color = `var(--nol-${name})`;
        return getComputedStyle(probe).color;
      };

      AppearanceFixture.expectPixels(shown.top - line.getBoundingClientRect().bottom, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(shown.left, textStart(text));
      expect(style.fontSize).toBe(getComputedStyle(answer).fontSize);
      expect(box(".activity-label").bottom).toBeLessThanOrEqual(line.getBoundingClientRect().top + 0.5);
      expect(answer.getBoundingClientRect().top).toBeGreaterThan(shown.bottom);
      AppearanceFixture.expectPixels(Number.parseFloat(style.borderTopWidth), AppearanceFixture.measureLook("border-width"));
      AppearanceFixture.expectPixels(Number.parseFloat(style.borderTopLeftRadius), AppearanceFixture.measureLook("radius-medium"));
      AppearanceFixture.expectPixels(Number.parseFloat(style.paddingTop), (AppearanceFixture.measureLook("space-2") + AppearanceFixture.measureLook("space-3")) / 2);
      AppearanceFixture.expectPixels(Number.parseFloat(style.paddingInlineStart), AppearanceFixture.measureLook("space-3"));
      expect(style.backgroundColor).toBe(getComputedStyle(probe).backgroundColor);
      AppearanceFixture.expectPixels(heading.getBoundingClientRect().top - shown.top, Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.paddingTop));
      AppearanceFixture.expectPixels(heading.getBoundingClientRect().left - shown.left, Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.paddingLeft));
      AppearanceFixture.expectPixels(Required.of(parts[0]).top - heading.getBoundingClientRect().bottom, AppearanceFixture.measureLook("space-1"));
      expect([...handover.querySelectorAll(".sustain-handover-part")].map(t => t.textContent)[1])
        .toBe("Claude's last compaction summary, covering messages 1 to 3");
      for (let index = 0; index < 2; index++) {
        const above = Required.of(parts[index]);
        const below = Required.of(parts[index + 1]);
        AppearanceFixture.expectPixels(below.top - above.bottom, AppearanceFixture.measureLook("space-1"));
        AppearanceFixture.expectPixels(below.left, heading.getBoundingClientRect().left);
      }
      AppearanceFixture.expectPixels(reads.getBoundingClientRect().top - Required.of(parts[2]).bottom, AppearanceFixture.measureLook("space-1"));
      expect([getComputedStyle(heading).color, getComputedStyle(reads).color, getComputedStyle(one(".sustain-handover-part", handover)).color])
        .toEqual([tone("text-strong"), tone("text-muted"), tone("text")]);
      expect(Number.parseInt(getComputedStyle(heading).fontWeight, 10)).toBeGreaterThan(Number.parseInt(getComputedStyle(reads).fontWeight, 10));
      probe.remove();
    });

    it("shows a chat's wake whose reply failed as a closed row of one label line, a pointer target's height to click, below the reply's header and its Activity line, from the answer's start edge, and its replies below it once opened", async () => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Note, `Received a message from "First".`,
          { source: "wakeReceived", wakeChatId: "c1", wakeReplies: [{ name: "Bob", status: MessageStatus.Failed, text: null }] }),
        detail(1, DetailKind.Command, "> npm test\nok", { tool: "Bash" }),
        detail(2, DetailKind.Text, "The tests passed.")
      ]));
      await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view")).toHaveLength(1));
      const rect = (selector: string): DOMRect => one(selector).getBoundingClientRect();
      const middle = (selector: string): number => rect(selector).top + rect(selector).height / 2;
      const target = AppearanceFixture.measureLook("pointer-target");
      const label = AppearanceFixture.measureLook("line-label");
      const closed = rect(".wake-line");

      expect(one("nol-message").contains(one(".wake-line"))).toBe(true);
      AppearanceFixture.expectPixels(closed.height, label);
      AppearanceFixture.expectPixels(Number.parseFloat(getComputedStyle(one(".wake-toggle"), "::before").height), target);
      expect(closed.top).toBeGreaterThanOrEqual(rect(".nol-message-header").bottom - 0.5);
      expect(rect(".activity-label").bottom).toBeLessThanOrEqual(closed.top + 0.5);
      AppearanceFixture.expectPixels(closed.left, rect(".nol-markdown-view").left);
      AppearanceFixture.expectPixels(rect(".wake-toggle").left, closed.left);
      expect(rect(".wake-chat").left).toBeGreaterThanOrEqual(rect(".wake-toggle").right);
      expect(rect(".wake-chevron").left).toBeGreaterThanOrEqual(rect(".wake-chat").right);
      for (const part of [".wake-chat", ".wake-chevron"])
        AppearanceFixture.expectPixels(middle(part), middle(".wake-toggle"));
      expect(getComputedStyle(one(".wake-chevron")).fontFamily).toBe(getComputedStyle(one(".run-chevron")).fontFamily);
      AppearanceFixture.expectPixels(rect(".wake-chevron").width, rect(".run-chevron").width);

      await click(one(".wake-toggle"));
      await Wait.until(() => expect(element().querySelector(".wake-replies")).not.toBeNull());
      AppearanceFixture.expectPixels(rect(".wake-line").height, label);
      expect(rect(".wake-replies").top).toBeGreaterThanOrEqual(rect(".wake-line").bottom - 0.5);
      AppearanceFixture.expectPixels(rect(".wake-replies").left, closed.left);
      expect(rect(".wake-replies").height).toBeGreaterThan(0);
      expect(rect(".activity-label").bottom).toBeLessThanOrEqual(closed.top + 0.5);
    });

    it.each([
      new WakeCase("subAgent", "x".repeat(200), "ended as completed", "Found 3 files.", "The sub-agent's summary"),
      new WakeCase("command", "Run the tests", "exited with code 1", "1 failed\n2 passed", "The task's last lines")
    ])("shows a $kind's wake as a closed row at the top of the reply it started, within the answer's width, opening to its text in a region named for it", async ({ kind, name, ending, text, label }) => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Note, "Woken when a sub-agent or background command of this chat ended.", { source: "wakeReceived", wakeTask: { kind, name, ending, text } }),
        detail(1, DetailKind.Text, "The tests passed.")
      ]));
      await Wait.until(() => expect(element().querySelectorAll(".nol-markdown-view")).toHaveLength(1));
      const rect = (selector: string): DOMRect => one(selector).getBoundingClientRect();
      const right = rect(".nol-markdown-view").right;

      expect(one("nol-message").contains(one(".wake-line"))).toBe(true);
      expect(one(".wake-toggle").textContent?.trim()).toBe(Resources.formatTaskWakeLabel(kind, name, ending));
      expect(rect(".wake-line").top).toBeGreaterThanOrEqual(rect(".nol-message-header").bottom - 0.5);
      AppearanceFixture.expectPixels(rect(".wake-toggle").left, rect(".nol-markdown-view").left);
      for (const part of [".wake-line", ".wake-toggle", ".wake-chevron"])
        expect(rect(part).right).toBeLessThanOrEqual(right + 0.5);
      expect(element().textContent).not.toContain("Woken when");

      await click(one(".wake-toggle"));
      await Wait.until(() => expect(element().querySelector(".wake-replies")).not.toBeNull());
      expect([one(".wake-replies").getAttribute("aria-label"), one(".wake-replies :is(.wake-reply-text, .nol-tool-call-output)").textContent?.trim()])
        .toEqual([label, text]);
      expect(rect(".wake-replies").right).toBeLessThanOrEqual(right + 0.5);
    });

    it.each([{ shape: "the person's message bubble", message: (): Message => SampleData.userMessage },
      { shape: "a reply's row", message: (): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps.slice(0, 1)) }])(
      "marks a found message on $shape with the jump mark, an accent tint one space-3 out around its avatar, name line and content with the medium corners, fading from whole to nothing in the flash's time, or a Highlight outline in forced colors",
      async ({ message }) => {
        render(message());
        const probe = document.createElement("div");
        probe.style.backgroundColor = "color-mix(in srgb, var(--nol-accent) 18%, transparent)";
        probe.style.outline = "calc(var(--nol-border-width) * 2) solid Highlight";
        element().append(probe);
        const tint = getComputedStyle(probe).backgroundColor;
        const highlight = getComputedStyle(probe).outlineColor;
        probe.remove();
        const row = one("nol-message");
        const markFrom = async (back: number): Promise<CSSAnimation[]> => {
          const held = document.createElement("style");
          held.textContent = "*, *::before, *::after { animation-play-state: paused !important; }";
          document.head.append(held);
          vi.useFakeTimers({ toFake: ["Date"] });
          try {
            fixture.componentRef.setInput("flashStart", new Date(Date.now() - back));
            await fixture.whenStable();
            await new Promise(resolve => requestAnimationFrame(resolve));
            const shown = row.getAnimations({ subtree: true }).filter((t): t is CSSAnimation => t instanceof CSSAnimation && t.animationName.endsWith("nol-teamrun-jump-mark")
              && t.effect instanceof KeyframeEffect && t.effect.target === row && t.effect.pseudoElement === "::after");
            for (const animation of shown)
              animation.pause();
            return shown;
          }
          finally {
            vi.useRealTimers();
            held.remove();
          }
        };
        const went = (animation: CSSAnimation | undefined): number => {
          const running = Required.of(animation);
          return Number(running.currentTime) - Number(Required.of(running.effect).getTiming().delay ?? 0);
        };
        const earlier = await markFrom(400);
        const gone = went(earlier[0]);
        fixture.componentRef.setInput("flashStart", null);
        await fixture.whenStable();
        const marks = await markFrom(0);
        const mark = Required.of(marks[0]);
        mark.effect?.updateTiming({ delay: 0 });
        mark.currentTime = 0;
        const drawn = getComputedStyle(row, "::after");
        const out = AppearanceFixture.measureLook("space-3");
        const rowBox = row.getBoundingClientRect();
        const content = box(".nol-message-content");
        const avatar = row.querySelector(".nol-message-avatar")?.getBoundingClientRect() ?? null;
        const named = row.classList.contains("nol-message-bubble") ? null
          : (row.querySelector(".nol-message-header .name-work") ?? row.querySelector(".nol-message-header .nol-message-time"))?.getBoundingClientRect() ?? null;
        const marked = [rowBox.top + Number.parseFloat(drawn.top), rowBox.right - Number.parseFloat(drawn.right), rowBox.bottom - Number.parseFloat(drawn.bottom),
          rowBox.left + Number.parseFloat(drawn.left)];

        expect([earlier.length, marks.length]).toEqual([1, 1]);
        expect(gone).toBeCloseTo(400);
        expect([mark.effect?.getComputedTiming().duration, element().getAnimations(), getComputedStyle(element()).outlineStyle])
          .toEqual([Resources.flashMilliseconds, [], "none"]);
        AppearanceFixture.expectPixels(Required.of(marked[0]), Math.min(content.top, avatar?.top ?? content.top, named?.top ?? content.top) - out);
        AppearanceFixture.expectPixels(Required.of(marked[1]), content.right + out);
        expect(Required.of(marked[2])).toBeGreaterThanOrEqual(content.bottom + out - 0.5);
        AppearanceFixture.expectPixels(Required.of(marked[3]), Math.min(content.left, avatar?.left ?? content.left) - out);
        AppearanceFixture.expectPixels(Number.parseFloat(drawn.borderTopLeftRadius), AppearanceFixture.measureLook("radius-medium"));
        expect(drawn.opacity).toBe("1");
        if (forcedColors === "active") {
          expect([drawn.outlineStyle, drawn.outlineColor]).toEqual(["solid", highlight]);
          AppearanceFixture.expectPixels(Number.parseFloat(drawn.outlineWidth), AppearanceFixture.measureLook("border-width") * 2);
        } else
          expect(drawn.backgroundColor).toBe(tint);
        mark.currentTime = Resources.flashMilliseconds - 1;
        expect(Number.parseFloat(getComputedStyle(row, "::after").opacity)).toBeLessThan(0.01);
      });

    it("puts a working reply's Stop at its name row's end above its text, with no Copy while it works, centred on its work line, its time on its name line, and offers Copy in place of Stop once it ends", async () => {
      const running = SampleData.withStatus(SampleData.reply, MessageStatus.Running, steps.slice(0, 2));
      render(running);
      await Wait.until(() => expect(element().querySelector("strong")).not.toBeNull(), MarkdownWait.coldImport);
      const stop = box(".nol-message-header .name-work .cancel");
      const time = box(".nol-message-header .nol-message-time");
      const content = box(".nol-message-content");

      expect([element().querySelector(".nol-message-copy"), element().querySelector(".nol-message-footer .cancel")]).toEqual([null, null]);
      AppearanceFixture.expectPixels(stop.right, content.right);
      AppearanceFixture.expectPixels(middleOf(stop), middleOf(box(".name-work")));
      expect([time.width > 0, stop.bottom <= content.top + 0.5, element().querySelectorAll(".nol-message-time").length]).toEqual([true, true, 1]);

      await show(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps.slice(0, 2)));
      expect([element().querySelector(".cancel"), footerEnd(), element().querySelectorAll(".nol-message-footer .nol-message-copy").length]).toEqual([null, ["stats"], 1]);
    });

    it("keeps a finished reply's Stop at its work line's end before its running chip, Copy and the stats button one space-1 after the line's words, all on one middle line, while a sub-agent runs, cancels the reply, and drops it once that ends", async () => {
      const agent = (status: SubAgentStatus): MessageDetail =>
        detail(1, DetailKind.SubAgent, "Explore", new SubAgent("t1", null, "Explore", null, status, true).toJson());
      const finished = measured(MessageStatus.Completed, everyFigure);
      const running = SampleData.withStatus(finished, MessageStatus.Completed, [...finished.details, agent(SubAgentStatus.Running)]);
      context.answer(MethodName.MessageCancel, () => running.toJson());
      render(running);
      await fixture.whenStable();
      const ends = [...element().querySelectorAll(".nol-message-footer-end > *")]
        .map(t => t.classList.contains("stats-button") ? "stats" : t.classList.contains("cancel") ? "cancel" : t.className);
      const stats = box(statsSelector);
      const copy = box(".nol-message-footer .nol-message-copy");
      const words = box(".name-work :is(.activity-toggle, .activity-label)");
      const stop = box(".nol-message-header .name-work .cancel");
      const chip = box(".nol-message-header .nol-teamrun-running-tasks");
      const content = box(".nol-message-content");

      expect(ends).toEqual(["stats"]);
      AppearanceFixture.expectPixels(copy.left - words.right, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(stats.left, copy.right);
      AppearanceFixture.expectPixels(stop.right, box(".name-work").right);
      expect([stats.right <= stop.left + 0.5, stop.right <= chip.left + 0.5, chip.right <= content.right + 0.5, stop.bottom <= content.top + 0.5])
        .toEqual([true, true, true, true]);
      AppearanceFixture.expectPixels(middleOf(stats), middleOf(stop));
      AppearanceFixture.expectPixels(middleOf(copy), middleOf(stop));

      await click(one(".nol-message-header .name-work .cancel"));
      await Wait.until(() => expect(context.parametersOf(MethodName.MessageCancel)).toEqual(new MessageIdParams(running.id).toJson()));
      await show(SampleData.withStatus(finished, MessageStatus.Completed, [...finished.details, agent(SubAgentStatus.Stopped)]));
      expect([element().querySelector(".cancel"), footerEnd()]).toEqual([null, ["stats"]]);
    });

    it.each([true, false].flatMap(isLastTextOnly => ["320px", "900px"].flatMap(width => [MessageStatus.Completed, MessageStatus.Interrupted, MessageStatus.Failed]
      .flatMap(ended => ["one task", "three tasks", "a sub-agent", "a task and a sub-agent"].map(work => [isLastTextOnly, width, ended, work] as const)))))(
      "keeps a reply's running chip at its name row's end as it works and once it ends, with only the last text shown: %s, %s wide, ended %s, with %s", async (isLastTextOnly, width, ended, work) => {
        const finished = measured(MessageStatus.Completed, everyFigure);
        const count = work === "three tasks" ? 3 : work === "a sub-agent" ? 0 : 1;
        const tasks = Array.from({ length: count }, (_, index) =>
          new BackgroundTask(`t${index}`, "c1", finished.id, "codex", `run ${index}`, BackgroundTaskStatus.Running, null, SampleData.timestamp, null, ""));
        const agent = new SubAgent("s1", null, "Explore", null, work.endsWith("a sub-agent") ? SubAgentStatus.Running : SubAgentStatus.Stopped, true);
        const details = [...finished.details, detail(1, DetailKind.SubAgent, "Explore", agent.toJson())];
        context.changeSetting(Resources.showLastTextOnlySetting, isLastTextOnly);
        context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks));
        const store = BackgroundTaskStoreService.of(context);
        store.watch("c1");
        await Wait.until(() => expect(store.tasksOf("c1")).toHaveLength(count));
        const edges = (): readonly number[] => [box(".nol-teamrun-running-tasks").left, box(".nol-teamrun-running-tasks").right, box(".nol-message-header").right];

        render(SampleData.withStatus(finished, MessageStatus.Running, details));
        element().style.width = width;
        await fixture.whenStable();
        const working = edges();
        await show(SampleData.withStatus(finished, ended, details));
        const done = edges();

        for (const [left, right, end] of [working, done]) {
          AppearanceFixture.expectPixels(Required.of(right), Required.of(end));
          AppearanceFixture.expectPixels(Required.of(left), Required.of(working[0]));
        }
      });

    it.each([[false, ["Time worked", "Time in background"]], [true, ["Time worked"]]])(
      "tells in its stats how long its background command went on after it, and nothing of what a command left: %s", async (isLeft, told) => {
        const started = Date.parse(SampleData.timestamp);
        const command = new BackgroundTask("t1", "c1", "m2", "codex", "npm start &", BackgroundTaskStatus.Ended, null, SampleData.timestamp,
          new Date(started + 600_000).toISOString(), "", null, false, null, null, isLeft);
        context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([command]));
        const store = BackgroundTaskStoreService.of(context);
        store.watch("c1");
        await Wait.until(() => expect(store.tasksOf("c1")).toHaveLength(1));
        render(measured(MessageStatus.Completed, everyFigure));
        await fixture.whenStable();

        expect(statRows(await openStats()).map(t => t.label).filter(t => t.startsWith("Time"))).toEqual(told);
      });

    it("puts Copy and the stats button on its name row one space-1 after its time, centred on it, above the answer, and opens the panel under the button, across it, inside the window", async () => {
      render(measured(MessageStatus.Completed, everyFigure));
      element().style.marginTop = "6rem";
      await fixture.whenStable();
      const copy = box(".nol-message-footer .nol-message-copy");
      const button = one(statsSelector).getBoundingClientRect();
      const answer = one(".nol-markdown-view p").getBoundingClientRect();
      const time = box(".nol-message-header .nol-message-time");

      expect([copy.width > 0, button.width > 0]).toEqual([true, true]);
      expect([copy.right <= button.left + 0.5, button.bottom <= answer.top + 0.5]).toEqual([true, true]);
      AppearanceFixture.expectPixels(copy.left - time.right, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(button.left - copy.right, 0);
      AppearanceFixture.expectPixels(middleOf(button), middleOf(time));
      AppearanceFixture.expectPixels(middleOf(copy), middleOf(time));
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      const opened = async (): Promise<DOMRect> => {
        const view = await openStats();
        await Wait.until(() => AppearanceFixture.expectPixels(view.getBoundingClientRect().top - one(statsSelector).getBoundingClientRect().bottom,
          AppearanceFixture.measureLook("space-2")));
        return view.getBoundingClientRect();
      };
      const inside = (shown: DOMRect): boolean[] => [shown.left >= 0, shown.top >= 0, shown.right <= window.innerWidth, shown.bottom <= window.innerHeight];

      await page.viewport(400, 800);
      try {
        const narrow = await opened();
        expect([...inside(narrow), narrow.width < AppearanceFixture.measureLook("popover-width")]).toEqual([true, true, true, true, true]);
        await click(statsButton());
        await page.viewport(640, 800);
        const shown = await opened();

        const button = one(statsSelector).getBoundingClientRect();
        expect([shown.left <= button.left + 0.5, shown.right >= button.right - 0.5]).toEqual([true, true]);
        expect(inside(shown)).toEqual([true, true, true, true]);
      }
      finally {
        await page.viewport(viewport.width, viewport.height);
      }
    });

    it("lines the panel's labels up at its padding, its figures at its end, and indents a part of a figure by 0.75rem", async () => {
      render(measured(MessageStatus.Completed, everyFigure));
      await fixture.whenStable();
      const view = await openStats();
      const shown = view.getBoundingClientRect();
      const inset = AppearanceFixture.measureLook("border-width") + AppearanceFixture.measureLook("space-3");
      const textStart = (cell: Element): number => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        return range.getBoundingClientRect().left;
      };
      const label = one(".stats-row:nth-child(1) dt", view);
      const part = one(".stats-row:nth-child(2) dt", view);
      const figure = one(".stats-row:nth-child(1) dd", view);

      AppearanceFixture.expectPixels(textStart(label), shown.left + inset);
      AppearanceFixture.expectPixels(textStart(part) - textStart(label), AppearanceFixture.measureLook("space-3"));
      AppearanceFixture.expectPixels(figure.getBoundingClientRect().right, shown.right - inset);
      AppearanceFixture.expectPixels(one(".stats-row:nth-child(2) dd", view).getBoundingClientRect().top - figure.getBoundingClientRect().bottom, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(middleOf(label.getBoundingClientRect()), middleOf(figure.getBoundingClientRect()));
      if (forcedColors === "none")
        expect(getComputedStyle(label).color).not.toBe(getComputedStyle(figure).color);
    });

    it("closes the panel on Escape, giving focus back to the button, and on a press outside it", async () => {
      render(measured(MessageStatus.Completed, null));
      await fixture.whenStable();
      const view = await openStats();
      await Wait.until(() => expect(document.activeElement).toBe(view));

      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(panel()).toBeNull());
      expect([document.activeElement, statsButton()?.getAttribute("aria-expanded")]).toEqual([statsButton(), "false"]);
      await openStats();
      const outside = await Wait.until(() => one(".nol-message-content p"), MarkdownWait.coldImport);
      outside.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      outside.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await fixture.whenStable();
      await Wait.until(() => expect(panel()).toBeNull());
    });

    it("keeps the tools shown while the panel opened from the keyboard holds the focus, and after Escape, and hides it once the focus leaves", async () => {
      render(measured(MessageStatus.Completed, everyFigure));
      await fixture.whenStable();
      const footer = one(".nol-message-footer");
      const opacity = (): string => getComputedStyle(footer).opacity;
      const settled = (): Promise<void> => Wait.until(() => expect(footer.getAnimations()).toHaveLength(0));
      await userEvent.unhover(one(".nol-message"));
      await Wait.until(() => expect(opacity()).toBe("0"));

      one(statsSelector).focus();
      await userEvent.keyboard("{Enter}");
      const view = await Wait.until(() => one(panelSelector, document));
      await Wait.until(() => expect(document.activeElement).toBe(view));
      expect(document.querySelectorAll(".nol-message:is(:hover, :focus-within)")).toHaveLength(0);
      await settled();
      expect(opacity()).toBe("1");

      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(panel()).toBeNull());
      await settled();
      expect([document.activeElement, opacity()]).toEqual([statsButton(), "1"]);

      one(statsSelector).blur();
      await Wait.until(() => expect(opacity()).toBe("0"));
    });

    it("marks a sent message's attachment and a reply's file links with the file's type mark, an icon-sized box centred on the name's first line just before it", async () => {
      await Wait.until(() => expect(store().loaded()).toBe(true));
      await store().selectConversation("c1");
      const rect = (target: Element): DOMRect => target.getBoundingClientRect();
      const firstLine = (target: Element): DOMRect => {
        const range = document.createRange();
        range.selectNodeContents(target);
        return Required.of(range.getClientRects()[0]);
      };
      const lineMiddleOf = (name: Element): number => {
        const probe = document.createElement("span");
        probe.style.cssText = "display: inline-block; width: 0; height: 1lh; vertical-align: top";
        name.prepend(probe);
        const line = rect(probe);
        probe.remove();
        return middleOf(line);
      };
      const expectMark = (badge: HTMLElement | null, name: Element, gap: string): void => {
        expect(badge?.getAttribute("aria-hidden")).toBe("true");
        const shownBadge = Required.of(badge);
        AppearanceFixture.expectPixels(rect(shownBadge).width, AppearanceFixture.measureLook("icon"));
        AppearanceFixture.expectPixels(rect(shownBadge).height, AppearanceFixture.measureLook("icon"));
        AppearanceFixture.expectPixels(middleOf(rect(shownBadge)), lineMiddleOf(name));
        AppearanceFixture.expectPixels(firstLine(name).left - rect(shownBadge).right, AppearanceFixture.measureLook(gap));
      };

      render(new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "Here are the notes.")], null,
        SampleData.timestamp, null, SampleData.timestamp, [new MessageAttachment("notes.txt", "text/plain", 2048, "D:/data/attachments/notes.txt")]));
      await Wait.until(() => expect(element().querySelector(".attached-file-name")).not.toBeNull(), MarkdownWait.coldImport);
      const name = Required.of(element().querySelector(".attached-file-name"));
      const attachment = Required.of(name.closest("button"));
      expectMark(attachment.querySelector("nol-file-badge"), name, "space-2");
      AppearanceFixture.expectPixels(rect(Required.of(attachment.querySelector("nol-file-badge"))).left - rect(attachment).left,
        Number.parseFloat(getComputedStyle(attachment).paddingInlineStart) + Number.parseFloat(getComputedStyle(attachment).borderInlineStartWidth));
      expect(attachment.getAttribute("aria-label") ?? ShownText.of(attachment)).toContain("notes.txt");

      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
        [detail(0, DetailKind.Text, "[src/b.ts](src/b.ts) starts this line, and [the code](src/a.ts:42) sits in it.")]));
      const links = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>("a.nol-markdown-file-link")];
      await Wait.until(() => expect(links()).toHaveLength(2), MarkdownWait.coldImport);
      const paragraph = Required.of(Required.of(links()[0]).closest("p"));
      for (const link of links()) {
        const badge = link.querySelector<HTMLElement>("nol-file-badge");
        expectMark(badge, Required.of(link.querySelector(".nol-markdown-file-text")), "space-1");
        AppearanceFixture.expectPixels(rect(Required.of(badge)).left, rect(link).left);
      }
      expect(links().map(t => ShownText.of(t))).toEqual(["src/b.ts", "the code"]);
      AppearanceFixture.expectPixels(rect(Required.of(links()[0])).left, rect(paragraph).left);

      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, "Here's my plan."),
        detail(1, DetailKind.Plan, "Move the cache", new ReplyPlan([], null, "Move [the cache](src/cache.ts) first.").toJson())]));
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header")).not.toBeNull(), MarkdownWait.coldImport);
      await click(element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header"));
      const planLink = (): HTMLElement | null => element().querySelector<HTMLElement>("nol-teamrun-plan-card a.nol-markdown-file-link");
      await Wait.until(() => expect(planLink()).not.toBeNull(), MarkdownWait.coldImport);
      const shownPlanLink = Required.of(planLink());
      expectMark(shownPlanLink.querySelector("nol-file-badge"), Required.of(shownPlanLink.querySelector(".nol-markdown-file-text")), "space-1");
      expect(ShownText.of(shownPlanLink)).toBe("the cache");
      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
    });
  });

  describe("under forced colours and at 200% zoom", () => {
    const settle = async (): Promise<void> => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const parts: readonly ControlPartCase[] = [
      new ControlPartCase("finished reply with its steps open and the files it edited", async () => {
        render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, steps));
        await Wait.until(() => expect([...element().querySelectorAll(".nol-markdown-view")].at(-1)?.textContent?.trim()).toBe("Done."), MarkdownWait.coldImport);
        await click(element().querySelector(".run-toggle"));
        await Wait.until(() => expect([element().querySelector("nol-teamrun-activity-block"), element().querySelector("nol-teamrun-edited-files")]).not.toContain(null));
      }),
      new ControlPartCase("running reply with its plan open", async () => {
        render(planReply(planned(PlanStepStatus.Completed, PlanStepStatus.InProgress, PlanStepStatus.Pending)));
        await Wait.until(() => expect(element().textContent).toContain("Done."), MarkdownWait.coldImport);
        await click(element().querySelector<HTMLButtonElement>("nol-teamrun-plan-card .header"));
        await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header")?.getAttribute("aria-expanded")).toBe("true"));
      }),
      new ControlPartCase("waiting reply's request and question", async () => {
        await openConversation();
        render(awaiting());
        context.emit(EventName.ApprovalCreated, question().toJson());
        await Wait.until(() => expect([cards().length, element().querySelectorAll("nol-teamrun-question-card").length]).toEqual([1, 1]));
        await settle();
      }),
      new ControlPartCase("plan waiting for approval", async () => {
        await planningChat();
        render(awaitingPlan());
        await Wait.until(() => expect(approveButton()).not.toBeNull());
        await settle();
      }),
      new ControlPartCase("person's message with an attachment and a link", async () => {
        render(new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, "See [the docs](https://example.com/docs).")], null,
          SampleData.timestamp, null, SampleData.timestamp, [new MessageAttachment("notes.txt", "text/plain", 2048, "D:/data/attachments/notes.txt")]));
        await Wait.until(() => expect(element().querySelector(".nol-message-content a")).not.toBeNull(), MarkdownWait.coldImport);
      }, [".nol-file-badge:has(> .material-symbols-rounded)"])
    ];

    it.each(parts)("keeps every control, state and focus ring in a $name visible under forced colours", async ({ open }) => {
      await open();
      expect(await AccessibilityFixture.expectVisibleForcedAsync(element())).toBeGreaterThan(0);
    });

    it.each(parts)("neither cuts, crosses nor loses a control in a $name at 200% zoom", async ({ open, iconOnly }) => {
      await open();
      await AccessibilityFixture.expectFitsZoomedAsync(element(), settle, iconOnly);
    });

    it("keeps a finished reply's stats panel whole at 200% zoom and visible under forced colours", async () => {
      render(measured(MessageStatus.Completed, everyFigure));
      const view = await AccessibilityFixture.zoomedAsync(async () => {
        const opened = await openStats();
        await AccessibilityFixture.expectFitsZoomedAsync(opened, settle);
        return opened;
      });

      expect([statRows(view).length > 0, panel()]).toEqual([true, view]);
      await AccessibilityFixture.expectVisibleForcedAsync(view);
    });
  });
  describe("with link references", () => {
    const pullUrl = "https://github.com/octocat/hello-world/pull/42";
    const issueUrl = "https://github.com/octocat/hello-world/issues/7";
    const repositoryUrl = "https://github.com/octocat/hello-world";
    const workItemUrl = "https://dev.azure.com/octo/hello/_workitems/edit/12";
    const branchUrl = `${FakeGitLinkReferences.hostScheme}create-branch?item=12`;
    const icon = new LinkReferenceImage(
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGNoCrgPRwzEcQC6IhsRLJyGqgAAAABJRU5ErkJggg==");
    const replyText = `It closes ${pullUrl} and [the README issue](${issueUrl}), as https://example.com/a says.`;
    const chipTexts = ["octocat/hello-world#42 · Fix the greeting", "octocat/hello-world#7 · Add a README"];
    const longTitle = "Show in specs that no provider's model list takes longer than the window's first paint to arrive, on every platform and in every theme";
    const open = new LinkReferenceState("Open", new LinkReferenceColor("#1A7F37", "#1A7F3724"), new LinkReferenceColor("#3FB950", "#3FB9502E"));
    const known = new Map([
      [pullUrl, new LinkReference("octocat/hello-world#42", "Pull request", icon,
        { state: open, title: "Fix the greeting", location: "octocat/hello-world #42", itemHref: pullUrl, locationHref: repositoryUrl })],
      [issueUrl, new LinkReference("octocat/hello-world#7", "Issue", icon,
        { state: open, title: "Add a README", location: "octocat/hello-world #7", itemHref: issueUrl, locationHref: repositoryUrl })],
      [workItemUrl, new LinkReference("hello#12", "Work item", icon,
        { state: open, title: "Greet in French", location: "octo/hello #12", itemHref: workItemUrl,
          action: new LinkReferenceAction("Create a branch", branchUrl) })]
    ]);
    const marks = new Map([["octocat/hello-world#42", pullUrl], ["octocat/hello-world#7", issueUrl]]);
    const reply = (text: string = replyText): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [detail(0, DetailKind.Text, text)]);
    const own = (text: string = replyText): Message => new Message("m5", "c1", 4, MessageAuthor.User, null, MessageStatus.Completed, [detail(0, DetailKind.Text, text)], null,
      SampleData.timestamp, null, SampleData.timestamp);
    const chips = (): HTMLAnchorElement[] => [...element().querySelectorAll<HTMLAnchorElement>("a.nol-link-reference-chip")];
    const plainLinks = (): string[] => [...element().querySelectorAll("a.nol-markdown-link:not(.nol-link-reference-chip)")].map(t => Required.of(t.textContent).trim());
    const card = (): HTMLElement | null => document.querySelector<HTMLElement>("nol-link-reference-card");
    const messageCard = (): HTMLElement | null => element().querySelector<HTMLElement>(".link-card nol-link-reference-card");
    const cardTitle = (): string | undefined => messageCard()?.querySelector(".nol-link-reference-card-title")?.textContent?.trim();
    let source: FakeLinkReferenceSource;
    let references: FakeGitLinkReferences;
    let withdraw: () => void;

    beforeEach(async () => {
      source = new FakeLinkReferenceSource(known, marks);
      references = new FakeGitLinkReferences(source);
      withdraw = GitLinkReferences.provide(references);
      await Wait.until(() => expect(store().folderOf("c1")).toBe(SampleData.project.rootPath));
    });

    afterEach(() => {
      withdraw();
    });

    it("draws a reply's links the chat's link references know as chips with their reference and title, and leaves other links plain", async () => {
      render(reply());

      await Wait.until(() => expect(chips().map(t => t.textContent?.trim())).toEqual(chipTexts), MarkdownWait.coldImport);
      expect([plainLinks(), chips().map(t => t.getAttribute("href"))]).toEqual([["https://example.com/a"], [pullUrl, issueUrl]]);
    });

    it("asks for the link references of the chat's folder, and of no folder for a reply in a chat without one", async () => {
      render(reply());
      await Wait.until(() => expect(chips()).toHaveLength(2), MarkdownWait.coldImport);
      expect([...new Set(references.folders)]).toEqual([SampleData.project.rootPath]);
      fixture.destroy();
      references.folders.length = 0;

      render(SampleData.withStatus(new Message("r9", "c9", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [detail(0, DetailKind.Text, replyText)]));

      await Wait.until(() => expect(chips().map(t => t.textContent?.trim())).toEqual(chipTexts), MarkdownWait.coldImport);
      expect([...new Set(references.folders)]).toEqual([null]);
    });

    it("shows the item's card under a reply that's only its link, and opens the card's links through the app's link path", async () => {
      render(reply(` ${pullUrl}\n`));

      await Wait.until(() => expect(cardTitle()).toBe("Fix the greeting"), MarkdownWait.coldImport);
      Required.of(messageCard()?.querySelector<HTMLElement>(".nol-link-reference-card-title a")).click();
      await Wait.until(() => expect(context.links).toEqual([pullUrl]));
    });

    it("opens no hover card from the chip of an item's or a file's link whose card shows under the message, and opens one from a chip in a longer reply",
      async () => {
      const hovered = "nol-link-reference-card:not(.nol-link-reference-card-in-message)";
      context.answer(MethodName.LinkedFileRead, u => new LinkedFile("ARCHITECTURE.md", "repo/documents", "# Architecture", SampleData.timestamp,
        LinkedFileReadParams.fromJson(u).path).toJson());
      render(reply(pullUrl));
      await Wait.until(() => expect(cardTitle()).toBe("Fix the greeting"), MarkdownWait.coldImport);
      await Wait.until(() => expect(chips()).toHaveLength(1));
      KeyboardFocus.on(Required.of(chips()[0]));
      const onItem = [document.activeElement === chips()[0], document.querySelectorAll(hovered).length];
      fixture.destroy();
      render(reply("[the architecture](documents/ARCHITECTURE.md)"));
      await Wait.until(() => expect(cardTitle()).toBe("ARCHITECTURE.md"), MarkdownWait.coldImport);
      await Wait.until(() => expect(chips()).toHaveLength(1));
      KeyboardFocus.on(Required.of(chips()[0]));
      const onFile = [document.activeElement === chips()[0], document.querySelectorAll(hovered).length];
      fixture.destroy();
      render(reply());
      await Wait.until(() => expect(chips()).toHaveLength(2), MarkdownWait.coldImport);

      KeyboardFocus.on(Required.of(chips()[0]));

      await Wait.until(() => expect(document.querySelectorAll(hovered)).toHaveLength(1));
      expect([onItem, onFile]).toEqual([[true, 0], [true, 0]]);
    });

    it("hands a card's link of a Git host's own to Git with the chat's folder, and to the window in a chat without one", async () => {
      render(reply(workItemUrl));
      await Wait.until(() => expect(cardTitle()).toBe("Greet in French"), MarkdownWait.coldImport);
      Required.of(messageCard()?.querySelector<HTMLElement>(".nol-link-reference-card-action")).click();
      await Wait.until(() => expect(references.opened).toEqual([`${SampleData.project.rootPath} ${branchUrl}`]));
      expect(context.links).toEqual([]);
      fixture.destroy();

      render(SampleData.withStatus(new Message("r9", "c9", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [detail(0, DetailKind.Text, workItemUrl)]));
      await Wait.until(() => expect(cardTitle()).toBe("Greet in French"), MarkdownWait.coldImport);
      Required.of(messageCard()?.querySelector<HTMLElement>(".nol-link-reference-card-action")).click();

      await Wait.until(() => expect(context.links).toEqual([branchUrl]));
      expect(references.opened).toEqual([`${SampleData.project.rootPath} ${branchUrl}`]);
    });

    it("shows the item's card under a person's message that's only its link, in the card's look for a message, with no stroke around it but its own fill", async () => {
      render(own(issueUrl));

      await Wait.until(() => expect(cardTitle()).toBe("Add a README"), MarkdownWait.coldImport);
      const shown = getComputedStyle(Required.of(messageCard()));
      expect([messageCard()?.classList.contains("nol-link-reference-card-in-message"), shown.borderTopColor.endsWith(", 0)") || shown.borderTopColor === "transparent",
        shown.backgroundColor.endsWith(", 0)")]).toEqual([true, true, false]);
    });

    it("shows no card under a message with more than one link's text, with a link no reference knows, or with a link whose read fails", async () => {
      render(reply());
      await Wait.until(() => expect(chips()).toHaveLength(2), MarkdownWait.coldImport);
      expect(element().querySelector(".link-card")).toBeNull();
      fixture.destroy();
      render(reply("https://example.com/a"));
      await Wait.until(() => expect(plainLinks()).toEqual(["https://example.com/a"]), MarkdownWait.coldImport);
      expect(element().querySelector(".link-card")).toBeNull();
      fixture.destroy();
      render(reply(pullUrl));
      await Wait.until(() => expect(messageCard()).not.toBeNull(), MarkdownWait.coldImport);

      source.fail(pullUrl);

      await Wait.until(() => expect(element().querySelector(".link-card")).toBeNull());
    });

    it("leaves every link plain when no hosting module gives link references", async () => {
      withdraw();
      render(reply());

      await Wait.until(() => expect(plainLinks()).toEqual([pullUrl, "the README issue", "https://example.com/a"]), MarkdownWait.coldImport);
      expect(chips()).toEqual([]);
    });

    it("draws a reply's link to a file in the chat's folder as its chip, shows its card under a reply that's only that link, opens the file from the card,"
      + " and shows the file's folder in the file manager from the card's place", async () => {
      context.answer(MethodName.LinkedFileRead, u => new LinkedFile("ARCHITECTURE.md", "repo/documents", "# Architecture", SampleData.timestamp,
        LinkedFileReadParams.fromJson(u).path).toJson());
      context.answer(MethodName.LinkedFolderList, t => new LinkedPaths(LinkedPaths.fromJson(t).paths.filter(u => u === "D:\\repo\\documents")).toJson());
      render(reply("[the architecture](documents/ARCHITECTURE.md)"));

      await Wait.until(() => expect(cardTitle()).toBe("ARCHITECTURE.md"), MarkdownWait.coldImport);
      expect(chips().map(t => t.textContent?.trim())).toEqual(["repo/documents · ARCHITECTURE.md"]);
      Required.of(messageCard()?.querySelector<HTMLElement>(".nol-link-reference-card-title a")).click();
      await Wait.until(() => expect(context.openedFiles).toEqual(["D:\\repo\\documents/ARCHITECTURE.md"]));
      const place = Required.of(messageCard()?.querySelector<HTMLAnchorElement>(".nol-link-reference-card-location a"));
      place.click();

      await Wait.until(() => expect(context.shownInFolder).toEqual(["D:\\repo\\documents"]));
      expect([place.textContent?.trim(), place.tabIndex, context.openedFiles, context.links])
        .toEqual(["repo/documents", 0, ["D:\\repo\\documents/ARCHITECTURE.md"], []]);
    });

    it("opens a menu of Open and the system's folder item on a right-click on a file's chip or its card's place, and none on a web link's chip or"
      + " a plain link", async () => {
      context.answer(MethodName.LinkedFileRead, u => new LinkedFile("ARCHITECTURE.md", "repo/documents", "# Architecture", SampleData.timestamp,
        LinkedFileReadParams.fromJson(u).path).toJson());
      context.answer(MethodName.LinkedFolderList, t => new LinkedPaths(LinkedPaths.fromJson(t).paths.filter(u => u === "D:\\repo\\documents")).toJson());
      render(reply("[the architecture](documents/ARCHITECTURE.md)"));
      await Wait.until(() => expect(cardTitle()).toBe("ARCHITECTURE.md"), MarkdownWait.coldImport);

      RightClick.on(Required.of(chips()[0]));
      await Wait.until(() => expect(RightClick.menuRows()).toEqual([Resources.fileMenuOpenLabel, FolderShowLabel.of(navigator.platform)]));
      Required.of(document.querySelector<HTMLElement>(".nol-teamrun-file-menu-show")).click();
      await Wait.until(() => expect(context.shownInFolder).toEqual(["D:\\repo\\documents/ARCHITECTURE.md"]));
      await Wait.until(() => expect(RightClick.menuRows()).toEqual([]));
      RightClick.on(Required.of(messageCard()?.querySelector<HTMLElement>(".nol-link-reference-card-location a")));
      await Wait.until(() => expect(RightClick.menuRows()).toEqual([Resources.fileMenuOpenLabel, FolderShowLabel.of(navigator.platform)]));
      Required.of(document.querySelector<HTMLElement>(".nol-teamrun-file-menu-open")).click();
      await Wait.until(() => expect(context.shownInFolder).toEqual(["D:\\repo\\documents/ARCHITECTURE.md", "D:\\repo\\documents"]));
      fixture.destroy();
      render(reply());
      await Wait.until(() => expect(chips().map(t => t.textContent?.trim())).toEqual(chipTexts), MarkdownWait.coldImport);

      RightClick.on(Required.of(chips()[0]));
      RightClick.on(Required.of(element().querySelector<HTMLElement>("a.nol-markdown-link:not(.nol-link-reference-chip)")));

      expect([RightClick.menuRows(), context.openedFiles, context.shownInFolder.length]).toEqual([[], [], 2]);
    });

    it("draws no file chip or card in a person's own message, and no card under a reply that's only a link to a web page Git doesn't know", async () => {
      context.answer(MethodName.LinkedFileRead, u => new LinkedFile("ARCHITECTURE.md", "repo/documents", "# Architecture", SampleData.timestamp,
        LinkedFileReadParams.fromJson(u).path).toJson());
      render(own("[the architecture](documents/ARCHITECTURE.md)"));
      await Wait.until(() => expect(element().textContent).toContain("the architecture"), MarkdownWait.coldImport);
      expect([chips(), element().querySelector(".link-card")]).toEqual([[], null]);
      fixture.destroy();

      render(reply("[a page](https://example.com/a)"));

      await Wait.until(() => expect(plainLinks()).toEqual(["a page"]), MarkdownWait.coldImport);
      expect(element().querySelector(".link-card")).toBeNull();
    });

    it("turns a chip back into the link as written when its read fails", async () => {
      render(reply());
      await Wait.until(() => expect(chips().map(t => t.textContent?.trim())).toEqual(chipTexts), MarkdownWait.coldImport);

      source.fail(pullUrl);

      await Wait.until(() => expect(chips().map(t => t.textContent?.trim())).toEqual([chipTexts[1]]));
      expect(plainLinks()).toEqual([pullUrl, "https://example.com/a"]);
    });

    it("leaves every link plain when the chat's link references know none of them", async () => {
      withdraw();
      withdraw = GitLinkReferences.provide(new FakeGitLinkReferences(new FakeLinkReferenceSource()));
      render(reply());

      await Wait.until(() => expect(plainLinks()).toEqual([pullUrl, "the README issue", "https://example.com/a"]), MarkdownWait.coldImport);
      expect(chips()).toEqual([]);
    });

    it("draws links in a finished sub-agent's text that woke the reply as chips, and opens them through the app's link path", async () => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.Note, "Started when the sub-agent Explore ended.", { source: "wakeReceived",
          wakeTask: { kind: "subAgent", name: "Explore", ending: "ended as completed", text: replyText } })
      ]));
      await click(one(".wake-toggle"));

      await Wait.until(() => expect(chips().map(t => t.textContent?.trim())).toEqual(chipTexts), MarkdownWait.coldImport);
      expect([plainLinks(), chips().every(t => !Object.isNull(t.closest(".wake-reply-markdown")))]).toEqual([["https://example.com/a"], true]);
      Required.of(chips()[1]).click();

      await Wait.until(() => expect(context.links).toEqual([issueUrl]));
    });

    it("draws links in a finished sub-agent's result as chips, and opens them through the app's link path", async () => {
      render(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        detail(0, DetailKind.SubAgent, "Explore the parser",
          new SubAgent("ta", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Completed, false, 3, 1200).toJson()),
        detail(1, DetailKind.Note, replyText, { toolUseId: "ta" })
      ]));
      await click(element().querySelector(".run-toggle"));
      await click(element().querySelector(".calls > li > button.call-row"));

      await Wait.until(() => expect(chips().map(t => t.textContent?.trim())).toEqual(chipTexts), MarkdownWait.coldImport);
      expect([plainLinks(), chips().every(t => !Object.isNull(t.closest(".sub-agent-output")))]).toEqual([["https://example.com/a"], true]);
      Required.of(chips()[1]).click();

      await Wait.until(() => expect(context.links).toEqual([issueUrl]));
    });

    it("draws a reference the chat's link references find in a reply's text as a chip, and leaves one in code as written", async () => {
      render(reply("Merged octocat/hello-world#42; see `octocat/hello-world#7`."));

      await Wait.until(() => expect(chips().map(t => t.textContent?.trim())).toEqual([chipTexts[0]]), MarkdownWait.coldImport);
      expect([chips().map(t => t.getAttribute("href")), element().querySelector(".nol-markdown-view code")?.textContent])
        .toEqual([[pullUrl], "octocat/hello-world#7"]);
    });

    it("opens the item through the app's link path when its chip is clicked", async () => {
      render(reply());
      await Wait.until(() => expect(chips()).toHaveLength(2), MarkdownWait.coldImport);

      chips()[1]?.click();

      await Wait.until(() => expect(context.links).toEqual([issueUrl]));
    });

    it("opens each part of a reference's card through the app's link path", async () => {
      render(reply());
      await Wait.until(() => expect(chips().map(t => t.textContent?.trim())).toEqual(chipTexts), MarkdownWait.coldImport);
      const parts = async (): Promise<HTMLAnchorElement[]> => {
        Required.of(chips()[0]).dispatchEvent(new PointerEvent("pointerenter"));
        await Wait.until(() => expect(card()?.querySelector(".nol-link-reference-card-title a") ?? null).not.toBeNull(), MarkdownWait.coldImport);
        return [...Required.of(card()).querySelectorAll<HTMLAnchorElement>("a.nol-link-reference-card-link")];
      };
      const pages = (await parts()).map(t => t.getAttribute("href"));
      Required.of(chips()[0]).dispatchEvent(new PointerEvent("pointerdown"));
      await Wait.until(() => expect(card()).toBeNull());

      for (let index = 0; index < pages.length; index++) {
        Required.of((await parts())[index]).click();
        await Wait.until(() => expect(card()).toBeNull());
      }

      expect([pages.includes(pullUrl), pages.includes(repositoryUrl)]).toEqual([true, true]);
      expect(context.links).toEqual(pages);
    });

    it("draws the person's own links as the same chips as a reply's, and copies the message with its links as typed", async () => {
      render(own());

      await Wait.until(() => expect(chips().map(t => t.textContent?.trim())).toEqual(chipTexts), MarkdownWait.coldImport);
      expect([plainLinks(), chips().map(t => t.getAttribute("href")), chips().every(t => !Object.isNull(t.closest(".nol-message-content")))])
        .toEqual([["https://example.com/a"], [pullUrl, issueUrl], true]);
      await click(one(".nol-message-copy"));
      await Wait.until(() => expect(clipboard().texts).toEqual([replyText]));
    });

    it("keeps the person's own chips inside their text column, a long title cut at the kit's chip width, their parts centred on the line", async () => {
      withdraw();
      const longPull = new LinkReference("octocat/hello-world#42", "Pull request", icon,
        { state: open, title: longTitle, location: "octocat/hello-world #42", itemHref: pullUrl, locationHref: repositoryUrl });
      source = new FakeLinkReferenceSource(new Map([...known, [pullUrl, longPull]]), marks);
      references = new FakeGitLinkReferences(source);
      withdraw = GitLinkReferences.provide(references);
      render(own(`It closes ${issueUrl} and ${pullUrl} today.`));
      await Wait.until(() => expect(chips().map(t => t.textContent?.includes("·"))).toEqual([true, true]), MarkdownWait.coldImport);
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const chipWidth = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nol-reference-chip-max-width"));
      const column = one(".nol-message-content");
      const style = getComputedStyle(column);
      const outer = column.getBoundingClientRect();
      const inner = new PixelSpan(outer.left + Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.borderLeftWidth),
        outer.right - Number.parseFloat(style.paddingRight) - Number.parseFloat(style.borderRightWidth));
      const issueChip = Required.of(chips()[0]);
      const pullChip = Required.of(chips()[1]);
      const before = document.createRange();
      before.setStart(Required.of(issueChip.closest("p")), 0);
      before.setEndBefore(issueChip);
      const line = before.getBoundingClientRect();
      const parts = [".nol-link-reference-chip-icon", ".nol-link-reference-chip-text"].map(t => one(t, issueChip).getBoundingClientRect());
      const pullText = one(".nol-link-reference-chip-text", pullChip);

      expect([issueChip, pullChip].map(t => t.getBoundingClientRect()).map(t => [t.left >= inner.start - 0.5, t.right <= inner.end + 0.5]))
        .toEqual([[true, true], [true, true]]);
      expect(pullChip.getBoundingClientRect().width / rem).toBeCloseTo(chipWidth, 2);
      expect([getComputedStyle(pullText).textOverflow, pullText.scrollWidth > pullText.clientWidth]).toEqual(["ellipsis", true]);
      expect(parts.map(t => Math.abs(middleOf(t) - middleOf(line)) <= 1)).toEqual([true, true]);
    });

    it("hands the person's own message to the composer with its links as typed when they rewind to it", async () => {
      context.answer(MethodName.ChatRewind, () => new ChatRewindResult(SampleData.conversation, ["m5"], 0, true).toJson());
      await Wait.until(() => expect(store().loaded()).toBe(true));
      await store().selectConversation("c1");
      render(own());
      await Wait.until(() => expect(chips()).toHaveLength(2), MarkdownWait.coldImport);

      await click(one(".nol-teamrun-rewind"));
      await Wait.until(() => expect(document.activeElement).toBe(document.querySelector(".nol-teamrun-confirm")));
      document.querySelector<HTMLButtonElement>(".nol-teamrun-confirm")?.click();

      await Wait.until(() => expect(store().rewoundDraft()?.text).toBe(replyText));
    });
  });
});
