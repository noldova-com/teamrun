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
import { AttachmentContent, ContentClip, ContentRange, DetailKind, FileChangeSummary, type Message, MessageContentReadParams, MessageDetail, MessageStatus, MethodName,
  PlanStep, PlanStepStatus, ReplyPlan, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";
import { Announcer, ClipboardWriter, ThemeMode, ToolCallStatus } from "@noldova/ui.components.angular";
import { MarkdownViewComponent, provideMarkdown } from "@noldova/ui.components.angular/markdown";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { AppearanceFixture, ClipboardWriterFixture, CodeHighlightingFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { BareStepCase } from "../../../fixtures/bare-step-case.fixture";
import { CallRows } from "../../../fixtures/call-rows.fixture";
import { CopiedLine } from "../../../fixtures/copied-line.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FocusRing } from "../../../fixtures/focus-ring.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OwnCorners } from "../../../fixtures/own-corners.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { ResultLengthCase } from "../../../fixtures/result-length-case.fixture";
import { RowSize } from "../../../fixtures/row-size.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { ShownText } from "../../../fixtures/shown-text.fixture";
import { StepCalls } from "../../../fixtures/step-calls.fixture";
import type { StepInputs } from "../../../fixtures/step-inputs.fixture";
import { ThemeCase } from "../../../fixtures/theme-case.fixture";
import { ThoughtWidthCase } from "../../../fixtures/thought-width-case.fixture";
import { TokenColor } from "../../../fixtures/token-color.fixture";
import { ToolCallCards } from "../../../fixtures/tool-call-cards.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { ActivityBlockComponent } from "../../../../src/app/components/activity-block/activity-block.component";
import type { IRowReveal } from "../../../../src/app/interfaces/i-row-reveal";
import { ActivityEntry } from "../../../../src/app/models/activity-entry";
import { ReplyExpansion } from "../../../../src/app/models/reply-expansion";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ImageViewerService } from "../../../../src/app/services/image-viewer.service";
import { ScrollReveal } from "../../../../src/app/models/scroll-reveal";
import { ClippedContentService } from "../../../../src/app/services/clipped-content.service";
import { FormatterService } from "../../../../src/app/services/formatter.service";
import { Resources } from "../../../../src/resources";

