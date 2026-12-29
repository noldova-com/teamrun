/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Approval, ApprovalKind, ApprovalListParams, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalRefusal, ApprovalScope, ApprovalStatus, Chat,
  ChatRewoundPayload, ContentClip, ContentRange, DetailKind, ErrorCode, EventName, Message, MessageAuthor, MessageDetail, MessagePageParams, MessageStatus, MethodName, PermissionDetail,
  PermissionDetailKind, PermissionPayload, PermissionRisk, QuestionOption, ReplySummary, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { onTestFinished, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { WaitingLineComponent } from "../../../../src/app/components/waiting-line/waiting-line.component";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { KeepShortcut } from "../../../../src/app/models/keep-shortcut";
import { WaitingNote } from "../../../../src/app/models/waiting-note";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { CommandTargetsService } from "../../../../src/app/services/command-targets.service";
import { RequestSightService } from "../../../../src/app/services/request-sight.service";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { Resources } from "../../../../src/resources";
import { AppAsk } from "../../../fixtures/app-ask.fixture";
import { Clock } from "../../../fixtures/clock.fixture";
import { ChatNameWalk } from "../../../fixtures/chat-name-walk.fixture";
import { CopiedLine } from "../../../fixtures/copied-line.fixture";
import { CutTooltip } from "../../../fixtures/cut-tooltip.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { IconColor } from "../../../fixtures/icon-color.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrganizationChats } from "../../../fixtures/organization-chats.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { RefusedError } from "../../../fixtures/refused-error.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SessionResets } from "../../../fixtures/session-resets.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WaitingLinePart } from "../../../fixtures/waiting-line-part.fixture";

