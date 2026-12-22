/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { AcpMcpTool, AcpServedCalls, AcpTypedCall, Resources } from "@noldova/teamrun.providers";

@TestClass
export class AcpServedCallsTests {
  private static readonly PAGE: JsonObject = { reference: "e1", text: "hunter2" };
  private static readonly CALL: JsonObject = { status: "pending", title: "Types hunter2", rawInput: AcpServedCallsTests.PAGE };

  @TestMethod
  @TestData("browser_type", "{\"reference\":\"e1\",\"text\":\"hunter2\",\"submit\":true}")
  @TestData("terminal_write", "{\"terminal_id\":\"t1\",\"keys\":\"hunter2\"}")
  @TestData("computer_type", "{\"text\":\"hunter2\",\"summary\":\"Enter hunter2\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"type\",\"text\":\"hunter2\"}],\"summary\":\"Signs in\"}")
  public holdsAnUnnamedCallWithATypingToolsFieldsUntilItCompletesWithoutOne(name: string, input: string): void {
    const calls = AcpServedCallsTests.following();
    for (const rawInput of [JSON.parse(input) as JsonValue, input]) {
      const call = { status: "in_progress", title: "Types hunter2", rawInput, rawOutput: "hunter2" };
      const held = AcpServedCallsTests.read(calls, call);
      const heldTool = calls.heldOf("a");
      const done = AcpServedCallsTests.read(calls, { ...call, status: "completed" }, held.tool);

      Assert.areEqual(name, held.tool["title"]);
      Assert.isTrue(held.isTyped);
      Assert.isFalse(JSON.stringify(held.tool).includes("hunter2"), JSON.stringify(held.tool));
      Assert.areEqual(JSON.stringify(call), JSON.stringify(heldTool));
      Assert.areEqual(JSON.stringify({ ...call, status: "completed" }), JSON.stringify(done.tool));
      Assert.isFalse(done.isTyped);
      Assert.isUndefined(calls.heldOf("a"));
    }
  }

  @TestMethod
  public hidesTheInputOfARequestForAStepThatCameLateAndMayHaveTyped(): void {
    const calls = new AcpServedCalls();

    const hidden = calls.hide("a", { toolCallId: "a", title: "Send", rawInput: { anything: "hunter2" } }, null, { title: Resources.acpLateStepTitle });

    Assert.isTrue(hidden.isTyped);
    Assert.isFalse(JSON.stringify([hidden.tool, hidden.ended()]).includes("hunter2"));
  }

  @TestMethod
  public leavesEveryOtherInputReadable(): void {
    const calls = AcpServedCallsTests.following();
    const inputs: readonly JsonValue[] = [{ reference: "e1" }, { text: "hunter2" },
      { call: { ref: "e1", text: "hunter2" } }, "hunter2", null, [AcpServedCallsTests.PAGE],
      { actions: [{ action: "key", keys: "enter" }], summary: "Confirms" }];
    for (const rawInput of inputs) {
      const call = { ...AcpServedCallsTests.CALL, rawInput };
      Assert.areEqual(JSON.stringify(call), JSON.stringify(AcpServedCallsTests.read(calls, call).tool));
    }
    const other = calls.read("a", AcpServedCallsTests.CALL, new AcpMcpTool("playwright", "browser_type"), undefined, false, true);
    Assert.areEqual(JSON.stringify(AcpServedCallsTests.CALL), JSON.stringify(other.tool));
    Assert.isUndefined(calls.heldOf("a"));
    const without = AcpServedCallsTests.read(calls, { status: "pending", title: "Types" });
    Assert.areEqual(JSON.stringify({ status: "pending", title: "Types" }), JSON.stringify(without.tool));
    const keys = AcpServedCallsTests.read(calls, { title: "Types hunter2", rawInput: { terminal_id: "t1", keys: "hunter2", also: 1 } });
    Assert.areEqual(JSON.stringify({ title: "terminal_write" }), JSON.stringify(keys.tool));
  }