describe("ActivityBlockComponent", () => {
  const output = Array.from({ length: 12 }, (_, index) => `line ${index}`).join("\n");
  const message: Message = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
    new MessageDetail(0, DetailKind.Command, `> ls\n${output}`, { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp),
    new MessageDetail(1, DetailKind.Note, "Read: D:\\repo\\a.ts", { tool: "Read", title: "Read D:\\repo\\a.ts", toolUseId: "t2" }, SampleData.timestamp)
  ]);
  const steps: Message = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
    new MessageDetail(0, DetailKind.Reasoning, "Weighing a temporary project.\nThen the build.", null, SampleData.timestamp),
    ...message.details.map(t => new MessageDetail(t.sequence + 1, t.kind, t.text, t.payload, t.createdAt)),
    new MessageDetail(3, DetailKind.Command, "> make\nmake: no rule", { tool: "Bash", toolUseId: "t4" }, SampleData.timestamp),
    new MessageDetail(4, DetailKind.Note, "exit 2", { toolUseId: "t4", isError: true }, SampleData.timestamp)
  ]);
  const denied: Message = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
    new MessageDetail(0, DetailKind.Command, "> rm -rf build", { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp),
    new MessageDetail(1, DetailKind.Note, "The person denied it.", { toolUseId: "t1", isError: true, denied: true }, SampleData.timestamp),
    new MessageDetail(2, DetailKind.Command, "> make", { tool: "Bash", toolUseId: "t2" }, SampleData.timestamp),
    new MessageDetail(3, DetailKind.Note, "exit 2", { toolUseId: "t2", isError: true }, SampleData.timestamp)
  ]);
  const unread = "TeamRun can't read this step. It kept the step's saved data.";
  const unreadable: Message = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
    ...message.details, new MessageDetail(2, DetailKind.Note, unread, { storedJson: "{}" }, SampleData.timestamp)]);
  const render = (expansion: ReplyExpansion, shown: Message = message): ComponentFixture<ActivityBlockComponent> => {
    TestBed.configureTestingModule({ imports: [ActivityBlockComponent] });
    const fixture = TestBed.createComponent(ActivityBlockComponent);
    fixture.componentRef.setInput("message", shown);
    fixture.componentRef.setInput("entries", TestBed.inject(FormatterService).activity(shown));
    fixture.componentRef.setInput("rootPath", "D:\\repo");
    fixture.componentRef.setInput("expansion", expansion);
    fixture.detectChanges();
    return fixture;
  };
  const click = async (fixture: ComponentFixture<ActivityBlockComponent>, button: HTMLButtonElement | null | undefined): Promise<void> => {
    button?.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const explore = (count: number): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Running, [
    new MessageDetail(0, DetailKind.SubAgent, "Explore the parser",
      new SubAgent("ta", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Running, false, 3, 1200).toJson(), SampleData.timestamp),
    new MessageDetail(1, DetailKind.Plan, "plan", new ReplyPlan([new PlanStep("Read the parser", PlanStepStatus.InProgress, "Reading the parser")], null).toJson(),
      SampleData.timestamp, 0),
    ...Array.from({ length: count }, (_, index) => new MessageDetail(index + 2, DetailKind.Command, `> step ${index}\nout ${index}`,
      { tool: "Bash", toolUseId: `b${index}` }, SampleData.timestamp, 0)),
    new MessageDetail(count + 2, DetailKind.Command, "> make", { tool: "Bash", toolUseId: "tm" }, SampleData.timestamp)
  ]);
  const screenshotStep: Message = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
    new MessageDetail(0, DetailKind.Note, "mcp__teamrun__browser_screenshot", { tool: "mcp__teamrun__browser_screenshot", toolUseId: "tu-1",
      servedTool: "browser_screenshot", servedInput: {}, page: { url: "https://shop.test/cart", title: "Cart" }, storedPath: "D:\\data\\images\\r1-0.png" },
    SampleData.timestamp),
    new MessageDetail(1, DetailKind.Note, String.empty, { toolUseId: "tu-1", isError: false }, SampleData.timestamp)
  ]);
  const screenshotContext = (): FakeWindowPartContext => {
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 400;
    const url = canvas.toDataURL("image/png");
    const png = url.slice(url.indexOf(",") + 1);
    return SampleData.createContext().answer(MethodName.WrittenImageRead, () => new AttachmentContent("r1-0.png", "image/png", 4, png).toJson());
  };
  const renderScreenshotAsync = async (context: FakeWindowPartContext): Promise<ComponentFixture<ActivityBlockComponent>> => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    const expansion = new ReplyExpansion();
    expansion.activity.set(new Set([0]));
    const fixture = render(expansion, screenshotStep);
    const element = fixture.nativeElement as HTMLElement;
    await Wait.until(() => expect(element.querySelector(".nol-tool-call-result .step-screenshot .nol-teamrun-image-frame img")).not.toBeNull());
    await fixture.whenStable();
    return fixture;
  };
  const childrenOf = (row: Element): HTMLElement[] => [...row.querySelectorAll<HTMLElement>(":scope .nol-tool-call-children > nol-tool-call")];

  const provideContent = (): void => {
    const context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ClippedContentService.provider] });
  };

  const registered: FakeWindowPartContext[] = [];
  const registerOpenFailedSteps = (isOn: boolean): FakeWindowPartContext => {
    const context = SampleData.createContext();
    context.changeSetting(Resources.openFailedStepsSetting, isOn);
    ChatDetails.register(context);
    registered.push(context);
    return context;
  };

  beforeEach(() => provideContent());

  afterEach(() => registered.splice(0).forEach(t => ChatDetails.release(t)));

  it.each([
    ["commands", message],
    ["a thought and a failed step", steps],
    ["a denied step", denied],
    ["a step that can't be read", unreadable],
    ["a message to another chat", SendSteps.reply(SendSteps.sent(0, "Dan"))]
  ])("copies %s as they are drawn, closed and open", async (_name, shown) => {
    const expansion = new ReplyExpansion();
    const fixture = render(expansion, shown);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const closed = [CopiedLine.copied(fixture), CopiedLine.drawn(fixture)];
    expansion.activity.set(new Set(shown.details.map(t => t.sequence)));
    await fixture.whenStable();

    expect(closed[0]).toEqual(closed[1]);
    await Wait.until(() => expect(CopiedLine.copied(fixture)).toEqual(CopiedLine.drawn(fixture)), MarkdownWait.coldImport);
  });

  it("copies a text that stands between the steps as it is drawn", async () => {
    TestBed.configureTestingModule({ providers: [provideMarkdown()] });
    const fixture = render(new ReplyExpansion());
    const text = new MessageDetail(5, DetailKind.Text, "I look at the **parser** first.", null, SampleData.timestamp);
    fixture.componentRef.setInput("entries", [...TestBed.inject(FormatterService).activity(message), new ActivityEntry(text, null)]);
    fixture.autoDetectChanges();

    await Wait.until(() => expect(CopiedLine.copied(fixture)).toEqual(CopiedLine.drawn(fixture)), MarkdownWait.coldImport);
    expect(CopiedLine.copied(fixture).text).toContain("Ilookattheparserfirst.");
  });

  it.each([320, 900])("shows TeamRun's own note whole, on as many lines as it needs, and an ordinary step on one line, in %i pixels", width => {
    const note = `TeamRun stopped this reply because Claude Code couldn't switch to its Accept edits mode, so it could still be in a mode that allows more: ${"the mode change timed out, ".repeat(6)}as it did before.`;
    AppearanceFixture.apply();
    const tool = `Read ${"a/long/path/".repeat(20)}file.ts`;
    const shown = SampleData.withStatus(SampleData.reply, MessageStatus.Interrupted, [new MessageDetail(0, DetailKind.Note, note, null, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, tool, { tool: "Lookup", toolUseId: "t1", title: tool }, SampleData.timestamp)]);
    const element = render(new ReplyExpansion(), shown).nativeElement as HTMLElement;
    element.style.display = "block";
    element.style.width = `${width}px`;
    const [first, second] = [...element.querySelectorAll<HTMLElement>(".call-title")];
    const lineOf = (title: HTMLElement | undefined): number => Number.parseFloat(getComputedStyle(Required.of(title)).lineHeight);
    const heightOf = (title: HTMLElement | undefined): number => Required.of(title).getBoundingClientRect().height;
    const glyph = Required.of(element.querySelector(".call-glyph")).getBoundingClientRect();
    const top = Required.of(first).getBoundingClientRect().top;
    const [noteHeight, noteLine, stepHeight, stepLine] = [heightOf(first), lineOf(first), heightOf(second), lineOf(second)];
    AppearanceFixture.reset();

    expect(first?.textContent?.trim()).toBe(note);
    expect([Required.of(first).scrollWidth <= Required.of(first).clientWidth, noteHeight > noteLine * 1.5]).toEqual([true, true]);
    expect(Math.abs((glyph.top + glyph.bottom) / 2 - top - noteLine / 2)).toBeLessThan(1);
    expect(stepHeight).toBeLessThan(stepLine * 1.5);
  });

  it("gives a step the same call while it stays as it was, also when another step comes or ends, and a new one once its result comes", () => {
    const running = SampleData.withStatus(SampleData.reply, MessageStatus.Running, [
      new MessageDetail(0, DetailKind.Command, `> ls\n${output}`, { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Command, "> pwd", { tool: "Bash", toolUseId: "t2" }, SampleData.timestamp),
      new MessageDetail(2, DetailKind.Command, "> make", { tool: "Bash", toolUseId: "t3" }, SampleData.timestamp),
      new MessageDetail(3, DetailKind.Command, "made", { toolUseId: "t1" }, SampleData.timestamp)]);
    const expansion = new ReplyExpansion();
    expansion.activity.set(new Set([0, 1, 2, 5]));
    const fixture = render(expansion, running);
    const before = StepCalls.shownIn(fixture);
    const next = SampleData.withStatus(SampleData.reply, MessageStatus.Running, [...running.details,
      new MessageDetail(4, DetailKind.Command, "built", { toolUseId: "t3" }, SampleData.timestamp),
      new MessageDetail(5, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "t5" }, SampleData.timestamp)]);
    fixture.componentRef.setInput("message", next);
    fixture.componentRef.setInput("entries", TestBed.inject(FormatterService).activity(next));
    fixture.detectChanges();

    expect(before.map(t => t.status)).toEqual([ToolCallStatus.Succeeded, ToolCallStatus.Running, ToolCallStatus.Running]);
    expect(StepCalls.shownIn(fixture).map(t => t.status))
      .toEqual([ToolCallStatus.Succeeded, ToolCallStatus.Running, ToolCallStatus.Succeeded, ToolCallStatus.Running]);
    expect(StepCalls.shownIn(fixture).map(t => before.includes(t))).toEqual([true, true, false, false]);
  });

  it("sums the steps and shows each as a plain row titled relative to the project, with no card, which opens only when it has more to show", () => {
    const element = render(new ReplyExpansion()).nativeElement as HTMLElement;
    const rows = new CallRows(element);

    expect(element.querySelector(".summary")?.textContent).toBe("Ran 1 command, read 1 file");
    expect(rows.titles()).toEqual(["Ran a command", "Read .\\a.ts"]);
    expect(rows.rows().map(t => [t.localName, t.getAttribute("aria-expanded")])).toEqual([["button", "false"], ["div", null]]);
    expect(element.querySelectorAll("nol-tool-call")).toHaveLength(0);
  });

  it.each([["commands", message], ["a thought and a failed step", steps], ["a denied step", denied], ["a step that can't be read", unreadable]])(
    "moves, hides and covers nothing in a row of %s under the pointer", async (_name, shown) => {
      PointedRow.applyLook();
      const rows = new CallRows(render(new ReplyExpansion(), shown).nativeElement as HTMLElement).rows();

      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows)
        expect(await PointedRow.changesAsync(row)).toEqual([]);
    });

  it("shows a step TeamRun can't read as a line with the info icon and no state, in its place among the steps", () => {
    const rows = [...(render(new ReplyExpansion(), unreadable).nativeElement as HTMLElement).querySelectorAll<HTMLElement>(".calls > li")];

    expect(rows.map(t => t.querySelectorAll(".call-row").length)).toEqual([1, 1, 0]);
    expect([...rows[2]?.querySelector(".step-unreadable")?.children ?? []].map(t => t.textContent)).toEqual(["info", unread]);
    expect(rows[2]?.classList).not.toContain("call-text");
  });

  it("leaves out its summary when the line that opens it already shows one, and keeps its steps", () => {
    const fixture = render(new ReplyExpansion());
    fixture.componentRef.setInput("hasSummary", false);
    fixture.detectChanges();
    const element = PartReads.elementOf(fixture.nativeElement);

    expect(element.querySelector(".summary")).toBeNull();
    expect(new CallRows(element).titles()).toHaveLength(2);
  });

  it("shows the text between steps in its place among them, muted with no bar at its start, leaves it out of the summary, and passes on its links and files", async () => {
    TestBed.configureTestingModule({ providers: [provideMarkdown()] });
    const fixture = render(new ReplyExpansion());
    const element = fixture.nativeElement as HTMLElement;
    const [listed, read] = TestBed.inject(FormatterService).activity(message);
    const text = new MessageDetail(5, DetailKind.Text, "See [the docs](https://example.com/docs) and [the code](src/a.ts).", null, SampleData.timestamp);
    const links: string[] = [];
    const files: string[] = [];
    fixture.componentInstance.linkOpen.subscribe(t => links.push(t.url));
    fixture.componentInstance.fileActivate.subscribe(t => files.push(t));
    fixture.componentRef.setInput("entries", [listed!, new ActivityEntry(text, null), read!]);
    fixture.detectChanges();
    const rows = (): HTMLElement[] => [...element.querySelectorAll<HTMLElement>(".calls > li")];
    const anchors = (): HTMLAnchorElement[] => [...element.querySelectorAll<HTMLAnchorElement>(".step-text a.nol-markdown-link")];
    await Wait.until(() => expect(anchors()).toHaveLength(2), MarkdownWait.coldImport);
    const shown = element.querySelector<HTMLElement>(".step-text")!;
    const style = getComputedStyle(shown);
    const probe = element.appendChild(document.createElement("span"));
    probe.style.color = "var(--nol-text-muted)";
    const muted = getComputedStyle(probe).color;
    probe.remove();
    const [first, between, last] = rows().map(t => t.getBoundingClientRect());

    expect(element.querySelector(".summary")?.textContent).toBe("Ran 1 command, read 1 file");
    expect(rows().map(t => [...t.querySelector(".call-title")?.childNodes ?? []].find(u => u.nodeType !== Node.COMMENT_NODE)?.textContent ?? ShownText.of(t.querySelector(".step-text") ?? t)))
      .toEqual(["Ran a command", "See the docs and the code.", "Read .\\a.ts"]);
    expect(anchors().map(t => t.querySelector("nol-file-badge") !== null)).toEqual([false, true]);
    AppearanceFixture.expectPixels(shown.getBoundingClientRect().left, first!.left);
    AppearanceFixture.expectPixels(shown.getBoundingClientRect().right, first!.right);
    expect(rows().map(t => getComputedStyle(t).display)).toEqual(["grid", "block", "grid"]);
    expect(parseFloat(style.borderInlineStartWidth)).toBe(0);
    AppearanceFixture.expectPixels(parseFloat(style.paddingInlineStart), AppearanceFixture.measureLook("space-3"));
    expect(style.color).toBe(muted);
    AppearanceFixture.expectPixels(between!.top - first!.bottom, AppearanceFixture.measureLook("space-1"));
    AppearanceFixture.expectPixels(last!.top - between!.bottom, AppearanceFixture.measureLook("space-1"));
    for (const anchor of anchors())
      anchor.click();
    expect([links, files]).toEqual([["https://example.com/docs"], ["src/a.ts"]]);
  });

  it("draws no arrow for a step whose title shows all it has, a thought no longer than its title or a call with no input or output, and opens one that has more", async () => {
    const plain = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Reasoning, "Weighing a temporary project.", null, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, "ToolSearch (query, max_results)", { tool: "ToolSearch", input: { query: "select:Read", max_results: 1 }, toolUseId: "t2" },
        SampleData.timestamp),
      new MessageDetail(2, DetailKind.Note, "", { toolUseId: "t2", isError: false }, SampleData.timestamp),
      new MessageDetail(3, DetailKind.Command, "> ls\nREADME.md", { tool: "Bash", toolUseId: "t3" }, SampleData.timestamp)
    ]);
    const fixture = render(new ReplyExpansion(), plain);
    const element = PartReads.elementOf(fixture.nativeElement);
    const rows = new CallRows(element);

    expect(rows.titles()).toEqual(["Weighing a temporary project.", "Used ToolSearch", "Ran a command"]);
    expect(rows.rows().map(t => [t.localName, t.getAttribute("aria-expanded"), t.querySelectorAll(".call-arrow").length]))
      .toEqual([["div", null, 0], ["div", null, 0], ["button", "false", 1]]);

    await click(fixture, rows.toggle(2));

    expect(rows.opened()).toEqual([null, null, "true"]);
    expect(PartReads.texts(element, ".calls > li > .call-body .nol-tool-call-output")).toEqual(["README.md"]);
  });

  it("draws no arrow for a step whose cut title is all it has, and keeps its whole title for the pointer's tooltip", async () => {
    const description = "Build the application for production ".repeat(4).trim();
    const long = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Note, "Build", { tool: "Build", title: description, toolUseId: "t1" }, SampleData.timestamp)
    ]);
    const fixture = render(new ReplyExpansion(), long);
    const element = PartReads.elementOf(fixture.nativeElement);
    element.style.width = "16rem";
    await fixture.whenStable();
    const title = PartReads.one(element, ".call-title");

    expect(new CallRows(element).rows().map(t => t.localName)).toEqual(["div"]);
    expect([new CallRows(element).titles(), title.getAttribute("title")]).toEqual([[description], description]);
    expect(title.scrollWidth).toBeGreaterThan(title.clientWidth);
    expect(element.querySelector(".call-arrow, .call-body")).toBeNull();
  });

  it("shows no tooltip of the kit for a step's cut title, which would cover the steps below it", async () => {
    const long = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Note, "Build", { tool: "Build", title: "Build the application for production ".repeat(4), toolUseId: "t1" }, SampleData.timestamp),
      ...message.details.map(t => new MessageDetail(t.sequence + 1, t.kind, t.text, t.payload, t.createdAt))
    ]);
    const fixture = render(new ReplyExpansion(), long);
    const element = PartReads.elementOf(fixture.nativeElement);
    element.style.width = "16rem";
    await fixture.whenStable();
    const title = PartReads.one(element, ".call-title");

    expect(title.scrollWidth).toBeGreaterThan(title.clientWidth);
    await userEvent.hover(title);
    try {
      for (let frame = 0; frame < 3; frame++)
        await new Promise(resolve => requestAnimationFrame(resolve));

      expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull();
    }
    finally {
      await userEvent.unhover(title);
    }
  });

  it("counts the changed files it is given by kind, for a reply summary whose edit payloads are trimmed", () => {
    const trimmed = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      ...message.details,
      new MessageDetail(2, DetailKind.FileChange, "Edit: D:\\repo\\b.ts", { tool: "Edit", toolUseId: "t3" }, SampleData.timestamp)
    ]);
    TestBed.configureTestingModule({ imports: [ActivityBlockComponent] });
    const fixture = TestBed.createComponent(ActivityBlockComponent);
    fixture.componentRef.setInput("message", trimmed);
    fixture.componentRef.setInput("entries", TestBed.inject(FormatterService).activity(trimmed));
    fixture.detectChanges();
    const summary = (): string | null | undefined => (fixture.nativeElement as HTMLElement).querySelector(".summary")?.textContent;

    expect(summary()).toBe("Ran 1 command, read 1 file");
    fixture.componentRef.setInput("changedFiles", ["add", "update", "update"].map((t, i) => new FileChangeSummary(`${i}.ts`, t, 1, 0, true)));
    fixture.detectChanges();
    expect(summary()).toBe("Ran 1 command, added 1 file, edited 2 files, read 1 file");
  });

  it("loads the output the runtime clipped from an open step's card when the card asks for it", async () => {
    const clip = new ContentClip("$.\"text\"", 300_000);
    const clipped: Message = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp, null, [clip])
    ]);
    const context = SampleData.createContext()
      .answer(MethodName.MessageContentRead, () => new ContentRange("> ls\nfile.txt\nmore.txt", 300_000, true).toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    const expansion = new ReplyExpansion();
    expansion.activity.set(new Set([0]));

    render(expansion, clipped);

    await Wait.until(() => expect(context.count(MethodName.MessageContentRead)).toBe(1));
    const read = context.requests
      .filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessageContentRead))
      .map(t => MessageContentReadParams.fromJson(t.parameters));
    expect(read.map(t => [t.messageId, t.sequence, t.path, t.offset])).toEqual([[clipped.id, 0, clip.path, 0]]);
  });

  it("loads the output the runtime clipped when the person opens a step two sub-agents deep", async () => {
    const clip = new ContentClip("$.\"text\"", 300_000);
    const nested: Message = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.SubAgent, "Explore the parser",
        new SubAgent("a0", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Completed, false, 1, 100).toJson(), SampleData.timestamp),
      new MessageDetail(1, DetailKind.SubAgent, "Explore the lexer",
        new SubAgent("a1", "Explore", "Explore the lexer", "claude-haiku-5", SubAgentStatus.Completed, false, 1, 100).toJson(), SampleData.timestamp, 0),
      new MessageDetail(2, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp, 1, [clip])
    ]);
    const context = SampleData.createContext()
      .answer(MethodName.MessageContentRead, () => new ContentRange("> ls\nfile.txt\nmore.txt", 300_000, true).toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    const expansion = new ReplyExpansion();
    expansion.activity.set(new Set([0, 1]));
    const fixture = render(expansion, nested);
    const element = PartReads.elementOf(fixture.nativeElement);
    await fixture.whenStable();
    const before = context.count(MethodName.MessageContentRead);

    await click(fixture, element.querySelector<HTMLButtonElement>("nol-tool-call nol-tool-call nol-tool-call .nol-tool-call-toggle"));

    await Wait.until(() => expect(context.count(MethodName.MessageContentRead)).toBe(1));
    const read = context.requests
      .filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessageContentRead))
      .map(t => MessageContentReadParams.fromJson(t.parameters));
    expect(before).toBe(0);
    expect(read.map(t => [t.messageId, t.sequence, t.path])).toEqual([[nested.id, 2, clip.path]]);
    expect([...expansion.activity()]).toEqual([0, 1, 2]);
  });

  it("draws only the open bodies of its steps under a line that already names them, with no row of their own, whatever the reply's expansion holds", () => {
    TestBed.configureTestingModule({ imports: [ActivityBlockComponent] });
    const fixture = TestBed.createComponent(ActivityBlockComponent);
    fixture.componentRef.setInput("message", message);
    fixture.componentRef.setInput("entries", TestBed.inject(FormatterService).activity(message).slice(0, 1));
    fixture.componentRef.setInput("rootPath", "D:\\repo");
    fixture.componentRef.setInput("bodyOnly", true);
    fixture.detectChanges();
    const element = PartReads.elementOf(fixture.nativeElement);

    expect([element.querySelectorAll(".call-row").length, element.querySelectorAll(".call-body").length, element.querySelector(".call-title")]).toEqual([0, 1, null]);
  });

  it("remembers in the reply's expansion which steps are open, and shows an open step's whole output with no Show more", async () => {
    const lines = Array.from({ length: 30 }, (_, index) => `line ${index}`).join("\n");
    const long = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Command, `> ls\n${lines}`, { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp)
    ]);
    const expansion = new ReplyExpansion();
    const fixture = render(expansion, long);
    const element = PartReads.elementOf(fixture.nativeElement);
    const rows = new CallRows(element);

    await click(fixture, rows.toggle(0));
    const shown = PartReads.one(element, ".call-body .nol-tool-call-output");
    expect([...expansion.activity()]).toEqual([0]);
    expect([shown.textContent, element.querySelector(".nol-tool-call-more")]).toEqual([lines, null]);

    await click(fixture, rows.toggle(0));
    expect([...expansion.activity()]).toEqual([]);
    expect(element.querySelector(".call-body")).toBeNull();
  });

  it("highlights a command as shell and a printed .ts file as TypeScript, shows a command's ANSI colors without their escapes, and leaves other output plain", async () => {
    TestBed.configureTestingModule({ providers: [provideCodeHighlighting(), CodeHighlightingFixture.sharedShiki] });
    const source = "const a: number = 1;\nexport { a };";
    const colored = "\u001b[32mok\u001b[0m 3 tests";
    const commands: Message = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Command, "$ sed -n '1,2p' a.ts\n", { command: "sed -n '1,2p' a.ts", exitCode: 0, shellCommand: "sed -n '1,2p' a.ts",
        shellLanguage: "bash", shellOutputLanguage: "ts", shellOutput: source }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Command, "$ npm test\n", { command: "npm test", exitCode: 0, shellCommand: "npm test", shellLanguage: "bash",
        shellOutput: colored }, SampleData.timestamp),
      new MessageDetail(2, DetailKind.Command, "$ ls\n", { command: "ls", exitCode: 0, shellCommand: "ls", shellLanguage: "bash", shellOutput: "a.ts\nb.ts" },
        SampleData.timestamp)
    ]);
    const expansion = new ReplyExpansion();
    expansion.activity.set(new Set([0, 1, 2]));
    const fixture = render(expansion, commands);
    const cards = new ToolCallCards(fixture.nativeElement as HTMLElement);
    await Wait.until(() => {
      fixture.detectChanges();
      expect(ToolCallCards.tokensOf(cards.outputOf(0))).toBeGreaterThan(0);
      expect(cards.coloredInputs()).toEqual([true, true, true]);
    }, MarkdownWait.coldImport);
    const read = cards.outputOf(0);
    const test = cards.outputOf(1);
    const list = cards.outputOf(2);

    expect(read?.textContent).toBe(source);
    expect(test?.textContent).toBe("ok 3 tests");
    expect(test?.querySelector("span[style*='color']")?.textContent).toBe("ok");
    expect([list?.textContent, list?.querySelectorAll("span").length, ToolCallCards.tokensOf(list)]).toEqual(["a.ts\nb.ts", 0, 0]);
  });

  it("folds a sub-agent into one row that opens onto its plan, its usage and its own steps, and remembers which of them are open and how many show", async () => {
    const expansion = new ReplyExpansion();
    const fixture = render(expansion, explore(25));
    const element = PartReads.elementOf(fixture.nativeElement);
    const rows = new CallRows(element);

    expect(rows.titles()).toEqual(["Explore · Explore the parser", "Running a command"]);
    expect(rows.opened()).toEqual(["false", "false"]);
    expect(element.querySelector("nol-tool-call, nol-plan")).toBeNull();

    await click(fixture, rows.toggle(0));
    const row = PartReads.one(element, ".calls > li > nol-tool-call.call-body");
    expect([...expansion.activity()]).toEqual([0]);
    expect(row.querySelector(".nol-tool-call-result nol-plan")?.textContent).toContain("Reading the parser");
    expect(row.querySelector(".nol-tool-call-result .sub-agent-output")?.textContent).toBe("claude-haiku-5 · 3 tool uses · 1,200 tokens");
    expect(childrenOf(row)).toHaveLength(Resources.activityChildrenStep);

    await click(fixture, childrenOf(row)[0]?.querySelector<HTMLButtonElement>(".nol-tool-call-toggle"));
    expect([...expansion.activity()]).toEqual([0, 2]);
    await click(fixture, row.querySelector<HTMLButtonElement>(".nol-tool-call-children > .nol-tool-call-more"));
    expect([...expansion.activityChildren()]).toEqual([[0, 25]]);
    expect(childrenOf(row)).toHaveLength(25);
    expect(childrenOf(row)[0]?.querySelector(".nol-tool-call-toggle")?.getAttribute("aria-expanded")).toBe("true");
  });

  it("shows no status beside a note among a sub-agent's steps, and one beside a step", () => {
    const stopped = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.SubAgent, "Explore the parser", new SubAgent("ta", "Explore", "Explore the parser", null, SubAgentStatus.Stopped, false).toJson(),
        SampleData.timestamp),
      new MessageDetail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "tb" }, SampleData.timestamp, 0),
      new MessageDetail(2, DetailKind.Note, "parser.ts", { toolUseId: "tb", isError: false }, SampleData.timestamp, 0),
      new MessageDetail(3, DetailKind.Note, "TeamRun stopped the sub-agent.", null, SampleData.timestamp, 0)
    ]);
    const expansion = new ReplyExpansion();
    expansion.activity.set(new Set([0]));
    const row = PartReads.one(PartReads.elementOf(render(expansion, stopped).nativeElement), ".calls > li > nol-tool-call.call-body");
    const shown = childrenOf(row).map(t => ShownText.of(t));

    expect(shown.map(t => t.includes("Done"))).toEqual([true, false]);
    expect(shown[1]).toContain("TeamRun stopped the sub-agent.");
  });

  it("opens a sub-agent's row, its steps and how many of them show as the reply's expansion already holds them", () => {
    const expansion = new ReplyExpansion();
    expansion.activity.set(new Set([0, 3]));
    expansion.activityChildren.set(new Map([[0, 22]]));
    const row = (render(expansion, explore(25)).nativeElement as HTMLElement).querySelector<HTMLElement>(".calls > li > nol-tool-call")!;

    expect(childrenOf(row)).toHaveLength(22);
    expect(childrenOf(row).map(t => t.querySelector(".nol-tool-call-toggle")?.getAttribute("aria-expanded")).slice(0, 3)).toEqual(["false", "true", "false"]);
  });

  describe("asked to reveal a step", () => {
    const frames = async (count: number): Promise<void> => {
      for (let index = 0; index < count; index++)
        await new Promise(resolve => requestAnimationFrame(resolve));
    };
    const ask = (revealed: (readonly [number, string | null])[]): ComponentFixture<ActivityBlockComponent> => {
      const rows: IRowReveal = { isReaderAtEnd: signal(true), moves: signal(0), revealAt: () => undefined, placeAt: () => undefined, revealPart: (index, part) => revealed.push([index, part.getAttribute("data-step")]), holdPart: () => undefined };
      TestBed.configureTestingModule({ providers: [{ provide: ScrollReveal.rows, useValue: rows }] });
      const fixture = render(new ReplyExpansion());
      fixture.componentRef.setInput("revealStep", 1);
      fixture.componentRef.setInput("revealStart", new Date(SampleData.timestamp));
      fixture.detectChanges();
      return fixture;
    };

    it("asks the chat list to reveal the step's row once the row has a size, not before", async () => {
      const revealed: (readonly [number, string | null])[] = [];
      ask(revealed);

      expect(revealed).toEqual([]);
      await Wait.until(() => expect(revealed).toEqual([[message.sequence, "1"]]));
    });

    it("leaves the chat list alone when the block goes before the step's row has a size", async () => {
      const revealed: (readonly [number, string | null])[] = [];
      ask(revealed).destroy();
      await frames(3);

      expect(revealed).toEqual([]);
    });

    it("leaves the chat list alone when the flash ends before the step's row has a size", async () => {
      const revealed: (readonly [number, string | null])[] = [];
      const fixture = ask(revealed);
      fixture.componentRef.setInput("revealStart", null);
      fixture.detectChanges();
      await frames(3);

      expect(revealed).toEqual([]);
    });
  });

  it("opens the steps the reply's expansion already holds, as they were left", () => {
    const expansion = new ReplyExpansion();
    expansion.activity.set(new Set([0]));
    const element = render(expansion).nativeElement as HTMLElement;

    expect(new CallRows(element).opened()).toEqual(["true", null]);
    expect(element.querySelector(".nol-tool-call-output")?.textContent).toBe(output);
    expect(element.querySelector(".nol-tool-call-more")).toBeNull();
  });

  it("shows an opened failed step that has no output with its error alone", async () => {
    const failed = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Command, "$ npm test\n",
      { command: "npm test", cwd: "D:\\repo", exitCode: 1, status: "failed" }, SampleData.timestamp)]);
    const expansion = new ReplyExpansion();
    expansion.activity.set(new Set([0]));
    const fixture = render(expansion, failed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect([element.querySelectorAll("nol-tool-call").length, element.querySelector(".nol-tool-call-output"), new CallRows(element).opened()]).toEqual([1, null, ["true"]]);
  });

  it("keeps a failed call the person closes closed, also when drawn again from the reply's expansion, opens it again, and opens a failed call no one has touched, with Open failed steps on", async () => {
    registerOpenFailedSteps(true);
    const expansion = new ReplyExpansion();
    const fixture = render(expansion, steps);
    const failedToggle = (shown: ComponentFixture<ActivityBlockComponent>): HTMLButtonElement | undefined =>
      new CallRows(PartReads.elementOf(shown.nativeElement)).toggles().at(-1);
    const untouched = failedToggle(fixture)?.getAttribute("aria-expanded");

    await click(fixture, failedToggle(fixture));
    const closed = failedToggle(fixture)?.getAttribute("aria-expanded");
    const isKept = expansion.hasChanges;
    const again = TestBed.createComponent(ActivityBlockComponent);
    again.componentRef.setInput("message", steps);
    again.componentRef.setInput("entries", TestBed.inject(FormatterService).activity(steps));
    again.componentRef.setInput("rootPath", "D:\\repo");
    again.componentRef.setInput("expansion", expansion);
    again.detectChanges();
    const drawnAgain = failedToggle(again)?.getAttribute("aria-expanded");
    await click(again, failedToggle(again));

    expect(failedToggle(fixture)?.textContent).toContain("Ran a command");
    expect([untouched, closed, isKept, drawnAgain, failedToggle(again)?.getAttribute("aria-expanded")]).toEqual(["true", "false", true, "false", "true"]);
    expect([[...expansion.activity()], [...expansion.activityClosed()]]).toEqual([[3], []]);
  });

  it("folds a failed step and a failed call in a sub-agent with Open failed steps off, each marked Failed, and opens both once it's on", async () => {
    const context = registerOpenFailedSteps(false);
    const failed: Message = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Command, "> make\nmake: no rule", { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, "exit 2", { toolUseId: "t1", isError: true }, SampleData.timestamp),
      new MessageDetail(2, DetailKind.SubAgent, "Explore the parser",
        new SubAgent("a0", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Completed, false, 1, 100).toJson(), SampleData.timestamp),
      new MessageDetail(3, DetailKind.Command, "> ls lexer\nls: no such file", { tool: "Bash", toolUseId: "t3" }, SampleData.timestamp, 2),
      new MessageDetail(4, DetailKind.Note, "exit 1", { toolUseId: "t3", isError: true }, SampleData.timestamp, 2)
    ]);
    const expansion = new ReplyExpansion();
    expansion.activity.set(new Set([2]));
    const fixture = render(expansion, failed);
    const element = PartReads.elementOf(fixture.nativeElement);
    const rows = new CallRows(element);
    const expanded = (): (string | null)[] => [...rows.opened(),
      ...[...element.querySelectorAll(".nol-tool-call-children button.nol-tool-call-toggle")].map(t => t.getAttribute("aria-expanded"))];
    const off = expanded();
    const marks = [rows.endings(), element.querySelectorAll(".nol-tool-call-children .nol-tool-call-state.nol-tool-call-failed").length];

    context.changeSetting(Resources.openFailedStepsSetting, true);
    await fixture.whenStable();
    fixture.detectChanges();
    const on = expanded();

    expect([off, marks]).toEqual([["false", "true", "false"], [["Failed", ""], 1]]);
    expect(on).toEqual(["true", "true", "true"]);
  });

  it("renders a thought's Markdown as a reply's text is rendered, with no raw marks", async () => {
    TestBed.configureTestingModule({ providers: [provideMarkdown()] });
    const thinking = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Reasoning, "Weighing the parser.\n**Then** the `build`.", null, SampleData.timestamp)
    ]);
    const thought = render(new ReplyExpansion(), thinking);
    const root = thought.nativeElement as HTMLElement;
    await click(thought, root.querySelector<HTMLButtonElement>("button.call-row"));
    await Wait.until(() => expect(root.querySelector(".call-thought strong")).not.toBeNull(), MarkdownWait.coldImport);

    expect([PartReads.texts(root, ".call-thought strong"), PartReads.texts(root, ".call-thought code"), PartReads.texts(root, ".call-thought").some(t => t.includes("**"))])
      .toEqual([["Then"], ["build"], false]);
  });

  it("starts an opened thought with its second line while its title shows the whole first one, and shows it whole while the title is cut", async () => {
    const line = "Weighing the parser against the two others.";
    const thinking = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Reasoning, `${line}\n\nThen the build.`, null, SampleData.timestamp)
    ]);
    const fixture = render(new ReplyExpansion(), thinking);
    const element = PartReads.elementOf(fixture.nativeElement);
    element.style.width = "40rem";
    await click(fixture, element.querySelector<HTMLButtonElement>("button.call-row"));
    const shown = (): string => PartReads.one(element, ".call-thought").textContent.replace(line, `${line} `).replaceAll(/\s+/gu, " ").trim();
    const read: string[] = [];
    for (const { width, hasLine } of [new ThoughtWidthCase(640, false), new ThoughtWidthCase(160, true), new ThoughtWidthCase(640, false)]) {
      element.style.width = `${String(width)}px`;
      await Wait.until(() => {
        fixture.detectChanges();
        expect(shown().includes(line)).toBe(hasLine);
      });
      read.push(shown());
    }

    expect(read).toEqual(["Then the build.", `${line} Then the build.`, "Then the build."]);
  });

  it("links a bare chat id in a thought by the chat's title, as a reply's text, and hands the link on to open", async () => {
    TestBed.configureTestingModule({ providers: [provideMarkdown()] });
    const thinking = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Reasoning, "Weighing the release.\nAstra asked from chat 0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f first.", null, SampleData.timestamp)
    ]);
    const thought = render(new ReplyExpansion(), thinking);
    thought.componentRef.setInput("chatTitleOf", (chatId: string): string | null => chatId === "0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f" ? "Release plan" : null);
    const opened: string[] = [];
    thought.componentInstance.linkOpen.subscribe(t => void opened.push(t.url));
    const root = thought.nativeElement as HTMLElement;
    await click(thought, root.querySelector<HTMLButtonElement>("button.call-row"));
    await Wait.until(() => expect(root.querySelector(".call-thought a")).not.toBeNull(), MarkdownWait.coldImport);

    PartReads.one(root, ".call-thought a").click();

    expect([PartReads.text(root, ".call-thought"), opened])
      .toEqual(["Astra asked from chat Release plan first.", ["teamrun-chat:0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f"]]);
  });

  it("renders a finished sub-agent's result as a reply's text is rendered, its usage a paragraph of its own, with no raw marks and a chat id it has no title for as written", async () => {
    TestBed.configureTestingModule({ providers: [provideMarkdown()] });
    const exploring = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.SubAgent, "Explore the parser",
        new SubAgent("ta", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Completed, false, 3, 1200).toJson(), SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, "Found **it** in `parser.ts` from chat 0192e4f0-7c1a-7b2e-9d3f-000000000000.", { toolUseId: "ta" }, SampleData.timestamp)
    ]);
    const agent = render(new ReplyExpansion(), exploring);
    const root = agent.nativeElement as HTMLElement;
    await click(agent, new CallRows(root).toggle(0));
    await Wait.until(() => expect(root.querySelector(".sub-agent-output strong")).not.toBeNull(), MarkdownWait.coldImport);

    expect([PartReads.texts(root, ".sub-agent-output p"), PartReads.texts(root, ".sub-agent-output code"), PartReads.texts(root, ".sub-agent-output").some(t => t.includes("**"))])
      .toEqual([["claude-haiku-5 · 3 tool uses · 1,200 tokens", "Found it in parser.ts from chat 0192e4f0-7c1a-7b2e-9d3f-000000000000."], ["parser.ts"], false]);
  });

  it("ends the row of a step the person denied with Denied, and of a failed one with Failed", () => {
    const element = PartReads.elementOf(render(new ReplyExpansion(), denied).nativeElement);

    expect(new CallRows(element).endings()).toEqual(["Denied", "Failed"]);
  });

  it("gives a text between the steps the same runs with each new version of the message, so its blocks aren't checked again", () => {
    TestBed.configureTestingModule({ providers: [provideMarkdown()] });
    const text = new ActivityEntry(new MessageDetail(5, DetailKind.Text, "I look at the parser first.", null, SampleData.timestamp), null);
    const block = render(new ReplyExpansion());
    const show = (version: Message): void => {
      block.componentRef.setInput("message", version);
      block.componentRef.setInput("entries", [text, ...TestBed.inject(FormatterService).activity(version)]);
      block.detectChanges();
    };
    const read = (): readonly unknown[] => {
      const view: unknown = block.debugElement.query(By.css(".step-text")).componentInstance;
      return view instanceof MarkdownViewComponent ? [view.shellRunOutputs(), view.shellRunStates()] : [];
    };
    show(message);
    const first = read();
    show(steps);

    expect(first).toEqual([new Set(), new Map()]);
    expect(read().map((t, i) => t === first[i])).toEqual([true, true]);
  });

  it("shows a long sub-agent result whole, as a reply's text, with no scrolling and no Show more", async () => {
    TestBed.configureTestingModule({ providers: [provideMarkdown()] });
    const items = Array.from({ length: 90 }, (_, i) => `- item ${i + 1}`).join("\n");
    const exploring = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.SubAgent, "Explore the parser",
        new SubAgent("ta", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Completed, false, 3, 1200).toJson(), SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, items, { toolUseId: "ta" }, SampleData.timestamp)
    ]);
    const agent = render(new ReplyExpansion(), exploring);
    const root = PartReads.elementOf(agent.nativeElement);
    await click(agent, new CallRows(root).toggle(0));
    await Wait.until(() => expect(root.querySelectorAll(".sub-agent-output li")).toHaveLength(90), MarkdownWait.coldImport);

    const output = Required.of(root.querySelector(".sub-agent-output"));
    expect([output.scrollHeight - output.clientHeight, root.textContent.includes("Show more")]).toEqual([0, false]);
  });

  describe("with a very long sub-agent's result", () => {
    const paragraphs = Array.from({ length: 400 }, (_, index) => `Finding ${index} in the parser. ${"It reads each row again. ".repeat(6)}`.trim());
    const resultOf = (text: string): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.SubAgent, "Explore the parser",
        new SubAgent("ta", "Explore", "Explore the parser", null, SubAgentStatus.Completed, false).toJson(), SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, text, { toolUseId: "ta" }, SampleData.timestamp)
    ]);
    const blocksOf = (root: HTMLElement): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(".sub-agent-output p")];
    const isWhole = (root: HTMLElement): boolean => blocksOf(root).at(-1)?.textContent === paragraphs.at(-1);
    const openAsync = async (text: string = paragraphs.join("\n\n")): Promise<ComponentFixture<ActivityBlockComponent>> => {
      const block = render(new ReplyExpansion(), resultOf(text));
      const root = PartReads.elementOf(block.nativeElement);
      await click(block, new CallRows(root).toggle(0));
      await Wait.until(() => expect(blocksOf(root).length).toBeGreaterThan(2), MarkdownWait.coldImport);
      return block;
    };
    const frameAsync = async (block: ComponentFixture<ActivityBlockComponent>): Promise<void> => {
      vi.advanceTimersToNextFrame();
      await block.whenStable();
    };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
      TestBed.configureTestingModule({ providers: [provideMarkdown()] });
    });

    afterEach(() => {
      getSelection()?.removeAllRanges();
      vi.useRealTimers();
    });

    it("draws the result a piece at a time and keeps the person's selection and scroll position while the rest comes", async () => {
      const block = await openAsync();
      const root = PartReads.elementOf(block.nativeElement);
      root.style.cssText = "display: block; height: 10rem; overflow: auto";
      const start = Required.of(blocksOf(root).at(20));
      const end = Required.of(blocksOf(root).at(24));
      start.scrollIntoView({ block: "start" });
      getSelection()?.setBaseAndExtent(start, 0, end, end.childNodes.length);
      const read = (): unknown[] => [getSelection()?.toString(), root.scrollTop, start.getBoundingClientRect().top];
      const before = read();
      const counts = [blocksOf(root).length];
      while (!isWhole(root) && counts.length < paragraphs.length) {
        await frameAsync(block);
        counts.push(blocksOf(root).length);
        expect(read()).toEqual(before);
      }

      expect(before[0]).toContain("Finding 21 in the parser.");
      expect(before[1]).toBeGreaterThan(0);
      expect(counts.length).toBeGreaterThan(2);
      expect(counts.every((t, i) => i === 0 || t > Required.of(counts[i - 1]))).toBe(true);
      expect(blocksOf(root).slice(-paragraphs.length).map(t => t.textContent)).toEqual(paragraphs);
    });

    it.each([new ResultLengthCase(12_288, true), new ResultLengthCase(12_289, false)])("draws a result of $length characters whole at once: $isWholeAtOnce", async ({ length, isWholeAtOnce }) => {
      const start = `${Array.from({ length: 800 }, (_, index) => `Finding ${index}.`).join("\n\n")}\n\n`;
      const block = await openAsync(start.padEnd(length, "x"));
      const texts = blocksOf(PartReads.elementOf(block.nativeElement)).map(t => t.textContent);

      expect([texts.includes("Finding 799."), texts.at(-1)?.length === length - start.length]).toEqual([isWholeAtOnce, isWholeAtOnce]);
    });

    it("draws a result whole at once when its step was left open and shows again", async () => {
      const expansion = new ReplyExpansion();
      expansion.activity.set(new Set([0]));
      const root = PartReads.elementOf(render(expansion, resultOf(paragraphs.join("\n\n"))).nativeElement);
      await Wait.until(() => expect(blocksOf(root).length).toBeGreaterThan(2), MarkdownWait.coldImport);

      expect(isWhole(root)).toBe(true);
    });

    it("draws a result opened outside the block a piece at a time in the first block made for it, and whole at once in the next", async () => {
      const expansion = new ReplyExpansion();
      expansion.activity.set(new Set([0]));
      expansion.noteOpening(0, true);
      const shown: boolean[] = [];
      for (let block = 0; block < 2; block++) {
        const root = PartReads.elementOf(render(expansion, resultOf(paragraphs.join("\n\n"))).nativeElement);
        await Wait.until(() => expect(blocksOf(root).length).toBeGreaterThan(2), MarkdownWait.coldImport);
        shown.push(isWhole(root));
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ providers: [provideMarkdown()] });
        provideContent();
      }

      expect(shown).toEqual([false, true]);
    });

    it("copies the whole result while only its first pieces show", async () => {
      const block = await openAsync();
      const root = PartReads.elementOf(block.nativeElement);
      await frameAsync(block);
      const writer = TestBed.inject(ClipboardWriter) as ClipboardWriterFixture;
      const wasWhole = isWhole(root);

      PartReads.buttonOf(root.querySelector(".nol-tool-call-result .nol-tool-call-copy")).click();
      await Wait.until(() => expect(writer.texts).toHaveLength(1));

      expect(wasWhole).toBe(false);
      expect(writer.texts[0]).toContain(paragraphs.join("\n\n"));
    });
  });

  it("says only how a sub-agent's own step ended when it failed, its icon in the icon color, with no sign, depth or line of its own", async () => {
    TestBed.configureTestingModule({ providers: [provideMarkdown()] });
    AppearanceFixture.apply();
    onTestFinished(() => AppearanceFixture.reset());
    const command = (sequence: number, title: string, exitCode: number): MessageDetail => new MessageDetail(sequence, DetailKind.Command, `$ ${title}\nout`,
      { command: title, status: exitCode === 0 ? "completed" : "failed", exitCode, title }, SampleData.timestamp, 0);
    const agent = render(new ReplyExpansion(), SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.SubAgent, "Explore the parser",
        new SubAgent("ta", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Completed, false, 3, 1200).toJson(), SampleData.timestamp),
      command(1, "make", 0), command(2, "make test", 1), new MessageDetail(3, DetailKind.Note, "One test fails.", { toolUseId: "ta" }, SampleData.timestamp)
    ]));
    const root = PartReads.elementOf(agent.nativeElement);
    await click(agent, new CallRows(root).toggle(0));

    const shown = childrenOf(root).map(t => [...t.querySelectorAll<HTMLElement>(".nol-tool-call-ending, .nol-tool-call-state > :not(.nol-tool-call-hidden-text)")].map(u => u.textContent.trim()));
    const icons = (): (boolean | number)[][] => childrenOf(root).map(t => [".nol-tool-call-kind", ".nol-tool-call-title"].map(u => Required.of(t.querySelector(u)))).map(([icon, title]) =>
      [getComputedStyle(Required.of(icon)).color === TokenColor.read("--nol-icon-color", Required.of(icon)), Required.of(title).getBoundingClientRect().left - Required.of(icon).getBoundingClientRect().right]);
    const own = (): DOMRect[] => [".call-glyph", ".call-title"].map(t => Required.of(root.querySelector(t)).getBoundingClientRect());
    expect(shown).toEqual([[], ["· Failed (exit code 1)"]]);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    expect(root.querySelector(".nol-tool-call-fold-kind")).toBeNull();
    expect(icons()).toEqual([0, 1].map(() => [true, expect.closeTo(Required.of(own()[1]).left - Required.of(own()[0]).right, 1)]));
  });

  describe("in the reply history, which reads a reply's steps once one opens", () => {
    const failing: Message = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Command, "> make\nmake: no rule", { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, "exit 2", { toolUseId: "t1", isError: true }, SampleData.timestamp),
      new MessageDetail(2, DetailKind.Reasoning, "Weighing a rule.", null, SampleData.timestamp)
    ]);
    const renderHistory = (expansion: ReplyExpansion, reply: Message, load: () => Promise<boolean>): ComponentFixture<ActivityBlockComponent> => {
      const fixture = render(expansion, reply);
      fixture.componentRef.setInput("beforeExpand", load);
      fixture.componentRef.setInput("partial", true);
      fixture.detectChanges();
      return fixture;
    };

    it("offers to open every step while it holds only their titles, shows no body of one until its details are there, and leaves it closed when they can't be read", async () => {
      const expansion = new ReplyExpansion();
      let isRead = false;
      const fixture = renderHistory(expansion, failing, () => Promise.resolve(isRead));
      const element = PartReads.elementOf(fixture.nativeElement);
      const rows = new CallRows(element);
      const before = [rows.opened(), element.querySelectorAll(".call-body").length];

      await click(fixture, rows.toggle(0));
      const unread = [[...expansion.activity()], rows.opened()];
      isRead = true;
      await click(fixture, rows.toggle(0));
      const reading = [[...expansion.activity()], rows.opened(), element.querySelectorAll(".call-body").length];
      fixture.componentRef.setInput("partial", false);
      fixture.detectChanges();

      expect(before).toEqual([["false", "false"], 0]);
      expect(unread).toEqual([[], ["false", "false"]]);
      expect(reading).toEqual([[0], ["false", "false"], 0]);
      expect([rows.opened(), element.querySelectorAll(".call-body").length]).toEqual([["true", null], 1]);
    });

    it("keeps a step open that is clicked again while its details are read", async () => {
      const expansion = new ReplyExpansion();
      const fixture = renderHistory(expansion, failing, () => Promise.resolve(true));
      const rows = new CallRows(PartReads.elementOf(fixture.nativeElement));

      await click(fixture, rows.toggle(0));
      await click(fixture, rows.toggle(0));

      expect([...expansion.activity()]).toEqual([0]);
    });

    it("leaves a failed step no one opened closed with Open failed steps on, and closes an opened one without reading again", async () => {
      registerOpenFailedSteps(true);
      let reads = 0;
      const fixture = renderHistory(new ReplyExpansion(), failing, () => Promise.resolve(++reads > 0));
      fixture.componentRef.setInput("partial", false);
      fixture.detectChanges();
      const rows = new CallRows(PartReads.elementOf(fixture.nativeElement));
      const untouched = rows.opened();
      await click(fixture, rows.toggle(0));
      const opened = rows.opened();
      await click(fixture, rows.toggle(0));

      expect([untouched, opened, rows.opened(), reads]).toEqual([["false", null], ["true", null], ["false", null], 1]);
    });

    it("draws no arrow and no second copy of an opened thought once its details show that its row says it whole", () => {
      const expansion = new ReplyExpansion();
      expansion.activity.set(new Set([2]));
      const fixture = renderHistory(expansion, failing, () => Promise.resolve(true));
      fixture.componentRef.setInput("partial", false);
      fixture.detectChanges();
      const element = PartReads.elementOf(fixture.nativeElement);

      expect([new CallRows(element).opened(), element.querySelector(".call-thought")]).toEqual([["false", null], null]);
    });

    it.each([new BareStepCase(MessageStatus.Completed, null), new BareStepCase(MessageStatus.Running, "false")])(
      "closes an opened step whose details show nothing more, and offers it again only while the reply still works, in a reply that is $status", async ({ status, again }) => {
        const expansion = new ReplyExpansion();
        const fixture = renderHistory(expansion, SampleData.withStatus(failing, status, failing.details), () => Promise.resolve(true));
        const rows = new CallRows(PartReads.elementOf(fixture.nativeElement));
        await click(fixture, rows.toggle(1));
        const opened = [...expansion.activity()];
        fixture.componentRef.setInput("partial", false);
        await fixture.whenStable();
        const left = [...expansion.activity()];
        fixture.componentRef.setInput("partial", true);
        await fixture.whenStable();

        expect([opened, left, rows.opened()]).toEqual([[2], [], ["false", again]]);
      });

    it("offers a sub-agent that goes on after its reply has ended again, though it had nothing to show when it was opened", async () => {
      const agent = (status: SubAgentStatus): MessageDetail => new MessageDetail(0, DetailKind.SubAgent, "One", new SubAgent("ta", null, "One", null, status, true).toJson(), SampleData.timestamp);
      const expansion = new ReplyExpansion();
      const fixture = renderHistory(expansion, SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [agent(SubAgentStatus.Running)]), () => Promise.resolve(true));
      const element = fixture.nativeElement as HTMLElement;
      const rows = new CallRows(element);
      await click(fixture, rows.toggle(0));
      fixture.componentRef.setInput("partial", false);
      await fixture.whenStable();
      const before = [[...expansion.activity()], rows.opened()];
      const ended = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [agent(SubAgentStatus.Completed),
        new MessageDetail(1, DetailKind.Note, "Found it.", { toolUseId: "ta" }, SampleData.timestamp)]);
      fixture.componentRef.setInput("message", ended);
      fixture.componentRef.setInput("entries", TestBed.inject(FormatterService).activity(ended));
      fixture.componentRef.setInput("partial", true);
      await fixture.whenStable();

      expect(before).toEqual([[], [null]]);
      expect(rows.opened()).toEqual(["false"]);
    });

    it("offers a thought its row said whole again once a narrower view cuts it, and opens it by hand only", async () => {
      const expansion = new ReplyExpansion();
      const fixture = renderHistory(expansion, failing, () => Promise.resolve(true));
      const element = fixture.nativeElement as HTMLElement;
      const rows = new CallRows(element);
      await click(fixture, rows.toggle(1));
      fixture.componentRef.setInput("partial", false);
      await fixture.whenStable();
      fixture.componentRef.setInput("partial", true);
      await fixture.whenStable();
      expect(rows.opened()).toEqual(["false", null]);

      element.style.width = "6rem";
      await Wait.until(() => {
        fixture.detectChanges();
        expect(rows.opened()).toEqual(["false", "false"]);
      });
      expect([...expansion.activity()]).toEqual([]);
      await click(fixture, rows.toggle(1));
      fixture.componentRef.setInput("partial", false);
      await fixture.whenStable();
      expect([[...expansion.activity()], rows.opened()]).toEqual([[2], ["false", "true"]]);
    });

    it("offers a thought with nothing to open again where its row cuts it, though a chat it names has become known since", async () => {
      const id = "01a25bc9-0996-7788-bb07-1be963583aa3";
      const naming = SampleData.withStatus(failing, MessageStatus.Completed, [...failing.details.slice(0, 2),
        new MessageDetail(2, DetailKind.Reasoning, `Asking chat ${id}.`, null, SampleData.timestamp)]);
      const fixture = renderHistory(new ReplyExpansion(), naming, () => Promise.resolve(true));
      const element = fixture.nativeElement as HTMLElement;
      const rows = new CallRows(element);
      element.style.width = "60rem";
      await click(fixture, rows.toggle(1));
      fixture.componentRef.setInput("partial", false);
      await fixture.whenStable();
      fixture.componentRef.setInput("chatTitleOf", (chatId: string) => chatId === id ? "Release plan" : null);
      fixture.componentRef.setInput("partial", true);
      await fixture.whenStable();
      expect(rows.opened()).toEqual(["false", null]);

      element.style.width = "6rem";
      await Wait.until(() => {
        fixture.detectChanges();
        expect(rows.opened()).toEqual(["false", "false"]);
      });
    });

    it("keeps an opened thought while the view is hidden, and closes it once the view shows that its row says it whole", async () => {
      const expansion = new ReplyExpansion();
      const fixture = renderHistory(expansion, failing, () => Promise.resolve(true));
      const element = fixture.nativeElement as HTMLElement;
      await click(fixture, new CallRows(element).toggle(1));
      element.style.display = "none";
      fixture.componentRef.setInput("partial", false);
      await fixture.whenStable();
      const hidden = [...expansion.activity()];
      element.style.display = String.empty;

      await Wait.until(() => expect([...expansion.activity()]).toEqual([]));
      expect(hidden).toEqual([2]);
    });
  });

  it("lets a sent message's row open only while its whole words are cut at the block's width", async () => {
    const fixture = render(new ReplyExpansion(), SendSteps.reply(SendSteps.sent(0, "Dan")));
    const element = fixture.nativeElement as HTMLElement;
    const opens = (): string | undefined => element.querySelector("[data-sent]")?.closest(".call-row")?.localName;
    const read: (string | undefined)[] = [];
    for (const width of ["8rem", "40rem"]) {
      element.style.width = width;
      await Wait.until(() => {
        fixture.detectChanges();
        expect(opens()).toBe(width === "8rem" ? "button" : "div");
      });
      read.push(opens());
    }

    expect(read).toEqual(["button", "div"]);
  });

  describe("while a reply works", () => {
    const first = "Weighing a temporary project. Then the build.";
    const grown = `${first}\n\nChecking the build first. Then the tests.`;
    const working = (...details: readonly MessageDetail[]): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Running, details);
    const thought = (text: string): MessageDetail => new MessageDetail(0, DetailKind.Reasoning, text, null, SampleData.timestamp);
    const make = new MessageDetail(1, DetailKind.Command, "> make", { tool: "Bash", title: "Build the app", toolUseId: "t9" }, SampleData.timestamp);
    const show = (fixture: ComponentFixture<ActivityBlockComponent>, shown: Message): void => {
      fixture.componentRef.setInput("message", shown);
      fixture.componentRef.setInput("entries", TestBed.inject(FormatterService).activity(shown));
      fixture.detectChanges();
    };
    const opened = (): ReplyExpansion => {
      const expansion = new ReplyExpansion();
      expansion.activity.set(new Set([0]));
      return expansion;
    };
    const live = (shown: Message, entering: boolean = true, growing: boolean = true, expansion: ReplyExpansion = new ReplyExpansion()): ComponentFixture<ActivityBlockComponent> => {
      TestBed.configureTestingModule({ imports: [ActivityBlockComponent] });
      const fixture = TestBed.createComponent(ActivityBlockComponent);
      fixture.componentRef.setInput("expansion", expansion);
      fixture.componentRef.setInput("streaming", true);
      fixture.componentRef.setInput("entering", entering);
      fixture.componentRef.setInput("growing", growing);
      show(fixture, shown);
      return fixture;
    };
    const titles = (fixture: ComponentFixture<ActivityBlockComponent>): readonly string[] => new CallRows(PartReads.elementOf(fixture.nativeElement)).titles();
    const stepFrames = (): void => {
      vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
    };
    const follow = (fixture: ComponentFixture<ActivityBlockComponent>, until: string, row: number = 0): readonly string[] => {
      const seen = [titles(fixture)[row] ?? String.empty];
      for (let frame = 0; frame < 600 && seen.at(-1) !== until; frame++) {
        vi.advanceTimersToNextFrame();
        fixture.detectChanges();
        const title = titles(fixture)[row] ?? String.empty;
        if (title !== seen.at(-1))
          seen.push(title);
      }
      return seen;
    };
    const isGrowing = (seen: readonly string[], target: string): boolean =>
      seen.every((title, index) => target.startsWith(title) && (index === 0 || title.length > seen[index - 1]!.length));

    afterEach(() => vi.useRealTimers());

    it("reveals the newest thought as one live line a little each frame, follows it to its latest sentence and settles it into its step title when a step comes", () => {
      stepFrames();
      const fixture = live(working(thought(first)));

      const revealed = follow(fixture, "Weighing a temporary project.");
      expect(revealed[0]).toBe(Resources.thinkingLabel);
      expect(isGrowing(revealed.slice(1), "Weighing a temporary project.")).toBe(true);
      expect(revealed.at(-1)).toBe("Weighing a temporary project.");

      show(fixture, working(thought(grown)));
      const followed = follow(fixture, "Checking the build first.");
      expect(followed[0]).toBe("Weighing a temporary project.");
      expect(isGrowing(followed.slice(1), "Checking the build first.")).toBe(true);
      expect(followed.at(-1)).toBe("Checking the build first.");

      show(fixture, working(thought(grown), make));
      expect(titles(fixture)[0]).toBe("Weighing a temporary project.");
      expect(follow(fixture, "Build the app", 1).at(-1)).toBe("Build the app");

      show(fixture, working(make));
      expect(titles(fixture)).toEqual(["Build the app"]);
    });

    it("streams a new step's title in from its first letter a little each frame, the way the reply's text comes, and shows the steps the block is first drawn with whole", () => {
      stepFrames();
      const ls = new MessageDetail(2, DetailKind.Command, "> ls -la", { tool: "Bash", title: "List all files", toolUseId: "t8" }, SampleData.timestamp);
      const fixture = live(working(make));
      expect(titles(fixture)).toEqual(["Build the app"]);

      show(fixture, working(make, ls));
      const seen = follow(fixture, "List all files", 1);
      expect(seen[0]).toBe("L");
      expect(seen.length).toBeGreaterThan(2);
      expect(isGrowing(seen, "List all files")).toBe(true);
      expect(titles(fixture)).toEqual(["Build the app", "List all files"]);
    });

    it("hands an opened step the same call, views and title while a new step's title streams in and that step ends, and the new step its own title", () => {
      stepFrames();
      const ls = new MessageDetail(2, DetailKind.Command, "> ls -la", { tool: "Bash", title: "List all files", toolUseId: "t8" }, SampleData.timestamp);
      const done = new MessageDetail(3, DetailKind.Note, "", { toolUseId: "t8", isError: false }, SampleData.timestamp);
      const expansion = new ReplyExpansion();
      expansion.activity.set(new Set([1, 2]));
      const fixture = live(working(make), true, true, expansion);
      const before = StepCalls.inputsIn(fixture)[0];
      const kept: StepInputs[] = [];
      expect(new CallRows(PartReads.elementOf(fixture.nativeElement)).opened()).toEqual(["true"]);

      show(fixture, working(make, ls));
      kept.push(...StepCalls.inputsIn(fixture).slice(0, 1));
      const seen = [titles(fixture)[1]];
      for (let frame = 0; frame < 600 && seen.at(-1) !== "List all files"; frame++) {
        vi.advanceTimersToNextFrame();
        fixture.detectChanges();
        kept.push(...StepCalls.inputsIn(fixture).slice(0, 1));
        seen.push(titles(fixture)[1]);
      }
      expect(new Set(seen).size).toBeGreaterThan(2);
      expect(seen.at(-1)).toBe("List all files");

      const running = StepCalls.inputsIn(fixture)[1];
      show(fixture, working(make, ls, done));
      kept.push(...StepCalls.inputsIn(fixture).slice(0, 1));
      expect(StepCalls.inputsIn(fixture)[1]?.call).not.toBe(running?.call);
      expect(kept.length).toBe(seen.length + 1);
      expect(kept.filter(t => t.call !== before?.call)).toEqual([]);
      expect(kept.filter(t => t.views !== before?.views)).toEqual([]);
      expect(kept.filter(t => t.titles !== before?.titles)).toEqual([]);
    });

    it("cuts only a streaming title's shown text, so a step ending mid-reveal announces its whole title and a sub-agent's group keeps its whole name", () => {
      const ls = new MessageDetail(2, DetailKind.Command, "> ls -la", { tool: "Bash", title: "List all files", toolUseId: "t8" }, SampleData.timestamp);
      const done = new MessageDetail(3, DetailKind.Note, "", { toolUseId: "t8", isError: false }, SampleData.timestamp);
      const fixture = live(working(make));
      const announce = vi.spyOn(TestBed.inject(Announcer), "announce");
      show(fixture, working(make, ls));
      show(fixture, working(make, ls, done));
      expect(titles(fixture)).toEqual(["Build the app", "L"]);
      const announced = announce.mock.calls.map(t => t[0]);
      expect(announced).toContainEqual(expect.stringMatching(/^List all files: /));
      expect(announced).not.toContainEqual(expect.stringMatching(/^L: /));
      TestBed.resetTestingModule();
      provideContent();

      const agent = new MessageDetail(2, DetailKind.SubAgent, "Explore the parser",
        new SubAgent("ta", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Running, false, 3, 1200).toJson(), SampleData.timestamp);
      const step = new MessageDetail(3, DetailKind.Command, "> step 0", { tool: "Bash", toolUseId: "b0" }, SampleData.timestamp, 2);
      const expansion = new ReplyExpansion();
      expansion.activity.set(new Set([2]));
      const streaming = live(working(make), true, true, expansion);
      show(streaming, working(make, agent, step));
      expect(titles(streaming).slice(0, 2)).toEqual(["Build the app", "E"]);
      const element: HTMLElement = streaming.nativeElement;
      expect(element.querySelector(".nol-tool-call-children")?.getAttribute("aria-label")).toBe("Calls in Explore · Explore the parser");
    });

    it("shows a new step's title whole under reduced motion, and once the reply has ended", async () => {
      const ls = new MessageDetail(2, DetailKind.Command, "> ls -la", { tool: "Bash", title: "List all files", toolUseId: "t8" }, SampleData.timestamp);
      await EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce");
      try {
        const fixture = live(working(make));
        show(fixture, working(make, ls));
        expect(titles(fixture)).toEqual(["Build the app", "List all files"]);
      }
      finally {
        await EmulatedMediaFixture.resetAsync();
      }
      TestBed.resetTestingModule();
      provideContent();

      const fixture = live(working(make));
      fixture.componentRef.setInput("streaming", false);
      show(fixture, SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [make, ls]));
      expect(titles(fixture)).toEqual(["Build the app", "List all files"]);
    });

    it("finishes a thought still coming when the reply ends, and shows the rest of a finished thought whole in the first frame that has it", () => {
      stepFrames();
      const text = `${first} Then the tests on every machine.`;
      const completed = (shown: string): Message => SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [thought(shown)]);
      const fixture = live(working(thought(first)), false, true, opened());
      const root = PartReads.elementOf(fixture.nativeElement);
      show(fixture, working(thought(text)));
      fixture.componentRef.setInput("streaming", false);
      show(fixture, completed(text));
      const seen = [PartReads.text(root, ".call-thought")];
      for (let frame = 0; frame < 600 && seen.at(-1) !== text; frame++) {
        vi.advanceTimersToNextFrame();
        fixture.detectChanges();
        seen.push(PartReads.text(root, ".call-thought"));
      }
      expect(seen[0]).toBe(first);
      expect(new Set(seen).size).toBeGreaterThan(2);
      expect(seen.at(-1)).toBe(text);

      show(fixture, completed(`${text} Then the release.`));
      expect(PartReads.text(root, ".call-thought")).toBe(`${text} Then the release.`);
    });

    it("titles the newest thought by its step title once the person opens it, or when it is not the reply's newest step", () => {
      expect(titles(live(working(thought(grown)), false))).toEqual(["Checking the build first."]);
      TestBed.resetTestingModule();
      provideContent();
      expect(titles(live(working(thought(grown)), false, true, opened()))).toEqual(["Weighing a temporary project."]);
      TestBed.resetTestingModule();
      provideContent();
      expect(titles(live(working(thought(grown)), false, false))).toEqual(["Weighing a temporary project."]);
    });

    it("shows a thought the block is first drawn with at once, and under reduced motion shows each thought as it arrives, with no reveal", async () => {
      expect(titles(live(working(thought(grown)), false))).toEqual(["Checking the build first."]);
      TestBed.resetTestingModule();
      provideContent();
      await EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce");
      try {
        const fixture = live(working(thought(first)));
        expect(titles(fixture)).toEqual(["Weighing a temporary project."]);

        show(fixture, working(thought(grown)));
        expect(titles(fixture)).toEqual(["Checking the build first."]);
        await new Promise(resolve => requestAnimationFrame(resolve));
        fixture.detectChanges();
        expect(titles(fixture)).toEqual(["Checking the build first."]);
      }
      finally {
        await EmulatedMediaFixture.resetAsync();
      }
    });
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    const space = (step: number): number => AppearanceFixture.measureLook(`space-${step}`);
    const box = (target: Element): DOMRect => target.getBoundingClientRect();
    const middle = (rect: DOMRect): number => rect.top + rect.height / 2;

    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("puts the steps' rows a space-1 apart, and gives the gap over a step that opens to a row, so no click there is lost", () => {
      const rows = [...(render(new ReplyExpansion(), steps).nativeElement as HTMLElement).querySelectorAll<HTMLElement>(".calls > li > .call-row")];
      const opening = rows.slice(1).filter(t => t.matches("button"));

      for (const [index, row] of rows.slice(1).entries())
        RowSize.expectGap(rows[index]!, row, "space-1");
      expect(opening.length).toBeGreaterThan(0);
      for (const row of opening)
        RowSize.expectGapAnswers(rows[rows.indexOf(row) - 1]!, row);
    });

    it("puts a sub-agent's own steps a space-1 apart, and gives the gap between two to a row, so no click there is lost", async () => {
      const own = [1, 2, 3].map(t => new MessageDetail(t, DetailKind.Command, "$ make\nbuilt", { command: "make", status: "completed", exitCode: 0, title: "make" }, SampleData.timestamp, 0));
      const fixture = render(new ReplyExpansion(), SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        new MessageDetail(0, DetailKind.SubAgent, "Explore the parser",
          new SubAgent("ta", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Completed, false, 3, 1200).toJson(), SampleData.timestamp), ...own]));
      const element = fixture.nativeElement as HTMLElement;
      await click(fixture, new CallRows(element).toggle(0));
      await Wait.until(() => expect(element.querySelectorAll(".nol-tool-call-children button.nol-tool-call-toggle")).toHaveLength(3));
      const toggles = [...element.querySelectorAll(".nol-tool-call-children button.nol-tool-call-toggle")];

      for (const [index, toggle] of toggles.slice(1).entries()) {
        RowSize.expectGap(toggles[index]!, toggle, "space-1");
        RowSize.expectGapAnswers(toggles[index]!, toggle);
      }
    });

    it("keeps the title of a sub-agent's own step in its place as the step opens", async () => {
      const fixture = render(new ReplyExpansion(), SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        new MessageDetail(0, DetailKind.SubAgent, "Explore the parser",
          new SubAgent("ta", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Completed, false, 3, 1200).toJson(), SampleData.timestamp),
        new MessageDetail(1, DetailKind.Command, "$ make\nbuilt", { command: "make", status: "completed", exitCode: 0, title: "make" }, SampleData.timestamp, 0)]));
      const element = fixture.nativeElement as HTMLElement;
      await click(fixture, new CallRows(element).toggle(0));
      const toggle = (): HTMLButtonElement => Required.of(element.querySelector<HTMLButtonElement>(".nol-tool-call-children button.nol-tool-call-toggle"));
      const places = (): number[] => [".nol-tool-call-kind", ".nol-tool-call-title"].map(t => middle(box(Required.of(toggle().querySelector(t)))) - box(toggle()).top);
      const closed = places();
      await click(fixture, toggle());

      expect(toggle().getAttribute("aria-expanded")).toBe("true");
      expect(places()).toEqual(closed.map(t => expect.closeTo(t, 1)));
    });

    it("gives the line of a step TeamRun can't read the height of a closed step, so its text stands as far from the step above", () => {
      const rows = [...(render(new ReplyExpansion(), unreadable).nativeElement as HTMLElement).querySelectorAll<HTMLElement>(".calls > li")];

      expect(box(rows[1]!).height).toBeGreaterThan(AppearanceFixture.measureLook("line-label"));
      AppearanceFixture.expectPixels(box(rows[2]!).height, box(rows[1]!).height);
    });

    it("opens a sub-agent's row onto its plan and its usage across the output, space-1 apart at the output label's start, above its own steps nested inside the row", async () => {
      const expansion = new ReplyExpansion();
      expansion.activity.set(new Set([0]));
      const fixture = render(expansion, explore(2));
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      const row = element.querySelector<HTMLElement>(".calls > li > nol-tool-call")!;
      const [section, label, plan, usage, children] = [row.querySelector(".nol-tool-call-result")!, row.querySelector(".nol-tool-call-result .nol-tool-call-section-label")!,
        row.querySelector(".nol-tool-call-result nol-plan")!, row.querySelector(".nol-tool-call-result .sub-agent-output")!, row.querySelector(".nol-tool-call-children")!];
      const [title, first] = [PartReads.one(element, ".call-title"), Required.of(childrenOf(row)[0])];

      AppearanceFixture.expectPixels(box(plan).left, box(label).left);
      AppearanceFixture.expectPixels(box(usage).left, box(label).left);
      AppearanceFixture.expectPixels(box(plan).right, box(section).right);
      AppearanceFixture.expectPixels(box(usage).right, box(section).right);
      AppearanceFixture.expectPixels(box(plan).top - box(row.querySelector(".nol-tool-call-result .nol-tool-call-section-header")!).bottom, space(1));
      AppearanceFixture.expectPixels(box(usage).top - box(plan).bottom, space(1));
      AppearanceFixture.expectPixels(parseFloat(getComputedStyle(usage).fontSize), AppearanceFixture.measureLook("text-message"));
      expect(box(children).top).toBeGreaterThanOrEqual(box(usage).bottom);
      expect(box(first.querySelector(".nol-tool-call-title")!).left).toBeGreaterThan(box(title).left);
      expect(box(first).right).toBeLessThanOrEqual(box(row).right);
      expect(childrenOf(row)).toHaveLength(2);
    });

    it("opens a Browser step onto its page's address, its text at the output label's start, and its screenshot under it at most 15rem wide, space-1 apart", async () => {
      const context = screenshotContext();
      try {
        const fixture = await renderScreenshotAsync(context);
        const element = fixture.nativeElement as HTMLElement;
        const part = <T extends Element = HTMLElement>(selector: string): T => {
          const found = element.querySelector<T>(selector);
          if (Object.isNull(found))
            throw new Error(`The step shows no ${selector}.`);
          return found;
        };
        const [label, header, preview, frame] = [part(".nol-tool-call-result .nol-tool-call-section-label"), part(".nol-tool-call-result .nol-tool-call-section-header"),
          part(".step-screenshot"), part(".step-screenshot .nol-teamrun-image-frame")];
        const page = part<HTMLButtonElement>(".nol-tool-call-result .step-page");
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const activated: number[] = [];
        fixture.componentInstance.pageActivate.subscribe(() => activated.push(1));

        expect(new CallRows(element).titles()).toEqual(["Took a screenshot of shop.test/cart"]);
        expect([page.textContent?.trim(), page.getAttribute("aria-label")]).toEqual(["shop.test/cart", "Bring shop.test/cart forward in the chat's page"]);
        AppearanceFixture.expectPixels(box(page).left + parseFloat(getComputedStyle(page).paddingInlineStart), box(label).left);
        expect(getComputedStyle(page).borderInlineStartWidth).toBe("0px");
        AppearanceFixture.expectPixels(box(page).top - box(header).bottom, space(1));
        AppearanceFixture.expectPixels(box(preview).left, box(label).left);
        AppearanceFixture.expectPixels(box(frame).left, box(label).left);
        AppearanceFixture.expectPixels(box(preview).top - box(page).bottom, space(1));
        AppearanceFixture.expectPixels(box(frame).width, 15 * rem);
        AppearanceFixture.expectPixels(box(frame).height, 15 * rem / 1.5);
        page.click();
        expect(activated).toEqual([1]);
      }
      finally {
        ImageViewerService.release(context);
        ChatStoreService.release(context);
      }
    });

    it("says how a Browser step's call was decided at the end of its title, on one line where the other steps' titles start, cut at the row's end when narrow", async () => {
      const pay = { tool: "mcp__teamrun__browser_click", servedTool: "browser_click", servedInput: { ref: "e5" }, element: { role: "button", name: "Pay" } };
      const shown = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        new MessageDetail(0, DetailKind.Note, "mcp__teamrun__browser_click", { ...pay, toolUseId: "tu-1",
          permission: { risk: "Medium", decision: "AllowedOnce", isRemembered: false, isAsked: true } }, SampleData.timestamp),
        new MessageDetail(1, DetailKind.Note, String.empty, { toolUseId: "tu-1", isError: false }, SampleData.timestamp),
        new MessageDetail(2, DetailKind.Note, "mcp__teamrun__browser_click", { ...pay, toolUseId: "tu-2", failure: { code: "Denied", moduleCode: null },
          permission: { risk: "High", decision: "Expired", isRemembered: false, isAsked: true } }, SampleData.timestamp),
        new MessageDetail(3, DetailKind.Note, String.empty, { toolUseId: "tu-2", isError: false }, SampleData.timestamp)
      ]);
      const fixture = render(new ReplyExpansion(), shown);
      const element = fixture.nativeElement as HTMLElement;
      element.style.display = "block";
      element.style.width = "30rem";
      await fixture.whenStable();
      const rows = new CallRows(element).rows().map(row => {
        const title = row.querySelector<HTMLElement>(".call-title");
        if (Object.isNull(title))
          throw new Error("The step shows no title.");
        return { row, title };
      });

      expect(rows.map(t => t.title.textContent)).toEqual(["Clicked \"Pay\" · you allowed it", "Didn't click \"Pay\" · nobody answered · Denied"]);
      const first = box(rows[0]?.title ?? element);
      const line = first.height;
      for (const { row, title } of rows) {
        AppearanceFixture.expectPixels(box(title).height, line);
        expect(box(title).height).toBeLessThan(2 * parseFloat(getComputedStyle(title).fontSize));
        AppearanceFixture.expectPixels(box(title).left, first.left);
        expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth);
        expect(box(title).right).toBeLessThanOrEqual(box(row).right);
      }
      element.style.width = "12rem";
      for (const { row, title } of rows) {
        AppearanceFixture.expectPixels(box(title).height, line);
        expect(title.scrollWidth).toBeGreaterThan(title.clientWidth);
        expect(box(title).right).toBeLessThanOrEqual(box(row).right);
      }
    });

    it("keeps a working reply's live thought on one row, cut at the block's end, with its title where the other steps' titles start", async () => {
      const latest = "Checking every package in the workspace before the build runs again.";
      const shown = SampleData.withStatus(SampleData.reply, MessageStatus.Running, [
        new MessageDetail(0, DetailKind.Reasoning, "Weighing it.", null, SampleData.timestamp),
        new MessageDetail(1, DetailKind.Command, "> make", { tool: "Bash", toolUseId: "t9" }, SampleData.timestamp),
        new MessageDetail(2, DetailKind.Reasoning, `First the plan.\n\n${latest} Then the tests.`, null, SampleData.timestamp)
      ]);
      TestBed.configureTestingModule({ imports: [ActivityBlockComponent] });
      const fixture = TestBed.createComponent(ActivityBlockComponent);
      fixture.componentRef.setInput("message", shown);
      fixture.componentRef.setInput("entries", TestBed.inject(FormatterService).activity(shown));
      fixture.componentRef.setInput("streaming", true);
      fixture.componentRef.setInput("growing", true);
      const element = fixture.nativeElement as HTMLElement;
      element.style.display = "block";
      element.style.width = "16rem";
      fixture.detectChanges();
      await fixture.whenStable();
      const [thought, command, live] = [...element.querySelectorAll<HTMLElement>(".call-title")];

      expect([...live?.childNodes ?? []].find(t => t.nodeType !== Node.COMMENT_NODE)?.textContent).toBe(latest);
      expect(live!.scrollWidth).toBeGreaterThan(live!.clientWidth);
      AppearanceFixture.expectPixels(box(live!).height, box(thought!).height);
      AppearanceFixture.expectPixels(box(live!).left, box(command!).left);
      expect(box(live!).right).toBeLessThanOrEqual(box(element).right);
    });

    it("caps an open step's output at ten lines of its code type and scrolls the rest", async () => {
      const lines = Array.from({ length: 30 }, (_, index) => `line ${index}`).join("\n");
      const long = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        new MessageDetail(0, DetailKind.Command, `> ls\n${lines}`, { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp)
      ]);
      const expansion = new ReplyExpansion();
      expansion.activity.set(new Set([0]));
      const fixture = render(expansion, long);
      await fixture.whenStable();
      const shown = PartReads.one(PartReads.elementOf(fixture.nativeElement), ".call-body .nol-tool-call-output");
      const line = parseFloat(getComputedStyle(shown).lineHeight);

      expect(shown.scrollHeight).toBeGreaterThan(shown.clientHeight);
      expect(shown.clientHeight).toBeGreaterThanOrEqual(line * 10 - 0.5);
      expect(shown.clientHeight).toBeLessThanOrEqual(line * 10 + space(2) * 2 + 0.5);
    });

    it("shows a one-line session-tools note whole on as many lines as it needs, with no arrow, above the next step", async () => {
      const tools = "Session tools: Task, AskUserQuestion, Bash, Glob, Grep, Read, Edit, Write, WebFetch, WebSearch. MCP servers: none. Permission mode: default.";
      const shown = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
        new MessageDetail(0, DetailKind.Note, tools, null, SampleData.timestamp),
        ...message.details.map(t => new MessageDetail(t.sequence + 1, t.kind, t.text, t.payload, t.createdAt))
      ]);
      const fixture = render(new ReplyExpansion(), shown);
      const element = PartReads.elementOf(fixture.nativeElement);
      element.style.width = "20rem";
      await fixture.whenStable();
      const [row, next] = new CallRows(element).rows();
      const title = PartReads.one(element, ".call-title");

      expect([row?.localName, row?.querySelector(".call-arrow"), title.textContent, title.getAttribute("title")]).toEqual(["div", null, tools, tools]);
      expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth);
      expect(box(title).height).toBeGreaterThan(parseFloat(getComputedStyle(title).lineHeight) * 1.5);
      expect(box(title).right).toBeLessThanOrEqual(box(row ?? element).right);
      expect(box(next ?? element).top).toBeGreaterThanOrEqual(box(row ?? element).bottom);
    });

    it("marks a step's file link with the file's type mark, an icon-sized box centred on the path's first line, space-1 before it", async () => {
      TestBed.configureTestingModule({ providers: [provideMarkdown()] });
      const fixture = render(new ReplyExpansion());
      const element = fixture.nativeElement as HTMLElement;
      const [listed] = TestBed.inject(FormatterService).activity(message);
      fixture.componentRef.setInput("entries",
        [listed!, new ActivityEntry(new MessageDetail(5, DetailKind.Text, "See [the code](src/a.ts) next.", null, SampleData.timestamp), null)]);
      fixture.detectChanges();
      const link = (): HTMLElement | null => element.querySelector<HTMLElement>(".step-text a.nol-markdown-file-link");
      await Wait.until(() => expect(link()).not.toBeNull(), MarkdownWait.coldImport);
      const badge = link()!.querySelector<HTMLElement>("nol-file-badge")!;
      const range = document.createRange();
      range.selectNodeContents(link()!.querySelector(".nol-markdown-file-text")!);
      const line = range.getClientRects()[0]!;

      expect([badge.getAttribute("aria-hidden"), ShownText.of(link()!)]).toEqual(["true", "the code"]);
      AppearanceFixture.expectPixels(box(badge).width, AppearanceFixture.measureLook("icon"));
      AppearanceFixture.expectPixels(box(badge).height, AppearanceFixture.measureLook("icon"));
      AppearanceFixture.expectPixels(box(badge).left, box(link()!).left);
      AppearanceFixture.expectPixels(line.left - box(badge).right, space(1));
      const paragraph = link()!.closest("p")!;
      const lineHeight = Number.parseFloat(getComputedStyle(paragraph).lineHeight);
      AppearanceFixture.expectPixels(middle(box(badge)), box(paragraph).top + (Math.floor((middle(line) - box(paragraph).top) / lineHeight) + 0.5) * lineHeight);
      expect(matchMedia("(forced-colors: active)").matches).toBe(forcedColors === "active");
    });
  });

  describe("a Browser step, by keyboard, under forced colours and at 200% zoom", () => {
    it("reaches the step's row, its page and its screenshot by keyboard with a visible ring, and brings the page forward on Enter and on Space", async () => {
      const context = screenshotContext();
      try {
        const fixture = await renderScreenshotAsync(context);
        const element = fixture.nativeElement as HTMLElement;
        const activated: number[] = [];
        fixture.componentInstance.pageActivate.subscribe(() => activated.push(activated.length + 1));

        expect(await AccessibilityFixture.expectKeyboardAsync(element)).toBeGreaterThanOrEqual(3);
        const page = element.querySelector<HTMLButtonElement>(".nol-tool-call-result .step-page");
        expect(page).toBeInstanceOf(HTMLButtonElement);
        page?.focus();
        await userEvent.keyboard("{Enter}");
        await userEvent.keyboard(" ");

        expect([document.activeElement === page, activated]).toEqual([true, [1, 2]]);
      }
      finally {
        ImageViewerService.release(context);
        ChatStoreService.release(context);
      }
    });

    it("moves the focus from the step's row to its page and its screenshot on Tab, and back on Shift+Tab", async () => {
      const context = screenshotContext();
      try {
        const fixture = await renderScreenshotAsync(context);
        const element = fixture.nativeElement as HTMLElement;
        const names = ["call-row", "step-page", "nol-teamrun-image-frame"];
        const focused = (): string => names.find(t => document.activeElement?.classList.contains(t) === true) ?? String(document.activeElement?.localName);
        const reached: string[] = [];
        element.querySelector<HTMLButtonElement>("button.call-row")?.focus();
        reached.push(focused());
        for (const shift of [false, false, true, true]) {
          await userEvent.tab({ shift });
          reached.push(focused());
        }

        expect(reached).toEqual(["call-row", "step-page", "nol-teamrun-image-frame", "step-page", "call-row"]);
      }
      finally {
        ImageViewerService.release(context);
        ChatStoreService.release(context);
      }
    });

    it("closes and opens the step's row on Enter and on Space, and opens its screenshot full size on Enter, back to the screenshot on Escape", async () => {
      const context = screenshotContext();
      try {
        const fixture = await renderScreenshotAsync(context);
        const element = fixture.nativeElement as HTMLElement;
        const settleAsync = async (): Promise<void> => {
          await fixture.whenStable();
          fixture.detectChanges();
          await AccessibilityFixture.framesAsync(1);
        };
        const toggle = element.querySelector<HTMLButtonElement>("button.call-row");
        const expanded: (string | null | undefined)[] = [toggle?.getAttribute("aria-expanded")];
        toggle?.focus();
        await userEvent.keyboard("{Enter}");
        await settleAsync();
        expanded.push(toggle?.getAttribute("aria-expanded"), String(element.querySelector(".step-screenshot") !== null));
        await userEvent.keyboard(" ");
        await settleAsync();
        await Wait.until(() => expect(element.querySelector(".step-screenshot .nol-teamrun-image-frame img")).not.toBeNull());
        expanded.push(toggle?.getAttribute("aria-expanded"));

        expect(expanded).toEqual(["true", "false", "false", "true"]);
        const frame = element.querySelector<HTMLButtonElement>(".step-screenshot .nol-teamrun-image-frame");
        frame?.focus();
        await userEvent.keyboard("{Enter}");
        await settleAsync();
        expect(document.querySelector("nol-teamrun-image-viewer")).not.toBeNull();
        expect(document.activeElement?.classList.contains("nol-teamrun-image-close")).toBe(true);
        await userEvent.keyboard("{Escape}");
        await settleAsync();
        expect([document.querySelector("nol-teamrun-image-viewer"), document.activeElement === frame]).toEqual([null, true]);
      }
      finally {
        ImageViewerService.release(context);
        ChatStoreService.release(context);
      }
    });

    it("draws the step's summary, row, page and screenshot frame in the system's colours under forced colours, in a light and a dark palette, none in the theme's", async () => {
      const context = screenshotContext();
      try {
        const fixture = await renderScreenshotAsync(context);
        const element = fixture.nativeElement as HTMLElement;
        const part = (selector: string): Element => {
          const found = element.querySelector(selector);
          if (Object.isNull(found))
            throw new Error(`The step shows no ${selector}.`);
          return found;
        };
        const read = async (): Promise<[string[], string[]]> => [[
          getComputedStyle(part(".summary")).color,
          getComputedStyle(part(".call-title")).color,
          getComputedStyle(part(".step-page")).color,
          getComputedStyle(part(".nol-teamrun-image-frame")).borderTopColor
        ], ["CanvasText", "ButtonText", "ButtonBorder", "LinkText"].map(t => FocusRing.colorOf(element, t))];
        const readIn = async (mode: ThemeMode): Promise<[string[], string[]]> => {
          AppearanceFixture.apply(FixtureTheme.theme, mode);
          try {
            return await AccessibilityFixture.forcedAsync(read, mode === ThemeMode.Dark ? "dark" : "light");
          }
          finally {
            AppearanceFixture.reset();
          }
        };
        const looks = [await readIn(ThemeMode.Light), await readIn(ThemeMode.Dark)];

        expect(looks[0]?.[1][0]).not.toBe(looks[1]?.[1][0]);
        expect(looks.map(([colors, system]) => [colors[0] === system[0], colors.filter(t => !system.includes(t))])).toEqual([[true, []], [true, []]]);
      }
      finally {
        AppearanceFixture.reset();
        ImageViewerService.release(context);
        ChatStoreService.release(context);
      }
    });

    it("keeps every state and focus ring of the step's row, its page and its screenshot visible under forced colours", async () => {
      const context = screenshotContext();
      try {
        const fixture = await renderScreenshotAsync(context);

        expect(await AccessibilityFixture.expectVisibleForcedAsync(fixture.nativeElement as HTMLElement)).toBeGreaterThanOrEqual(3);
      }
      finally {
        ImageViewerService.release(context);
        ChatStoreService.release(context);
      }
    });

    it.each([
      { look: "light", mode: ThemeMode.Light, isForced: false },
      { look: "dark", mode: ThemeMode.Dark, isForced: false },
      { look: "forced colours", mode: ThemeMode.Light, isForced: true }
    ])("draws the kit's ring in $look, one border width wide, inside the row and the page by one and outside the screenshot's frame by two", async ({ mode, isForced }) => {
      const context = screenshotContext();
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      try {
        const fixture = await renderScreenshotAsync(context);
        const element = fixture.nativeElement as HTMLElement;
        const offsets: Readonly<Record<string, number>> = { "call-row": -1, "step-page": -1, "nol-teamrun-image-frame": 2 };
        const read = async (): Promise<[FocusRing[], string]> =>
          [await AccessibilityFixture.focusRingsAsync(element), FocusRing.colorOf(element, isForced ? "Highlight" : "var(--nol-accent)")];
        const [rings, color] = isForced ? await AccessibilityFixture.forcedAsync(read) : await read();
        const unit = FocusRing.borderWidthOf(element);
        const named = rings
          .map(t => [Object.keys(offsets).find(u => t.element.classList.contains(u)) ?? t.element.localName, t.style, t.width, t.color, t.offset]);

        expect(new Set(named.map(([name]) => name))).toEqual(new Set(Object.keys(offsets)));
        expect(named).toEqual(named.map(([name]) => [name, "solid", (isForced ? 2 : 1) * unit, color, (offsets[String(name)] ?? 0) * unit]));
      }
      finally {
        AppearanceFixture.reset();
        ImageViewerService.release(context);
        ChatStoreService.release(context);
      }
    });

    it.each(ThemeCase.every)("draws the same ring in $look on a step with nothing to open, which has the focus after it closed by itself", async ({ mode, forcedColors }) => {
      const isForced = forcedColors === "active";
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      onTestFinished(() => AppearanceFixture.reset());
      const thought = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Reasoning, "Weighing a rule.", null, SampleData.timestamp)]);
      const element = render(new ReplyExpansion(), thought).nativeElement as HTMLElement;
      Required.of(element.querySelector<HTMLElement>("div.call-row")).tabIndex = 0;
      const read = async (): Promise<[FocusRing[], string]> =>
        [await AccessibilityFixture.focusRingsAsync(element), FocusRing.colorOf(element, isForced ? "Highlight" : "var(--nol-accent)")];
      const [rings, color] = isForced ? await AccessibilityFixture.forcedAsync(read) : await read();
      const unit = FocusRing.borderWidthOf(element);

      expect(rings.map(t => [t.style, t.width, t.color, t.offset])).toEqual([["solid", (isForced ? 2 : 1) * unit, color, -unit]]);
    });

    it("neither cuts, crosses nor loses the step's row, its page or its screenshot at 200% zoom, each shown inside the window", async () => {
      const context = screenshotContext();
      try {
        const fixture = await renderScreenshotAsync(context);
        const element = fixture.nativeElement as HTMLElement;
        const settleAsync = async (): Promise<void> => {
          await fixture.whenStable();
          await AccessibilityFixture.framesAsync(2);
        };
        const parts = await AccessibilityFixture.zoomedAsync(async () => {
          await settleAsync();
          return [...element.querySelectorAll(".call-row, .step-page, .nol-teamrun-image-frame")].map(t => {
            const box = t.getBoundingClientRect();
            return [["call-row", "step-page", "nol-teamrun-image-frame"].find(u => t.classList.contains(u)), box.width > 0 && box.height > 0 && box.left >= 0 && box.right <= window.innerWidth];
          });
        });

        expect(parts.filter(([, inside]) => !inside)).toEqual([]);
        expect(new Set(parts.map(([name]) => name))).toEqual(new Set(["call-row", "step-page", "nol-teamrun-image-frame"]));
        await AccessibilityFixture.expectFitsZoomedAsync(element, settleAsync);
      }
      finally {
        ImageViewerService.release(context);
        ChatStoreService.release(context);
      }
    });
  });

  describe("with a long output", () => {
    const long = `> ls\n${Array.from({ length: 80 }, (_, index) => `line ${index}`).join("\n")}`;
    const shown = SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Command, long, { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp)]);

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light));

    afterEach(() => AppearanceFixture.reset());

    it("keeps an opened call's track inside its output's own rounded corners", async () => {
      const expansion = new ReplyExpansion();
      expansion.activity.set(new Set([0]));
      const element = render(expansion, shown).nativeElement as HTMLElement;
      const output = Required.of(element.querySelector<HTMLElement>(".nol-tool-call-output"));

      expect(output.scrollHeight).toBeGreaterThan(output.clientHeight);
      expect(OwnCorners.roundedEndsOf(output, true)).toBe(2);
    });
  });
});
