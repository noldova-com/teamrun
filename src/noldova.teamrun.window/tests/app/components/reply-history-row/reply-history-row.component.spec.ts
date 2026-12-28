/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { NotificationSeverity } from "@noldova/desktop.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { GitLinkReferences } from "@noldova/git.window";
import { Approval, ApprovalKind, ApprovalQuestion, ApprovalStatus, Chat, ContentClip, ContentRange, DetailKind, EventName, LinkedFile, LinkedFileReadParams, Message, MessageDetail, MessageDetailsAfterParams, MessageIdParams, MessageStatus, MethodName,
  PlanStep, PlanStepStatus, Provenance, QuestionOption, ReplyPanel,
  ReplyPlan, ReplySummary, ReplyUsage, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";
import { DefaultTheme, LinkReference, LinkReferenceImage, MessageComponent, ThemeMode } from "@noldova/ui.components.angular";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { ActivityBlockComponent } from "../../../../src/app/components/activity-block/activity-block.component";
import { ReplyHistoryRowComponent } from "../../../../src/app/components/reply-history-row/reply-history-row.component";
import { FolderShowLabel } from "../../../../src/app/models/folder-show-label";
import { TeammateAvatarComponent } from "../../../../src/app/components/teammate-avatar/teammate-avatar.component";
import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { CopiedLinesService } from "../../../../src/app/services/copied-lines.service";
import { ReplyHistoryService } from "../../../../src/app/services/reply-history.service";
import { ReplyLinksService } from "../../../../src/app/services/reply-links.service";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { Resources } from "../../../../src/resources";
import { CallRows } from "../../../fixtures/call-rows.fixture";
import { CopiedLine } from "../../../fixtures/copied-line.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeGitLinkReferences } from "../../../fixtures/fake-git-link-references.fixture";
import { FakeLinkReferenceSource } from "../../../fixtures/fake-link-reference-source.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OpenedStepCase } from "../../../fixtures/opened-step-case.fixture";
import { PlanFold } from "../../../fixtures/plan-fold.fixture";
import { PlanHeader } from "../../../fixtures/plan-header.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RightClick } from "../../../fixtures/right-click.fixture";
import { RowSize } from "../../../fixtures/row-size.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { ShownText } from "../../../fixtures/shown-text.fixture";
import { TooLargeNoteCase } from "../../../fixtures/too-large-note-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ReplyHistoryRowComponent", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let fixture: ComponentFixture<ReplyHistoryRowComponent>;
  let history: ReplyHistoryService;
  let reads: Promise<Message | null>[];
  let afters: MessageDetailsAfterParams[];

  const edited = (id: string, path: string, text: string = "b"): Message =>
    SampleData.withStatus(new Message(id, "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.FileChange, `Edit: ${path}`,
      { tool: "Edit", input: { file_path: path, old_string: "a", new_string: text } }, SampleData.timestamp)]);
  const running = (steps: number): Message =>
    SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null), MessageStatus.Running, Array.from({ length: steps }, (_, index) =>
      new MessageDetail(index, DetailKind.Command, `> step ${index}\nout ${index}`, { tool: "Bash", toolUseId: `t${index}` }, SampleData.timestamp)));
  const measured = (status: MessageStatus): Message => SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [],
    new Provenance("a1", SampleData.provenance.requested, SampleData.provenance.observed, "s1", false, null, null, new ReplyUsage(48_000, 1_250, 0.37, null)),
    SampleData.timestamp, SampleData.timestamp, null), status, [new MessageDetail(0, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash" }, SampleData.timestamp)]);
  const agentSteps = (own: readonly MessageDetail[]): readonly MessageDetail[] => [
    new MessageDetail(0, DetailKind.SubAgent, "Read the page", new SubAgent("ta", "Explore", "Read the page", "claude-haiku-5", SubAgentStatus.Completed, false, 1, 1200).toJson(), SampleData.timestamp),
    ...own, new MessageDetail(5, DetailKind.Note, "The page is fine.", { toolUseId: "ta" }, SampleData.timestamp)];
  const openFile = (message: Message): void => {
    const identity = ReplySummary.fromMessage(message).files[0]?.past.identity as string;
    history.expansionOf(message.id).files.set(new Set([identity]));
  };
  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const within = (root: ParentNode, selector: string): HTMLElement => {
    const found = root.querySelector<HTMLElement>(selector);
    if (Object.isNull(found))
      throw new Error(`Nothing matches ${selector}.`);
    return found;
  };
  const click = async (selector: string): Promise<void> => {
    element().querySelector<HTMLButtonElement>(selector)?.click();
    await fixture.whenStable();
  };
  const pending = (): { readonly promise: Promise<JsonValue>; resolve: (value: JsonValue) => void; reject: (reason: unknown) => void } => {
    let resolve: (value: JsonValue) => void = () => undefined;
    let reject: (reason: unknown) => void = () => undefined;
    const promise = new Promise<JsonValue>((done, fail) => {
      resolve = done;
      reject = fail;
    });
    return { promise, resolve, reject };
  };
  const show = async (message: Message): Promise<void> => {
    fixture.componentRef.setInput("summary", ReplySummary.fromMessage(message));
    await fixture.whenStable();
  };
  const create = async (answers: ReadonlyMap<string, () => Promise<JsonValue>>, first: Message): Promise<void> => {
    context.answer(MethodName.MessageDetails, t => (answers.get(MessageIdParams.fromJson(t).messageId) as () => Promise<JsonValue>)());
    context.answer(MethodName.MessageDetailsAfter, async t => {
      const params = MessageDetailsAfterParams.fromJson(t);
      afters.push(params);
      const value = await (answers.get(params.messageId) as () => Promise<JsonValue>)();
      const message = Object.isNull(value) ? null : Message.fromJson(value);
      return message?.withDetails(message.details.filter(u => u.sequence > params.afterSequence || params.sequences.includes(u.sequence))).toJson() ?? null;
    });
    const read = history.readDetails.bind(history);
    vi.spyOn(history, "readDetails").mockImplementation(id => {
      const details = read(id);
      reads.push(details);
      return details;
    });
    const readAfter = history.readDetailsAfter.bind(history);
    vi.spyOn(history, "readDetailsAfter").mockImplementation((id, after, sequences) => {
      const details = readAfter(id, after, sequences);
      reads.push(details);
      return details;
    });
    fixture = TestBed.createComponent(ReplyHistoryRowComponent);
    fixture.componentRef.setInput("panel", ReplyPanel.Changes);
    fixture.componentRef.setInput("summary", ReplySummary.fromMessage(first));
    fixture.autoDetectChanges();
    await fixture.whenStable();
  };
  const settle = async (read: Promise<unknown>): Promise<void> => {
    await read.catch(() => undefined);
    await fixture.whenStable();
  };

  beforeEach(() => {
    reads = [];
    afters = [];
    context = SampleData.createContext();
    store = new ChatStoreService(context);
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ChatStoreService, useValue: store }, CopiedLinesService, ReplyHistoryService,
        provideMarkdown()]
    });
    history = TestBed.inject(ReplyHistoryService);
  });

  afterEach(() => {
    AppearanceFixture.reset();
    vi.restoreAllMocks();
    BackgroundTaskStoreService.release(context);
    store.dispose();
  });

  it("shows a reply's steps in the Activity panel as the chat's own rows, with no card", async () => {
    const reply = edited("r1", "D:\\repo\\a.ts");
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);

    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-activity-block button.call-row")).toHaveLength(1));
    expect(element().querySelector(".call-glyph")?.textContent).toBe("edit_document");
    expect(element().querySelector("nol-tool-call")).toBeNull();
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("fills a step's input and output in the Activity panel in %s as an open row, apart from the panel", async mode => {
    const reply = running(1);
    AppearanceFixture.apply(DefaultTheme.theme, mode);
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await Wait.until(() => expect(element().querySelector("button.call-row")).not.toBeNull());
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".nol-tool-call-output")?.textContent).toBe("out 0"));
    const probe = element().appendChild(document.createElement("div"));
    const [open, panel] = ["var(--nol-hover)", "var(--nol-window)"].map(t => {
      probe.style.backgroundColor = t;
      return getComputedStyle(probe).backgroundColor;
    });
    const fills = [".nol-tool-call-code", ".nol-tool-call-output"].map(t => getComputedStyle(within(element(), t)).backgroundColor);

    expect(fills).toEqual([open, open]);
    expect(open).not.toBe(panel);
  });

  it("gives a reply's steps in the Activity panel the kit's height and gap of a row, and the gap to a row, so no click there is lost", async () => {
    const reply = running(3);
    AppearanceFixture.apply();
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    element().style.setProperty("--nol-row-height", "30px");
    element().style.setProperty("--nol-row-gap", "5px");
    await Wait.until(() => expect(element().querySelectorAll("button.call-row")).toHaveLength(3));
    const buttons = [...element().querySelectorAll("button.call-row")];
    const rows = buttons.map(t => t.getBoundingClientRect());

    rows.forEach((t, index) => {
      AppearanceFixture.expectPixels(t.height, 30);
      AppearanceFixture.expectPixels(t.top - Required.of(rows[0]).top, index * 35);
    });
    for (const [index, button] of buttons.slice(1).entries())
      RowSize.expectGapAnswers(Required.of(buttons[index]), button);
  });

  it.each([
    new OpenedStepCase("a command's output", ".nol-tool-call-section-label", ".nol-tool-call-output",
      [new MessageDetail(0, DetailKind.Command, "> make\nbuilt", { tool: "Bash", toolUseId: "t0" }, SampleData.timestamp)]),
    new OpenedStepCase("a thought", ".nol-markdown-paragraph", ".nol-markdown-paragraph",
      [new MessageDetail(0, DetailKind.Reasoning, "Check the build.\n\nThen the tests.", null, SampleData.timestamp)]),
    new OpenedStepCase("a sub-agent's text", ".nol-tool-call-section-label", ".sub-agent-output .nol-markdown-paragraph", agentSteps([])),
    new OpenedStepCase("a sub-agent's own steps", ".nol-tool-call-section-label", ".nol-tool-call-children > :last-child .nol-tool-call-header", agentSteps([
      new MessageDetail(1, DetailKind.Command, "$ make\nbuilt", { command: "make", status: "completed", exitCode: 0, title: "make" }, SampleData.timestamp, 0)]))
  ])("starts $content as far under its open step as any other, and leaves half a rem from its end to the next step", async ({ first, last, step }) => {
    const next = new MessageDetail(9, DetailKind.Command, "> make test\npassed", { tool: "Bash", toolUseId: "t9" }, SampleData.timestamp);
    const reply = SampleData.withStatus(running(0), MessageStatus.Completed, [...step, next]);
    AppearanceFixture.apply();
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    element().style.setProperty("--nol-row-height", "1.5rem");
    element().style.setProperty("--nol-row-gap", "0.125rem");
    await Wait.until(() => expect(element().querySelectorAll("button.call-row")).toHaveLength(2));
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(last)).not.toBeNull(), MarkdownWait.coldImport);
    const box = (selector: string): DOMRect => Required.of([...element().querySelectorAll(selector)].at(-1)).getBoundingClientRect();
    const start = within(element(), first);
    const [row, following] = [...element().querySelectorAll("button.call-row")].map(t => t.getBoundingClientRect());
    const line = start.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(start).lineHeight) / 2;
    const measured = [line - Required.of(row).bottom, Required.of(following).top - box(last).bottom];
    const expected = [AppearanceFixture.measureLook("button-compact-height") / 2, AppearanceFixture.measureLook("space-2")];

    expect(measured).toEqual(expected.map(t => expect.closeTo(t, 0)));
  });

  it("sets a reply's steps half a rem inside its header and its end", async () => {
    const reply = edited("r1", "D:\\repo\\a.ts");
    AppearanceFixture.apply();
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await Wait.until(() => expect(element().querySelector(".calls")).not.toBeNull());
    const block = within(element(), "nol-teamrun-activity-block").getBoundingClientRect();
    const [first, last] = [within(element(), ".summary"), within(element(), ".calls")].map(t => t.getBoundingClientRect());
    const [above, below, inset] = [Required.of(first).top - block.top, block.bottom - Required.of(last).bottom, AppearanceFixture.measureLook("space-2")];

    AppearanceFixture.expectPixels(above, inset);
    AppearanceFixture.expectPixels(below, inset);
  });

  it("brings the chat's page forward from an opened Browser step", async () => {
    const reply = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null), MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Note, "mcp__teamrun__browser_click", { tool: "mcp__teamrun__browser_click", toolUseId: "t1", servedTool: "browser_click",
        servedInput: {}, page: { url: "https://shop.test/cart", title: "Cart" } }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, "Clicked.", { toolUseId: "t1", isError: false }, SampleData.timestamp)]);
    const show = vi.spyOn(ReplyLinksService.prototype, "showChatPage").mockImplementation(() => undefined);
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".step-page")).not.toBeNull());
    await click(".step-page");
    const shown = show.mock.calls;

    expect(shown).toEqual([["c1"]]);
  });

  it("says that only the step that asks waits while a sub-agent's question waits, and not the reply's own running command", async () => {
    const agent = new MessageDetail(0, DetailKind.SubAgent, "One", new SubAgent("ta", null, "One", null, SubAgentStatus.Running, false).toJson(), SampleData.timestamp);
    const reply = SampleData.withStatus(running(0), MessageStatus.AwaitingApproval, [agent,
      new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp, 0),
      new MessageDetail(2, DetailKind.Command, "> make", { tool: "Bash", toolUseId: "b2" }, SampleData.timestamp)]);
    await store.initialize();
    await store.selectConversation("c1");
    context.emit(EventName.ApprovalCreated, new Approval("q1", "r1", ApprovalKind.Question, "AskUserQuestion", "Which platform?", { subAgent: "One" },
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null,
      [new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false)]).toJson());
    await Wait.until(() => expect(store.pendingApprovalsOf("r1")).toHaveLength(1));
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await Wait.until(() => expect(element().querySelectorAll("button.call-row")).toHaveLength(2));
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".nol-tool-call-children .nol-tool-call-ending")?.textContent.trim()).toBe("· Waiting for your answer"));

    expect(new CallRows(element()).endings()).toEqual(["", ""]);
  });

  it("names a chat in a sub-agent's result by its title, as the reply does, and leaves the id of one it doesn't know", async () => {
    const id = "01a25bc9-0996-7788-bb07-1be963583aa3";
    const unknown = "01a25bc9-0996-7788-bb07-1be963583aa4";
    const reply = SampleData.withStatus(running(0), MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.SubAgent, "Read the page", new SubAgent("ta", null, "Read the page", null, SubAgentStatus.Completed, false).toJson(), SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, `Asked from chat ${id}, not ${unknown}.`, { toolUseId: "ta" }, SampleData.timestamp)]);
    vi.spyOn(store, "conversation").mockImplementation(t => t === id ? new Chat(id, null, "Release plan", SampleData.timestamp, SampleData.timestamp) : null);
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("button.call-row");

    await Wait.until(() => expect(element().querySelector(".sub-agent-output p")?.textContent.trim()).toBe(`Asked from chat Release plan, not ${unknown}.`), MarkdownWait.coldImport);
  });

  it("reads no more details once the only step opened turns out to have nothing to open", async () => {
    const working = (count: number): Message => SampleData.withStatus(running(count), MessageStatus.Running,
      [new MessageDetail(0, DetailKind.Reasoning, "Weighing a rule.", null, SampleData.timestamp), ...running(count).details.slice(1)]);
    let reply = working(2);
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("button.call-row");
    await Wait.until(() => expect(context.count(MethodName.MessageDetails)).toBe(1));
    await settle(Required.of(reads[0]));
    await Wait.until(() => expect(history.expansionOf("r1").activity().size).toBe(0));
    reply = working(3);
    await show(reply);
    await settle(Promise.resolve());

    expect(element().querySelectorAll(".call-row")).toHaveLength(3);
    expect([context.count(MethodName.MessageDetails), context.count(MethodName.MessageDetailsAfter)]).toEqual([1, 0]);
  });

  it.each([MessageStatus.Completed, MessageStatus.Running])("keeps the focus on a step opened by keyboard that has nothing to open, in a reply that is %s", async status => {
    const reply = SampleData.withStatus(running(0), status, [new MessageDetail(0, DetailKind.Reasoning, "Weighing a rule.", null, SampleData.timestamp),
      ...running(2).details.slice(1)]);
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await Wait.until(() => expect(element().querySelectorAll("button.call-row")).toHaveLength(2));
    within(element(), "button.call-row").focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(context.count(MethodName.MessageDetails)).toBe(1));
    await settle(Required.of(reads[0]));
    const isOffered = status === MessageStatus.Running;
    await Wait.until(() => expect([element().querySelectorAll("button.call-row").length, history.expansionOf("r1").activity().size]).toEqual([isOffered ? 2 : 1, 0]));

    await Wait.until(() => expect(document.activeElement).toBe(element().querySelector(".call-row")));
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement).toBe([...element().querySelectorAll("button.call-row")].at(-1));
  });

  it("leaves the focus where the person puts it next, once a step with nothing to open has it back while another step is open", async () => {
    const working = (count: number): Message => SampleData.withStatus(running(count), MessageStatus.Running,
      [new MessageDetail(0, DetailKind.Reasoning, "Weighing a rule.", null, SampleData.timestamp), ...running(count).details.slice(1)]);
    const first = pending();
    let reply = working(2);
    let answer = (): Promise<JsonValue> => first.promise;
    await create(new Map([["r1", () => answer()]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await Wait.until(() => expect(element().querySelectorAll("button.call-row")).toHaveLength(2));
    const [thought, command] = [...element().querySelectorAll<HTMLElement>("button.call-row")];
    Required.of(command).click();
    Required.of(thought).focus();
    await userEvent.keyboard("{Enter}");
    first.resolve(reply.toJson());
    answer = () => Promise.resolve(reply.toJson());
    await Wait.until(() => expect([...history.expansionOf("r1").activity()]).toEqual([1]));
    await Wait.until(() => expect(document.activeElement).toBe(element().querySelector("div.call-row")));

    within(element(), "div.call-row").blur();
    reply = working(3);
    await show(reply);
    await Wait.until(() => expect(element().querySelectorAll(".call-row")).toHaveLength(3));
    await settle(Promise.resolve());

    expect(document.activeElement).toBe(document.body);
  });

  it("shows a finished reply's tokens, time and cost after its time in its header in the Activity panel only, and its time alone without figures", async () => {
    const reply = measured(MessageStatus.Completed);
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    expect(element().querySelector(".nol-teamrun-reply-stats")).toBeNull();

    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    expect(element().querySelector(".nol-teamrun-reply-stats")?.textContent?.trim()).toBe("48,000 tokens in · 1,250 tokens out · 1s · $0.37");
    expect(element().querySelector(".nol-teamrun-reply-header > .nol-teamrun-reply-name")?.nextElementSibling?.classList.contains("nol-teamrun-reply-stats"))
      .toBe(true);
    await show(measured(MessageStatus.Running));
    expect(element().querySelector(".nol-teamrun-reply-stats")).toBeNull();
    await show(edited("r1", "D:\\repo\\a.ts"));
    expect(element().querySelector(".nol-teamrun-reply-stats")?.textContent?.trim()).toBe("1s");
  });

  it("reads no details until a step opens, then only the newer ones on each change while one is open, and none once every step is closed", async () => {
    let reply = running(3);
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    reply = running(4);
    await show(reply);
    expect(context.count(MethodName.MessageDetails)).toBe(0);
    expect(element().querySelector(".nol-tool-call-output")).toBeNull();

    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".nol-tool-call-output")?.textContent).toBe("out 0"));
    element().querySelectorAll<HTMLButtonElement>("button.call-row")[1]?.click();
    await Wait.until(() => expect(element().querySelectorAll(".nol-tool-call-output")).toHaveLength(2));
    expect(context.count(MethodName.MessageDetails)).toBe(1);
    element().querySelectorAll<HTMLButtonElement>("button.call-row")[1]?.click();
    reply = running(5);
    await show(reply);
    await Wait.until(() => expect(context.count(MethodName.MessageDetailsAfter)).toBe(1));
    await settle(reads[1] as Promise<Message | null>);
    expect(afters.map(t => `${t.afterSequence} [${t.sequences.join(",")}]`)).toEqual(["3 []"]);
    await click("button.call-row");
    reply = running(6);
    await show(reply);
    await settle(Promise.resolve());

    expect(context.count(MethodName.MessageDetails)).toBe(1);
    expect(context.count(MethodName.MessageDetailsAfter)).toBe(1);
    expect(element().querySelectorAll("button.call-row")).toHaveLength(6);
    expect(element().querySelector(".nol-tool-call-output")).toBeNull();
  });

  it("reads the details again when the reply changes while they are read, and opens the step on the newer ones", async () => {
    let reply = running(2);
    const first = pending();
    let calls = 0;
    await create(new Map([["r1", () => ++calls === 1 ? first.promise : Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    expect(context.count(MethodName.MessageDetails)).toBe(0);

    element().querySelector<HTMLButtonElement>("button.call-row")?.click();
    reply = running(3);
    await show(reply);
    first.resolve(running(2).toJson());

    await Wait.until(() => expect(element().querySelector(".nol-tool-call-output")?.textContent).toBe("out 0"));
    expect(context.count(MethodName.MessageDetails)).toBe(1);
    expect(afters.map(t => `${t.afterSequence} [${t.sequences.join(",")}]`)).toEqual(["1 []"]);
    expect(element().querySelectorAll("button.call-row")).toHaveLength(3);
  });

  it("puts an edit that lands while a read is in flight into the next read, and shows the newer diff", async () => {
    let reply = edited("r1", "D:\\repo\\a.ts", "early");
    const first = pending();
    let calls = 0;
    openFile(reply);
    await create(new Map([["r1", () => ++calls === 1 ? first.promise : Promise.resolve(reply.toJson())]]), reply);

    reply = edited("r1", "D:\\repo\\a.ts", "late");
    history.restoreChanged("r1", new Set([0]));
    await show(reply);
    expect(context.count(MethodName.MessageDetails)).toBe(1);
    first.resolve(edited("r1", "D:\\repo\\a.ts", "early").toJson());

    await Wait.until(() => expect(element().querySelector(".diff")?.textContent ?? "").toContain("+late"));
    expect(context.count(MethodName.MessageDetails)).toBe(1);
    expect(afters.map(t => `${t.afterSequence} [${t.sequences.join(",")}]`)).toEqual(["0 [0]"]);
  });

  it("reads only the details after the last one it holds and the held ones that changed, and shows both", async () => {
    let reply = running(3);
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".nol-tool-call-output")?.textContent).toBe("out 0"));

    reply = SampleData.withStatus(reply, MessageStatus.Running, [
      new MessageDetail(0, DetailKind.Command, "> step 0\nchanged 0", { tool: "Bash", toolUseId: "t0" }, SampleData.timestamp), ...running(5).details.slice(1)]);
    history.restoreChanged("r1", new Set([0]));
    await show(reply);

    await Wait.until(() => expect(element().querySelector(".nol-tool-call-output")?.textContent).toBe("changed 0"));
    expect(afters.map(t => `${t.afterSequence} [${t.sequences.join(",")}]`)).toEqual(["2 [0]"]);
    expect(context.count(MethodName.MessageDetails)).toBe(1);
    expect(element().querySelectorAll("button.call-row")).toHaveLength(5);
    element().querySelectorAll<HTMLButtonElement>("button.call-row")[4]?.click();
    await Wait.until(() => expect(element().querySelectorAll(".nol-tool-call-output")[1]?.textContent).toBe("out 4"));
  });

  it("keeps the changed steps of a failed read for the next one", async () => {
    let reply = running(2);
    let fails = false;
    await create(new Map([["r1", () => fails ? Promise.reject("The runtime stopped.") : Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".nol-tool-call-output")?.textContent).toBe("out 0"));

    fails = true;
    history.restoreChanged("r1", new Set([0]));
    reply = running(3);
    await show(reply);
    await Wait.until(() => expect(element().querySelector("[role='alert']")?.textContent?.trim()).toBe("The runtime stopped."));
    fails = false;
    [...element().querySelectorAll<HTMLButtonElement>("button.nol-button")].find(t => t.textContent?.trim() === Resources.replyHistoryRetry)?.click();

    await Wait.until(() => expect(afters).toHaveLength(2));
    expect(afters.map(t => `${t.afterSequence} [${t.sequences.join(",")}]`)).toEqual(["1 [0]", "1 [0]"]);
    await Wait.until(() => expect(element().querySelector("[role='alert']")).toBeNull());
  });

  it("keeps the changed steps of every read since the last shown details when a later read of the same refresh fails", async () => {
    let reply = running(2);
    const first = pending();
    let calls = 0;
    await create(new Map([["r1", () => {
      calls++;
      return calls === 2 ? first.promise : calls === 3 ? Promise.reject("The runtime stopped.") : Promise.resolve(reply.toJson());
    }]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".nol-tool-call-output")?.textContent).toBe("out 0"));

    history.restoreChanged("r1", new Set([0]));
    reply = running(3);
    await show(reply);
    await Wait.until(() => expect(afters).toHaveLength(1));
    history.restoreChanged("r1", new Set([1]));
    reply = running(4);
    await show(reply);
    first.resolve(running(3).toJson());

    await Wait.until(() => expect(element().querySelector("[role='alert']")?.textContent?.trim()).toBe("The runtime stopped."));
    expect(afters.map(t => `${t.afterSequence} [${t.sequences.join(",")}]`)).toEqual(["1 [0]", "2 [1]"]);
    expect([...history.takeChanged("r1")].sort()).toEqual([0, 1]);
  });

  it("reads the whole message again once more held steps changed than one read may name", async () => {
    let reply = running(2);
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".nol-tool-call-output")?.textContent).toBe("out 0"));

    history.restoreChanged("r1", new Set(Array.from({ length: Resources.changedDetailsLimit + 1 }, (_, index) => index)));
    reply = running(3);
    await show(reply);

    await Wait.until(() => expect(context.count(MethodName.MessageDetails)).toBe(2));
    expect(afters).toHaveLength(0);
    expect(history.takeChanged("r1").size).toBe(0);
  });

  it("opens no step when the runtime no longer has the reply's details, and says nothing failed", async () => {
    const reply = running(2);
    await create(new Map([["r1", () => Promise.resolve(null)]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();

    await click("button.call-row");
    await settle(reads[0] as Promise<Message | null>);

    expect(context.count(MethodName.MessageDetails)).toBe(1);
    expect(element().querySelector(".nol-tool-call-output")).toBeNull();
    expect(element().querySelector("button.call-row")?.getAttribute("aria-expanded")).toBe("false");
    expect(element().querySelector("[role='alert'], [role='status']")).toBeNull();
  });

  it("keeps the steps it holds when the runtime no longer has the reply for a read of the newer ones, and says nothing failed", async () => {
    let reply: Message | null = running(2);
    await create(new Map([["r1", () => Promise.resolve(reply?.toJson() ?? null)]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".nol-tool-call-output")?.textContent).toBe("out 0"));

    reply = null;
    await show(running(3));
    await Wait.until(() => expect(afters).toHaveLength(1));
    await settle(reads[1] as Promise<Message | null>);

    expect(context.count(MethodName.MessageDetails)).toBe(1);
    expect(element().querySelector(".nol-tool-call-output")?.textContent).toBe("out 0");
    expect(element().querySelector("[role='alert']")).toBeNull();
  });

  it("leaves a file a reply's commands only sent their output to out of its Activity row's summary line, and lists it in the Changes panel", async () => {
    const reply = (changes: boolean): Message => SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Command, "> npm test > probes/timing.log 2>&1", { tool: "Bash", toolUseId: "t0" }, SampleData.timestamp),
      ...changes ? [new MessageDetail(1, DetailKind.FileChange, "Changed files", { files: ["/repo/probes/timing.log"], status: "completed", source: "workingTree",
        changes: [{ path: "/repo/probes/timing.log", kind: "add", diff: "@@ -0,0 +1 @@\n+ok\n", commandOutput: true }] }, SampleData.timestamp)] : []]);
    const summaryLine = (): string | undefined => element().querySelector("nol-teamrun-activity-block .summary")?.textContent?.trim();
    await create(new Map([["r1", () => Promise.resolve(reply(true).toJson())]]), reply(true));
    const listed = element().querySelector("nol-teamrun-edited-files")?.textContent ?? String.empty;
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await Wait.until(() => expect(summaryLine()).toBeTruthy());
    const withLog = summaryLine();
    fixture.componentRef.setInput("summary", ReplySummary.fromMessage(reply(false)));
    await fixture.whenStable();

    expect(listed).toContain("timing.log");
    expect(withLog).toBe(summaryLine());
  });

  it("lists a reply's files from its summary and opens a file's diff once its details are read", async () => {
    const reply = edited("r1", "D:\\repo\\a.ts", "late");
    const read = pending();
    await create(new Map([["r1", () => read.promise]]), reply);

    expect(element().querySelector("nol-teamrun-edited-files")?.textContent ?? "").toContain("D:\\repo\\a.ts");
    expect(context.count(MethodName.MessageDetails)).toBe(0);
    await click("nol-teamrun-edited-files button.name");
    expect(element().querySelector("[role='status']")?.textContent?.trim()).toBe(Resources.replyHistoryLoading);
    expect(element().querySelector(".diff")).toBeNull();
    read.resolve(reply.toJson());

    await Wait.until(() => expect(element().querySelector(".diff")?.textContent ?? "").toContain("+late"));
    expect(element().querySelector("[role='status']")).toBeNull();
    expect(context.count(MethodName.MessageDetails)).toBe(1);
  });

  it("loads a clipped diff once its details are read, notes it loads the rest, offers Retry when the read fails, and shows the whole diff once read", async () => {
    const plain = edited("r1", "D:\\repo\\a.ts", "la");
    const reply = plain.withDetails([new MessageDetail(0, DetailKind.FileChange, "Edit: D:\\repo\\a.ts",
      { tool: "Edit", input: { file_path: "D:\\repo\\a.ts", old_string: "a", new_string: "la" } }, SampleData.timestamp, null,
      [new ContentClip(ContentClip.pathOf(["payload", "input", "new_string"]), 4)])]);
    const content = pending();
    const contents = [content.promise];
    context.answer(MethodName.MessageContentRead, () => contents.shift() ?? new ContentRange("late", 4, true).toJson());
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    await click("nol-teamrun-edited-files button.name");
    await Wait.until(() => expect(element().querySelector(".clipped-note")?.textContent?.trim()).toBe(Resources.loadingRestLabel));
    const whileLoading = [CopiedLine.copied(fixture), CopiedLine.drawn(fixture)];
    const cut = [CopiedLine.isCut(fixture)];

    content.reject(new Error("Gone."));
    await Wait.until(() => expect(element().querySelector(".clipped-note .nol-teamrun-note-line-text")?.textContent?.trim()).toBe(Resources.clippedDiffsNote));
    const whenFailed = [CopiedLine.copied(fixture), CopiedLine.drawn(fixture, ".clipped-retry")];
    cut.push(CopiedLine.isCut(fixture));
    const retry = within(element(), ".clipped-retry");
    const look = [retry.textContent?.trim(), retry.classList.contains("nol-button-text")];
    await click(".clipped-retry");

    await Wait.until(() => expect(element().querySelector(".diff")?.textContent ?? "").toContain("+late"));
    expect(look).toEqual([Resources.retryLabel, true]);
    expect([whileLoading[0], whenFailed[0]]).toEqual([whileLoading[1], whenFailed[1]]);
    expect([...cut, CopiedLine.isCut(fixture)]).toEqual([true, true, false]);
    expect(element().querySelector(".clipped-note")).toBeNull();
  });

  it("loads the rest of a sent message only once it is opened in the Activity panel, says when that failed, and shows it whole after Retry", async () => {
    const asked = SendSteps.codex(0, { chat_id: "c2", text: "Please check\n\nthe start." }, JSON.stringify(SendSteps.result("c2", [], ["Dan"]).toJson()));
    const sent = new MessageDetail(0, asked.kind, asked.text, asked.payload, SampleData.timestamp, null,
      [new ContentClip(ContentClip.pathOf(["payload", "servedInput", "text"]), 300_000)]);
    const reply = SampleData.withStatus(running(0), MessageStatus.Completed, [sent]);
    const content = pending();
    const contents = [content.promise];
    context.answer(MethodName.MessageContentRead, () => contents.shift() ?? new ContentRange("Please check\n\nthe end.", 22, true).toJson());
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await Wait.until(() => expect(element().querySelector("button.call-row")).not.toBeNull());
    const closed = [context.count(MethodName.MessageContentRead), element().querySelectorAll(".clipped-note").length];
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".clipped-note")?.textContent?.trim()).toBe(Resources.loadingRestLabel));

    content.reject(new Error("Gone."));
    await Wait.until(() => expect(element().querySelector(".clipped-note .nol-teamrun-note-line-text")?.textContent).toBe(Resources.formatOutputShown(24, 300_000)));
    const failed = context.count(MethodName.MessageContentRead);
    await click(".clipped-retry");

    await Wait.until(() => expect(element().querySelector(".call-body")?.textContent).toContain("the end."), MarkdownWait.coldImport);
    expect([closed, failed, context.count(MethodName.MessageContentRead)]).toEqual([[0, 0], 1, 2]);
    expect(element().querySelector(".clipped-note")).toBeNull();
  });

  it("shows only the open details of the reply it shows now, whichever reply's answer comes last, and their whole paths when no project is open", async () => {
    const earlier = edited("r1", "D:\\repo\\earlier.ts", "early");
    const later = edited("r2", "D:\\repo\\later.ts", "late");
    const first = pending();
    const second = pending();
    openFile(earlier);
    openFile(later);
    await create(new Map([["r1", () => first.promise], ["r2", () => second.promise]]), earlier);

    await show(later);
    second.resolve(later.toJson());
    await Wait.until(() => expect(element().querySelector(".diff")?.textContent ?? "").toContain("+late"));
    first.resolve(earlier.toJson());
    await settle(reads[0] as Promise<Message | null>);

    expect(context.count(MethodName.MessageDetails)).toBe(2);
    expect(element().querySelector("nol-teamrun-edited-files")?.textContent ?? "").toContain("D:\\repo\\later.ts");
    expect(element().textContent).not.toContain("early");
  });

  it("shows no failure of a reply it no longer shows, and says why its own details failed in plain text", async () => {
    const first = pending();
    const alerts = (): (string | undefined)[] => [...element().querySelectorAll("[role='alert']")].map(t => t.textContent?.trim());
    const earlier = edited("r1", "D:\\repo\\a.ts");
    const later = edited("r2", "D:\\repo\\b.ts");
    openFile(earlier);
    openFile(later);
    await create(new Map([["r1", () => first.promise], ["r2", () => Promise.reject("The runtime stopped.")]]), earlier);

    await show(later);
    await Wait.until(() => expect(alerts()).toEqual(["The runtime stopped."]));
    first.reject(new Error("Too late."));
    await settle(reads[0] as Promise<Message | null>);

    expect(context.count(MethodName.MessageDetails)).toBe(2);
    expect(alerts()).toEqual(["The runtime stopped."]);
  });

  it("opens a plan's links in the Plan view as the chat does, without choosing the row: a file of its project, a file elsewhere by its full path, an image elsewhere in its folder, and a web link, and says why a relative path out of it isn't opened", async () => {
    void store.initialize();
    await Wait.until(() => expect(store.folderOf("c1")).toBe("D:\\repo"));
    const planned = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Plan", new ReplyPlan([], null,
      "# Read the code\n\nSee [the code](src/a.ts:42), [the notes](D:/elsewhere/notes.md), [the drive](D:/elsewhere/y.png), [up](../x.ts) and [the docs](https://example.com/docs).")
      .toJson(), SampleData.timestamp)]);
    const links = (): HTMLAnchorElement[] => [...element().querySelectorAll<HTMLAnchorElement>("nol-teamrun-plan-card a.nol-markdown-link")];
    const link = (text: string): HTMLAnchorElement | undefined => links().find(t => ShownText.of(t) === text);
    let chosen = 0;
    await create(new Map(), planned);
    fixture.componentInstance.chosen.subscribe(() => chosen++);
    fixture.componentRef.setInput("panel", ReplyPanel.Plan);
    await fixture.whenStable();

    await Wait.until(() => expect(links().map(t => ShownText.of(t))).toEqual(["the code", "the notes", "the drive", "up", "the docs"]), MarkdownWait.coldImport);
    for (const text of ["the code", "the notes", "the drive", "up", "the docs"]) {
      link(text)?.click();
      await fixture.whenStable();
    }

    await Wait.until(() => expect(context.shownInFolder).toEqual(["D:/elsewhere/y.png"]));
    expect(context.openedFiles).toEqual(["D:\\repo\\src/a.ts", "D:/elsewhere/notes.md"]);
    expect(context.links).toEqual(["https://example.com/docs"]);
    expect(context.shownNotices().map(t => [t.title, t.text, t.severity]))
      .toEqual([["Couldn't open the file", Resources.formatLinkedFileRefused("x.ts"), NotificationSeverity.Error]]);
    expect(chosen).toBe(0);
    link("the code")?.closest("p")?.click();
    expect(chosen).toBe(1);
  });

  it("draws a link the chat folder's link references know in a thought in the Activity panel as a chip, and opens it through the app's link path", async () => {
    const issueUrl = "https://github.com/octocat/hello-world/issues/7";
    const issue = new LinkReference("octocat/hello-world#7", "Issue", new LinkReferenceImage(
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGNoCrgPRwzEcQC6IhsRLJyGqgAAAABJRU5ErkJggg=="), { title: "Add a README" });
    const references = new FakeGitLinkReferences(new FakeLinkReferenceSource(new Map([[issueUrl, issue]])));
    const withdraw = GitLinkReferences.provide(references);
    const thinking = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Reasoning, `Weighing the fix.\nIt lands in ${issueUrl} first.`, null, SampleData.timestamp)]);
    try {
      void store.initialize();
      await Wait.until(() => expect(store.folderOf("c1")).toBe("D:\\repo"));
      await create(new Map([["r1", () => Promise.resolve(thinking.toJson())]]), thinking);
      fixture.componentRef.setInput("panel", ReplyPanel.Activity);
      await fixture.whenStable();
      await click("nol-teamrun-activity-block button.call-row");

      await Wait.until(() => expect(ShownText.of(within(element(), ".call-thought a.nol-link-reference-chip")))
        .toBe("octocat/hello-world#7 · Add a README"), MarkdownWait.coldImport);
      expect([...new Set(references.folders)]).toEqual(["D:\\repo"]);
      within(element(), ".call-thought a.nol-link-reference-chip").click();

      await Wait.until(() => expect(context.links).toEqual([issueUrl]));
    } finally {
      withdraw();
    }
  });

  it("opens a menu of Open and the system's folder item on a right-click on a file's chip in a thought in the Activity panel", async () => {
    context.answer(MethodName.LinkedFileRead, u => new LinkedFile("ARCHITECTURE.md", "repo/documents", "# Architecture", SampleData.timestamp,
      LinkedFileReadParams.fromJson(u).path).toJson());
    void store.initialize();
    await Wait.until(() => expect(store.folderOf("c1")).toBe("D:\\repo"));
    const thinking = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Reasoning, "Weighing the fix.\nIt follows [the architecture](documents/ARCHITECTURE.md).", null, SampleData.timestamp)]);
    await create(new Map([["r1", () => Promise.resolve(thinking.toJson())]]), thinking);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("nol-teamrun-activity-block button.call-row");
    await Wait.until(() => expect(element().querySelector(".call-thought a.nol-link-reference-chip")).not.toBeNull(), MarkdownWait.coldImport);

    RightClick.on(within(element(), ".call-thought a.nol-link-reference-chip"));
    await Wait.until(() => expect(RightClick.menuRows()).toEqual([Resources.fileMenuOpenLabel, FolderShowLabel.of(navigator.platform)]));
    Required.of(document.querySelector<HTMLElement>(".nol-teamrun-file-menu-show")).click();
    await Wait.until(() => expect(RightClick.menuRows()).toEqual([]));
    RightClick.on(within(element(), ".call-thought a.nol-link-reference-chip"));
    await Wait.until(() => expect(RightClick.menuRows()).toEqual([Resources.fileMenuOpenLabel, FolderShowLabel.of(navigator.platform)]));
    Required.of(document.querySelector<HTMLElement>(".nol-teamrun-file-menu-open")).click();

    await Wait.until(() => expect([context.shownInFolder, context.openedFiles]).toEqual([["D:\\repo\\documents/ARCHITECTURE.md"], ["D:\\repo\\documents/ARCHITECTURE.md"]]));
  });

  it("keeps the source of an open step's links while the reply is written, so the text already read isn't read again, and takes a new one when the reply ends", async () => {
    void store.initialize();
    await Wait.until(() => expect(store.folderOf("c1")).toBe("D:\\repo"));
    let reply = running(1);
    await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("button.call-row");
    await Wait.until(() => expect(element().querySelector(".nol-tool-call-output")).not.toBeNull());
    const block = (): ActivityBlockComponent => fixture.debugElement.query(By.directive(ActivityBlockComponent)).componentInstance as ActivityBlockComponent;
    const source = block().references();
    const showWith = async (next: Message): Promise<void> => {
      const held = block().message();
      reply = next;
      await show(next);
      await Wait.until(() => expect(block().message()).not.toBe(held));
      await fixture.whenStable();
    };

    await showWith(running(2));
    const whileWritten = block().references();
    await showWith(SampleData.withStatus(reply, MessageStatus.Completed, reply.details));
    await Wait.until(() => expect(block().message().status).toBe(MessageStatus.Completed));

    expect(source).not.toBeNull();
    expect(whileWritten).toBe(source);
    expect(block().references()).not.toBe(source);
  });

  it("looks for a linked file again when a finished reply's step is opened again, so a file a later reply wrote is found", async () => {
    void store.initialize();
    await Wait.until(() => expect(store.folderOf("c1")).toBe("D:\\repo"));
    const thinking = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Reasoning, "Weighing the fix.\nIt goes into [the notes](notes.md).", null, SampleData.timestamp)]);
    await create(new Map([["r1", () => Promise.resolve(thinking.toJson())]]), thinking);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("nol-teamrun-activity-block button.call-row");
    await Wait.until(() => expect(element().querySelector(".call-thought a")).not.toBeNull(), MarkdownWait.coldImport);
    await store.readLinkedFileAsync("c1", "D:\\repo\\notes.md");
    await fixture.whenStable();
    const missing = element().querySelector(".call-thought a.nol-link-reference-chip");
    await click("nol-teamrun-activity-block button.call-row");
    await Wait.until(() => expect(element().querySelector(".call-thought a")).toBeNull());
    context.answer(MethodName.LinkedFileRead, u => new LinkedFile("notes.md", "repo", "# Notes", SampleData.timestamp, LinkedFileReadParams.fromJson(u).path).toJson());

    await click("nol-teamrun-activity-block button.call-row");
    await Wait.until(() => expect(element().querySelector(".call-thought a.nol-link-reference-chip")).not.toBeNull());

    expect(missing).toBeNull();
  });

  it("opens a file a thought links to in the Activity panel from the chat's folder, without choosing the row", async () => {
    void store.initialize();
    await Wait.until(() => expect(store.folderOf("c1")).toBe("D:\\repo"));
    const thinking = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Reasoning, "Weighing the fix.\nIt lands in [the code](src/a.ts:42) first.", null, SampleData.timestamp)]);
    let chosen = 0;
    await create(new Map([["r1", () => Promise.resolve(thinking.toJson())]]), thinking);
    fixture.componentInstance.chosen.subscribe(() => chosen++);
    fixture.componentRef.setInput("panel", ReplyPanel.Activity);
    await fixture.whenStable();
    await click("nol-teamrun-activity-block button.call-row");
    await Wait.until(() => expect(ShownText.of(within(element(), ".call-thought a.nol-markdown-link"))).toBe("the code"), MarkdownWait.coldImport);

    within(element(), ".call-thought a.nol-markdown-link").click();

    await Wait.until(() => expect(context.openedFiles).toEqual(["D:\\repo\\src/a.ts"]));
    expect(chosen).toBe(0);
  });

  it("shows a plan's linked file in its folder in the Plan view when it doesn't open, and says so as the chat does when neither works", async () => {
    void store.initialize();
    await Wait.until(() => expect(store.folderOf("c1")).toBe("D:\\repo"));
    const planned = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Plan",
      new ReplyPlan([], null, "# Change the code\n\nChange [the code](src/a.ts).").toJson(), SampleData.timestamp)]);
    const link = (): HTMLAnchorElement | null => element().querySelector<HTMLAnchorElement>("nol-teamrun-plan-card a.nol-markdown-link");
    context.openFileFailure = "No app opens it.";
    await create(new Map(), planned);
    fixture.componentRef.setInput("panel", ReplyPanel.Plan);
    await fixture.whenStable();
    await Wait.until(() => expect(link()).not.toBeNull(), MarkdownWait.coldImport);

    link()?.click();
    await Wait.until(() => expect(context.shownInFolder).toEqual(["D:\\repo\\src/a.ts"]));
    expect(context.shownNotices()).toEqual([]);
    context.showInFolderFailure = "The folder is gone.";
    link()?.click();

    await Wait.until(() => expect(context.shownNotices().map(t => [t.title, t.text, t.severity]))
      .toEqual([["Couldn't open the file", Resources.formatLinkedFileFailed("a.ts"), NotificationSeverity.Error]]));
    expect(context.openedFiles).toEqual(["D:\\repo\\src/a.ts", "D:\\repo\\src/a.ts"]);
  });

  it("draws a Default reply's avatar in the Plan view with the Default's letter and colours, as the members row does", async () => {
    const planned = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Move the cache",
      new ReplyPlan([], null, "# Move the cache", false).toJson(), SampleData.timestamp)]);
    const look = (avatar: HTMLElement | null): string[] => [avatar?.textContent?.trim() ?? "", avatar?.style.getPropertyValue("--nol-avatar-fill") ?? "",
      avatar?.style.getPropertyValue("--nol-avatar-letter") ?? ""];
    const member = TestBed.createComponent(TeammateAvatarComponent);
    member.componentRef.setInput("teammate", null);
    member.detectChanges();
    await create(new Map(), planned);
    fixture.componentRef.setInput("panel", ReplyPanel.Plan);
    await fixture.whenStable();

    await Wait.until(() => expect(element().querySelector(".nol-teamrun-reply-plan nol-teamrun-plan-card nol-avatar")).not.toBeNull());
    const shown = look(element().querySelector(".nol-teamrun-reply-plan nol-teamrun-plan-card nol-avatar"));

    expect(shown).toEqual(look((member.nativeElement as HTMLElement).querySelector("nol-avatar")));
    expect(shown[0]).toBe("D");
  });

  it("gives the Plan view's message the plan's text, then its checklist a step a line, as the text its Copy writes, and none for a reply without a plan", async () => {
    const steps = [new PlanStep("Read the code", PlanStepStatus.Completed, null), new PlanStep("Fix the bug", PlanStepStatus.InProgress, "Fixing the bug")];
    const planned = (plan: ReplyPlan): Message => SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Plan",
      plan.toJson(), SampleData.timestamp)]);
    const copied = (): string | null => (fixture.debugElement.query(By.directive(MessageComponent)).componentInstance as MessageComponent).copyText();
    await create(new Map(), planned(new ReplyPlan([], null, "# Move the cache\n\nMove it.")));
    fixture.componentRef.setInput("panel", ReplyPanel.Plan);
    await fixture.whenStable();

    await Wait.until(() => expect(element().querySelector(".nol-teamrun-reply-plan")).not.toBeNull());
    expect(copied()).toBe("# Move the cache\n\nMove it.");
    expect([element().querySelectorAll(".nol-message-copy").length, element().querySelector(".nol-message-copy")?.tagName]).toEqual([1, "BUTTON"]);
    await show(planned(new ReplyPlan(steps, null)));
    expect(copied()).toBe("Read the code\nFix the bug");
    await show(planned(new ReplyPlan(steps, null, "# Move the cache")));
    expect(copied()).toBe("# Move the cache\n\nRead the code\nFix the bug");
    await show(SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, []));
    expect(copied()).toBeNull();
  });

  describe("folding a plan in the Plan view", () => {
    const showPlan = async (message: Message): Promise<PlanFold> => {
      await create(new Map(), message);
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .name")).not.toBeNull());
      return new PlanFold(element());
    };

    it("starts a running plan open and a finished one folded, to its header alone", async () => {
      const running = await showPlan(PlanFold.reply("r1", MessageStatus.Running, 1));
      const wasOpen = [running.isOpen, running.body !== null, running.chevron];
      await show(PlanFold.reply("r2", MessageStatus.Completed, 2));

      expect(wasOpen).toEqual([true, true, Resources.expandedIcon]);
      expect([running.isOpen, running.body, running.chevron]).toEqual([false, null, Resources.collapsedIcon]);
    });

    it("folds a running plan when its last step finishes, and leaves open one whose reply ended with steps left, since its steps aren't done", async () => {
      const plan = await showPlan(PlanFold.reply("r1", MessageStatus.Running, 1));
      await show(PlanFold.reply("r1", MessageStatus.Running, 2));
      const whenDone = plan.isOpen;
      await show(PlanFold.reply("r2", MessageStatus.Running, 0));
      const nextRunning = plan.isOpen;
      await show(PlanFold.reply("r2", MessageStatus.Interrupted, 0));

      expect([whenDone, nextRunning, plan.isOpen, plan.body !== null]).toEqual([false, true, true, true]);
    });

    it("chooses the plan's reply as it folds or opens it from the header, as a click on the card did before it folded", async () => {
      const plan = await showPlan(PlanFold.reply("r1", MessageStatus.Running, 1));
      let chosen = 0;
      fixture.componentInstance.chosen.subscribe(() => chosen++);
      plan.toggle.click();
      await fixture.whenStable();
      plan.toggle.click();
      await fixture.whenStable();

      expect([chosen, plan.isOpen]).toEqual([2, true]);
    });

    it("keeps a running plan the person folded and opened again open when it finishes", async () => {
      const plan = await showPlan(PlanFold.reply("r1", MessageStatus.Running, 1));
      plan.toggle.click();
      await fixture.whenStable();
      const folded = [plan.isOpen, plan.body];
      plan.toggle.click();
      await fixture.whenStable();
      await show(PlanFold.reply("r1", MessageStatus.Completed, 2));

      expect(folded).toEqual([false, null]);
      expect([plan.isOpen, plan.body !== null]).toEqual([true, true]);
    });

    it("keeps a plan the person opened or folded as they left it in a new row for the same reply while the chat is open, and each reply's choice its own", async () => {
      const finished = await showPlan(PlanFold.reply("r1", MessageStatus.Completed, 2));
      finished.toggle.click();
      await fixture.whenStable();
      await show(PlanFold.reply("r2", MessageStatus.Running, 1));
      new PlanFold(element()).toggle.click();
      await fixture.whenStable();
      fixture.destroy();
      const again = await showPlan(PlanFold.reply("r1", MessageStatus.Completed, 2));
      const reopened = again.isOpen;
      await show(PlanFold.reply("r2", MessageStatus.Running, 1));

      expect([reopened, again.isOpen]).toEqual([true, false]);
    });

    it("flips the plan from its header button by Enter and by Space, the button saying whether it is open and named by the teammate, the time and the progress", async () => {
      const plan = await showPlan(PlanFold.reply("r1", MessageStatus.Running, 1));
      plan.toggle.focus();
      await userEvent.keyboard("{Enter}");
      await fixture.whenStable();
      const afterEnter = plan.isOpen;
      await userEvent.keyboard(" ");
      await fixture.whenStable();
      const name = plan.toggle.textContent?.replace(/\s+/g, " ").trim();

      expect([afterEnter, plan.isOpen, document.activeElement === plan.toggle]).toEqual([false, true, true]);
      expect([within(plan.toggle, ".name").textContent?.trim(), TestBed.inject(TimeFormatService).time(SampleData.timestamp), "1 of 2"].map(t => name?.includes(t ?? "-") ?? false))
        .toEqual([true, true, true]);
    });

    it("leaves a plan that finishes open while the reader is scrolled up, so nothing moves under them, and folds it once they are back at the end", async () => {
      const plan = await showPlan(PlanFold.reply("r1", MessageStatus.Running, 1));
      fixture.componentRef.setInput("isReaderAtEnd", false);
      await show(PlanFold.reply("r1", MessageStatus.Completed, 2));
      const height = element().getBoundingClientRect().height;
      const whileUp = [plan.isOpen, plan.body !== null];
      fixture.componentRef.setInput("isReaderAtEnd", true);
      await fixture.whenStable();

      expect(whileUp).toEqual([true, true]);
      expect(height).toBeGreaterThan(element().getBoundingClientRect().height);
      expect([plan.isOpen, plan.body]).toEqual([false, null]);
    });
  });

  describe("when no checkpoint was taken because the folder is too large", () => {
    afterEach(() => localStorage.removeItem(Resources.dismissedCheckpointNotesStorageKey));

    it("shows its card in the Changes panel in place of its text, the reply's other notes as text, and neither card nor text in a later reply that repeats it", async () => {
      await create(new Map(), TooLargeNoteCase.reply("r1", false));

      expect([TooLargeNoteCase.cardsIn(element()), TooLargeNoteCase.notesIn(element())]).toEqual([1, [TooLargeNoteCase.outsideText]]);
      await show(TooLargeNoteCase.reply("r2", true));

      expect([TooLargeNoteCase.cardsIn(element()), TooLargeNoteCase.notesIn(element())]).toEqual([0, [TooLargeNoteCase.outsideText]]);
      fixture.componentRef.setInput("panel", ReplyPanel.Activity);
      await show(TooLargeNoteCase.reply("r1", false));

      expect(TooLargeNoteCase.cardsIn(element())).toBe(0);
    });

    it("gives a copy the card's words and the reply's other notes, and only the notes once the card is dismissed", async () => {
      await create(new Map(), TooLargeNoteCase.reply("r1", false));
      const shown = [CopiedLine.copied(fixture), CopiedLine.drawn(fixture, "button")];
      await click(".nol-teamrun-checkpoint-note-dismiss");

      expect(shown[0]).toEqual(shown[1]);
      expect(CopiedLine.copied(fixture)).toEqual(CopiedLine.drawn(fixture));
      expect(CopiedLine.copied(fixture)).not.toEqual(shown[0]);
    });

    it("hides a dismissed card for good, the reply's other notes staying, and still shows another reply's", async () => {
      await create(new Map(), TooLargeNoteCase.reply("r1", false));
      within(element(), ".nol-teamrun-checkpoint-note-dismiss").click();
      await fixture.whenStable();

      expect([TooLargeNoteCase.cardsIn(element()), TooLargeNoteCase.notesIn(element()), localStorage.getItem(Resources.dismissedCheckpointNotesStorageKey)])
        .toEqual([0, [TooLargeNoteCase.outsideText], "[\"r1\"]"]);
      fixture.destroy();
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ChatStoreService, useValue: store }, CopiedLinesService, ReplyHistoryService,
          provideMarkdown()]
      });
      history = TestBed.inject(ReplyHistoryService);
      await create(new Map(), TooLargeNoteCase.reply("r1", false));

      expect(TooLargeNoteCase.cardsIn(element())).toBe(0);
      await show(TooLargeNoteCase.reply("r2", false));

      expect(TooLargeNoteCase.cardsIn(element())).toBe(1);
    });
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("overlays Loading at the row's bottom end on the raised background with medium corners, without moving the row", async () => {
      const reply = edited("r1", "D:\\repo\\a.ts");
      await create(new Map([["r1", () => new Promise<JsonValue>(() => undefined)]]), reply);
      const before = element().getBoundingClientRect();

      await click("nol-teamrun-edited-files button.name");
      const loading = element().querySelector<HTMLElement>("[role='status']") as HTMLElement;
      const row = element().getBoundingClientRect();
      const box = loading.getBoundingClientRect();
      const style = getComputedStyle(loading);

      expect(AppearanceFixture.measureLook("space-1")).toBeGreaterThan(0);
      expect(style.position).toBe("absolute");
      AppearanceFixture.expectPixels(row.height, before.height);
      AppearanceFixture.expectPixels(row.bottom - box.bottom, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(row.right - box.right, AppearanceFixture.measureLook("content-padding-inline"));
      for (const padding of [style.paddingTop, style.paddingInlineStart, style.paddingBottom, style.paddingInlineEnd])
        AppearanceFixture.expectPixels(Number.parseFloat(padding), AppearanceFixture.measureLook("space-1"));
      expect(AppearanceFixture.measureLook("radius-medium")).toBeGreaterThan(0);
      for (const radius of [style.borderStartStartRadius, style.borderStartEndRadius, style.borderEndStartRadius, style.borderEndEndRadius])
        AppearanceFixture.expectPixels(Number.parseFloat(radius), AppearanceFixture.measureLook("radius-medium"));
      if (forcedColors !== "active")
        expect(style.backgroundColor).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "raised"));
    });

    it("keeps Loading at the content's bottom end in a feed's last row and in a plan's row, inside the row's padding", async () => {
      const reply = edited("r1", "D:\\repo\\a.ts");
      await create(new Map([["r1", () => new Promise<JsonValue>(() => undefined)]]), reply);
      await click("nol-teamrun-edited-files button.name");
      const loading = element().querySelector<HTMLElement>("[role='status']") as HTMLElement;
      const inline = AppearanceFixture.measureLook("content-padding-inline");
      const block = AppearanceFixture.measureLook("view-padding-block");
      const space = (n: number): number => AppearanceFixture.measureLook(`space-${String(n)}`);
      const expectGaps = (end: number, bottom: number): void => {
        const row = element().getBoundingClientRect();
        const box = loading.getBoundingClientRect();
        AppearanceFixture.expectPixels(row.right - box.right, end);
        AppearanceFixture.expectPixels(row.bottom - box.bottom, bottom);
      };

      expect([inline, block].every(t => t > 0)).toBe(true);
      element().classList.add("nol-teamrun-reply-first", "nol-teamrun-reply-last");
      await fixture.whenStable();
      expectGaps(inline, space(1) + block);
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();
      expectGaps(inline, space(2) + block);
      element().classList.remove("nol-teamrun-reply-first", "nol-teamrun-reply-last");
      await fixture.whenStable();
      expectGaps(inline, 0);
    });

    it("puts a reply's stats half a rem after its time on the header's line, in the header's muted type, and at the header's start on the next line when they don't fit", async () => {
      const reply = measured(MessageStatus.Completed);
      await create(new Map([["r1", () => Promise.resolve(reply.toJson())]]), reply);
      fixture.componentRef.setInput("panel", ReplyPanel.Activity);
      await fixture.whenStable();
      const header = element().querySelector<HTMLElement>(".nol-teamrun-reply-header")!;
      const time = header.querySelector<HTMLElement>(".nol-teamrun-reply-name > span:last-child")!;
      const stats = element().querySelector<HTMLElement>(".nol-teamrun-reply-stats")!;
      const middle = (box: DOMRect): number => (box.top + box.bottom) / 2;

      expect(header.contains(stats)).toBe(true);
      AppearanceFixture.expectPixels(stats.getBoundingClientRect().left - time.getBoundingClientRect().right, AppearanceFixture.measureLook("space-2"));
      AppearanceFixture.expectPixels(middle(stats.getBoundingClientRect()), middle(time.getBoundingClientRect()));
      AppearanceFixture.expectPixels(header.getBoundingClientRect().height, time.getBoundingClientRect().height);
      expect([getComputedStyle(stats).color, getComputedStyle(stats).fontSize]).toEqual([getComputedStyle(header).color, getComputedStyle(header).fontSize]);

      element().style.width = "12rem";
      await fixture.whenStable();
      AppearanceFixture.expectPixels(stats.getBoundingClientRect().left, header.getBoundingClientRect().left);
      AppearanceFixture.expectPixels(stats.getBoundingClientRect().top, time.getBoundingClientRect().bottom);
      expect(stats.getBoundingClientRect().right).toBeLessThanOrEqual(header.getBoundingClientRect().right);
    });

    it("says Not approved once, at the end of a refused plan's card header in the Plan view, after the teammate and time, in the header's muted type, and nothing for one not refused", async () => {
      const planned = (rejected: boolean): Message => SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [],
        SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Move the cache",
        new ReplyPlan([], null, "# Move the cache", rejected).toJson(), SampleData.timestamp)]);
      await create(new Map(), planned(false));
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();

      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .name")).not.toBeNull());
      const kept = element().textContent?.includes(Resources.planNotApproved);
      await show(planned(true));
      const header = within(element(), "nol-teamrun-plan-card .header");
      const [time, progress] = [within(header, ".time"), within(header, ".progress")];

      expect([kept, progress.textContent?.trim(), element().textContent?.split(Resources.planNotApproved).length, time.textContent?.trim()])
        .toEqual([false, Resources.planNotApproved, 2, TestBed.inject(TimeFormatService).time(SampleData.timestamp)]);
      expect(progress.getBoundingClientRect().left).toBeGreaterThan(time.getBoundingClientRect().right);
      expect([getComputedStyle(progress).color, getComputedStyle(progress).fontSize])
        .toEqual([getComputedStyle(time).color, getComputedStyle(header).fontSize]);
      if (forcedColors !== "active")
        expect(getComputedStyle(progress).color).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "text-muted"));
    });

    it("heads a plan's card in the Plan view with its teammate's avatar, name muted at weight 400 as the row above it was, and time in place of Plan, on one line with its progress at the end, Copy centred on the header past the progress, and no row above the card", async () => {
      const steps = [new PlanStep("Read the code", PlanStepStatus.Completed, null), new PlanStep("Fix the bug", PlanStepStatus.Completed, null)];
      const planned = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Plan", new ReplyPlan(steps, null).toJson(),
        SampleData.timestamp)]);
      await create(new Map(), planned);
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .name")).not.toBeNull());
      const message = within(element(), ".nol-teamrun-reply-plan");
      const card = within(message, "nol-teamrun-plan-card");
      const header = within(card, ".header");
      const parts = [...header.querySelectorAll(".avatar, .name, .time, .progress, .chevron")]
        .map(t => t.localName === "nol-avatar" ? "avatar" : t.classList[0]);
      const chevron = within(header, ".chevron").getBoundingClientRect();
      const avatar = within(header, "nol-avatar").getBoundingClientRect();
      const name = within(header, ".name").getBoundingClientRect();
      const time = within(header, ".time").getBoundingClientRect();
      const progress = within(header, ".progress").getBoundingClientRect();
      const box = header.getBoundingClientRect();
      const middle = (rect: DOMRect): number => rect.top + rect.height / 2;
      const gap = Number.parseFloat(getComputedStyle(header).columnGap);

      expect([parts, name.width > 0, header.textContent?.includes(Resources.planTitle), message.querySelectorAll(".nol-message-header, .nol-message-author").length,
        header.querySelector(".name")?.textContent?.trim(), header.querySelector(".progress")?.textContent?.trim()])
        .toEqual([["avatar", "name", "time", "progress", "chevron"], true, false, 0, element().querySelector(".nol-message-label")?.textContent?.split(",")[0], "2 of 2"]);
      expect(getComputedStyle(within(header, ".name")).fontWeight).toBe("400");
      if (forcedColors !== "active")
        expect(getComputedStyle(within(header, ".name")).color).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "text-muted"));
      for (const part of [avatar, name, time, progress, chevron])
        AppearanceFixture.expectPixels(middle(part), middle(box));
      AppearanceFixture.expectPixels(name.left - avatar.right, gap);
      AppearanceFixture.expectPixels(time.left - name.right, gap);
      expect(progress.left).toBeGreaterThan(time.right + gap);

      const copy = within(message, ".nol-message-copy").getBoundingClientRect();
      const icon = Number.parseFloat(getComputedStyle(within(message, ".nol-message-copy .nol-icon-button-glyph")).fontSize);
      AppearanceFixture.expectPixels(avatar.width, icon);
      AppearanceFixture.expectPixels(avatar.height, icon);
      AppearanceFixture.expectPixels(middle(avatar), middle(copy));
      AppearanceFixture.expectPixels(middle(copy), middle(box));
      AppearanceFixture.expectPixels(chevron.left - progress.right, gap);
      expect(copy.left).toBeGreaterThanOrEqual(chevron.right + gap - 0.5);
      expect(copy.right).toBeLessThanOrEqual(card.getBoundingClientRect().right + 0.5);
    });

    it("keeps a plan card's Copy shown at rest, muted, in the text color while hovered or keyboard-focused, with its step count ending at the same place on every card", async () => {
      const planOf = (done: number, count: number): Message => SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [],
        SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Plan",
        new ReplyPlan(Array.from({ length: count }, (_, index) => new PlanStep(`Step ${index + 1}`, index < done ? PlanStepStatus.Completed : PlanStepStatus.Pending, null)),
          null).toJson(), SampleData.timestamp)]);
      const park = await AppearanceFixture.parkPointerAsync();
      try {
        const ends: number[] = [];
        for (const plan of [planOf(2, 2), planOf(1, 12)]) {
          await create(new Map(), plan);
          fixture.componentRef.setInput("panel", ReplyPanel.Plan);
          await fixture.whenStable();
          await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .progress")).not.toBeNull());
          const message = within(element(), ".nol-teamrun-reply-plan");
          const copy = within(message, ".nol-message-copy");
          const glyph = within(copy, ".nol-icon-button-glyph");
          const card = within(message, "nol-teamrun-plan-card").getBoundingClientRect();
          const box = copy.getBoundingClientRect();

          expect(message.matches(":hover, :focus-within")).toBe(false);
          const shown = (): string[] => {
            const opacities: string[] = [];
            for (let part: HTMLElement | null = copy; !Object.isNull(part) && part !== message; part = part.parentElement)
              opacities.push(getComputedStyle(part).opacity);
            return opacities.filter(t => t !== "1");
          };
          await Wait.until(() => expect(shown()).toEqual([]));
          expect([box.width > 0, box.height > 0, box.right <= card.right + 0.5, box.top >= card.top - 0.5]).toEqual([true, true, true, true]);
          if (forcedColors !== "active")
            expect(getComputedStyle(glyph).color).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "text-muted"));
          ends.push(card.right - within(message, "nol-teamrun-plan-card .header .progress").getBoundingClientRect().right);
        }

        expect(ends).toHaveLength(2);
        AppearanceFixture.expectPixels(Required.of(ends[1]), Required.of(ends[0]));
        const copy = within(within(element(), ".nol-teamrun-reply-plan"), ".nol-message-copy");
        const color = (): string => getComputedStyle(within(copy, ".nol-icon-button-glyph")).color;
        const text = forcedColors === "active" ? color() : AppearanceFixture.readColor(FixtureTheme.theme, mode, "text");
        await userEvent.hover(copy);
        await Wait.until(() => expect(color()).toBe(text));
        await userEvent.unhover(copy);
        for (let tabs = 0; tabs < 20 && document.activeElement !== copy; tabs++)
          await userEvent.tab();
        expect([document.activeElement === copy, copy.matches(":focus-visible")]).toEqual([true, true]);
        await Wait.until(() => expect(color()).toBe(text));
      } finally {
        park.remove();
      }
    });

    it("sets a plan card's avatar and Copy's hover square at one gap from the card's top corners, the avatar's from the start and Copy's from the end the same as Copy's from the top", async () => {
      const steps = [new PlanStep("Read the code", PlanStepStatus.Completed, null), new PlanStep("Fix the bug", PlanStepStatus.Pending, null)];
      const planned = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Plan", new ReplyPlan(steps, null).toJson(),
        SampleData.timestamp)]);
      await create(new Map(), planned);
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .name")).not.toBeNull());
      const message = within(element(), ".nol-teamrun-reply-plan");
      const outer = within(message, "nol-teamrun-plan-card").getBoundingClientRect();
      const avatar = within(message, "nol-teamrun-plan-card .header nol-avatar").getBoundingClientRect();
      const button = within(message, ".nol-message-copy");
      const target = button.getBoundingClientRect();
      const square = Number.parseFloat(getComputedStyle(button, "::before").width);
      const squareTop = target.top + (target.height - square) / 2;
      const squareEnd = target.right - (target.width - square) / 2;
      const corner = squareTop - outer.top;

      expect(corner).toBeGreaterThan(0);
      AppearanceFixture.expectPixels(square, AppearanceFixture.measureLook("icon-button"));
      AppearanceFixture.expectPixels(outer.right - squareEnd, corner);
      AppearanceFixture.expectPixels(avatar.left - outer.left, corner);
    });

    it("draws a plan card's ring in the card border colour on all four sides, selected or not and hovered or not, apart from the selected row's background, and under forced colours outlines the selected message in Highlight", async () => {
      const steps = [new PlanStep("Read the code", PlanStepStatus.Completed, null)];
      const planned = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Plan", new ReplyPlan(steps, null).toJson(),
        SampleData.timestamp)]);
      await create(new Map(), planned);
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .name")).not.toBeNull());
      const message = within(element(), ".nol-teamrun-reply-plan");
      const card = within(message, "nol-teamrun-plan-card");
      const sides = (): string[] => {
        const style = getComputedStyle(card);
        return [style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor];
      };
      const unselected = sides();
      fixture.componentRef.setInput("selected", true);
      await fixture.whenStable();
      const selected = sides();
      await userEvent.hover(card);
      const hovered = sides();
      await userEvent.unhover(card);
      const width = Number.parseFloat(getComputedStyle(card).borderTopWidth);

      expect([card.classList.contains("selected"), width > 0]).toEqual([true, true]);
      if (forcedColors !== "active") {
        expect(unselected).toEqual(Array(4).fill(AppearanceFixture.readColor(FixtureTheme.theme, mode, "card-border")));
        expect(selected).toEqual(unselected);
        expect(hovered).toEqual(unselected);
        expect(getComputedStyle(message).backgroundColor).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "raised"));
        expect(selected[0]).not.toBe(getComputedStyle(message).backgroundColor);
      }
      else {
        const probe = document.body.appendChild(document.createElement("div"));
        probe.style.color = "Highlight";
        const highlight = getComputedStyle(probe).color;
        probe.remove();
        const outline = getComputedStyle(message);
        expect([outline.outlineStyle, outline.outlineColor]).toEqual(["solid", highlight]);
        AppearanceFixture.expectPixels(Number.parseFloat(outline.outlineWidth), 2 * AppearanceFixture.measureLook("border-width"));
      }
    });

    it.each([["the fixture theme"], ["the kit's own theme"]])("fills a plan card's header inside its ring and raises it a step above the selected row, hovered or not, in %s", async look => {
      const theme = look === "the fixture theme" ? FixtureTheme.theme : DefaultTheme.theme;
      AppearanceFixture.apply(theme, mode);
      const steps = [new PlanStep("Read the code", PlanStepStatus.Completed, null)];
      const planned = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Plan", new ReplyPlan(steps, null).toJson(),
        SampleData.timestamp)]);
      await create(new Map(), planned);
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .name")).not.toBeNull());
      const message = within(element(), ".nol-teamrun-reply-plan");
      const card = within(message, "nol-teamrun-plan-card");
      const header = within(card, ".header");
      const measure = (): { color: string; insets: number[] } => {
        const box = card.getBoundingClientRect();
        const inner = header.getBoundingClientRect();
        const border = Number.parseFloat(getComputedStyle(card).borderTopWidth);
        return { color: getComputedStyle(header).backgroundColor, insets: [inner.left - box.left - border, box.right - border - inner.right, inner.top - box.top - border] };
      };
      const states = [measure()];
      await userEvent.hover(card);
      states.push(measure());
      const actions = within(message, ".nol-message-actions");
      const overlay = actions.getBoundingClientRect().top - card.getBoundingClientRect().top - Number.parseFloat(getComputedStyle(card).borderTopWidth);
      expect([getComputedStyle(actions).opacity, overlay >= -0.5, getComputedStyle(actions).backgroundColor.endsWith(", 0)")]).toEqual(["1", true, true]);
      fixture.componentRef.setInput("selected", true);
      await fixture.whenStable();
      states.push(measure());
      await userEvent.unhover(card);
      states.push(measure());
      const row = getComputedStyle(message).backgroundColor;

      for (const inset of states.flatMap(t => t.insets))
        AppearanceFixture.expectPixels(inset, 0);
      if (forcedColors !== "active") {
        const plain = AppearanceFixture.readColor(theme, mode, "code-header");
        const raised = AppearanceFixture.readColor(theme, mode, "code-header-raised");
        expect(states.map(t => t.color)).toEqual([plain, plain, raised, raised]);
        if (theme === FixtureTheme.theme)
          expect(row).toBe(AppearanceFixture.readColor(theme, mode, "raised"));
        if (theme === FixtureTheme.theme || mode === ThemeMode.Dark)
          expect(raised).not.toBe(row);
        else
          expect(raised).toBe(plain);
      }
    });

    it("centres Copy on the plan card's header in the kit's own theme too, with the message's padding the same all round", async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const steps = [new PlanStep("Read the code", PlanStepStatus.Completed, null)];
      const planned = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
        SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Plan", new ReplyPlan(steps, null).toJson(),
        SampleData.timestamp)]);
      await create(new Map(), planned);
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .name")).not.toBeNull());
      const message = within(element(), ".nol-teamrun-reply-plan");
      const header = within(message, "nol-teamrun-plan-card .header").getBoundingClientRect();
      const copy = within(message, ".nol-message-copy").getBoundingClientRect();
      const padding = getComputedStyle(message);

      AppearanceFixture.expectPixels(copy.top + copy.height / 2, header.top + header.height / 2);
      expect([padding.paddingTop, padding.paddingRight, padding.paddingBottom]).toEqual([padding.paddingLeft, padding.paddingLeft, padding.paddingLeft]);
      AppearanceFixture.expectPixels(Number.parseFloat(padding.paddingTop), AppearanceFixture.measureLook("space-2"));
    });

    it("gives up a plan header's time first, then the name and then the avatar as the Plans panel narrows to 10rem, each whole or left out, with the arrow and Copy whole at their place, and shortens only a status that doesn't fit alone", async () => {
      const replies = [PlanHeader.reply("r1", 6, 6), PlanHeader.reply("r2", 12, 24), PlanHeader.reply("r3", 0, 0, true), PlanHeader.reply("r4", 0, 0)];
      await create(new Map(), PlanHeader.reply("r0", 2, 2));
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .name")).not.toBeNull());
      const header = new PlanHeader(element());

      for (const theme of [FixtureTheme.theme, DefaultTheme.theme]) {
        AppearanceFixture.apply(theme, mode);
        for (const reply of replies) {
          await show(reply);
          element().style.width = `${PlanHeader.WIDE}rem`;
          const [arrow, copy, spare] = [header.widthOf(".chevron"), header.widthOf(".nol-message-copy"), header.spare];
          expect([header.shown.slice(0, 3), header.isCut(".name")]).toEqual([[".avatar", ".name", ".time"], false]);
          for (let width = PlanHeader.WIDE; width >= PlanHeader.NARROWEST; width -= 0.5) {
            element().style.width = `${width}rem`;
            const at = `${reply.id} at ${width}rem`;
            expect([header.isInOrder, header.isWhole, header.tightest >= header.gap - 0.5], `${at}: ${header.shown.join(" ")}`).toEqual([true, true, true]);
            expect(header.isStatusCut && header.shown.includes(".avatar"), at).toBe(false);
            AppearanceFixture.expectPixels(header.widthOf(".chevron"), arrow);
            AppearanceFixture.expectPixels(header.widthOf(".nol-message-copy"), copy);
            AppearanceFixture.expectPixels(header.spare, spare);
          }
        }
      }
      const narrowest: string[] = [];
      for (const reply of replies) {
        await show(reply);
        narrowest.push(`${header.isStatusCut ? "cut" : "whole"}, ${header.isTimeShown ? "time" : "no time"}`);
      }

      expect(narrowest).toEqual(["whole, no time", "whole, no time", "whole, no time", "whole, no time"]);
      await show(PlanHeader.reply("r3", 0, 0, true));
      element().style.width = `${PlanHeader.CUT}rem`;
      expect(header.isStatusCut).toBe(true);
      expect(within(element(), "nol-teamrun-plan-card .header").textContent).toContain(TestBed.inject(TimeFormatService).time(SampleData.timestamp));
    });

    it("shows a plan's whole status in a tooltip when the panel is too narrow for it", async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await create(new Map(), PlanHeader.reply("r1", 0, 0, true));
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .progress")).not.toBeNull());
      element().style.width = `${PlanHeader.CUT}rem`;
      const status = within(element(), "nol-teamrun-plan-card .header .progress");

      await userEvent.hover(status);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe(Resources.planNotApproved));
      await userEvent.unhover(status);
    });

    it("folds a plan card in the Plan view to its header, the card ending one border below it, with its chevron at the header's end before Copy, and opens it again", async () => {
      await create(new Map(), PlanFold.reply("r1", MessageStatus.Running, 1));
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();
      await Wait.until(() => expect(element().querySelector("nol-teamrun-plan-card .header .name")).not.toBeNull());
      const plan = new PlanFold(element());
      const open = plan.card.getBoundingClientRect().height;
      plan.toggle.click();
      await fixture.whenStable();
      const card = plan.card.getBoundingClientRect();
      const header = plan.toggle.getBoundingClientRect();
      const border = Number.parseFloat(getComputedStyle(plan.card).borderBottomWidth);
      const chevron = within(plan.toggle, ".chevron").getBoundingClientRect();
      const copy = within(element(), ".nol-message-copy").getBoundingClientRect();
      const gap = Number.parseFloat(getComputedStyle(plan.toggle).columnGap);

      expect([plan.isOpen, plan.body]).toEqual([false, null]);
      expect(border).toBeGreaterThan(0);
      AppearanceFixture.expectPixels(card.bottom - header.bottom, border);
      AppearanceFixture.expectPixels(header.top - card.top, border);
      AppearanceFixture.expectPixels(header.height, AppearanceFixture.measureLook("code-header-height"));
      expect(open).toBeGreaterThan(card.height);
      AppearanceFixture.expectPixels(chevron.top + chevron.height / 2, header.top + header.height / 2);
      expect(copy.left).toBeGreaterThanOrEqual(chevron.right + gap - 0.5);
      if (forcedColors !== "active") {
        (await AppearanceFixture.parkPointerAsync()).remove();
        expect(getComputedStyle(within(plan.toggle, ".chevron")).color).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "icon-color"));
      }
      plan.toggle.click();
      await fixture.whenStable();
      AppearanceFixture.expectPixels(plan.card.getBoundingClientRect().height, open);
    });

    it("shows the step its reply left in progress as not done in the Plan view once the reply ends, its mark the size and place of a step not started", async () => {
      const planned = (status: MessageStatus): Message => SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [],
        SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), status, [new MessageDetail(0, DetailKind.Plan, "Plan", new ReplyPlan([
        new PlanStep("Read the code", PlanStepStatus.Completed, null), new PlanStep("Fix the bug", PlanStepStatus.InProgress, "Fixing the bug"),
        new PlanStep("Run the tests", PlanStepStatus.Pending, null)], null).toJson(), SampleData.timestamp)]);
      const steps = (): (string | boolean)[][] => [...element().querySelectorAll("nol-plan .nol-plan-step")]
        .map(t => [t.querySelector(".nol-plan-text")?.textContent?.trim() ?? "", !Object.isNull(t.querySelector(".nol-plan-spinner"))]);
      await create(new Map(), planned(MessageStatus.Running));
      fixture.componentRef.setInput("panel", ReplyPanel.Plan);
      await fixture.whenStable();

      await Wait.until(() => expect(steps()).toEqual([["Read the code", false], ["Fixing the bug", true], ["Run the tests", false]]));
      await show(planned(MessageStatus.Interrupted));
      const markers = [...element().querySelectorAll("nol-plan .nol-plan-marker")].map(t => t.getBoundingClientRect());
      expect(markers.length).toBe(3);
      const [ended = new DOMRect(), pending = new DOMRect()] = markers.slice(1);

      expect(steps()).toEqual([["Read the code", false], ["Fix the bug", false], ["Run the tests", false]]);
      AppearanceFixture.expectPixels(ended.left, pending.left);
      AppearanceFixture.expectPixels(ended.width, pending.width);
      AppearanceFixture.expectPixels(ended.height, pending.height);
    });
  });
});