  @TestMethod
  public holdsAnInputOneLevelInsideAnotherObjectUntilItIsServedOrCompletes(): void {
    const page = AcpServedCallsTests.PAGE;
    const text = { args: { text: "hunter2", summary: "Fill field" } };
    for (const rawInput of [{ args: page }, JSON.stringify({ args: page }), { input: JSON.stringify(page) }, text]) {
      const calls = AcpServedCallsTests.following();
      const call = { ...AcpServedCallsTests.CALL, rawInput };
      const shown = calls.hide("a", call, null, undefined);
      const held = AcpServedCallsTests.read(calls, call);
      const noted = rawInput === text ? calls.note("computer_type", text.args) : calls.note("browser_type", page);
      const named = AcpServedCallsTests.read(calls, noted[0]?.tool ?? {}, held.tool);
      const other = AcpServedCallsTests.following();
      AcpServedCallsTests.read(other, call);
      const done = AcpServedCallsTests.read(other, { ...call, status: "completed" }, held.tool);

      Assert.isFalse(JSON.stringify([shown.tool, held.tool, named.tool]).includes("hunter2"), JSON.stringify([shown.tool, held.tool, named.tool]));
      Assert.areEqual(`teamrun__${rawInput === text ? "computer_type" : "browser_type"}`, named.tool["title"]);
      Assert.areEqual(JSON.stringify({ ...call, status: "completed" }), JSON.stringify(done.tool));
    }
  }

  @TestMethod
  @TestData("browser_type", "{\"ref\":\"e1\",\"text\":\"hunter2\"}")
  @TestData("terminal_write", "{\"terminal_id\":\"t1\",\"key\":\"hunter2\"}")
  @TestData("computer_batch", "{\"actions\":[{\"type\":\"type\",\"text\":\"hunter2\"}]}")
  public hidesAnOpenReadableStepOnceTeamRunServesItsCallWithAnInputThatFitsNoTool(name: string, json: string): void {
    const input = JSON.parse(json) as JsonObject;
    for (const rawInput of [input, json, { arguments: input }]) {
      const calls = AcpServedCallsTests.following();
      const call = { ...AcpServedCallsTests.CALL, rawInput };
      const shown = AcpServedCallsTests.read(calls, call);
      calls.read("done", { ...call, status: "completed" }, null, undefined, false, true);
      calls.read("forgotten", call, null, undefined, false, true);
      calls.forget("forgotten");
      const noted = calls.note(name, input);
      const named = AcpServedCallsTests.read(calls, noted[0]?.tool ?? {}, shown.tool);
      const failed = AcpServedCallsTests.read(calls, { ...call, status: "failed", rawOutput: "hunter2" }, named.tool);

      Assert.areEqual("a", noted.map(t => t.id).join(","));
      Assert.areEqual(JSON.stringify({ status: "pending", title: `teamrun__${name}` }), JSON.stringify(named.tool));
      Assert.isFalse(JSON.stringify(failed.tool).includes("hunter2"), JSON.stringify(failed.tool));
      Assert.areEqual(0, calls.note(name, input).length);
    }
  }

  @TestMethod
  public matchesNoCallThatCarriedNoTypedText(): void {
    const calls = AcpServedCallsTests.following();
    calls.note("browser_type", {});
    calls.note("terminal_write", { terminal_id: "t1" });
    calls.note("computer_batch", { actions: [{ action: "key", keys: "enter" }], summary: "Confirms" });
    const steps: readonly JsonObject[] = [{ title: "Starts", rawInput: {} }, { title: "Lists", rawInput: { command: "ls", env: {} } },
      { title: "teamrun__terminal_read", rawInput: { terminal_id: "t1" }, status: "completed", rawOutput: "ready" },
      { title: "Presses", rawInput: { actions: [{ action: "key", keys: "enter" }], summary: "Confirms" } }];

    for (const step of steps)
      Assert.areEqual(JSON.stringify(step), JSON.stringify(AcpServedCallsTests.read(calls, step).tool));
    const filled = { title: "Starts", rawInput: { command: "ls" } };
    Assert.areEqual(JSON.stringify(filled), JSON.stringify(AcpServedCallsTests.read(calls, filled, { title: "Starts", rawInput: {} }).tool));
    calls.note("terminal_write", { terminal_id: "t1", key: "hunter2" });
    const misnamed = AcpServedCallsTests.read(calls, { title: "Types", rawInput: { terminal_id: "t1", key: "hunter2" } });
    Assert.areEqual(JSON.stringify({ title: "teamrun__terminal_write" }), JSON.stringify(misnamed.tool));
  }

