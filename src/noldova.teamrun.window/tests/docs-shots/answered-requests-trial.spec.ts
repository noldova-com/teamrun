/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { signal } from "@angular/core";
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Approval, ApprovalKind, ApprovalListParams, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, Chat, ChatListParams, DetailKind, Harness, Message,
  MessageAuthor, MessageDetail, MessagePageParams, MessageStatus, MethodName, OrganizationChat, Teammate
} from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { OrganizationChats } from "../fixtures/organization-chats.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";

describe("answered requests, trial pictures", () => {
  const at = SampleData.timestamp;
  const later = new Date(Date.parse(at) + 60_000).toISOString();
  const home = "/Users/sam/trail-notes";
  const options = [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
    new ApprovalOption("session", "Allow for this session", ApprovalOutcome.Approved, ApprovalScope.Session),
    new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
  const bob = new Chat("org-bob", null, "Organization · Bob", at, at, false, null, null, false, home, false, [], false, false, null,
    new OrganizationChat("my-organization", "bob"));
  const ask = (id: string, reply: string, kind: ApprovalKind, nativeKind: string, summary: string, payload: JsonValue): Approval =>
    new Approval(id, reply, kind, nativeKind, summary, payload, options, ApprovalStatus.Pending, null, at, null, [], null, true);
  const run = (id: string, reply: string, command: string, cwd: string = home): Approval => {
    const whole = `/bin/zsh -lc '${command}'`;
    return ask(id, reply, ApprovalKind.Command, "commandExecution", `Run command: ${whole}`, { command: whole, cwd, reason: null });
  };
  const file = (id: string, reply: string): Approval => ask(id, reply, ApprovalKind.FileChange, "Edit", "Edit: src/notes/trail-form.ts",
    { tool: "Edit", input: { file_path: "src/notes/trail-form.ts", old_string: "Distance", new_string: "Length" } });
  const tool = (id: string, reply: string): Approval => ask(id, reply, ApprovalKind.Tool, "elicitation", "Allow the notes MCP server to run tool \"import_trails\"?",
    { server: "notes", message: "Allow the notes MCP server to run tool \"import_trails\"?", tool: "import_trails", arguments: { region: "Ridge" } });
  const elsewhere = `${home}/site`;
  const cases: ReadonlyMap<string, readonly Approval[]> = new Map([
    ["one-answered", [run("a1", "r0", "git fetch origin main").withDecision("allow", later)]],
    ["three-in-a-row", [run("b1", "r1", "git fetch origin main", elsewhere), run("b2", "r1", "npm run docs:build", elsewhere), run("b3", "r1", "npm test", elsewhere)]
      .map(t => t.withDecision("allow", later))],
    ["denied", [run("c1", "r2", "rm -rf drafts/2025").withDecision("deny", later)]],
    ["different-folder", [run("d1", "r3", "npm run docs:build", "/Users/sam/ridge-site").withDecision("allow", later)]],
    ["file-change", [file("e1", "r4").withDecision("allow", later)]],
    ["mcp-tool", [tool("f1", "r5").withDecision("allow", later)]],
    ["mixed", [run("g1", "r6", "npm test").withDecision("allow", later), file("g2", "r6").withDecision("allow", later), run("g3", "r6", "git push").withDecision("deny", later)]],
    ["session", [run("h1", "r7", "npm test").withDecision("session", later)]],
    ["answered-then-waiting", [run("i1", "r8", "npm run docs:build").withDecision("allow", later), run("i2", "r8", "npm test")]],
    ["waiting", [run("j1", "r9", "git fetch origin main")]]
  ]);
  const names = [...cases.keys()];
  const all = [...cases.values()].flat();
  const notes = names.map((_name, index) => new Message(`n${index}`, "org-alice", index, MessageAuthor.TeamRun, null, MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Note, "Bob waits for the person's answer.", { source: "wentAhead", chatId: "org-bob", messageId: `r${index}`, teammateName: "Bob" }, at)],
    null, at, null, at));
  const step = (sequence: number, command: string, title: string): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, `> ${command}`, { tool: "Bash", toolUseId: `t${sequence}`, title }, at);
  const waiting = run("k3", "own", "npm test");
  const own = new Message("own", "org-bob", 0, MessageAuthor.Provider, null, MessageStatus.AwaitingApproval,
    [new MessageDetail(0, DetailKind.Text, "I'll build the docs and run the tests.", null, at), step(1, "git fetch origin main", "Fetch the main branch"),
      step(2, "npm run docs:build", "Build the docs")], SampleData.provenance, at, at, null);
  const ownAsks = [run("k1", "own", "git fetch origin main").withDecision("allow", later), run("k2", "own", "npm run docs:build").withDecision("allow", later), waiting];
  const teammates = [new Teammate("bob", "Bob", null, "a1", Harness.Provider, null, null, "t", "t")];
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const showAsync = async (chatId: string, width: string): Promise<void> => {
    DocsShot.showColumn();
    const clock = new FakeClock(Date.parse(later) + 12_000);
    const known = [...all, ...ownAsks];
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [] : [bob, OrganizationChats.alice].map(u => u.toJson()))
      .answer(MethodName.OrganizationList, () => [OrganizationChats.organization.toJson()])
      .answer(MethodName.ApprovalList, t => {
        const params = ApprovalListParams.fromJson(t);
        return Object.isNull(params.afterId) ? known.filter(u => u.messageId === params.messageId || Object.isNull(params.messageId) && u.messageId === "own").map(u => u.toJson()) : [];
      })
      .answer(MethodName.ApprovalListPending, () => known.filter(t => t.status === ApprovalStatus.Pending).map(t => t.toJson()))
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.MessagePage, t => SampleData.page(MessagePageParams.fromJson(t).chatId === "org-bob" ? [own] : notes, false, false).toJson());
    ChatDetails.register(context);
    const shown = signal(false);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", chatId);
    fixture.componentRef.setInput("title", "Organization");
    element().style.width = width;
    element().style.height = "1700px";
    element().style.zoom = "2";
    fixture.detectChanges();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe(chatId));
  };
  const linesOf = (): HTMLElement[] => {
    fixture.detectChanges();
    return [...element().querySelectorAll<HTMLElement>("nol-teamrun-waiting-line")];
  };
  const readyAsync = async (): Promise<void> => {
    await Wait.until(() => {
      const lines = linesOf();
      expect(lines).toHaveLength(names.length);
      expect(lines.filter(t => t.querySelector(".nol-teamrun-answer-toggle") === null)).toHaveLength(0);
    });
    await fixture.whenStable();
  };

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it.each([["wide", "640px"], ["narrow", "360px"]])("shows each case in the manager's chat, %s", async (look, width) => {
    await showAsync("org-alice", width);
    await readyAsync();
    for (const [index, name] of names.entries())
      await DocsShot.takeAsync(`trial-${look}-${name}`, DocsShot.rowOf(Required.of(linesOf()[index])));
  }, 60_000);

  it("shows three in a row and one request opened", async () => {
    await showAsync("org-alice", "640px");
    await readyAsync();
    for (const [index, name] of [[1, "three-in-a-row"], [6, "mixed"], [0, "one-answered"]] as const) {
      const line = Required.of(linesOf()[index]);
      Required.of(line.querySelector<HTMLElement>(".nol-teamrun-answer-toggle") ?? undefined).click();
      await fixture.whenStable();
      await DocsShot.takeAsync(`trial-opened-${name}`, DocsShot.rowOf(Required.of(linesOf()[index])));
    }
  }, 60_000);

  it("shows the teammate's own chat after two answers, with one request waiting", async () => {
    await showAsync("org-bob", "640px");
    await Wait.until(() => {
      fixture.detectChanges();
      expect(element().querySelector("nol-permission-card")).not.toBeNull();
      expect(element().textContent).toContain("run the tests.");
    }, MarkdownWait.coldImport);
    await fixture.whenStable();
    await DocsShot.takeAsync("trial-own-chat", DocsShot.rowOf(Required.of(element().querySelector<HTMLElement>("nol-permission-card") ?? undefined)));
  }, 60_000);
});
