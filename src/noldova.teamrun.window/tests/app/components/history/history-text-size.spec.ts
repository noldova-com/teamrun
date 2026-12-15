/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApplicationRef, EnvironmentInjector, createComponent } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Approval, ApprovalKind, ApprovalStatus, DetailKind, MessageDetail, MessageStatus, MethodName, ReplyPlan } from "@noldova/teamrun.protocol";

import { ComposerComponent } from "../../../../src/app/components/composer/composer.component";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SamplePages } from "../../../fixtures/sample-pages.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { SizeAudit } from "../../../fixtures/size-audit.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("the chat's text size", () => {
  const answer = "Set `EDITOR` first.\n\n## Steps\n\n- Open it\n- Save it\n\n"
    + "| Key | Value |\n| --- | --- |\n| a | `1` |\n\n```ts\nconst a = 1;\n```\n\n> Done.";
  const command = new MessageDetail(0, DetailKind.Command, "> npm test\n3 passed", { tool: "Bash", toolUseId: "b0" }, SampleData.timestamp);
  const sent = [SendSteps.call(1, "teamrun_send_message", { chat_id: "c2", text: "Please check it." }),
    SendSteps.answer(2, 1, JSON.stringify(SendSteps.result("c2", [], []).toJson()))];
  const page = SamplePages.page("p1", "Launch checklist");
  const cards = [new MessageDetail(3, DetailKind.Plan, "Tidy", new ReplyPlan([], null, "Tidy the cache first.", false, false).toJson(), SampleData.timestamp),
    SampleData.detail(4, DetailKind.Text, answer),
    new MessageDetail(5, DetailKind.Note, `MCP tool teamrun/teamrun_show_page\n${JSON.stringify(page.toJson())}`,
      { server: "teamrun", tool: "teamrun_show_page", status: "completed" }, SampleData.timestamp),
    new MessageDetail(6, DetailKind.FileChange, "Changed files", { files: ["D:\\repo\\src.ts"], status: "completed", source: "workingTree",
      changes: [{ path: "D:\\repo\\src.ts", kind: "update", diff: "@@ -1 +1 @@\n-let a\n+let a;\n" }] }, SampleData.timestamp)];
  const asked = new Approval("ap1", "m9", ApprovalKind.Command, "exec", "run tests", null, SampleData.approval.options, ApprovalStatus.Pending, null,
    SampleData.timestamp, null);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed("640px").set(Resources.showLastTextOnlySetting, false)
      .own("Please test `main`.", 0).replyWith([command, ...sent, ...cards], 1)
      .from("Bob", "It passes here too.", 2).reply("Good.", 2).woken(["Bob"], 3).reply("Bob is done.", 3).taskWake("All pass.", 4, "m1").own("Go on.", 5);
    feed.put(9, "m8", [WorkingGroup.woke, WorkingGroup.testing], MessageStatus.AwaitingApproval, 6);
    feed.context.answer(MethodName.ApprovalList, () => [asked.toJson()]);
    feed.context.answerModule(SamplePages.list, () => [page.toJson()]);
    feed.view.element().style.height = "3000px";
  });

  afterEach(() => feed.release());

  async function openAsync(): Promise<HTMLElement> {
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".nol-code-block-body")).toHaveLength(1), MarkdownWait.coldImport);
    for (const card of ["nol-teamrun-plan-card", "nol-teamrun-page-card .title", "nol-teamrun-edited-files", "nol-teamrun-reply-approvals button"])
      await Wait.until(() => expect(feed.all(card).length, card).toBeGreaterThan(0));
    await feed.clickAsync(".run-toggle");
    const element = document.body.appendChild(document.createElement("div"));
    element.style.width = "1100px";
    const composer = createComponent(ComposerComponent, { environmentInjector: TestBed.inject(EnvironmentInjector), hostElement: element });
    composer.setInput("conversationId", "c1");
    TestBed.inject(ApplicationRef).attachView(composer.hostView);
    await feed.view.settleAsync();
    return element;
  }

  it.each([12, 18])("grows every size of the history and the message box with Message text size %d, and keeps the code's", async size => {
    const parts = [feed.view.element(), await openAsync()];
    const before = parts.map(t => SizeAudit.read(t));
    SizeAudit.paint(size);
    await feed.view.settleAsync();
    const after = parts.map(t => SizeAudit.read(t));

    expect(before.every(t => t.count > 30)).toBe(true);
    expect(after.flatMap((t, index) => t.notGrownFrom(Required.of(before[index]), size / 13))).toEqual([]);
  });

  it("keeps a panel opened from the history at the interface size", async () => {
    await openAsync();
    Required.of(feed.all(".stats-button").at(-1)).click();
    await Wait.until(() => expect(document.querySelectorAll("nol-teamrun-reply-stats .stats-row").length).toBeGreaterThan(0));
    const panel = Required.of(document.querySelector("nol-teamrun-reply-stats"));
    const before = SizeAudit.read(panel);
    SizeAudit.paint(18);

    expect(before.count).toBeGreaterThan(3);
    expect(SizeAudit.read(panel).notGrownFrom(before, 1)).toEqual([]);
  });

  it("changes no size at the default", async () => {
    const parts = [feed.view.element(), await openAsync()];
    const before = parts.map(t => SizeAudit.read(t));
    parts.forEach(t => t.classList.remove("nol-type-scope"));
    const after = parts.map(t => SizeAudit.read(t));

    expect(after.flatMap((t, index) => t.notGrownFrom(Required.of(before[index]), 1))).toEqual([]);
  });
});