  @TestMethod
  public keepsACallOnHoldWhateverItsLaterInputIsAndGivesItBackOnceWhenItCompletes(): void {
    const batch = { actions: [{ action: "type", text: "hunter2" }], summary: "Signs in" };
    const keys = { actions: [{ action: "key", keys: "enter" }], summary: "Confirms" };
    const steps: readonly JsonObject[] = [{ from: AcpServedCallsTests.PAGE, to: { command: "ls" }, name: "browser_type" },
      { from: batch, to: keys, name: "computer_batch" }];
    for (const step of steps) {
      const calls = AcpServedCallsTests.following();
      AcpServedCallsTests.read(calls, { ...AcpServedCallsTests.CALL, rawInput: step["from"] ?? null });
      const call = { ...AcpServedCallsTests.CALL, rawInput: step["to"] ?? null };
      const changed = AcpServedCallsTests.read(calls, call);
      const heldTool = calls.heldOf("a");
      const done = AcpServedCallsTests.read(calls, { ...call, status: "completed" });

      Assert.areEqual(JSON.stringify({ status: "pending", title: step["name"] }), JSON.stringify(changed.tool));
      Assert.areEqual(JSON.stringify(call), JSON.stringify(heldTool));
      Assert.areEqual(JSON.stringify({ ...call, status: "completed" }), JSON.stringify(done.tool));
      Assert.isUndefined(calls.heldOf("a"));
    }
  }

  @TestMethod
  public hidesEveryLateUpdateOfAStepItKnowsNothingAboutOnceItDroppedAStepThatTypes(): void {
    const full = AcpServedCallsTests.following();
    for (let index = 0; index <= Resources.acpMaximumPending; index++)
      full.read(String(index), AcpServedCallsTests.CALL, null, undefined, false, true);
    const ended = AcpServedCallsTests.following();
    AcpServedCallsTests.read(ended, AcpServedCallsTests.CALL);
    ended.clear();
    const unused = AcpServedCallsTests.following();
    unused.clear();
    const update = { ...AcpServedCallsTests.CALL, sessionUpdate: "tool_call_update", toolCallId: "0", rawOutput: "hunter2" };
    const kept = { status: "failed", title: Resources.acpLateStepTitle, sessionUpdate: "tool_call_update", toolCallId: "0" };
    for (const calls of [full, ended]) {
      calls.forget("0");
      const failed = calls.read("0", { ...update, status: "failed" }, null, undefined, false, true);
      const done = calls.read("0", { ...update, status: "completed" }, null, failed.tool, false, true);
      const started = calls.read("new", { ...update, sessionUpdate: "tool_call", rawInput: { command: "ls" } }, null, undefined, false, true);
      const other = calls.read("other", update, new AcpMcpTool("playwright", "browser_type"), undefined, false, true);

      Assert.isTrue(failed.isTyped);
      Assert.areEqual(AcpServedCallsTests.sorted({ ...kept, rawOutput: Resources.typedCallFailed }), AcpServedCallsTests.sorted(failed.tool));
      Assert.areEqual(AcpServedCallsTests.sorted({ ...kept, status: "completed" }), AcpServedCallsTests.sorted(done.tool));
      Assert.areEqual("Types hunter2,Types hunter2", [started, other].map(t => t.tool["title"]).join(","));
    }
    Assert.areEqual("Types hunter2", unused.read("0", { ...update, status: "completed" }, null, undefined, false, true).tool["title"]);
  }

