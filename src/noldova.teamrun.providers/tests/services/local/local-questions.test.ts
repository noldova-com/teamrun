/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { TurnOutcome } from "@noldova/teamrun.core";
import { QuestionAnswer } from "@noldova/teamrun.protocol";

import { LocalSession } from "../../../src/services/local/local-session.js";
import { SharedChat } from "../../fixtures/shared-chat.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class LocalQuestionsTests {
  private static readonly TARGET: Readonly<Record<string, unknown>> = { question: "Which target?", header: "Target",
    options: [{ label: "Staging", description: "For the team" }, { label: "Production" }], multiple: true };

  @TestMethod
  @TestData("ask")
  @TestData("read-only")
  @TestData("plan")
  @TestData("allow-all")
  public async asksThePersonInEveryModeAndGivesTheModelTheAnswersAsync(mode: string): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("ask_person",
      { questions: [LocalQuestionsTests.TARGET, { question: "Release name?" }, { question: "When?", options: [{ label: "Now" }] }, { question: "Why?" }] }), { text: "Done." });
    chat.listener.answers.push([new QuestionAnswer("3", ["Now"], "or tomorrow"), new QuestionAnswer("1", ["Staging", "Production"], null), new QuestionAnswer("2", [], "Atlas")]);

    const result = await chat.runAsync([], { mode });

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(JSON.stringify(["ask_person"]), JSON.stringify(chat.listener.questionAsks.map(t => t.nativeKind)));
    Assert.areEqual(JSON.stringify([
      { id: "1", header: "Target", text: "Which target?", options: [{ label: "Staging", description: "For the team" }, { label: "Production", description: "" }],
        multiple: true, other: true, secret: false },
      { id: "2", header: "", text: "Release name?", options: [], multiple: false, other: true, secret: false },
      { id: "3", header: "", text: "When?", options: [{ label: "Now", description: "" }], multiple: false, other: true, secret: false },
      { id: "4", header: "", text: "Why?", options: [], multiple: false, other: true, secret: false }
    ]), JSON.stringify(chat.listener.questionAsks[0]?.questions.map(t => t.toJson())));
    Assert.areEqual(JSON.stringify({ answers: [
      { question: "Which target?", answered: true, chosen: ["Staging", "Production"], written: null },
      { question: "Release name?", answered: true, chosen: [], written: "Atlas" },
      { question: "When?", answered: true, chosen: ["Now"], written: "or tomorrow" },
      { question: "Why?", answered: false }
    ] }), chat.toldAt(1));
    Assert.areEqual(0, chat.listener.asks.length);
  }

  @TestMethod
  public async tellsTwoChoicesApartFromOneNamedLikeBothAsync(): Promise<void> {
    const questions = [{ question: "Which steps?", options: [{ label: "Build" }, { label: "Test" }, { label: "Build; Test" }], multiple: true }];
    await using chat = await SharedChat.startAsync(SharedChat.call("ask_person", { questions }), SharedChat.call("ask_person", { questions }), { text: "Done." });
    chat.listener.answers.push([new QuestionAnswer("1", ["Build", "Test"], null)], [new QuestionAnswer("1", ["Build; Test"], null)]);

    await chat.runAsync([]);

    Assert.areEqual(JSON.stringify([["Build", "Test"], ["Build; Test"]]),
      JSON.stringify([1, 2].map(t => JsonReader.parse(chat.toldAt(t)).readObjectArray("answers")[0]?.readStringArray("chosen"))));
  }

  @TestMethod
  public async tellsTheModelToDecideWhenThePersonSkipsItsQuestionsAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("ask_person", { questions: [LocalQuestionsTests.TARGET] }), { text: "Staging, then." });
    chat.listener.answers.push(null);

    const result = await chat.runAsync([]);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual("The person skipped your questions. Decide by yourself and say what you decided.", chat.toldAt(1));
  }

  @TestMethod
  @TestData("{}", "questions")
  @TestData("{\"questions\":[]}", "Give at least one question")
  @TestData("{\"questions\":[{\"question\":\" \"}]}", "question")
  @TestData("{\"questions\":[{\"question\":\"Which?\",\"options\":[\"A\"]}]}", "options")
  @TestData("{\"questions\":[{\"question\":\"Which?\",\"options\":[{\"label\":\"A\"},{\"label\":\"A\"}]}]}", "option")
  public async tellsTheModelWhatItsQuestionsMissAndAsksThePersonNothingAsync(input: string, told: string): Promise<void> {
    await using chat = await SharedChat.startAsync({ calls: [{ name: "ask_person", arguments: JSON.parse(input) }] }, { text: "Done." });

    const result = await chat.runAsync([]);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(0, chat.listener.questionAsks.length);
    Assert.isTrue(chat.toldAt(1).includes(told), chat.toldAt(1));
  }

  @TestMethod
  public async endsTheReplyWhenItIsStoppedWhileItsQuestionsWaitAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("ask_person", { questions: [LocalQuestionsTests.TARGET] }), { text: "Too late." });
    const held = Promise.withResolvers<readonly QuestionAnswer[] | null>();
    chat.listener.heldAnswer = held.promise;
    const stop = new AbortController();

    const running = chat.runAsync([], { signal: stop.signal });
    await Wait.untilOrSettled(() => chat.listener.questionAsks.length === 1, running);
    chat.listener.signals.at(-1)?.addEventListener("abort", () => held.reject(new Error("Stopped.")));
    stop.abort();
    const result = await running;

    Assert.areEqual(TurnOutcome.Interrupted, result.outcome);
    Assert.areEqual(1, chat.server.bodies.length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async givesEveryCallAResultWhenAReplyThatEndedAtItsQuestionsIsResumedAsync(isLeftAtTheWait: boolean): Promise<void> {
    const ask = { name: "ask_person", arguments: { questions: [LocalQuestionsTests.TARGET] } };
    await using chat = await SharedChat.startAsync({ calls: [{ name: "list_files", arguments: {} }, ask, ask] }, { text: "Staging, then." }, { text: "Bye." });
    writeFileSync(chat.directory.resolve("seen.txt"), "seen");
    const held = Promise.withResolvers<readonly QuestionAnswer[] | null>();
    chat.listener.heldAnswer = held.promise;
    const stop = new AbortController();

    const running = chat.runAsync([], { signal: stop.signal });
    await Wait.untilOrSettled(() => chat.listener.questionAsks.length === 1, running);
    const atTheWait = chat.sessions();
    chat.listener.signals.at(-1)?.addEventListener("abort", () => held.reject(new Error("Stopped.")));
    stop.abort();
    const stopped = await running;
    if (isLeftAtTheWait)
      writeFileSync(chat.models.resolve("local-sessions", `${String(stopped.nativeSessionId)}.json`), atTheWait);
    const resumed = await chat.runAsync([], { resume: stopped.nativeSessionId });
    const again = await chat.runAsync([], { resume: stopped.nativeSessionId });

    const unfinished = "No result: the reply ended before this call did. What it does may be done, or done in part.";
    const results = [["user", null, "Go."], ["assistant", null, ""], ["tool", "call-1-0", "seen.txt"], ["tool", "call-1-1", unfinished], ["tool", "call-1-2", unfinished],
      ["user", null, "Go."]];
    Assert.areEqual(JSON.stringify([TurnOutcome.Completed, TurnOutcome.Completed]), JSON.stringify([resumed.outcome, again.outcome]));
    Assert.areEqual(JSON.stringify([results, [...results, ["assistant", null, "Staging, then."], ["user", null, "Go."]]]),
      JSON.stringify([1, 2].map(t => chat.server.messages(t).map(m => [m["role"], m["tool_call_id"] ?? null, m["content"]]))));
  }

  @TestMethod
  public async keepsTheMessageAfterAnUnfinishedCallThroughACompactionAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "Noted." });
    mkdirSync(chat.models.resolve("local-sessions"), { recursive: true });
    const file = chat.models.resolve("local-sessions", "left.json");
    const call = { id: "call-a", type: "function", function: { name: "ask_person", arguments: "{}" } };
    writeFileSync(file, JSON.stringify([{ role: "user", content: "x".repeat(4000), teamrun_turn_id: "one" }, { role: "assistant", content: "", tool_calls: [call] },
      { role: "user", content: "Go on.", teamrun_turn_id: "two" }]));

    LocalSession.compact(file, "All of it.", 100, "So far:");

    Assert.areEqual(JSON.stringify([["system", "So far:\n\nAll of it."], ["user", "Go on."]]),
      JSON.stringify(LocalSession.load(file).map(t => [t.role, t.plainText])));
  }

  @TestMethod
  public async keepsTheImagesOfAResultWithItsTurnInASessionWithoutTurnIdsAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "Noted." });
    mkdirSync(chat.models.resolve("local-sessions"), { recursive: true });
    const file = chat.models.resolve("local-sessions", "older.json");
    const call = { id: "call-a", type: "function", function: { name: "look", arguments: "{}" } };
    const turn = [{ role: "user", content: "x".repeat(4000) }, { role: "assistant", content: "", tool_calls: [call] },
      { role: "tool", content: "A picture.", tool_call_id: "call-a" }, { role: "user", content: "The picture." }];
    writeFileSync(file, JSON.stringify(turn));

    LocalSession.compact(file, "All of it.", 100, "So far:");
    const short = LocalSession.load(file).map(t => t.role);
    writeFileSync(file, JSON.stringify(turn));
    LocalSession.compact(file, "All of it.", 10_000, "So far:");

    Assert.areEqual(JSON.stringify([["system"], ["system", "user", "assistant", "tool", "user"]]),
      JSON.stringify([short, LocalSession.load(file).map(t => t.role)]));
  }
}