describe("WaitingLineComponent", () => {
  const at = SampleData.timestamp;
  const later = new Date(Date.parse(at) + 1_000).toISOString();
  const options = [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
    new ApprovalOption("session", "Allow for this session", ApprovalOutcome.Approved, ApprovalScope.Session),
    new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
  const ask = (id: string, kind: ApprovalKind, summary: string, payload: JsonValue = null, offered: readonly ApprovalOption[] = options, createdAt: string = at,
    nativeKind: string = "commandExecution", isWhole: boolean = true): Approval => new Approval(id, "m2", kind, nativeKind, summary, payload, offered,
      ApprovalStatus.Pending, null, createdAt, null, [], null, isWhole);
  const partly = (id: string, kind: ApprovalKind, summary: string, payload: JsonValue = null): Approval =>
    ask(id, kind, summary, payload, options, at, "commandExecution", false);
  const command = ask("a1", ApprovalKind.Command, "npm run docs:build");
  const nested = Array.from({ length: 60 }).reduce<JsonObject>(t => ({ input: t }), {});
  const long = ask("a1", ApprovalKind.Command, Array.from({ length: 12 }, () => "--trail").join(" "));
  const file = ask("a2", ApprovalKind.FileChange, "src/notes/trail-form.ts", null, options, later);
  const note = new WaitingNote("org-bob", "m2", "Bob", at);
  const asking = (text: string): Approval => new Approval("q1", "m2", ApprovalKind.Question, "AskUserQuestion", "Which unit?", null,
    [new ApprovalOption(Resources.answerOptionId, "Answer", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption(Resources.skipOptionId, "Skip", ApprovalOutcome.Denied, ApprovalScope.Once)], ApprovalStatus.Pending, null, at, null,
    [new ApprovalQuestion("unit", "Distance", text, [new QuestionOption("Kilometers", "As the maps show it")], false, false, false)]);
  const naming = (id: string, createdAt: string): Approval => new Approval(id, "m2", ApprovalKind.Question, "AskUserQuestion", `Which name for ${id}?`, null,
    asking("Which unit?").options, ApprovalStatus.Pending, null, createdAt, null, [new ApprovalQuestion("name", "Name", `Which name for ${id}?`, [], false, true, false)]);
  let part: WaitingLinePart;

  const wordsIn = (root: Element | null | undefined): string | undefined => {
    if (Object.isNullOrUndefined(root))
      return undefined;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const words: string[] = [];
    for (let node = walker.nextNode(); !Object.isNull(node); node = walker.nextNode())
      words.push(node.textContent?.trim() ?? "");
    return words.filter(t => t.length > 0).join(" ");
  };
  const outcomeOf = (index: number): string | undefined => wordsIn(part.rows()[index]?.querySelector(".nol-teamrun-answer-outcome"));
  const wordsOf = (index: number): string | undefined => wordsIn(part.rows()[index]?.querySelector(".nol-teamrun-answer-toggle"));
  const widen = async (width: number): Promise<void> => {
    part.root.style.width = `${width}px`;
    await Wait.until(() => expect(part.root.clientWidth).toBe(width));
    await part.fixture.whenStable();
  };

  afterEach(() => part.release());

  it("keeps watching the same hand when the history redraws the waiting note", async () => {
    TestBed.configureTestingModule({ providers: [RequestSightService] });
    part = await WaitingLinePart.createAsync(note, [command]);
    const sight = TestBed.inject(RequestSightService);
    await Wait.until(() => expect(sight.hasHand("m2")).toBe(true));
    const watches = vi.spyOn(sight, "watchHand");
    onTestFinished(() => watches.mockRestore());
    part.fixture.componentRef.setInput("note", new WaitingNote("org-bob", "m2", "Bob", at));
    await part.fixture.whenStable();
    expect(watches).not.toHaveBeenCalled();
    expect(sight.hasHand("m2")).toBe(true);
  });

  it("previews its chat on a click and keeps the tab on a double-click or with Ctrl or Cmd and Enter", async () => {
    part = await WaitingLinePart.createAsync(new WaitingNote("org-bob", "m2", "Rita", SampleData.timestamp));
    const name = PartReads.one(part.root, ".nol-teamrun-waiting-chat");

    expect(await new ChatNameWalk(part.context).openAsync(name)).toEqual([ChatNameWalk.previews, ["org-bob"]]);
    expect(name.getAttribute("aria-keyshortcuts")).toBe(KeepShortcut.current());
  });

  it("names who waits for the person's answer, then the time a space-1 after the name and the chat, and opens that chat", async () => {
    part = await WaitingLinePart.createAsync(new WaitingNote("org-bob", "m2", "Rita", SampleData.timestamp));
    const line = PartReads.one(part.root, "p");
    const glyph = PartReads.one(part.root, ".nol-teamrun-waiting-glyph");
    const text = PartReads.one(part.root, ".nol-teamrun-waiting-text");
    PartReads.one(part.root, ".nol-teamrun-waiting-chat").click();

    expect([line.getAttribute("role"), part.glyph(), glyph.getAttribute("aria-hidden"), text.id, part.text(), part.context.openedDocuments.at(-1)?.instance])
      .toEqual(["note", Resources.waitingGlyph, "true", "line-1", `Rita${Resources.waitingLineWaits}${SessionResets.time()} · Organization · Bob`,
        "org-bob"]);
    const probe = part.root.appendChild(document.createElement("span"));
    probe.style.fontWeight = "var(--nol-weight-emphasis)";
    expect([PartReads.text(part.root, ".nol-teamrun-waiting-name"), getComputedStyle(PartReads.one(part.root, ".nol-teamrun-waiting-name")).fontWeight])
      .toEqual(["Rita", getComputedStyle(probe).fontWeight]);
    const space = part.root.appendChild(document.createElement("span"));
    space.style.cssText = "display: inline-block; width: var(--nol-space-1)";
    const name = PartReads.one(part.root, ".nol-teamrun-waiting-name").getBoundingClientRect();
    expect(PartReads.one(part.root, ".nol-teamrun-waiting-time").getBoundingClientRect().left - name.right).toBeCloseTo(space.getBoundingClientRect().width, 1);
    const state = PartReads.one(part.root, ".nol-teamrun-waiting-state").getBoundingClientRect();
    expect([state.width, state.height]).toEqual([1, 1]);
  });

  it.each([ApprovalStatus.Approved, ApprovalStatus.Cancelled])("shows the information mark once the teammate's request is %s", async status => {
    part = await WaitingLinePart.createAsync(new WaitingNote("org-bob", "m2", "Rita", SampleData.timestamp));
    await part.settleAsync(status);

    expect([part.glyph(), part.text()])
      .toEqual([Resources.usageStoppedGlyph, `Rita${Resources.waitingLineWaited}${SessionResets.time()} · Organization · Bob`]);
  });

  it("names the chat's own teammate for a note that names no reply, and a teammate in a deleted chat", async () => {
    part = await WaitingLinePart.createAsync(new WaitingNote("org-bob", null, null, SampleData.timestamp));
    const named = part.text();
    part.fixture.componentRef.setInput("note", new WaitingNote("c-gone", null, null, SampleData.timestamp));
    await part.fixture.whenStable();

    expect([named, part.text(), part.root.querySelector("button")]).toEqual([`Bob${Resources.waitingLineWaited}${SessionResets.time()}`,
      `A teammate${Resources.waitingLineWaited}${SessionResets.time()} · a deleted chat`, null]);
  });

  it("names no title for the teammate's own Organization chat, whose name opens it and says so in a tooltip, and keeps a title the person gave it", async () => {
    part = await WaitingLinePart.createAsync(note, [command], [OrganizationChats.renamed]);
    const name = PartReads.one(part.root, ".nol-teamrun-waiting-own");
    const shown = [part.text(), name.textContent, part.root.querySelector(".nol-teamrun-waiting-chat")];
    await userEvent.hover(name);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe("Open Organization · Bob"));
    const opened = await new ChatNameWalk(part.context).openAsync(name);
    part.fixture.componentRef.setInput("note", new WaitingNote("org-renamed", "m2", "Bob", at));
    await part.fixture.whenStable();

    expect(shown).toEqual([`Bob${Resources.waitingLineWaits}${SessionResets.time()}`, "Bob", null]);
    expect(opened).toEqual([ChatNameWalk.previews, ["org-bob"]]);
    expect([part.root.querySelector(".nol-teamrun-waiting-own"), PartReads.text(part.root, ".nol-teamrun-waiting-chat")]).toEqual([null, "Bob's desk"]);
  });

  it("answers a short command from the line through the same path as the card, and then shows what happened", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    await part.showAsync(1);
    const shown = [wordsOf(0), part.buttonsOf(0)];
    part.button(0, "Allow").click();
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());

    expect([...shown, part.context.parametersOf(MethodName.ApprovalDecide), part.buttonsOf(0), outcomeOf(0)])
      .toEqual([`Run a command ${Resources.answerLineClosedGlyph} npm run docs:build`, ["Allow", "Deny"], { approvalId: "a1", optionId: "allow" }, [],
        "· Allowed once by you"]);
  });

  it("allows a Codex command from the line in the chat's attached folder, names another folder there, and shows its folder and reason on the card", async () => {
    const chats = SampleData.attachedChats;
    const run = (cwd: string): Approval => ask("a1", ApprovalKind.Command, "Run command: npm test", { command: "npm test", cwd, reason: "To check" });
    const shown: unknown[] = [];
    const folders: (string | undefined)[] = [];
    for (const cwd of ["E:/other", "/data"]) {
      part = await WaitingLinePart.createAsync(new WaitingNote("c6", "m2", "Bob", at), [run(cwd)], chats);
      await part.showAsync(1);
      await Wait.until(() => expect(part.buttonsOf(0)).toEqual(["Allow", "Deny"]));
      shown.push(PartReads.text(part.root, ".nol-teamrun-answer-words"));
      folders.push(PartReads.text(part.root, ".nol-teamrun-answer-folder-path"));
      PartReads.one(part.root, ".nol-teamrun-answer-toggle").click();
      await part.fixture.whenStable();
      shown.push(PartReads.text(part.root, "nol-permission-card")?.includes(`Folder: ${cwd}\nReason: To check`));
      part.release();
      TestBed.resetTestingModule();
    }
    part = await WaitingLinePart.createAsync(note, [run("/data")]);

    expect(shown).toEqual(["Run command: npm test", true, "Run command: npm test", true]);
    expect(folders).toEqual([undefined, "/data"]);
    await part.showAsync(1);
    expect(CutTooltip.of(PartReads.one(part.root, ".nol-teamrun-answer-folder-path"))).toBe("/data");
    onTestFinished(() => AppearanceFixture.reset());
    await IconColor.expectAsync(PartReads.one(part.root, ".nol-teamrun-answer-folder-glyph"));
  });

  it("shows a request to control an app in plain words on the opened card", async () => {
    part = await WaitingLinePart.createAsync(note, [AppAsk.approval(AppAsk.details("Full", "Example Corp"))]);
    await part.showAsync(1);
    part.button(0, "Review").click();
    await part.fixture.whenStable();

    expect([...part.root.querySelectorAll("nol-permission-card dd")].map(t => t.textContent))
      .toEqual(["Trail Notes", AppAsk.PROGRAM, "Example Corp", "Click, type and use keys", "Read the notes."]);
  });

  it("reads a request's cut input once its card opens, and says until then that a part isn't shown", async () => {
    const path = "$.\"payload\".\"input\".\"text\"";
    const cut = new Approval("a1", "m2", ApprovalKind.Tool, "write", "write", { tool: "write", input: { text: "abc…" } }, options,
      ApprovalStatus.Pending, null, at, null, [], null, false, [new ContentClip(path, 9_000)]);
    const held = new DeferredResponse();
    part = await WaitingLinePart.createAsync(note, [cut]);
    part.context.answer(MethodName.ApprovalContentRead, () => held.promise);
    await part.showAsync(1);
    const before = part.context.count(MethodName.ApprovalContentRead);
    part.button(0, "Review").click();
    await Wait.until(() => expect(part.context.count(MethodName.ApprovalContentRead)).toBe(1));
    await part.fixture.whenStable();
    const card = (): string | undefined => PartReads.text(part.root, "nol-permission-card");
    const waiting = [card()?.includes(Resources.approvalPartialNote), card()?.includes("Text: abc…")];
    held.resolve([new ContentRange("abc and the rest", 9_000, true).toJson()]);
    await Wait.until(() => expect(card()).toContain("Text: abc and the rest"));

    expect([before, ...waiting, card()?.includes(Resources.approvalPartialNote)]).toEqual([0, true, true, false]);
  });

  it("says in the opened card that a long message to another chat isn't whole, while it is read and when it can't be", async () => {
    const cut = new Approval("a1", "m2", ApprovalKind.Permission, "teamrun.sendMessage", "Send a message to another chat",
      new PermissionPayload("teamrun", "c2", PermissionRisk.Medium,
        [new PermissionDetail("Message", PermissionDetailKind.AgentText, "The first part")]).toJson(),
      options, ApprovalStatus.Pending, null, at, null, [], null, false,
      [new ContentClip("$.\"payload\".\"details\"[0].\"value\"", 5_000)]);
    const held = new DeferredResponse();
    part = await WaitingLinePart.createAsync(note, [cut]);
    part.context.answer(MethodName.ApprovalContentRead, () => held.promise);
    await part.showAsync(1);
    part.button(0, "Review").click();
    await Wait.until(() => expect(part.context.count(MethodName.ApprovalContentRead)).toBe(1));
    await part.fixture.whenStable();
    const isSaid = (): boolean | undefined => PartReads.text(part.root, "nol-permission-card")?.includes(Resources.approvalPartialNote);
    const waiting = isSaid();
    held.resolve(null);
    await Wait.until(() => expect(part.context.lines.some(t => t.includes(MethodName.ApprovalContentRead))).toBe(true));
    await part.fixture.whenStable();

    expect([waiting, isSaid()]).toEqual([true, true]);
  });

  it("opens a plan from its title to the whole formatted plan, a cut one read whole, whose links and files open, and approves it there", async () => {
    const whole = "# Move the cache\n\n1. Read [the cache](src/cache.ts).\n2. See [the notes](https://notes.example.com/).";
    const plan = new Approval("a7", "m2", ApprovalKind.Plan, "ExitPlanMode", "Move the cache", { plan: "# Move the cache…", Steps: [{ text: "Ship", details: "Drop the old entries", state: "In progress" }] },
      [new ApprovalOption("allow", "Approve plan", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("deny", "Keep planning", ApprovalOutcome.Denied, ApprovalScope.Once)], ApprovalStatus.Pending, null, at, null, [], null, false,
      [new ContentClip("$.\"payload\".\"plan\"", 9_000)]);
    part = await WaitingLinePart.createAsync(new WaitingNote("c1", "m2", "Bob", at), [plan]);
    part.context.answer(MethodName.ApprovalContentRead, () => [new ContentRange(whole, 9_000, true).toJson()]);
    await part.showAsync(1);
    const line = [wordsOf(0), part.buttonsOf(0)];
    part.button(0, Resources.answerLineReview).click();
    const card = (): HTMLElement => PartReads.one(part.root, "nol-permission-card");
    await Wait.until(() => expect(card().querySelectorAll("nol-teamrun-plan-approval nol-markdown-view li")).toHaveLength(2), MarkdownWait.coldImport);
    const steps = [".nol-teamrun-plan-step-text", ".nol-teamrun-plan-step-state", ".nol-teamrun-plan-step-details"].map(t => PartReads.one(card(), t).textContent);
    await part.passGuardAsync();
    PartReads.one(card(), "a.nol-markdown-link:not(.nol-markdown-file-link)").click();
    PartReads.one(card(), "a.nol-markdown-file-link").click();
    await Wait.until(() => expect(part.context.openedFiles).toEqual(["D:\\repo\\src/cache.ts"]));
    PartReads.one(card(), "[data-nol-option='allow']").click();
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());

    expect(line).toEqual([`Approve the plan ${Resources.answerLineClosedGlyph} Move the cache`, [Resources.answerLineReview, "Keep planning"]]);
    expect(steps).toEqual(["Ship", "In progress", "Drop the old entries"]);
    expect([part.context.links, part.context.parametersOf(MethodName.ApprovalDecide), outcomeOf(0)])
      .toEqual([["https://notes.example.com/"], { approvalId: "a7", optionId: "allow" }, "· Approved by you"]);
  });

  it("denies from the line with the request's own words for its buttons", async () => {
    const ownWords = ask("a6", ApprovalKind.Command, "npm run docs:build", null,
      [new ApprovalOption("run", "Run once", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("skip", "Don't run", ApprovalOutcome.Denied, ApprovalScope.Once)]);
    part = await WaitingLinePart.createAsync(note, [ownWords]);
    await part.showAsync(1);
    const shown = part.buttonsOf(0);
    part.button(0, "Don't run").click();
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());

    expect([shown, outcomeOf(0)]).toEqual([["Run once", "Don't run"], "· Denied by you"]);
  });

  it.each([
    ["a warning", ask("w", ApprovalKind.Permission, "Type into \"Card number\" on pay.example.com",
      { module: "browser", subject: "pay.example.com", risk: "High", details: [] },
      [options[0]!, options[2]!])],
    ["a cut request", partly("c", ApprovalKind.Command, "node scripts/move-notes.ts --from notes/2025 --to archive…")],
    ["a second line", ask("l", ApprovalKind.Command, "npm run build\n&& npm test")],
    ["a request not recorded as whole", partly("p", ApprovalKind.Command, "npm run build")],
    ["a tool not recorded as whole", partly("o", ApprovalKind.Tool, "Read notes")],
    ["a reason", partly("r", ApprovalKind.Command, "npm run build", { [Resources.askReasonField]: "To check the docs" })],
    ["a second file", ask("f", ApprovalKind.FileChange, "src/a.ts\nsrc/b.ts")],
    ["a sub-agent", partly("s", ApprovalKind.Command, "npm run build", { [Resources.subAgentField]: "Explorer" })],
    ["an unseen character", ask("u", ApprovalKind.Command, "npm run build‮")],
    ["two ways to allow once", ask("t", ApprovalKind.Command, "npm run build", null, [options[0]!,
      new ApprovalOption("allow2", "Allow here", ApprovalOutcome.Approved, ApprovalScope.Once),
      options[2]!])]
  ])("shows Review instead of Allow for %s, and Review opens the card", async (_name, approval) => {
    part = await WaitingLinePart.createAsync(note, [approval]);
    await part.showAsync(1);
    const shown = part.buttonsOf(0);
    part.button(0, Resources.answerLineReview).click();
    await part.fixture.whenStable();
    const toggle = PartReads.one(part.root, ".nol-teamrun-answer-toggle");

    expect([shown, toggle.getAttribute("aria-expanded"), part.root.querySelectorAll(".nol-teamrun-answer-card nol-permission-card").length,
      toggle.querySelector(".nol-teamrun-answer-words"), wordsOf(0)?.endsWith(Resources.answerLineOpenGlyph)])
      .toEqual([[Resources.answerLineReview, "Deny"], "true", 1, null, true]);
  });

  it("shows each warning's risk on the line with the card's icon for it, and stresses only a high one", async () => {
    const risks = ["Low", "Medium", "High"];
    part = await WaitingLinePart.createAsync(note, risks.map(t => ask(`w-${t}`, ApprovalKind.Permission, "Type into a field",
      { module: "browser", subject: "pay.example.com", risk: t, details: [] }, [options[0]!, options[2]!])));
    await part.showAsync(3);

    expect([PartReads.texts(part.root, ".nol-teamrun-answer-risk").sort(), PartReads.texts(part.root, ".nol-teamrun-answer-high")])
      .toEqual([["info Low risk", "report High risk", "warning Medium risk"], ["report High risk"]]);
  });

  it.each([
    ["a high risk", [ask("w", ApprovalKind.Permission, "Type into a field", { module: "browser", subject: "pay.example.com", risk: "High", details: [] })]],
    ["a second risk", [command, ask("w", ApprovalKind.Permission, "Type into a field", { module: "browser", subject: "pay.example.com", risk: "Low", details: [] })]],
    ["a folder", [ask("a1", ApprovalKind.Command, "npm test", { command: "npm test", cwd: "/work/trails" }), ask("a2", ApprovalKind.Command, "npm ci", { command: "npm ci", cwd: "/work/maps" })]],
    ["part of it", [ask("n", ApprovalKind.Tool, "notes: import_trails", nested, options, at, "mcpToolCall"), ask("n2", ApprovalKind.Tool, "notes: read_trails", nested, options, at, "mcpToolCall")]],
    ["two questions", [naming("q1", at), naming("q2", later)]],
    ["a file after a command", [command, file]]
  ])("copies a line whose requests show %s as it is drawn, without its buttons", async (_name, approvals) => {
    part = await WaitingLinePart.createAsync(note, approvals);
    await part.showAsync(approvals.length);

    expect(CopiedLine.copied(part.fixture)).toEqual(CopiedLine.drawn(part.fixture, "[nol-button]"));
  });

  it.each([
    ["in one folder", ["/work/trails", "/work/trails"]],
    ["in two folders", ["/work/trails", "/work/maps"]]
  ])("copies the requests %s that were answered or expired as they are drawn, folded and open", async (_name, folders) => {
    const [first, second] = folders.map((t, index) => ask(`a${index}`, ApprovalKind.Command, `npm run ${index}`, { command: `npm run ${index}`, cwd: t }));
    part = await WaitingLinePart.createAsync(note, [first!.withDecision("allow", later), second!.withRefusal(null, later, ApprovalRefusal.Expired)]);
    await Wait.until(() => expect(part.root.querySelectorAll(".nol-teamrun-answer-run")).toHaveLength(1));
    const folded = [CopiedLine.copied(part.fixture), CopiedLine.drawn(part.fixture)];
    PartReads.one(part.root, ".nol-teamrun-answer-run").click();
    await part.fixture.whenStable();
    await Wait.until(() => expect(part.rows().length).toBeGreaterThan(0));

    expect(folded[0]).toEqual(folded[1]);
    expect(CopiedLine.copied(part.fixture)).toEqual(CopiedLine.drawn(part.fixture));
    expect(CopiedLine.copied(part.fixture)).not.toEqual(folded[0]);
  });

  it("copies a line of a chat that is gone as it is drawn", async () => {
    part = await WaitingLinePart.createAsync(new WaitingNote("gone", "m2", "Bob", at), []);

    expect(CopiedLine.copied(part.fixture).text).toContain(Resources.waitingChatGone.replaceAll(" ", String.empty));
    expect(CopiedLine.copied(part.fixture)).toEqual(CopiedLine.drawn(part.fixture));
  });

  it("says on the line that part of a deeply nested request can't be shown, and has Review in place of Allow", async () => {
    let input: JsonValue = {};
    for (let level = 0; level < 60; level++)
      input = { a: input };
    part = await WaitingLinePart.createAsync(note, [ask("n", ApprovalKind.Tool, "notes: import_trails", { input }, options, at, "mcpToolCall")]);
    await part.showAsync(1);
    const shown = [wordsOf(0), part.buttonsOf(0)];
    part.button(0, Resources.answerLineReview).click();
    await part.fixture.whenStable();

    expect([...shown, PartReads.one(part.root, "nol-permission-card").textContent.includes(Resources.approvalCutNote),
      part.context.parametersOf(MethodName.ApprovalDecide)]).toEqual([
      `Use a tool ${Resources.answerLineCut} ${Resources.answerLineClosedGlyph} notes: import_trails`, [Resources.answerLineReview, "Deny"], true, undefined]);
  });

  it("keeps Allow for a command with its folder while the line shows them whole, and shows Review once the line cuts them", async () => {
    const terminal = ask("t", ApprovalKind.Command, "npm run docs:build in /work/trail-notes", { command: "npm run docs:build", cwd: "/work/trail-notes" },
      options, at, Resources.approvalTerminalNativeKind);
    part = await WaitingLinePart.createAsync(note, [terminal]);
    await widen(900);
    await part.showAsync(1);
    const wide = part.buttonsOf(0);
    await widen(130);
    await Wait.until(() => expect(part.buttonsOf(0)).toEqual([Resources.answerLineReview, "Deny"]));
    await widen(140);
    const slightlyWider = part.buttonsOf(0);
    await widen(900);
    await Wait.until(() => expect(part.buttonsOf(0)).toEqual(["Allow", "Deny"]));

    expect([wide, slightlyWider, wordsOf(0)]).toEqual([["Allow", "Deny"], [Resources.answerLineReview, "Deny"],
      `Run a command ${Resources.answerLineClosedGlyph} npm run docs:build ${Resources.answerLineFolderGlyph} Folder /work/trail-notes`]);
  });

  it("shows Review when the line cuts only the folder", async () => {
    part = await WaitingLinePart.createAsync(note, [ask("t", ApprovalKind.Command, "ls", { command: "ls", cwd: `/work/${"trail-notes/".repeat(40)}a` },
      options, at, Resources.approvalTerminalNativeKind)]);
    await widen(900);
    await part.showAsync(1);

    await Wait.until(() => expect(part.buttonsOf(0)).toEqual([Resources.answerLineReview, "Deny"]));
  });

  it("measures the line again when its card closes, so Allow doesn't come back on a line that got too narrow meanwhile", async () => {
    part = await WaitingLinePart.createAsync(note, [long]);
    await widen(900);
    await part.showAsync(1);
    const wide = part.buttonsOf(0);
    const toggle = PartReads.one(part.root, ".nol-teamrun-answer-toggle");
    toggle.click();
    await part.fixture.whenStable();
    await widen(120);
    toggle.click();
    await Wait.until(() => expect(part.buttonsOf(0)).toHaveLength(2));
    await part.fixture.whenStable();

    expect([wide, part.buttonsOf(0)]).toEqual([["Allow", "Deny"], [Resources.answerLineReview, "Deny"]]);
  });

  it("sends nothing for Allow pressed on a line that was cut before it was measured again, and shows Review", async () => {
    part = await WaitingLinePart.createAsync(note, [long]);
    await widen(900);
    await part.showAsync(1);
    const allow = part.button(0, "Allow");
    part.root.style.width = "120px";
    allow.click();
    await Wait.until(() => expect(part.buttonsOf(0)).toEqual([Resources.answerLineReview, "Deny"]));

    expect(part.context.count(MethodName.ApprovalDecide)).toBe(0);
  });

  it.each<[string, number, (count: number) => string]>([
    ["of short words in a narrow chat", 300, t => Array.from({ length: t }, () => "--trail").join(" ")],
    ["of short words in a wide chat", 900, t => Array.from({ length: t }, () => "--trail").join(" ")],
    ["of one split word in a narrow chat", 300, t => "x".repeat(t)],
    ["of one split word in a wide chat", 900, t => "x".repeat(t)],
    ["with a split word after a short one", 300, t => `echo ${"x".repeat(t)}`]
  ])("allows a command %s that just fills four lines of its own, and has Review for the next one", async (_name, width, textOf) => {
    const drawAsync = async (count: number): Promise<HTMLElement> => {
      part = await WaitingLinePart.createAsync(note, [ask("a1", ApprovalKind.Command, textOf(count))]);
      await widen(width);
      await part.showAsync(1);
      return PartReads.one(part.root, ".nol-teamrun-answer-lines");
    };
    const redrawAsync = (count: number): Promise<HTMLElement> => {
      part.release();
      TestBed.resetTestingModule();
      return drawAsync(count);
    };
    const topsOf = (words: HTMLElement): readonly number[] => [...words.children].flatMap(t => [...t.childNodes]).flatMap(node =>
      Array.from({ length: node.textContent?.length ?? 0 }, (_, index) => {
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        return Math.round(range.getBoundingClientRect().top);
      }));
    const tops = topsOf(await drawAsync(1000));
    const lines = [...new Set(tops)].slice(0, 4);
    const shown = tops.filter(t => lines.includes(t)).length;
    const fitting = Array.from({ length: 1000 }, (_, index) => index + 1).filter(t => textOf(t).length <= shown).length;
    const over = await redrawAsync(fitting + 1);
    await Wait.until(() => expect(part.buttonsOf(0)).toEqual([Resources.answerLineReview, "Deny"]));
    const height = over.clientHeight;
    const full = await redrawAsync(fitting);
    await Wait.until(() => expect(part.buttonsOf(0)).toEqual(["Allow", "Deny"]));

    expect([lines.length, fitting > 4, full.clientHeight, full.scrollHeight, new Set(topsOf(full)).size]).toEqual([4, true, height, height, 4]);
  });

  it("breaks a command only at its spaces, splits only a word longer than a line, and starts the next line with further spaces", async () => {
    const long = "x".repeat(60);
    const summary = `npm run build --retries-of-the-build  1 ${long} --dry-run`;
    part = await WaitingLinePart.createAsync(note, [ask("a1", ApprovalKind.Command, summary)]);
    await part.showAsync(1);
    const words = PartReads.one(part.root, ".nol-teamrun-answer-lines");
    const split = new Set<string>();
    for (let width = 260; width <= 420; width += 4) {
      await widen(width);
      for (const word of words.querySelectorAll(".nol-teamrun-answer-word"))
        if (word.getBoundingClientRect().height > Number.parseFloat(getComputedStyle(words).lineHeight) * 1.5)
          split.add(word.textContent);
    }
    const spaces = [...words.children].filter(t => t.textContent === " ").map(t => t.getBoundingClientRect().width);

    expect([[...split], words.textContent, spaces.length, spaces.every(t => t > 0)]).toEqual([[long], summary, 7, true]);
  });

  it("sends nothing for Allow pressed once the text grew past four lines after the row was measured, and shows Review", async () => {
    part = await WaitingLinePart.createAsync(note, [ask("a1", ApprovalKind.Command, "npx playwright test tests/e2e/trail-notes.spec.ts --workers 2 --retries 1")]);
    await widen(420);
    await part.showAsync(1);
    await Wait.until(() => expect(part.buttonsOf(0)).toEqual(["Allow", "Deny"]));
    const words = PartReads.one(part.root, ".nol-teamrun-answer-lines");
    const width = words.scrollWidth - words.clientWidth;
    part.root.style.setProperty("--nol-text-code", "40px");
    part.root.style.setProperty("--nol-line-code", "48px");
    part.button(0, "Allow").click();
    await Wait.until(() => expect(part.buttonsOf(0)).toEqual([Resources.answerLineReview, "Deny"]));

    expect([width, words.scrollWidth - words.clientWidth, part.context.count(MethodName.ApprovalDecide)]).toEqual([0, 0, 0]);
  });

  it("keeps the row of a command of several lines as low as any other", async () => {
    part = await WaitingLinePart.createAsync(note, [command, ask("a2", ApprovalKind.Command, "npm test", null, options, later),
      ask("a3", ApprovalKind.Command, "npm run build\n  && npm test\n  && npm run lint", null, options, later)]);
    await widen(900);
    await part.showAsync(3);
    const heights = [...part.root.querySelectorAll<HTMLElement>(".nol-teamrun-answer-words")].map(t => t.getBoundingClientRect().height);

    expect([heights[2], wordsOf(2)]).toEqual([heights[1], `Next: Run a command npm run build && npm test && npm run lint ${Resources.answerLineClosedGlyph}`]);
  });

  it("shows a command in the code font, and a file change's path in the line's own font", async () => {
    part = await WaitingLinePart.createAsync(note, [command, file]);
    await widen(900);
    await part.showAsync(2);
    const probe = document.createElement("span");
    probe.style.fontFamily = "var(--nol-font-mono)";
    part.root.append(probe);
    const code = getComputedStyle(probe).fontFamily;
    probe.remove();

    expect([...part.root.querySelectorAll<HTMLElement>(".nol-teamrun-answer-words")].map(t => [t.textContent, getComputedStyle(t).fontFamily]))
      .toEqual([["npm run docs:build", code], ["src/notes/trail-form.ts", getComputedStyle(part.root).fontFamily]]);
    expect(code).not.toBe(getComputedStyle(part.root).fontFamily);
  });

  it("shows every space of a command, as the card does", async () => {
    part = await WaitingLinePart.createAsync(note, [ask("a0", ApprovalKind.Command, "cat \"Jun  notes.txt\""),
      ask("a1", ApprovalKind.Command, "cat \"May  notes.txt\""), ask("a2", ApprovalKind.Command, "cat \"May notes.txt\"")]);
    await widen(900);
    await part.showAsync(3);
    const words = [...part.root.querySelectorAll<HTMLElement>(".nol-teamrun-answer-words")];

    expect([words[0]?.textContent, part.buttonsOf(0)]).toEqual(["cat \"Jun  notes.txt\"", ["Allow", "Deny"]]);
    expect(words[1]!.getBoundingClientRect().width).toBeGreaterThan(words[2]!.getBoundingClientRect().width);
  });

  it.each([
    ["a module's request", ask("z1", ApprovalKind.Permission, "Type into a field", { module: "browser", subject: "pay.example.com", risk: "High", details: [] },
      [options[0]!, options[2]!]), "Next: Type into a field", ".nol-permission-card-answer"],
    ["a question", asking("Which unit?"), "Next: Answer a question Which unit?", ".nol-teamrun-question-card-answer"]
  ])("lets a person read %s that comes next, and answer it only once the request before it has its answer", async (_name, next, words, answerSelector) => {
    part = await WaitingLinePart.createAsync(note, [new Approval("a0", "m2", command.kind, command.nativeKind, command.summary, null, options,
      ApprovalStatus.Pending, null,
      new Date(Date.parse(at) - 1_000).toISOString(), null), next]);
    await part.showAsync(2);
    const before = wordsOf(1);
    PartReads.one(part.rows()[1]!, ".nol-teamrun-answer-toggle").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-answer-card")?.textContent).toContain(next.summary), MarkdownWait.coldImport);
    const canAnswer = (): boolean => part.root.querySelector(answerSelector)?.checkVisibility() === true;
    const canPick = (): readonly boolean[] => [...part.root.querySelectorAll<HTMLInputElement>(".nol-choice-row input")]
      .map(t => t.getAttribute("aria-disabled") !== "true");
    const reading = [canAnswer(), ...canPick()];
    part.root.querySelector<HTMLElement>(".nol-teamrun-answer-card [data-nol-option]")?.click();
    await part.fixture.whenStable();
    const sent = part.context.count(MethodName.ApprovalDecide);
    part.button(0, "Deny").click();
    await Wait.until(() => expect(canAnswer()).toBe(true));

    expect([before?.startsWith(words), reading.includes(true), sent, canPick().includes(false)])
      .toEqual([true, false, 0, false]);
  });

  it("moves the keyboard's focus into the card it opens, and back to the line once the answer takes the card's buttons away", async () => {
    part = await WaitingLinePart.createAsync(note, [asking("Which unit?")]);
    await part.showAsync(1);
    part.button(0, Resources.answerLineAnswer).focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(document.activeElement?.matches(".nol-teamrun-question-card input")).toBe(true));
    PartReads.one(part.root, ".nol-teamrun-question-card-skip").focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());
    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(part.root, ".nol-teamrun-answer-toggle")));

    expect(part.context.parametersOf(MethodName.ApprovalDecide)).toEqual({ approvalId: "q1", optionId: Resources.skipOptionId });
  });

  it("moves the keyboard's focus from Review to the request's card", async () => {
    part = await WaitingLinePart.createAsync(note, [ask("a3", ApprovalKind.Command, "npm test\nnpm run lint")]);
    await part.showAsync(1);
    part.button(0, Resources.answerLineReview).focus();
    await userEvent.keyboard("{Enter}");

    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(part.root, "nol-permission-card")));
  });

  it("leaves the focus where the person moved it while an answer was on its way", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    const answer = new DeferredResponse();
    part.context.answer(MethodName.ApprovalDecide, () => answer.promise);
    await part.showAsync(1);
    part.button(0, "Deny").focus();
    await userEvent.keyboard("{Enter}");
    const chat = PartReads.one(part.root, ".nol-teamrun-waiting-own");
    chat.focus();
    answer.resolve(command.withDecision("deny", later).toJson());
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());
    await part.fixture.whenStable();

    expect(document.activeElement).toBe(chat);
  });

  it("ignores a press on a request that came up a moment ago, also when it took the place of the one just answered", async () => {
    part = await WaitingLinePart.createAsync(note, [command, file, partly("a3", ApprovalKind.Command, "npm test", null)]
      .map((t, index) => new Approval(t.id, t.messageId, t.kind, t.nativeKind, t.summary, null, options, ApprovalStatus.Pending, null,
        new Date(Date.parse(at) + index).toISOString(), null, [], null, t.isSummaryWhole)));
    const guard = Resources.answerLineGuardMilliseconds;
    const decided = (): number => part.context.count(MethodName.ApprovalDecide);
    await Wait.until(() => expect(part.rows()).toHaveLength(3));
    await part.fixture.whenStable();
    part.button(0, "Allow").click();
    part.clock.advance(guard - 1);
    part.button(0, "Deny").click();
    const counts = [decided()];
    part.clock.advance(1);
    part.button(0, "Allow").click();
    await Wait.until(() => expect(part.buttonsOf(1)).toEqual(["Allow", "Deny"]));
    part.button(1, "Allow").click();
    part.button(1, "Deny").click();
    counts.push(decided());
    part.clock.advance(guard);
    part.button(1, "Deny").click();
    await Wait.until(() => expect(part.buttonsOf(1)).toEqual([Resources.answerLineReview, "Deny"]));
    counts.push(decided());
    part.button(1, Resources.answerLineReview).click();
    await part.fixture.whenStable();
    const opened = [part.root.querySelector(".nol-teamrun-answer-card")];
    await part.passGuardAsync();
    part.button(1, Resources.answerLineReview).click();
    await part.fixture.whenStable();

    expect([counts, opened, part.root.querySelectorAll(".nol-teamrun-answer-card").length]).toEqual([[0, 1, 2], [null], 1]);
  });

  it("ignores an answer from the card of a question that came up a moment ago, and keeps it for the next press", async () => {
    part = await WaitingLinePart.createAsync(note, [asking("Which unit?")]);
    await Wait.until(() => expect(part.rows()).toHaveLength(1));
    PartReads.one(part.rows()[0]!, ".nol-teamrun-answer-toggle").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-choice-row input")).not.toBeNull());
    PartReads.one(part.root, ".nol-choice-row input").click();
    await part.fixture.whenStable();
    PartReads.one(part.root, ".nol-teamrun-question-card-submit").click();
    const early = part.context.count(MethodName.ApprovalDecide);
    await part.passGuardAsync();
    PartReads.one(part.root, ".nol-teamrun-question-card-submit").click();
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());

    expect([early, part.context.parametersOf(MethodName.ApprovalDecide)]).toEqual([0,
      { approvalId: "q1", optionId: Resources.answerOptionId, answers: [{ questionId: "unit", choices: ["Kilometers"], text: null }] }]);
  });

  it("leaves the focus on a request's button when another request comes after it", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    await part.showAsync(1);
    const deny = part.button(0, "Deny");
    deny.focus();
    part.emitApproval(file);
    await Wait.until(() => expect(part.rows()).toHaveLength(2));
    await part.fixture.whenStable();

    expect(document.activeElement).toBe(deny);
  });

  it("presses nothing for a key held down since before, and leaves other keys and single presses alone", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    await part.showAsync(1);
    const press = (target: HTMLElement, key: string, repeat: boolean): boolean =>
      target.dispatchEvent(new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true }));
    const deny = part.button(0, "Deny");

    expect([press(deny, "Enter", true), press(deny, " ", true), press(deny, "Tab", true), press(deny, "Enter", false), press(part.rows()[0]!, "Enter", true)])
      .toEqual([false, false, true, true, true]);
  });

  it("ignores an answer from the open card of a request that came up a moment ago, and takes the next press", async () => {
    part = await WaitingLinePart.createAsync(note, [command, file]);
    await part.showAsync(2);
    const option = (): HTMLElement => PartReads.one(part.root, ".nol-teamrun-answer-card [data-nol-option='allow']");
    PartReads.one(part.rows()[1]!, ".nol-teamrun-answer-toggle").click();
    await Wait.until(() => expect(option()).toBeDefined());
    part.emitApproval(command.withDecision("deny", later));
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-answer-reading")).toBeNull());
    await part.fixture.whenStable();
    option().click();
    await part.fixture.whenStable();
    const early = [part.context.count(MethodName.ApprovalDecide), option().getAttribute("aria-disabled")];
    await part.passGuardAsync();
    option().click();
    await Wait.until(() => expect(part.rows()).toHaveLength(1));

    expect([early, part.context.parametersOf(MethodName.ApprovalDecide), part.context.count(MethodName.ApprovalDecide)]).toEqual([[0, null],
      { approvalId: "a2", optionId: "allow" }, 1]);
  });

  it("moves the focus from an answered request's open card to the next request", async () => {
    part = await WaitingLinePart.createAsync(note, [command, file]);
    await part.showAsync(2);
    PartReads.one(part.rows()[0]!, ".nol-teamrun-answer-toggle").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-answer-card [data-nol-option='deny']")).not.toBeNull());
    PartReads.one(part.root, ".nol-teamrun-answer-card [data-nol-option='deny']").focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());

    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(part.rows()[1]!, ".nol-teamrun-answer-toggle")));
    expect(part.context.parametersOf(MethodName.ApprovalDecide)).toEqual({ approvalId: "a1", optionId: "deny" });
  });

  it("moves the focus to another waiting line in the chat once this one has nothing left to answer", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    await part.showAsync(1);
    const history = document.createElement("nol-teamrun-history");
    const other = document.createElement("button");
    other.className = "nol-teamrun-answer-toggle";
    other.setAttribute("data-nol-teamrun-answerable", "");
    part.root.replaceWith(history);
    history.append(part.root, other);
    part.button(0, "Deny").focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());

    await Wait.until(() => expect(document.activeElement).toBe(other));
    history.replaceWith(part.root);
  });

  it("moves the focus to the message box of the chat that shows the line, not of the selected chat, once nothing is left to answer", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    await part.showAsync(1);
    const store = ChatStoreService.of(part.context);
    await store.selectConversation("org-bob");
    const focused: string[] = [];
    const removals = ["org-bob", WaitingLinePart.historyChatId].map(t => CommandTargetsService.of(part.context).provideComposer(t, () => focused.push(t)));
    part.button(0, "Deny").focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(focused).toEqual([WaitingLinePart.historyChatId]));
    removals.forEach(t => t());

    expect([outcomeOf(0), store.selectedConversationId()]).toEqual([expect.any(String), "org-bob"]);
  });

  it("never puts an answer typed for one question into the next one", async () => {
    part = await WaitingLinePart.createAsync(note, [naming("q1", at), naming("q2", later)]);
    await part.showAsync(2);
    const field = (): HTMLInputElement | null => part.root.querySelector<HTMLInputElement>(".nol-teamrun-question-other");
    part.button(0, Resources.answerLineAnswer).click();
    await Wait.until(() => expect(field()).not.toBeNull());
    Object.assign(field()!, { value: "Atlas" }).dispatchEvent(new Event("input"));
    await part.fixture.whenStable();
    const typed = part.root.querySelector(".nol-teamrun-question-card-submit")?.getAttribute("aria-disabled");
    part.emitApproval(naming("q1", at).withCancellation(later));
    await Wait.until(() => expect(part.buttonsOf(1)).toEqual([Resources.answerLineAnswer]));
    await part.passGuardAsync();
    part.button(1, Resources.answerLineAnswer).click();
    await Wait.until(() => expect(field()).not.toBeNull());
    PartReads.one(part.root, ".nol-teamrun-question-card-submit").click();
    await part.fixture.whenStable();

    expect([typed, field()?.value, part.context.count(MethodName.ApprovalDecide)]).toEqual([null, "", 0]);
  });

  it("describes each button by its own request and by who asks for it", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    part.fixture.componentRef.setInput("labelId", null);
    await part.showAsync(1);
    const described = ["Allow", "Deny"].map(t => (part.button(0, t).getAttribute("aria-describedby") ?? "").split(" ")
      .map(u => part.root.querySelector(`#${CSS.escape(u)}`)?.className));

    expect(described).toEqual(["Allow", "Deny"].map(() => ["nol-teamrun-answer-toggle", "nol-teamrun-waiting-text nol-teamrun-note-line-text"]));
  });

  it("shows how a request was answered when the window missed it and resyncs", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    await part.showAsync(1);
    part.context.answer(MethodName.ApprovalListPending, () => []);
    part.context.answer(MethodName.ApprovalList,
      t => Object.isNull(ApprovalListParams.fromJson(t).afterId) ? [command.withDecision("deny", later).toJson()] : []);
    await ChatStoreService.of(part.context).resync();
    await Wait.until(() => expect(outcomeOf(0)).toBe("· Denied by you"));

    expect(part.glyph()).toBe(Resources.usageStoppedGlyph);
  });

  it("asks a question with Answer alone, which opens the question card, and answers through it", async () => {
    part = await WaitingLinePart.createAsync(note, [asking("Which unit?")]);
    await part.showAsync(1);
    const shown = [wordsOf(0), part.buttonsOf(0)];
    part.button(0, Resources.answerLineAnswer).click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-question-card-skip")).not.toBeNull());
    PartReads.one(part.root, ".nol-teamrun-question-card-skip").click();
    await Wait.until(() => expect(part.context.count(MethodName.ApprovalDecide)).toBe(1));

    expect([...shown, part.context.parametersOf(MethodName.ApprovalDecide)]).toEqual([`Which unit? ${Resources.answerLineClosedGlyph}`,
      [Resources.answerLineAnswer], { approvalId: "q1", optionId: Resources.skipOptionId }]);
  });

  it("sends the choice picked in the opened question card", async () => {
    part = await WaitingLinePart.createAsync(note, [asking("Which unit?")]);
    await part.showAsync(1);
    part.button(0, Resources.answerLineAnswer).click();
    await Wait.until(() => expect(part.root.querySelector(".nol-choice-row input")).not.toBeNull());
    PartReads.one(part.root, ".nol-choice-row input").click();
    await part.fixture.whenStable();
    PartReads.one(part.root, ".nol-teamrun-question-card-submit").click();
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());

    expect([part.context.parametersOf(MethodName.ApprovalDecide), outcomeOf(0)]).toEqual([{ approvalId: "q1", optionId: Resources.answerOptionId,
      answers: [{ questionId: "unit", choices: ["Kilometers"], text: null }] }, "· Answered by you"]);
  });

  it("opens a chat link and a file link in a question's card as the teammate's own chat does, and leaves an unknown chat as written", async () => {
    const release = new Chat("0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f", null, "Release plan", at, at);
    const text = `Like chat ${release.id}, not 0192e4f0-7c1a-7b2e-9d3f-000000000000, @Bob? Read [the notes](src/notes.md).`;
    part = await WaitingLinePart.createAsync(new WaitingNote("c1", "m2", "Bob", at), [asking(text)], [release]);
    await part.showAsync(1);
    part.button(0, Resources.answerLineAnswer).click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-question-text .nol-markdown-mention")).not.toBeNull(), MarkdownWait.coldImport);
    PartReads.one(part.root, ".nol-teamrun-question-text a.nol-markdown-link:not(.nol-markdown-file-link)").click();
    PartReads.one(part.root, ".nol-teamrun-question-text a.nol-markdown-file-link").click();
    await Wait.until(() => expect(part.context.openedFiles).toEqual(["D:\\repo\\src/notes.md"]));

    expect([PartReads.labelsOf(part.root, ".nol-teamrun-question-text")[0], part.context.openedDocuments.at(-1)?.instance, part.context.links])
      .toEqual(["Like chat Release plan, not 0192e4f0-7c1a-7b2e-9d3f-000000000000, @Bob? Read the notes.", release.id, []]);
  });

  it("keeps a question's file and chat links seen and reachable by keyboard in its card when the row above says the same words", async () => {
    const release = new Chat("0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f", null, "Release plan", at, at);
    const text = `Read [the notes](src/notes.md) for chat ${release.id}?`;
    const question = new Approval("q1", "m2", ApprovalKind.Question, "AskUserQuestion", text, null, asking(text).options, ApprovalStatus.Pending, null, at,
      null, [new ApprovalQuestion("notes", "", text, [], false, true, false)]);
    part = await WaitingLinePart.createAsync(new WaitingNote("c1", "m2", "Bob", at), [question], [release]);
    await part.showAsync(1);
    PartReads.one(part.root, ".nol-teamrun-answer-toggle").click();
    await Wait.until(() => expect(part.root.querySelectorAll(".nol-teamrun-question-text a").length).toBe(2), MarkdownWait.coldImport);
    const shown = PartReads.one(part.root, ".nol-teamrun-question-text");
    await Wait.until(() => expect(shown.classList.contains("unseen")).toBe(false));
    const links = [...shown.querySelectorAll<HTMLElement>("a")];
    for (const link of links) {
      link.focus();
      await userEvent.keyboard("{Enter}");
    }
    await Wait.until(() => expect(part.context.openedFiles).toEqual(["D:\\repo\\src/notes.md"]));

    expect([links.map(t => t.getBoundingClientRect().width > 1 && t.getBoundingClientRect().height > 1), part.context.openedDocuments.at(-1)?.instance])
      .toEqual([[true, true], release.id]);
  });

  it("puts an opened permission card's decisions at its start edge, as in the teammate's own chat", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    await part.showAsync(1);
    PartReads.one(part.root, ".nol-teamrun-answer-toggle").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-answer-card .nol-permission-card-options button")).not.toBeNull());
    const options = PartReads.one(part.root, ".nol-teamrun-answer-card .nol-permission-card-options");
    const style = getComputedStyle(options);
    const start = PartReads.one(options, "button").getBoundingClientRect().left - options.getBoundingClientRect().left;

    expect([style.marginInlineStart, start]).toEqual(["0px", 0]);
  });

  it("opens a question by its own words, with the arrow after them and Answer on their left, and starts its card with the field", async () => {
    part = await WaitingLinePart.createAsync(note, [asking("Which unit?")]);
    await part.showAsync(1);
    const space = (size: string): number => {
      const probe = part.root.appendChild(document.createElement("span"));
      probe.style.cssText = `display: inline-block; width: var(${size})`;
      return probe.getBoundingClientRect().width;
    };
    const toggle = PartReads.one(part.root, ".nol-teamrun-answer-toggle");
    const words = PartReads.one(toggle, ".nol-teamrun-answer-words").getBoundingClientRect();
    const arrow = PartReads.one(toggle, ".nol-teamrun-answer-chevron").getBoundingClientRect();
    const answer = part.button(0, Resources.answerLineAnswer).getBoundingClientRect();
    const closed = [wordsOf(0), toggle.querySelector(".nol-teamrun-answer-kind")];
    toggle.click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-question-card-answer")).not.toBeNull(), MarkdownWait.coldImport);
    const card = PartReads.one(part.root, "nol-teamrun-question-card");
    const unseen = [...card.querySelectorAll(".unseen")];

    expect(arrow.left - words.right).toBeCloseTo(space("--nol-space-1"), 1);
    expect(answer.left - toggle.getBoundingClientRect().right).toBeCloseTo(space("--nol-space-2"), 1);
    expect([...closed, wordsOf(0), toggle.getAttribute("aria-expanded"), unseen.map(t => t.classList.contains("nol-teamrun-question-text")),
      unseen.map(t => t.getBoundingClientRect().width), PartReads.text(card, ".nol-teamrun-question-text")])
      .toEqual([`Which unit? ${Resources.answerLineClosedGlyph}`, null, `Which unit? ${Resources.answerLineOpenGlyph}`, "true", [false, true], [1, 1], "Which unit?"]);
  });

  it("keeps a question's text in its card when it says more than the row above it", async () => {
    part = await WaitingLinePart.createAsync(note, [asking("Which unit should the trail notes use?")]);
    await part.showAsync(1);
    PartReads.one(part.root, ".nol-teamrun-answer-toggle").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-question-card-answer")).not.toBeNull(), MarkdownWait.coldImport);

    expect([wordsOf(0), [...part.root.querySelectorAll("nol-teamrun-question-card .unseen")].map(t => t.classList.contains("nol-teamrun-question-text"))])
      .toEqual([`Which unit? ${Resources.answerLineOpenGlyph}`, [false]]);
  });

  it("gives only the oldest request buttons, names the next one, and moves the buttons on once the first is answered", async () => {
    part = await WaitingLinePart.createAsync(note, [file, command]);
    await part.showAsync(2);
    const before = [wordsOf(1), part.buttonsOf(0), part.buttonsOf(1), part.rows()[1]!.classList.contains("nol-teamrun-answer-next")];
    part.emitApproval(command.withDecision("allow", later));
    await Wait.until(() => expect(part.buttonsOf(1)).toEqual(["Allow", "Deny"]));

    expect([...before, outcomeOf(0), wordsOf(1)]).toEqual([`Next: Change files src/notes/trail-form.ts ${Resources.answerLineClosedGlyph}`,
      ["Allow", "Deny"], [], true,
      "· Allowed once by you",
        `Change files ${Resources.answerLineClosedGlyph} src/notes/trail-form.ts`]);
  });

  it("refuses an answer to a request answered elsewhere first and says so, then shows how it was answered", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    part.context.refuse(MethodName.ApprovalDecide, ErrorCode.Conflict, "Not pending", "a1");
    await part.showAsync(1);
    part.button(0, "Allow").click();
    await Wait.until(() => expect(part.buttonsOf(0)).toEqual([]));
    const refused = [PartReads.text(part.root, ".nol-teamrun-answer-refused"), outcomeOf(0)];
    part.emitApproval(command.withDecision("deny", later));
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());

    expect([refused, outcomeOf(0), PartReads.text(part.root, ".nol-teamrun-answer-refused")])
      .toEqual([[undefined, undefined], "· Denied by you", Resources.answerLineRefused]);
  });

  it("keeps the real outcome when the reply ended after the request was answered", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    part.context.answer(MethodName.ApprovalDecide, () => {
      part.emitApproval(command.withDecision("allow", later));
      throw new RefusedError("Not open", ErrorCode.Conflict, "m2");
    });
    await part.showAsync(1);
    part.button(0, "Deny").click();
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());
    await part.fixture.whenStable();

    expect([outcomeOf(0), ChatStoreService.of(part.context).approvalsOf("m2")[0]?.status])
      .toEqual(["· Allowed once by you", ApprovalStatus.Approved]);
  });

  it("says only that a request was withdrawn when the refusal names the request and it ended without an answer", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    part.context.refuse(MethodName.ApprovalDecide, ErrorCode.Conflict, "Not pending", "a1");
    await part.showAsync(1);
    part.button(0, "Allow").click();
    await Wait.until(() => expect(part.buttonsOf(0)).toEqual([]));
    part.emitApproval(command.withCancellation(later));
    await Wait.until(() => expect(outcomeOf(0)).toBe("· Withdrawn"));

    expect(part.root.querySelector(".nol-teamrun-answer-refused")).toBeNull();
  });

  it("says a request was withdrawn when its reply ended before the answer", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    part.context.refuse(MethodName.ApprovalDecide, ErrorCode.Conflict, "Not open", "m2");
    await part.showAsync(1);
    part.button(0, "Allow").click();
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());

    expect([outcomeOf(0), part.buttonsOf(0)]).toEqual(["· Withdrawn", []]);
  });

  it("shows what happened to every request of the reply after a restart, answered, denied for the session or withdrawn", async () => {
    const question = new Approval("q1", "m2", ApprovalKind.Question, "AskUserQuestion", "Which unit?", null, [new ApprovalOption(Resources.skipOptionId, "Skip",
      ApprovalOutcome.Denied, ApprovalScope.Once)], ApprovalStatus.Denied, Resources.skipOptionId, at, later,
      [new ApprovalQuestion("unit", "Distance", "Which unit?", [new QuestionOption("Kilometers", "As the maps show it")], false, false, false)]);
    const session = ask("a3", ApprovalKind.Command, "npm test").withDecision("session", later);
    const denied = ask("a4", ApprovalKind.Command, "npm run lint").withDecision("deny", later);
    part = await WaitingLinePart.createAsync(note, [command.withDecision("allow", later), file.withCancellation(later), session, denied, question]);
    await part.showAsync(3);
    const folded = part.rows().map((_t, i) => wordsOf(i));
    PartReads.one(part.root, ".nol-teamrun-answer-run").click();
    await part.showAsync(6);

    expect([part.glyph(), folded, part.rows().map((_t, i) => outcomeOf(i)), part.root.querySelectorAll(".nol-teamrun-answer-buttons").length])
      .toEqual([Resources.usageStoppedGlyph, [`3 commands: 1 allowed once, 1 allowed, 1 denied ${Resources.answerLineClosedGlyph}`,
        `Which unit? · Skipped by you ${Resources.answerLineClosedGlyph}`, `src/notes/trail-form.ts · Withdrawn ${Resources.answerLineClosedGlyph}`],
      [undefined, "· Allowed once by you", "· You chose \"Allow for this session\"", "· Denied by you", "· Skipped by you", "· Withdrawn"], 0]);
  });

  it("folds answered requests in a row, keeps the run open when the line is drawn again, and closes the card in it with the run", async () => {
    const answered = [command, ask("a3", ApprovalKind.Command, "npm test")].map(t => t.withDecision("allow", later));
    part = await WaitingLinePart.createAsync(note, answered);
    part.fixture.componentRef.setInput("historyChatId", SampleData.conversation.id);
    const run = (): HTMLElement => PartReads.one(part.root, ".nol-teamrun-answer-run");
    const cards = (): number => part.root.querySelectorAll("nol-permission-card").length;
    await part.showAsync(1);
    const seen = [[wordsOf(0), run().getAttribute("aria-expanded"), cards()]];
    run().click();
    await part.showAsync(3);
    PartReads.one(part.rows()[2]!, ".nol-teamrun-answer-toggle").click();
    await part.fixture.whenStable();
    seen.push([wordsOf(2), run().getAttribute("aria-expanded"), cards()]);
    const again = TestBed.createComponent(WaitingLineComponent);
    again.componentRef.setInput("note", note);
    again.componentRef.setInput("noteId", "m9");
    again.componentRef.setInput("historyChatId", SampleData.conversation.id);
    again.autoDetectChanges();
    await again.whenStable();
    seen.push([undefined, PartReads.one(PartReads.elementOf(again.nativeElement), ".nol-teamrun-answer-run").getAttribute("aria-expanded"), cards()]);
    again.destroy();
    run().click();
    await part.showAsync(1);
    seen.push([wordsOf(0), run().getAttribute("aria-expanded"), cards()]);
    run().click();
    await part.showAsync(3);
    seen.push([wordsOf(1), run().getAttribute("aria-expanded"), cards()]);

    expect(seen).toEqual([[`2 commands allowed once ${Resources.answerLineClosedGlyph}`, "false", 0],
      [`npm test · Allowed once by you ${Resources.answerLineOpenGlyph}`, "true", 1], [undefined, "true", 1],
      [`2 commands allowed once ${Resources.answerLineClosedGlyph}`, "false", 0],
      [`npm run docs:build · Allowed once by you ${Resources.answerLineClosedGlyph}`, "true", 0]]);
  });

  it.each([
    ["once when its requests share it", ["/work/site", "/work/site"], ["· in site", undefined, undefined]],
    ["on each request when they differ", ["/work/site", "/work/app"], [undefined, "· in site", "· in app"]]
  ])("names a run's folder %s", async (_name, folders, shown) => {
    part = await WaitingLinePart.createAsync(note, folders.map((t, i) =>
      ask(`a${i}`, ApprovalKind.Command, "Run command: npm test", { command: "/bin/zsh -lc 'npm test'", cwd: t }).withDecision("allow", later)));
    await part.showAsync(1);
    PartReads.one(part.root, ".nol-teamrun-answer-run").click();
    await part.showAsync(3);

    expect(part.rows().map(t => wordsIn(t.querySelector(".nol-teamrun-answer-where")))).toEqual(shown);
  });

  it("moves the focus to the run that took in the request answered by keyboard when nothing else waits", async () => {
    part = await WaitingLinePart.createAsync(note, [command, file]);
    await part.showAsync(2);
    part.emitApproval(command.withDecision("allow", later));
    await Wait.until(() => expect(part.buttonsOf(1)).toEqual(["Allow", "Deny"]));
    await part.passGuardAsync();
    part.button(1, "Deny").focus();
    part.button(1, "Deny").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    await Wait.until(() => expect(document.activeElement?.classList.contains("nol-teamrun-answer-run")).toBe(true));

    expect(wordsOf(0)).toBe(`2 requests: 1 allowed once, 1 denied ${Resources.answerLineClosedGlyph}`);
  });

  it("keeps a run open once the card that opened it closes, with the focus on its request", async () => {
    part = await WaitingLinePart.createAsync(note, [command.withDecision("allow", later), file, ask("a3", ApprovalKind.Command, "npm test")]);
    part.fixture.componentRef.setInput("historyChatId", SampleData.conversation.id);
    await part.showAsync(3);
    PartReads.one(part.rows()[0]!, ".nol-teamrun-answer-toggle").click();
    await part.passGuardAsync();
    await Wait.until(() => expect(part.buttonsOf(1)).toEqual(["Allow", "Deny"]));
    part.button(1, "Deny").click();
    await part.showAsync(4);
    const card = part.root.querySelectorAll("nol-permission-card").length;
    const toggle = PartReads.one(part.rows()[1]!, ".nol-teamrun-answer-toggle");
    toggle.focus();
    toggle.click();
    await part.fixture.whenStable();

    expect([card, part.root.querySelectorAll("nol-permission-card").length, part.rows().length, toggle.isConnected, document.activeElement === toggle])
      .toEqual([1, 0, 4, true, true]);
  });

  it("moves the focus from an answered request to the run it goes into, not to the next request, when another window answers the one after it", async () => {
    const test = ask("a3", ApprovalKind.Command, "npm test");
    part = await WaitingLinePart.createAsync(note, [command.withDecision("allow", later), test, file]);
    await part.showAsync(3);
    PartReads.one(part.rows()[0]!, ".nol-teamrun-answer-toggle").focus();
    part.emitApproval(test.withDecision("allow", later));
    await part.showAsync(2);

    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(part.root, ".nol-teamrun-answer-run")));
  });

  it.each([["the run's line", 1], ["a request in it", 3]])("keeps a run open, and the focus on %s, when an earlier request joins it", async (_name, index) => {
    const answered = [ask("a2", ApprovalKind.Command, "npm test"), ask("a3", ApprovalKind.Command, "npm run lint")].map(t => t.withDecision("allow", later));
    part = await WaitingLinePart.createAsync(note, [command, ...answered, ask("a4", ApprovalKind.Command, "npm run build")]);
    part.fixture.componentRef.setInput("historyChatId", SampleData.conversation.id);
    await part.showAsync(3);
    PartReads.one(part.root, ".nol-teamrun-answer-run").click();
    await part.showAsync(5);
    const focused = PartReads.one(part.rows()[index]!, ".nol-teamrun-answer-toggle");
    const words = wordsIn(PartReads.one(focused, ".nol-teamrun-answer-words"));
    focused.focus();
    part.emitApproval(command.withDecision("allow", later));
    await Wait.until(() => expect(part.rows()[0]?.querySelector(".nol-teamrun-answer-run")).not.toBeNull());
    await part.showAsync(5);

    const target = index === 1 ? 0 : 3;
    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(part.rows()[target]!, ".nol-teamrun-answer-toggle")));
    expect([words, wordsIn(document.activeElement?.querySelector(".nol-teamrun-answer-words"))])
      .toEqual(index === 1 ? ["2 commands allowed once", "3 commands allowed once"] : ["npm run lint", "npm run lint"]);
  });

  it("opens an answered request's card with its outcome and no buttons", async () => {
    part = await WaitingLinePart.createAsync(note, [command.withDecision("allow", later), file.withCancellation(later)]);
    await part.showAsync(1);
    PartReads.one(part.root, ".nol-teamrun-answer-run").click();
    await part.showAsync(3);
    const outcomesAfter = async (index: number): Promise<readonly string[]> => {
      PartReads.one(part.rows()[index]!, ".nol-teamrun-answer-toggle").click();
      await part.fixture.whenStable();
      expect(part.root.querySelectorAll(".nol-teamrun-answer-card [data-nol-option]")).toHaveLength(0);
      return PartReads.texts(part.root, ".nol-teamrun-answer-card .nol-permission-card-outcome-label");
    };

    expect([await outcomesAfter(1), await outcomesAfter(2), await outcomesAfter(2)]).toEqual([["Allowed once"], ["Withdrawn"], []]);
  });

  it("says on an ended request's line and card that its keys are hidden, and the terminal's name once a step tells it, also after the reply", async () => {
    const typed = ask("k1", ApprovalKind.Tool, "mcp__teamrun__terminal_write", { tool: "mcp__teamrun__terminal_write",
      input: { terminal_id: "t1", keys: ProtocolResources.maskedText } }).withDecision("allow", later);
    const own = ask("k2", ApprovalKind.Permission, "Send keys to a terminal", new PermissionPayload("terminal", null, PermissionRisk.High,
      [new PermissionDetail("Terminal", PermissionDetailKind.Text, "Build"), new PermissionDetail("Keys", PermissionDetailKind.Secret, null)]).toJson())
      .withCancellation(later);
    const routed = ask("k3", ApprovalKind.Tool, "mcp", { tool: "mcp", input: { server: "teamrun", tool: "terminal_write",
      args: JSON.stringify({ terminal_id: "t1", keys: ProtocolResources.maskedText }) } }).withDecision("allow", later);
    part = await WaitingLinePart.createAsync(note, [typed, own, routed]);
    await part.showAsync(1);
    PartReads.one(part.root, ".nol-teamrun-answer-run").click();
    await part.showAsync(4);
    const shown = (): readonly string[] => PartReads.texts(part.root, ".nol-teamrun-answer-words").slice(1);
    const before = shown();
    const reply = new Message("m2", "org-bob", 1, MessageAuthor.Provider, "m1", MessageStatus.Running,
      [new MessageDetail(0, DetailKind.Command, "ls", { terminalId: "t1", terminalTitle: "Tools" }, at)], SampleData.provenance, at, at, null);
    part.context.emit(EventName.MessageCreated, reply.toJson());
    await Wait.until(() => expect(shown()[0]).toContain("Tools"));
    part.context.emit(EventName.MessageUpdated, SampleData.withStatus(reply, MessageStatus.Completed).toJson());
    await part.fixture.whenStable();
    const after = shown();
    const cards: (string | undefined)[] = [];
    for (const row of part.rows().slice(1)) {
      PartReads.one(row, ".nol-teamrun-answer-toggle").click();
      await part.fixture.whenStable();
      cards.push(PartReads.text(part.root, "nol-permission-card"));
    }

    expect([before, after]).toEqual([
      ["Keys hidden · Send keys to a terminal", "Keys hidden · Send keys to Build", "Keys hidden · Send keys to a terminal"],
      ["Keys hidden · Send keys to Tools", "Keys hidden · Send keys to Build", "Keys hidden · Send keys to Tools"]]);
    expect([cards[0]?.includes("Keys hidden · Send keys to Tools"), cards[1]?.includes("Keys hidden · Send keys to Build"),
      cards[1]?.includes("Keys: hidden"), cards[2]?.includes("Keys hidden · Send keys to Tools")]).toEqual([true, true, false, true]);
  });

  it("reads an ended request's terminal name from the teammate's chat when the window doesn't know it, and again only after a failure", async () => {
    const tool = "mcp__teamrun__terminal_write";
    const typed = (id: string, terminalId: string): Approval => ask(id, ApprovalKind.Tool, tool, { tool,
      input: { terminal_id: terminalId, keys: ProtocolResources.maskedText } });
    const asked = typed("k1", "t1");
    part = await WaitingLinePart.createAsync(note, [asked, typed("k2", "t9")]);
    const opened = new Message("m0", "org-bob", 3, MessageAuthor.Provider, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Command, "ls", { terminalId: "t1", terminalTitle: "Tools" }, at)], SampleData.provenance, at, at, at);
    const reply = new Message("m2", "org-bob", 5, MessageAuthor.Provider, null, MessageStatus.Completed, [], SampleData.provenance, at, at, at);
    const pages: (number | null)[] = [];
    part.context.answer(MethodName.MessageSummary, () => ReplySummary.fromMessage(reply).toJson());
    part.context.answer(MethodName.MessagePage, t => {
      pages.push(MessagePageParams.fromJson(t).beforeSequence);
      if (pages.length === 1)
        throw new RefusedError("Not now", ErrorCode.Conflict);
      return SampleData.page([opened, reply], false, false).toJson();
    });
    const shown = (): readonly string[] => PartReads.texts(part.root, ".nol-teamrun-answer-words");
    await part.showAsync(2);
    const before = pages.length;
    part.emitApproval(asked.withDecision("allow", later));
    await Wait.until(() => expect(shown()[0]).toBe("Keys hidden · Send keys to a terminal"));
    await Wait.until(() => expect(pages).toHaveLength(1));
    await part.fixture.whenStable();
    part.emitApproval(typed("k2", "t9").withCancellation(later));
    await part.showAsync(1);
    PartReads.one(part.root, ".nol-teamrun-answer-run").click();
    await Wait.until(() => expect(shown().slice(1)).toEqual(["Keys hidden · Send keys to Tools", "Keys hidden · Send keys to a terminal"]));
    await part.fixture.whenStable();

    expect([before, pages]).toEqual([0, [6, 6]]);
  });

  it("names a terminal as the teammate's chat still does once a rewind removed the step that renamed it", async () => {
    const tool = "mcp__teamrun__terminal_write";
    const named = (id: string, sequence: number, terminalTitle: string): Message => new Message(id, "org-bob", sequence, MessageAuthor.Provider, null,
      MessageStatus.Completed, [new MessageDetail(0, DetailKind.Command, "ls", { terminalId: "t1", terminalTitle }, at)], SampleData.provenance, at, at, at);
    const reply = named("m2", 1, "Tools");
    const asked = ask("k1", ApprovalKind.Tool, tool, { tool, input: { terminal_id: "t1", keys: ProtocolResources.maskedText } });
    part = await WaitingLinePart.createAsync(note, [asked]);
    let messages: readonly Message[] = [reply, named("m4", 3, "Build")];
    part.context.answer(MethodName.MessageSummary, () => ReplySummary.fromMessage(reply).toJson());
    part.context.answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson());
    const shown = (): readonly string[] => PartReads.texts(part.root, ".nol-teamrun-answer-words");
    await part.showAsync(1);
    part.emitApproval(asked.withDecision("allow", later));
    await Wait.until(() => expect(shown()).toEqual(["Keys hidden · Send keys to Build"]));

    messages = [reply];
    part.context.emit(EventName.ChatRewound, new ChatRewoundPayload("org-bob", 3).toJson());

    await Wait.until(() => expect(shown()).toEqual(["Keys hidden · Send keys to Tools"]));
  });

  it("opens the card of a request from a chat deleted since", async () => {
    part = await WaitingLinePart.createAsync(new WaitingNote("c-gone", "m2", "Bob", at), [command]);
    await part.showAsync(1);
    PartReads.one(part.rows()[0]!, ".nol-teamrun-answer-toggle").click();
    await part.fixture.whenStable();

    expect(part.root.querySelectorAll(".nol-teamrun-answer-card [data-nol-option]").length).toBe(3);
  });

  it.each([
    ["Allow on the line", command, false, ".nol-teamrun-answer-buttons button:first-child"],
    ["Deny on the line", command, false, ".nol-teamrun-answer-buttons button:last-child"],
    ["the card's Allow", command, true, ".nol-teamrun-answer-card [data-nol-option='allow']"],
    ["a question's Answer", asking("Which unit?"), true, ".nol-teamrun-question-card-submit"],
    ["a question's Skip", asking("Which unit?"), true, ".nol-teamrun-question-card-skip"]
  ])("sends nothing for %s pressed just after the request was withdrawn", async (_name, approval, isOpened, button) => {
    part = await WaitingLinePart.createAsync(note, [approval]);
    await part.showAsync(1);
    if (isOpened) {
      PartReads.one(part.rows()[0]!, ".nol-teamrun-answer-toggle").click();
      await Wait.until(() => expect(part.root.querySelector(button)).not.toBeNull());
      part.root.querySelector<HTMLElement>(".nol-choice-row input")?.click();
      await part.fixture.whenStable();
    }
    const pressed = PartReads.one(part.root, button);
    part.emitApproval(approval.withCancellation(later));
    pressed.click();
    await Wait.until(() => expect(outcomeOf(0)).toBe("· Withdrawn"));

    expect(part.context.count(MethodName.ApprovalDecide)).toBe(0);
  });

  it("answers from the opened card and moves the focus to the next request after a keyboard answer", async () => {
    part = await WaitingLinePart.createAsync(note, [command, file]);
    await part.showAsync(2);
    part.button(0, "Deny").focus();
    part.button(0, "Deny").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    await Wait.until(() => expect(document.activeElement?.classList.contains("nol-teamrun-answer-toggle")).toBe(true));
    const focused = document.activeElement?.id;
    PartReads.one(part.rows()[1]!, ".nol-teamrun-answer-toggle").click();
    await part.passGuardAsync();
    PartReads.buttonOf(part.root.querySelector(".nol-teamrun-answer-card [data-nol-option='allow']")).click();
    await Wait.until(() => expect(part.context.count(MethodName.ApprovalDecide)).toBe(2));

    expect([focused?.endsWith("-a2"), part.context.parametersOf(MethodName.ApprovalDecide)]).toEqual([true, { approvalId: "a1", optionId: "deny" }]);
  });

  it("sends one answer for a double press and none for a request no longer pending", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    const answer = new DeferredResponse();
    part.context.answer(MethodName.ApprovalDecide, () => answer.promise);
    await part.showAsync(1);
    const allow = part.button(0, "Allow");
    allow.click();
    await part.fixture.whenStable();
    allow.click();
    answer.resolve(command.withDecision("allow", later).toJson());
    await Wait.until(() => expect(outcomeOf(0)).toBeDefined());
    allow.click();

    expect(part.context.count(MethodName.ApprovalDecide)).toBe(1);
  });

  it("reads one reply's requests once and tells when they can't be read", async () => {
    part = await WaitingLinePart.createAsync(note, [command]);
    await part.showAsync(1);
    const store = ChatStoreService.of(part.context);
    await store.readReplyApprovals("org-bob", "m2");
    part.context.fail(MethodName.ApprovalList, "Core stopped");
    await store.readReplyApprovals("org-bob", "m9");
    await store.readReplyApprovals("org-bob", "m9");

    expect([part.context.count(MethodName.ApprovalList), part.context.shownNotices(Resources.chatActionFailedNotice).at(-1)?.title])
      .toEqual([4, Resources.chatActionTitles[ChatAction.ShowRequests]]);
  });

  for (const clock of Clock.all)
    it(`writes when in the person's format, with ${clock.name}`, async () => {
      part = await WaitingLinePart.createAsync(new WaitingNote("org-bob", "m2", "Rita", new Date(2026, 9, 12, 14, 5).toISOString()));
      TimeFormatService.register(part.context);
      try {
        clock.choose(part.context);
        await part.fixture.whenStable();

        expect(PartReads.text(part.root, ".nol-teamrun-waiting-time")).toBe(clock.pick("14:05", "2:05 PM"));
      }
      finally {
        TimeFormatService.release(part.context);
      }
    });
});