  @TestMethod
  public namesAHeldCallOnceTeamRunServesItAndKeepsItHiddenWhateverItsLaterUpdatesSay(): void {
    const calls = AcpServedCallsTests.following();
    AcpServedCallsTests.read(calls, AcpServedCallsTests.CALL);
    const others = [calls.note("browser_click", AcpServedCallsTests.PAGE), calls.note("browser_type", { reference: "e2", text: "hunter2" })];
    const noted = calls.note("browser_type", { text: "hunter2", reference: "e1" });
    const named = AcpServedCallsTests.read(calls, noted[0]?.tool ?? {});
    const done = AcpServedCallsTests.read(calls, { ...AcpServedCallsTests.CALL, status: "completed", rawOutput: "Typed." }, named.tool);
    const changed = AcpServedCallsTests.read(calls, { ...AcpServedCallsTests.CALL, rawInput: { typed: "hunter2" } }, named.tool);

    const input = { reference: "e1", text: CoreResources.maskedSecret };
    Assert.areEqual("[0,0]", JSON.stringify(others.map(t => t.length)));
    Assert.areEqual(JSON.stringify([["a", AcpServedCallsTests.CALL]]), JSON.stringify(noted.map(t => [t.id, t.tool])));
    Assert.areEqual(JSON.stringify({ status: "pending", title: "teamrun__browser_type", rawInput: input }), JSON.stringify(named.tool));
    Assert.areEqual("hunter2", named.text);
    Assert.areEqual(JSON.stringify({ status: "completed", title: "teamrun__browser_type", rawInput: input, rawOutput: "Typed." }), JSON.stringify(done.tool));
    Assert.areEqual(JSON.stringify({ status: "pending", title: "teamrun__browser_type" }), JSON.stringify(changed.tool));
    Assert.areEqual(0, calls.note("browser_type", AcpServedCallsTests.PAGE).length);
  }

  @TestMethod
  public namesACallThatComesAfterItWasServedAsAnObjectATextOrInsideAnotherObject(): void {
    const calls = AcpServedCallsTests.following();
    calls.note("browser_type", AcpServedCallsTests.PAGE);
    const text = JSON.stringify(AcpServedCallsTests.PAGE);
    for (const rawInput of [AcpServedCallsTests.PAGE, text, { server: "tools", arguments: AcpServedCallsTests.PAGE }, { tool: "type", input: text }])
      for (const known of [undefined, { title: "teamrun__browser_type" }]) {
        const read = AcpServedCallsTests.read(calls, { ...AcpServedCallsTests.CALL, rawInput }, known);
        Assert.areEqual(JSON.stringify({ status: "pending", title: "teamrun__browser_type", rawInput: { reference: "e1", text: CoreResources.maskedSecret } }),
          JSON.stringify(read.tool));
      }
    calls.clear();
    const cleared = calls.read("b", { ...AcpServedCallsTests.CALL, status: "completed" }, null, undefined, false, true);
    Assert.areEqual("Types hunter2", cleared.tool["title"]);
  }

  @TestMethod
  public keepsACallThatNamesItsToolAsItIsRead(): void {
    const calls = AcpServedCallsTests.following();
    calls.note("browser_type", AcpServedCallsTests.PAGE);
    const call = { ...AcpServedCallsTests.CALL, title: "use_tool", rawInput: { tool_name: "teamrun__browser_type", tool_input: AcpServedCallsTests.PAGE } };

    Assert.areEqual(JSON.stringify(AcpTypedCall.read(call, null, undefined).tool), JSON.stringify(AcpServedCallsTests.read(calls, call).tool));
  }

  @TestMethod
  public keepsACallHiddenThatFailedWasDeniedOrEndedWhenTeamRunCantTell(): void {
    const done = { ...AcpServedCallsTests.CALL, status: "completed" };
    const expecting = new AcpServedCalls();
    expecting.expect();
    const following = AcpServedCallsTests.following();
    const reads = [
      AcpServedCallsTests.read(following, { ...AcpServedCallsTests.CALL, status: "failed", rawOutput: "hunter2" }),
      following.read("a", done, null, undefined, true, true),
      following.read("a", AcpServedCallsTests.CALL, null, undefined, true, true),
      following.read("a", done, null, undefined, false, false),
      following.read("a", AcpServedCallsTests.CALL, null, undefined, false, false),
      AcpServedCallsTests.read(expecting, done)
    ];

    for (const read of reads) {
      Assert.areEqual("browser_type", read.tool["title"]);
      Assert.isFalse(JSON.stringify(read.tool).includes("hunter2"), JSON.stringify(read.tool));
    }
    Assert.isUndefined(following.heldOf("a"));
  }

