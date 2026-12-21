/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { TurnOutcome } from "@noldova/teamrun.core";
import { ApprovalKind, DetailKind, PlanStepStatus, ReplyPlan } from "@noldova/teamrun.protocol";

import { HttpMcpServer } from "../../fixtures/http-mcp-server.fixture.js";
import { SharedChat } from "../../fixtures/shared-chat.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class LocalPlanTests {
  private static readonly PLAN: string = "# Add a page\n\n1. Write it.";

  @TestMethod
  public async plansWithoutChangingAnythingThenWorksInTheTeammatesModeOnceApprovedAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("write_file", { path: "early.txt", content: "early" }),
      SharedChat.call("submit_plan", { plan: LocalPlanTests.PLAN }), SharedChat.call("write_file", { path: "page.txt", content: "page" }), { text: "Done." });
    chat.listener.decisions.push("approve-plan");

    const result = await chat.runAsync([], { mode: "allow-all", planFirst: true });

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify([false, true]), JSON.stringify(["early.txt", "page.txt"].map(t => existsSync(chat.directory.resolve(t)))));
    Assert.areEqual(JSON.stringify(["list_files", "read_file", "update_plan", "submit_plan"]), JSON.stringify(chat.server.toolNames(0)));
    Assert.isTrue(chat.toldAt(0).startsWith("Go.\n\n[TeamRun] You're in plan mode"), chat.toldAt(0));
    Assert.areEqual("There's no tool write_file.", chat.toldAt(1));
    Assert.isFalse(chat.server.toolNames(2).includes("submit_plan"));
    Assert.isTrue(chat.toldAt(2).startsWith("The person approved the plan"), chat.toldAt(2));
    Assert.areEqual(JSON.stringify([[ApprovalKind.Tool, "submit_plan", "Add a page", ["approve-plan", "keep-planning"]]]),
      JSON.stringify(chat.listener.asks.map(t => [t.kind, t.nativeKind, t.summary, t.options.map(u => u.id)])));
    Assert.areEqual(JSON.stringify([1, 1, ["allow-all"]]), JSON.stringify([chat.listener.planLeavings, chat.listener.planLefts, chat.listener.leftPlans]));
    Assert.areEqual(JSON.stringify([[LocalPlanTests.PLAN, false, false], [LocalPlanTests.PLAN, true, false]]), LocalPlanTests.plans(chat));
  }

  @TestMethod
  public async callsNoSharedServerAndStartsNoCommandBeforeThePlanIsApprovedAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    const command = { command: "echo made > made.txt", background: true };
    await using chat = await SharedChat.startAsync(SharedChat.call("mcp__web__count"), SharedChat.call("run_command", command),
      SharedChat.call("stop_command", { command_id: "1" }), SharedChat.call("submit_plan", { plan: LocalPlanTests.PLAN }), SharedChat.call("mcp__web__count"),
      SharedChat.call("run_command", command), { text: "Done." });
    const decision = Promise.withResolvers<string>();
    chat.listener.heldDecisions.push(decision.promise);

    const running = chat.runAsync([web.definitionOf("web")], { mode: "allow-all", planFirst: true });
    await Wait.until(() => chat.listener.asks.length === 1, "The model didn't hand in its plan.");
    const before = [web.countOf("tools/call"), chat.starter.processes.length, chat.listener.taskStarts.length];
    decision.resolve("approve-plan");
    await running;

    Assert.areEqual(JSON.stringify(["mcp__web__count", "run_command", "stop_command"].map(t => `There's no tool ${t}.`)),
      JSON.stringify([1, 2, 3].map(t => chat.toldAt(t))));
    Assert.areEqual(JSON.stringify([0, 0, 0]), JSON.stringify(before));
    Assert.areEqual(JSON.stringify([1, 1, 1]), JSON.stringify([web.countOf("tools/call"), chat.starter.processes.length, chat.listener.taskStarts.length]));
  }

  @TestMethod
  @TestData(false, true)
  @TestData(true, false)
  public async changesNothingWhenThePersonKeepsPlanningOrTheModeMayNotBeLeftAsync(approves: boolean, leaves: boolean): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("submit_plan", { plan: LocalPlanTests.PLAN }), { text: "What should change?" });
    chat.listener.decisions.push(approves ? "approve-plan" : "keep-planning");
    chat.listener.leavesPlan = leaves;

    await chat.runAsync([], { mode: "allow-all", planFirst: true });

    Assert.isTrue(chat.server.toolNames(1).includes("submit_plan"));
    Assert.isFalse(chat.server.toolNames(1).includes("write_file"));
    Assert.isTrue(chat.toldAt(1).startsWith("The person wants you to keep planning"), chat.toldAt(1));
    Assert.areEqual(JSON.stringify([0, []]), JSON.stringify([chat.listener.planLefts, chat.listener.leftPlans]));
    Assert.areEqual(JSON.stringify([[LocalPlanTests.PLAN, false, false], [LocalPlanTests.PLAN, false, true]]), LocalPlanTests.plans(chat));
  }

  @TestMethod
  @TestData(null)
  @TestData("plan")
  public async asksBeforeChangesAfterAPlanWithoutAnotherModeAsync(mode: string | null): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("submit_plan"), SharedChat.call("submit_plan", { plan: LocalPlanTests.PLAN }),
      SharedChat.call("write_file", { path: "page.txt", content: "page" }), { text: "Done." });
    chat.listener.decisions.push("approve-plan", "deny");

    await chat.runAsync([], { mode, planFirst: Object.isNull(mode) });

    Assert.areEqual("Give the whole plan as text in plan.", chat.toldAt(1));
    Assert.areEqual(JSON.stringify(["ask"]), JSON.stringify(chat.listener.leftPlans));
    Assert.areEqual(JSON.stringify(["submit_plan", "write_file"]), JSON.stringify(chat.listener.asks.map(t => t.nativeKind)));
    Assert.isFalse(existsSync(chat.directory.resolve("page.txt")));
  }

  @TestMethod
  public async showsTheModelsStepsAsTheRepliesChecklistAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(
      SharedChat.call("update_plan", { steps: [{ step: "Read", status: "completed" },
        { step: "Write", status: "in_progress" }, { step: "Test", status: "later" }, { step: "Ship" }] }),
      SharedChat.call("update_plan", { steps: "Read, then write" }), { text: "Done." });

    await chat.runAsync([]);

    const plans = chat.listener.details.filter(t => t.kind === DetailKind.Plan);
    Assert.areEqual(JSON.stringify(["teamrun-plan"]), JSON.stringify(plans.map(t => t.providerItemId)));
    Assert.areEqual(JSON.stringify([["Read", PlanStepStatus.Completed], ["Write", PlanStepStatus.InProgress],
      ["Test", PlanStepStatus.Pending], ["Ship", PlanStepStatus.Pending]]),
      JSON.stringify(plans.flatMap(t => ReplyPlan.fromJson(t.payload).steps.map(u => [u.text, u.status]))));
    Assert.areEqual("The person sees the checklist.", chat.toldAt(1));
    Assert.isTrue(chat.toldAt(2).includes("steps"), chat.toldAt(2));
    Assert.areEqual(0, chat.listener.asks.length);
  }

  @TestMethod
  public async failsWhenTheChecklistCantBeKeptAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("update_plan", { steps: [] }));
    chat.listener.refusedDetail = String.empty;

    const result = await chat.runAsync([]);

    Assert.areEqual(JSON.stringify([TurnOutcome.Failed, "The listener refused the detail."]), JSON.stringify([result.outcome, result.error]));
  }

  @TestMethod
  public async plansTheRestOfARunningReplyOncePlanFirstIsTurnedOnAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(SharedChat.call("write_file", { path: "page.txt", content: "page" }),
      SharedChat.call("submit_plan", { plan: LocalPlanTests.PLAN }), { text: "Done." });
    const decision = Promise.withResolvers<string>();
    chat.listener.heldDecisions.push(decision.promise);
    chat.listener.decisions.push("keep-planning");

    const running = chat.runAsync([web.definitionOf("web")]);
    await Wait.until(() => chat.listener.asks.length === 1, "The model didn't ask to write.");
    const session = String(chat.listener.starts[0]?.nativeSessionId);
    const refused = await chat.adapter.plansFirst([session, "another"]);
    await chat.adapter.plansFirst([session]);
    decision.resolve("allow");
    await running;

    Assert.areEqual(0, refused.length);
    Assert.isFalse(existsSync(chat.directory.resolve("page.txt")));
    Assert.isTrue(chat.toldAt(1).startsWith("There's no tool write_file.\n\n[TeamRun] You're in plan mode"), chat.toldAt(1));
    Assert.areEqual(JSON.stringify([true, false]), JSON.stringify([0, 1].map(t => chat.server.toolNames(t).some(u => u.startsWith("mcp__web__")))));
    Assert.isTrue(chat.server.toolNames(1).includes("submit_plan"));
    Assert.isFalse(chat.toldAt(2).includes("[TeamRun]"), chat.toldAt(2));
    Assert.areEqual(1, chat.listener.planReturns);
  }

  @TestMethod
  public async namesAReplyThatHasntStartedItsWorkAsOneThatCantSwitchAsync(): Promise<void> {
    await using silent = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync({ text: "Done." });
    const held = Promise.withResolvers<void>();
    silent.beforeAnswer = held.promise;

    const running = chat.runAsync([silent.definitionOf("slow")]);
    await Wait.until(() => chat.listener.starts.length === 1, "The reply didn't start.");
    const session = String(chat.listener.starts[0]?.nativeSessionId);
    const refused = await chat.adapter.plansFirst([session]);
    held.resolve();
    await running;

    Assert.areEqual(JSON.stringify([session]), JSON.stringify(refused));
    Assert.areEqual(0, chat.listener.planReturns);
  }

  private static plans(chat: SharedChat): string {
    return JSON.stringify(chat.listener.details.filter(t => t.kind === DetailKind.Plan)
      .map(t => ReplyPlan.fromJson(t.payload)).map(t => [t.text, t.approved, t.rejected]));
  }
}
