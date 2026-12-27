/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ActiveRun, type TurnDetail, TurnOutcome, TurnResult, WakeTurn } from "@noldova/teamrun.core";
import { DetailKind, ObservedSettings, SubAgent } from "@noldova/teamrun.protocol";
import { AcpChannel, AcpCommands, AcpTerminals, AcpTurn } from "@noldova/teamrun.providers";

import { HeldDelayTimer } from "../../fixtures/held-delay-timer.fixture.js";
import { HeldProcessStarter } from "../../fixtures/held-process-starter.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { SettledProcessTree } from "../../fixtures/settled-process-tree.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class AcpChannelTests {
  @TestMethod
  public async routesTheTurnTheAgentStartsByItsPromptIdAndWhatHasNoneToTheTurnStillRunning(): Promise<void> {
    const person = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    reply.decisions.push("yes");
    person.wakeTurn = new WakeTurn({});
    const woken = person.wakeTurn.follow(reply, new AbortController().signal);
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, new AbortController().signal, 1);
    const cancelled: string[] = [];
    const channel = AcpChannelTests.channel(turn, person, cancelled);
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);
    const idle = channel.whenIdle();

    await channel.onNotificationAsync("_x.ai/task_backgrounded", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_backgrounded", task_id: "t", command: "npm test" } }));
    await channel.onNotificationAsync("_x.ai/task_completed", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_completed", task_snapshot: { task_id: "t", exit_code: 0 },
      will_wake: true } }));
    await AcpChannelTests.chunkAsync(channel, "woken", { _meta: { promptId: "task-completed-t" } });
    await AcpChannelTests.chunkAsync(channel, "person", { _meta: { promptId: "p" } });
    await AcpChannelTests.chunkAsync(channel, "unmarked");
    await turn.finishAsync();
    await AcpChannelTests.chunkAsync(channel, "late", { _meta: { promptId: "p" } });
    await AcpChannelTests.chunkAsync(channel, "after");
    await channel.onNotificationAsync("_x.ai/session_notification", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "retry_state" } }));
    await channel.onNotificationAsync("_x.ai/session_notification", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "retry_state" }, _meta: { promptId: "task-completed-t" } }));
    const asked = await channel.onRequest("1", "session/request_permission", JsonReader.fromValue({ sessionId: "s", toolCall: { toolCallId: "c", title: "Run" },
      options: [{ optionId: "yes", name: "Allow", kind: "allow_once" }] }));
    const running = channel.isIdle;
    await channel.onNotificationAsync("_x.ai/session_notification", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "turn_completed", prompt_id: "task-completed-t" } }));
    const result = await woken;
    await idle;

    Assert.areEqual(JSON.stringify(["personunmarked"]), JSON.stringify(person.texts));
    Assert.areEqual(JSON.stringify(["wokenafter"]), JSON.stringify(reply.texts));
    Assert.areEqual(JSON.stringify({ outcome: { outcome: "selected", optionId: "yes" } }), JSON.stringify(asked));
    Assert.areEqual(1, reply.asks.length);
    Assert.isFalse(running);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(0, cancelled.length);
    Assert.isTrue(channel.isIdle);
  }

  @TestMethod
  @TestData("completed")
  @TestData("failed")
  public async takesAnEmptyFieldOfAStepAsOneThatWasntSent(ended: string): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.decisions.push("yes");
    const turn = new AcpTurn("agent", "Agent", "Agent tool", listener, new AbortController().signal, 1);
    const channel = AcpChannelTests.channel(turn, listener, [], undefined, undefined, new AcpTerminals(listener, "Agent", new HeldProcessStarter(), new HeldDelayTimer(1000),
      process.cwd(), () => ({}), null, new SettledProcessTree(), "linux"));
    const observed = new ObservedSettings("agent", null, null, null);
    const empty = { title: null, kind: null, status: null, content: null, locations: null };
    const sendAsync = (update: JsonObject): Promise<void> => AcpChannelTests.childAsync(channel, "s", update);
    const text = [{ type: "content", content: { type: "text", text: "ready" } }];
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);

    await sendAsync({ sessionUpdate: "tool_call", toolCallId: "e", kind: "edit", title: "Edit a.ts", status: "in_progress", locations: [{ path: "/w/a.ts" }] });
    await sendAsync({ sessionUpdate: "tool_call_update", toolCallId: "e", ...empty });
    await sendAsync({ sessionUpdate: "tool_call_update", toolCallId: "e", ...empty, status: ended });
    await sendAsync({ sessionUpdate: "tool_call", toolCallId: "n", ...empty });
    await sendAsync({ sessionUpdate: "tool_call", toolCallId: "d", ...empty, status: ended });
    await sendAsync({ sessionUpdate: "session_info_update", title: null });
    const answer = await channel.onRequest("p", "session/request_permission", JsonReader.fromValue({ sessionId: "s", toolCall: { toolCallId: "x", ...empty },
      options: [{ optionId: "yes", name: "Allow", kind: "allow_once" }] }));
    await AcpChannelTests.chunkAsync(channel, "after");
    await channel.onNotificationAsync("_x.ai/task_backgrounded", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_backgrounded", task_id: "t",
      tool_call_id: "b", command: "npm test" } }));
    await sendAsync({ sessionUpdate: "tool_call_update", toolCallId: "b", status: null, content: text });
    await sendAsync({ sessionUpdate: "tool_call_update", toolCallId: "b", content: null });
    await sendAsync({ sessionUpdate: "tool_call_update", toolCallId: "b", status: ended, content: null });
    await turn.finishAsync();
    await channel.endAsync();

    const shown = (id: string): string => JSON.stringify(listener.details.filter(t => t.providerItemId === `agent-tool-${id}`)
      .map(t => [t.text, JsonReader.fromValue(t.payload).readString("status")]));
    Assert.areEqual(JSON.stringify([["Edit a.ts", "in_progress"], ["Edit a.ts", "in_progress"], ["Edit a.ts", ended]]), shown("e"));
    const [first, again, last] = listener.details.filter(t => t.providerItemId === "agent-tool-e");
    const known = (detail: TurnDetail | undefined): string => {
      const payload = JsonReader.fromValue(detail?.payload ?? {});
      return JSON.stringify([detail?.kind, payload.readString("kind"), payload.readValue("locations")]);
    };
    Assert.areEqual(JSON.stringify([first?.kind, first?.payload]), JSON.stringify([again?.kind, again?.payload]).replace("tool_call_update", "tool_call"));
    Assert.areEqual(JSON.stringify([DetailKind.FileChange, "edit", [{ path: "/w/a.ts" }]]), known(first));
    Assert.areEqual(known(first), known(last));
    Assert.areEqual(JSON.stringify([["Agent tool", "pending"]]), shown("n"));
    Assert.areEqual(JSON.stringify([["Agent tool", ended]]), shown("d"));
    Assert.areEqual(JSON.stringify({ outcome: { outcome: "selected", optionId: "yes" } }), JSON.stringify(answer));
    Assert.areEqual("after", listener.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join("|"));
    Assert.areEqual(JSON.stringify([{ taskId: "t", text: "ready" }]), JSON.stringify(listener.taskOutputs));
  }

  @TestMethod
  public async stopsTheTurnTheAgentStartsWhenThePersonStopsItWhileItIsStillBeingSetUp(): Promise<void> {
    const person = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    const stop = new AbortController();
    person.wakeTurn = new WakeTurn({});
    const woken = person.wakeTurn.follow(reply, stop.signal);
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, new AbortController().signal, 1);
    const cancelled: string[] = [];
    const creating = Promise.withResolvers<void>();
    const created: { readonly target: WakeTurn; readonly signal: AbortSignal }[] = [];
    const channel = AcpChannelTests.channel(turn, person, cancelled, undefined, async (target, signal) => {
      created.push({ target, signal });
      await creating.promise;
      return new AcpTurn("agent", "Agent", "Agent tool", target, signal, 1);
    });
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);
    await channel.onNotificationAsync("_x.ai/task_completed", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_completed", task_snapshot: { task_id: "t", exit_code: 0 },
      will_wake: true } }));

    const waking = AcpChannelTests.chunkAsync(channel, "woken", { _meta: { promptId: "task-completed-t" } });
    await Wait.until(() => created.length === 1, "The woken turn was not created.");
    stop.abort();
    creating.resolve();
    await waking;
    await turn.finishAsync();
    await channel.endAsync();
    await woken;

    Assert.areEqual(JSON.stringify(["s"]), JSON.stringify(cancelled));
    Assert.isTrue(created[0]?.signal.aborted === true);
  }

  @TestMethod
  public async followsNoTaskWhenNoListenerTakesThem(): Promise<void> {
    const person = new RecordingTurnListener();
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, new AbortController().signal, 1);
    const channel = new AcpChannel(turn, null, new HeldDelayTimer(1000), 1000, t => Promise.resolve(new AcpTurn("agent", "Agent", "Agent tool", t, new AbortController().signal, 1)),
      () => undefined, (_, sessionId, observed) => new TurnResult(TurnOutcome.Completed, sessionId, observed, null), "Agent", () => Promise.resolve(),
      () => Promise.resolve(true), () => Promise.resolve(), 1000, new AcpCommands());
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);

    await channel.onNotificationAsync("_x.ai/task_backgrounded", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_backgrounded", task_id: "t", command: "npm test" } }));
    await turn.finishAsync();

    Assert.isTrue(channel.isIdle);
    Assert.areEqual(0, person.taskStarts.length);
  }

  @TestMethod
  public async cancelsTheTurnTheAgentStartsWhenNoReplyTakesItAndIgnoresTurnsItDidNotSay(): Promise<void> {
    const person = new RecordingTurnListener();
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, new AbortController().signal, 1);
    const cancelled: string[] = [];
    const channel = AcpChannelTests.channel(turn, person, cancelled);
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);

    await AcpChannelTests.chunkAsync(channel, "unsaid", { _meta: { promptId: "task-completed-x" } });
    await channel.onNotificationAsync("_x.ai/task_completed", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_completed", task_snapshot: { task_id: "x" },
      will_wake: true } }));
    const expecting = channel.isIdle;
    await AcpChannelTests.chunkAsync(channel, "refused", { _meta: { promptId: "task-completed-x" } });
    await turn.finishAsync();

    Assert.areEqual(JSON.stringify(["unsaid"]), JSON.stringify(person.texts));
    Assert.areEqual(JSON.stringify(["x"]), JSON.stringify(person.wakes.map(t => t.taskId)));
    Assert.areEqual(JSON.stringify(["s"]), JSON.stringify(cancelled));
    Assert.isFalse(expecting);
    Assert.isTrue(channel.isIdle);
  }

  @TestMethod
  @TestData("a command", true)
  @TestData("a command", false)
  @TestData("a sub-agent", true)
  @TestData("a sub-agent", false)
  public async saysWhetherTheTurnTheAgentStartsFollowsAStop(ended: string, isStopped: boolean): Promise<void> {
    const person = new RecordingTurnListener();
    const run = new ActiveRun("asked");
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, run.signal, 1);
    const channel = AcpChannelTests.channel(turn, person, []);
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);
    if (ended === "a sub-agent")
      await AcpChannelTests.endSubAgentAsync(channel);
    else
      await AcpChannelTests.endCommandAsync(channel, "t");

    if (isStopped)
      run.cancel();
    await turn.finishAsync();
    run.close();
    await AcpChannelTests.chunkAsync(channel, "woken", { _meta: { promptId: ended === "a sub-agent" ? "subagent-completed-a1" : "task-completed-t" } });

    Assert.areEqual(JSON.stringify([[ended === "a sub-agent" ? "a1" : "t", isStopped, ended === "a sub-agent"]]),
      JSON.stringify(person.wakes.map(t => [t.taskId, t.followsStop, t.isSubAgent])));
  }

  @TestMethod
  @TestData("a command", "task-completed-t")
  @TestData("a sub-agent", "subagent-completed-a1")
  public async showsNothingOfATurnNoReplyTakesInTheStoppedReplyThatStillEnds(ended: string, promptId: string): Promise<void> {
    const person = new RecordingTurnListener();
    const run = new ActiveRun("asked");
    const cancelled: string[] = [];
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, run.signal, 1);
    const channel = AcpChannelTests.channel(turn, person, cancelled);
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);
    await AcpChannelTests.chunkAsync(channel, "asked ", { _meta: { promptId: "p" } });
    if (ended === "a sub-agent")
      await AcpChannelTests.endSubAgentAsync(channel);
    else
      await AcpChannelTests.endCommandAsync(channel, "t");
    run.cancel();

    await AcpChannelTests.chunkAsync(channel, "refused first ", { _meta: { promptId } });
    await AcpChannelTests.chunkAsync(channel, "refused next ", { _meta: { promptId } });
    await AcpChannelTests.chunkAsync(channel, "last", { _meta: { promptId: "p" } });
    await AcpChannelTests.updateAsync(channel, "turn_completed", { prompt_id: promptId });
    await AcpChannelTests.chunkAsync(channel, "refused late", { _meta: { promptId } });
    await turn.finishAsync();

    Assert.areEqual("asked last", person.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(String.empty));
    Assert.areEqual(JSON.stringify([true]), JSON.stringify(person.wakes.map(t => t.followsStop)));
    Assert.areEqual("s", cancelled.join(","));
    Assert.isTrue(channel.isIdle);
  }

  @TestMethod
  public async saysATurnTheAgentStartsFollowsAStopOnlyWhenTheTurnRightBeforeItWasStopped(): Promise<void> {
    const person = new RecordingTurnListener();
    const run = new ActiveRun("asked");
    const runs = [new ActiveRun("first"), new ActiveRun("second"), new ActiveRun("third")];
    const cancelled: string[] = [];
    const replies = [new RecordingTurnListener(), new RecordingTurnListener(), new RecordingTurnListener()];
    person.wakeTurns.push(...replies.map(() => new WakeTurn({})));
    const woken = person.wakeTurns.map((t, index) => t.follow(replies[index]!, runs[index]!.signal));
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, run.signal, 1);
    const channel = AcpChannelTests.channel(turn, person, cancelled, undefined,
      (target, signal) => Promise.resolve(new AcpTurn("agent", "Agent", "Agent tool", target, signal, 1)));
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);
    run.cancel();
    await turn.finishAsync();

    for (const [index, id] of ["first", "second", "third"].entries()) {
      await AcpChannelTests.endCommandAsync(channel, id);
      await AcpChannelTests.chunkAsync(channel, id, { _meta: { promptId: `task-completed-${id}` } });
      if (id === "second")
        runs[index]!.cancel();
      await AcpChannelTests.updateAsync(channel, "turn_completed", { prompt_id: `task-completed-${id}` });
      await woken[index];
      runs[index]!.close();
    }

    Assert.areEqual(JSON.stringify([["first", true], ["second", false], ["third", true]]), JSON.stringify(person.wakes.map(t => [t.taskId, t.followsStop])));
    Assert.areEqual(JSON.stringify([["first"], ["second"], ["third"]]), JSON.stringify(replies.map(t => t.texts)));
    Assert.areEqual("s", cancelled.join(","));
  }

  @TestMethod
  public async staysBusyUntilTheTurnTheAgentStartsHasSwitchedItsModeAndEnded(): Promise<void> {
    const person = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    person.wakeTurn = new WakeTurn({});
    const woken = person.wakeTurn.follow(reply, new AbortController().signal);
    const switched = Promise.withResolvers<string | null>();
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, new AbortController().signal, 1);
    const channel = AcpChannelTests.channel(turn, person, [], undefined, t => {
      const wake = new AcpTurn("agent", "Agent", "Agent tool", t, new AbortController().signal, 1);
      wake.switchingMode(switched.promise);
      return Promise.resolve(wake);
    });
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);
    await channel.onNotificationAsync("_x.ai/task_backgrounded", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_backgrounded", task_id: "t", command: "npm test" } }));
    await turn.finishAsync();
    const idle = channel.whenIdle();

    await channel.onNotificationAsync("_x.ai/task_completed", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_completed", task_snapshot: { task_id: "t", exit_code: 0 },
      will_wake: true } }));
    await AcpChannelTests.chunkAsync(channel, "woken", { _meta: { promptId: "task-completed-t" } });
    await AcpChannelTests.updateAsync(channel, "turn_completed", { prompt_id: "task-completed-t" });
    const switching = channel.isIdle;
    switched.resolve(null);
    const result = await woken;
    await idle;

    Assert.isFalse(switching);
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify(["woken"]), JSON.stringify(reply.texts));
    Assert.isTrue(channel.isIdle);
  }

  @TestMethod
  public async keepsABackgroundSubAgentPastItsTurnAndWakesTheChatWithItsResult(): Promise<void> {
    const person = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    person.wakeTurn = new WakeTurn({});
    const woken = person.wakeTurn.follow(reply, new AbortController().signal);
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, new AbortController().signal, 1);
    const channel = AcpChannelTests.channel(turn, person, []);
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);
    await AcpChannelTests.spawnAsync(channel, "a", "Read notes", true);
    await AcpChannelTests.spawnAsync(channel, "b", "Check links", true);
    await AcpChannelTests.spawnAsync(channel, "f", "Look around", false);
    await AcpChannelTests.updateAsync(channel, "subagent_spawned", { subagent_id: "a1", child_session_id: "ac", description: "Read notes" });
    await AcpChannelTests.updateAsync(channel, "subagent_spawned", { subagent_id: "f1", child_session_id: "fc", description: "Look around" });
    await AcpChannelTests.childAsync(channel, "ac", { sessionUpdate: "tool_call", toolCallId: "r", kind: "read", title: "Read notes.txt" });

    await turn.finishAsync();
    const idle = channel.whenIdle();
    await AcpChannelTests.updateAsync(channel, "subagent_spawned", { child_session_id: "bc", description: "Check links" });
    await AcpChannelTests.childAsync(channel, "ac", { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Reading" } });
    await AcpChannelTests.childAsync(channel, "ac", { sessionUpdate: "tool_call_update", toolCallId: "r", status: "completed" });
    await AcpChannelTests.childAsync(channel, "other", { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "stray" } });
    await AcpChannelTests.updateAsync(channel, "subagent_progress", { child_session_id: "ac", tool_call_count: 1 });
    await AcpChannelTests.updateAsync(channel, "subagent_progress", { child_session_id: "fc", tool_call_count: 1 });
    await AcpChannelTests.updateAsync(channel, "retry_state", {});
    await channel.onNotificationAsync("_x.ai/session_notification", JsonReader.fromValue({ sessionId: "s", update: {} }));
    await channel.onNotificationAsync("session/update", JsonReader.fromValue({ sessionId: "s" }));
    person.decisions.push("yes");
    const asked = await Promise.all(["ac", "fc"].map(t => channel.onRequest(t, "session/request_permission", JsonReader.fromValue({ sessionId: "s",
      toolCall: { toolCallId: `${t}-w`, kind: "edit", title: "Write notes", _meta: { "x.ai/requestingSessionId": t } },
      options: [{ optionId: "yes", name: "Allow", kind: "allow_once" }] }))));
    await AcpChannelTests.updateAsync(channel, "subagent_finished", { child_session_id: "bc", status: "failed", error: "No links", will_wake: false });
    const running = channel.isIdle;
    await AcpChannelTests.updateAsync(channel, "subagent_finished", { child_session_id: "ac", status: "completed", output: "First line", will_wake: true });
    const expecting = channel.isIdle;
    await AcpChannelTests.chunkAsync(channel, "It said: First line", { _meta: { promptId: "subagent-completed-a1" } });
    await AcpChannelTests.updateAsync(channel, "turn_completed", { prompt_id: "subagent-completed-a1" });
    const result = await woken;
    await idle;

    const read = SubAgent.fromJson(AcpChannelTests.rowsOf(person, "agent-tool-a").at(-1)!.payload);
    const tool = person.details.filter(t => t.providerItemId === "agent-tool-ac:r").at(-1)!;
    Assert.areEqual(JSON.stringify([["a1", "Read notes", "a"]]), JSON.stringify(person.taskStarts.map(t => [t.taskId, t.command, t.subAgentId])));
    Assert.areEqual(JSON.stringify([["a1", "Completed"]]), JSON.stringify(person.taskEnds.map(t => [t.taskId, t.status])));
    Assert.areEqual(JSON.stringify([["a1", "Read notes"]]), JSON.stringify(person.wakes.map(t => [t.taskId, t.command])));
    Assert.areEqual(JSON.stringify(["Completed", "Stopped", "Stopped"]), JSON.stringify(["a", "b", "f"].map(t => AcpChannelTests.statusOf(person, `agent-tool-${t}`))));
    Assert.areEqual(JSON.stringify(["First line", 1]), JSON.stringify([read.summary, read.toolUses]));
    Assert.areEqual(JSON.stringify(["Read notes.txt", "Reading", "Read notes.txt"]),
      JSON.stringify(person.details.filter(t => t.parentItemId === "agent-tool-a").map(t => t.text)));
    Assert.areEqual("completed", (tool.payload as JsonObject)["status"]);
    Assert.isFalse(person.texts.some(t => t.includes("stray") || t.includes("It said")));
    Assert.areEqual(JSON.stringify([{ outcome: { outcome: "selected", optionId: "yes" } }, { outcome: { outcome: "cancelled" } }]), JSON.stringify(asked));
    Assert.areEqual(1, person.asks.length);
    Assert.areEqual(JSON.stringify(["It said: First line"]), JSON.stringify(reply.texts));
    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.isFalse(running);
    Assert.isFalse(expecting);
    Assert.isTrue(channel.isIdle);
  }

  @TestMethod
  public async stopsAKeptSubAgentThroughTheAgentAndEndsItItselfWhenTheAgentHasNoneToStop(): Promise<void> {
    const person = new RecordingTurnListener();
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, new AbortController().signal, 1);
    const answers = [true, false, false];
    const cancelled: string[] = [];
    const channel = AcpChannelTests.channel(turn, person, [], t => {
      cancelled.push(t);
      return t === "d" ? Promise.reject(new Error("Gone")) : Promise.resolve(answers.shift()!);
    });
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);
    for (const id of ["a", "b", "c", "d", "e"])
      await AcpChannelTests.spawnAsync(channel, id, `Agent ${id}`, true);
    for (const id of ["a", "b", "c", "d"])
      await AcpChannelTests.updateAsync(channel, "subagent_spawned", { subagent_id: id, child_session_id: `${id}c`, description: `Agent ${id}` });
    await turn.finishAsync();
    const stopOf = (id: string): Promise<void> => person.taskStarts.find(t => t.taskId === id)!.stop();

    await stopOf("a");
    const stopping = AcpChannelTests.statusOf(person, "agent-tool-a");
    await AcpChannelTests.updateAsync(channel, "subagent_finished", { child_session_id: "ac", status: "cancelled", will_wake: false });
    await stopOf("b");
    await AcpChannelTests.updateAsync(channel, "subagent_finished", { child_session_id: "cc", status: "completed", output: "Done" });
    await stopOf("c");
    await channel.stopTasks();
    const running = channel.isIdle;
    await channel.endAsync();

    Assert.areEqual("Running", stopping);
    Assert.areEqual(JSON.stringify(["a", "b", "c", "d"]), JSON.stringify(cancelled));
    Assert.areEqual(JSON.stringify(["Stopped", "Stopped", "Completed", "Stopped", "Stopped"]),
      JSON.stringify(["a", "b", "c", "d", "e"].map(t => AcpChannelTests.statusOf(person, `agent-tool-${t}`))));
    Assert.areEqual(JSON.stringify([["a", "Stopped"], ["b", "Stopped"], ["c", "Completed"], ["d", "Stopped"]]),
      JSON.stringify(person.taskEnds.map(t => [t.taskId, t.status])));
    Assert.areEqual(0, person.wakes.length);
    Assert.isFalse(running);
    Assert.isTrue(channel.isIdle);
  }

  @TestMethod
  public async cancelsEachKeptSubAgentWhenThePersonStopsTheTurnAndClosesOnceTheAgentHasAnsweredEachCancel(): Promise<void> {
    const person = new RecordingTurnListener();
    const stop = new AbortController();
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, stop.signal, 1);
    const answers = [Promise.withResolvers<boolean>(), Promise.withResolvers<boolean>()];
    const cancelled: string[] = [];
    const channel = AcpChannelTests.channel(turn, person, [], t => {
      cancelled.push(t);
      return answers[cancelled.length - 1]!.promise;
    });
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);
    for (const id of ["a", "b"]) {
      await AcpChannelTests.spawnAsync(channel, id, `Agent ${id}`, true);
      await AcpChannelTests.updateAsync(channel, "subagent_spawned", { subagent_id: id, child_session_id: `${id}c`, description: `Agent ${id}` });
    }

    stop.abort();
    await turn.finishAsync();
    const idle = channel.whenIdle();
    const stopped = JSON.stringify(["a", "b"].map(t => AcpChannelTests.statusOf(person, `agent-tool-${t}`)));
    answers[0]!.resolve(true);
    await AcpChannelTests.updateAsync(channel, "subagent_finished", { child_session_id: "ac", status: "cancelled", will_wake: true });
    await Promise.resolve();
    const waiting = channel.isIdle;
    answers[1]!.reject(new Error("Gone"));
    await idle;

    Assert.areEqual(JSON.stringify(["a", "b"]), JSON.stringify(cancelled));
    Assert.areEqual(JSON.stringify(["Stopped", "Stopped"]), stopped);
    Assert.areEqual(JSON.stringify([["a", "Stopped"], ["b", "Stopped"]]), JSON.stringify(person.taskEnds.map(t => [t.taskId, t.status])));
    Assert.areEqual(0, person.wakes.length);
    Assert.isFalse(waiting);
    Assert.isTrue(channel.isIdle);
  }

  @TestMethod
  @TestData("completed")
  @TestData("failed")
  public async withdrawsACommandsOfferOnceItsEndIsReported(status: string): Promise<void> {
    const person = new RecordingTurnListener();
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, new AbortController().signal, 1);
    const channel = AcpChannelTests.channel(turn, person, []);
    const observed = new ObservedSettings("agent", null, null, null);
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);

    await AcpChannelTests.childAsync(channel, "s", { sessionUpdate: "tool_call", toolCallId: "c", title: "npm test", kind: "execute", status: "pending" });
    await AcpChannelTests.childAsync(channel, "s", { sessionUpdate: "tool_call_update", toolCallId: "c", status: "in_progress", rawOutput: { type: "Bash" } });
    const before = person.settledCommands.length;
    await AcpChannelTests.childAsync(channel, "s", { sessionUpdate: "tool_call_update", toolCallId: "c", status });
    await turn.finishAsync();

    Assert.areEqual(0, before);
    Assert.areEqual("c", person.settledCommands.join(","));
    Assert.areEqual(JSON.stringify([status]), JSON.stringify(person.settledAfter.map(t => JsonReader.fromValue(t?.payload ?? {}).toJson()["status"])));
  }

  @TestMethod
  public async offersACommandToTheReplyThatRunsItThePersonsOrTheOneTheAgentStarted(): Promise<void> {
    const person = new RecordingTurnListener();
    const reply = new RecordingTurnListener();
    person.wakeTurn = new WakeTurn({});
    const woken = person.wakeTurn.follow(reply, new AbortController().signal);
    const turn = new AcpTurn("agent", "Agent", "Agent tool", person, new AbortController().signal, 1);
    const channel = AcpChannelTests.channel(turn, person, []);
    const observed = new ObservedSettings("agent", null, null, null);
    const runAsync = (id: string, promptId: string): Promise<void> => channel.onNotificationAsync("session/update", JsonReader.fromValue({ sessionId: "s",
      update: { sessionUpdate: "tool_call_update", toolCallId: id, status: "in_progress", rawOutput: { type: "Bash" } }, _meta: { promptId } }));
    await turn.beginAsync("s", false, observed);
    channel.follow("s", observed);

    await runAsync("asked", "p");
    await channel.onNotificationAsync("_x.ai/task_backgrounded", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_backgrounded", task_id: "t",
      tool_call_id: "asked", command: "npm test" } }));
    await turn.finishAsync();
    await channel.onNotificationAsync("_x.ai/task_completed", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_completed", task_snapshot: { task_id: "t", exit_code: 0 },
      will_wake: true } }));
    await AcpChannelTests.chunkAsync(channel, "woken", { _meta: { promptId: "task-completed-t" } });
    await runAsync("later", "task-completed-t");
    await channel.endAsync();
    await woken;

    Assert.areEqual("asked", person.movables.map(t => t.toolUseId).join(","));
    Assert.areEqual("asked", person.settledCommands.join(","));
    Assert.areEqual("later", reply.movables.map(t => t.toolUseId).join(","));
    Assert.areEqual("later", reply.settledCommands.join(","));
  }

  private static channel(turn: AcpTurn, listener: RecordingTurnListener, cancelled: string[],
    cancelSubAgent: (subAgentId: string) => Promise<boolean> = () => Promise.resolve(true),
    createTurn: (wake: WakeTurn, signal: AbortSignal) => Promise<AcpTurn> = t => Promise.resolve(new AcpTurn("agent", "Agent", "Agent tool", t, new AbortController().signal, 1)),
    terminals: AcpTerminals | null = null): AcpChannel {
    return new AcpChannel(turn, listener, new HeldDelayTimer(1000), 1000, createTurn,
      t => cancelled.push(t), (_, sessionId, observed) => new TurnResult(TurnOutcome.Completed, sessionId, observed, null), "Agent",
      () => Promise.resolve(), cancelSubAgent, () => Promise.resolve(), 1000, new AcpCommands(), terminals);
  }

  private static async endSubAgentAsync(channel: AcpChannel): Promise<void> {
    await AcpChannelTests.spawnAsync(channel, "a", "Read notes", true);
    await AcpChannelTests.updateAsync(channel, "subagent_spawned", { subagent_id: "a1", child_session_id: "ac", description: "Read notes" });
    await AcpChannelTests.updateAsync(channel, "subagent_finished", { child_session_id: "ac", status: "completed", output: "First line", will_wake: true });
  }

  private static async endCommandAsync(channel: AcpChannel, taskId: string): Promise<void> {
    await channel.onNotificationAsync("_x.ai/task_backgrounded", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_backgrounded", task_id: taskId,
      command: "npm test" } }));
    await channel.onNotificationAsync("_x.ai/task_completed", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "task_completed",
      task_snapshot: { task_id: taskId, exit_code: 0 }, will_wake: true } }));
  }

  private static async spawnAsync(channel: AcpChannel, id: string, description: string, background: boolean): Promise<void> {
    await channel.onNotificationAsync("session/update", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call", toolCallId: id, title: "spawn_subagent",
      rawInput: { description, prompt: "Go", background }, _meta: { "x.ai/tool": { name: "spawn_subagent" } } } }));
    if (background)
      await channel.onNotificationAsync("session/update", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "tool_call_update", toolCallId: id, status: "completed" } }));
  }

  private static updateAsync(channel: AcpChannel, kind: string, update: JsonObject): Promise<void> {
    return channel.onNotificationAsync("_x.ai/session_notification", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: kind, ...update } }));
  }

  private static childAsync(channel: AcpChannel, sessionId: string, update: JsonObject): Promise<void> {
    return channel.onNotificationAsync("session/update", JsonReader.fromValue({ sessionId, update }));
  }

  private static rowsOf(listener: RecordingTurnListener, itemId: string): TurnDetail[] {
    return listener.details.filter(t => t.kind === DetailKind.SubAgent && t.providerItemId === itemId);
  }

  private static statusOf(listener: RecordingTurnListener, itemId: string): string {
    return SubAgent.fromJson(AcpChannelTests.rowsOf(listener, itemId).at(-1)!.payload).status;
  }

  private static chunkAsync(channel: AcpChannel, text: string, extra: JsonObject = {}): Promise<void> {
    return channel.onNotificationAsync("session/update", JsonReader.fromValue({ sessionId: "s", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } }, ...extra }));
  }
}