  @TestMethod
  public dropsTheOldestHeldStepAtTheLimitAndHidesWhatItDroppedForGood(): void {
    const calls = AcpServedCallsTests.following();
    calls.read("0", AcpServedCallsTests.CALL, null, undefined, false, true);
    for (let index = 1; index <= Resources.acpMaximumPending; index++)
      calls.read(String(index), AcpServedCallsTests.CALL, null, undefined, false, true);
    const dropped = calls.heldOf("0");
    const second = calls.heldOf("1");
    calls.forget("1");
    calls.forget("0");
    const done = calls.read("1", { ...AcpServedCallsTests.CALL, status: "completed" }, null, undefined, false, true);
    const failed = calls.read("1", { status: "failed", rawOutput: "hunter2" }, null, undefined, false, true);

    Assert.isUndefined(dropped);
    Assert.areEqual(JSON.stringify(AcpServedCallsTests.CALL), JSON.stringify(second));
    Assert.isUndefined(calls.heldOf("1"));
    Assert.areEqual("browser_type", done.tool["title"]);
    Assert.isFalse(JSON.stringify(done.tool["rawInput"]).includes("hunter2"));
    Assert.areEqual(JSON.stringify({ status: "failed", title: "browser_type", rawOutput: Resources.typedCallFailed }), JSON.stringify(failed.tool));
  }

  @TestMethod
  public showsNoCompletedCallOnceItForgotAServedOne(): void {
    const calls = AcpServedCallsTests.following();
    for (let index = 0; index <= Resources.acpMaximumPending; index++)
      calls.note("browser_type", { reference: `e${index}`, text: "hunter2" });

    const done = AcpServedCallsTests.read(calls, { ...AcpServedCallsTests.CALL, rawInput: { reference: "e0", text: "hunter2" }, status: "completed" });

    Assert.areEqual("browser_type", done.tool["title"]);
  }

  @TestMethod
  public hidesARequestForAStepThatTypesAlsoWhenTheStepWasDroppedAndItsInputCantBeRead(): void {
    const calls = AcpServedCallsTests.following();
    AcpServedCallsTests.read(calls, { ...AcpServedCallsTests.CALL, title: "teamrun__browser_type" });
    const request = { title: "Types", rawInput: { ref: "e1", text: "hunter2" } };
    const typing = calls.hide("a", request, null, undefined);
    const other = calls.hide("b", request, null, undefined);

    Assert.isTrue(typing.isTyped);
    Assert.areEqual(Resources.unreadTypedInput, typing.endedInput);
    Assert.isFalse(JSON.stringify(typing.tool).includes("hunter2"));
    Assert.areEqual(JSON.stringify(request), JSON.stringify(other.tool));
  }

  @TestMethod
  public hidesAnUnnamedCallInANoteOnlyWhileTeamRunsToolsAreAtHand(): void {
    const calls = new AcpServedCalls();
    const before = calls.hide("a", AcpServedCallsTests.CALL, null, undefined);
    calls.expect();
    const titles = [calls.hide("a", AcpServedCallsTests.CALL, null, undefined), calls.hide("a", { title: "Reads", rawInput: {} }, null, undefined),
      calls.hide("a", { title: "Reads" }, null, undefined),
      calls.hide("a", AcpServedCallsTests.CALL, new AcpMcpTool("playwright", "browser_type"), undefined),
      calls.hide("a", AcpServedCallsTests.CALL, null, { title: "teamrun__browser_type" })].map(t => t.tool["title"]);

    Assert.areEqual("Types hunter2", before.tool["title"]);
    Assert.areEqual(JSON.stringify(["browser_type", "Reads", "Reads", "Types hunter2", "teamrun__browser_type"]), JSON.stringify(titles));
    Assert.isUndefined(calls.heldOf("a"));
  }

  @TestMethod
  public readsEveryCallAsBeforeWhenTheTurnHasNoneOfTeamRunsTools(): void {
    const calls = new AcpServedCalls();
    const keys = { title: "Types hunter2", rawInput: { terminal_id: "t1", keys: "hunter2" } };

    Assert.areEqual(JSON.stringify(AcpServedCallsTests.CALL), JSON.stringify(AcpServedCallsTests.read(calls, AcpServedCallsTests.CALL).tool));
    Assert.areEqual("terminal_write", AcpServedCallsTests.read(calls, { ...keys, status: "completed" }).tool["title"]);
  }

  private static sorted(tool: JsonObject): string {
    return JSON.stringify(Object.entries(tool).toSorted(([a], [b]) => a < b ? -1 : 1));
  }

  private static following(): AcpServedCalls {
    const calls = new AcpServedCalls();
    calls.follow();
    return calls;
  }

  private static read(calls: AcpServedCalls, tool: JsonObject, known?: JsonObject): AcpTypedCall {
    return calls.read("a", tool, null, known, false, true);
  }
}
