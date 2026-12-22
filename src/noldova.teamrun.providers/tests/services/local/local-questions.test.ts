/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { TurnOutcome } from "@noldova/teamrun.core";
import { QuestionAnswer } from "@noldova/teamrun.protocol";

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
    Assert.areEqual("Which target?\nChosen: Staging; Production\n\nRelease name?\nIn their own words: Atlas\n\n" +
      "When?\nChosen: Now\nIn their own words: or tomorrow\n\nWhy?\nNot answered.", chat.toldAt(1));
    Assert.areEqual(0, chat.listener.asks.length);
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
}
