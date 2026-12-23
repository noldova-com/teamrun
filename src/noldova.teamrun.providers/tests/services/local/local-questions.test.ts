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
import { ApprovalQuestion, QuestionAnswer, QuestionOption } from "@noldova/teamrun.protocol";

import { LocalAnswersResult } from "../../../src/models/local-answers-result.js";
import { LocalSession } from "../../../src/services/local/local-session.js";
import { SharedChat } from "../../fixtures/shared-chat.fixture.js";
import { SharedMcpAnswers } from "../../fixtures/shared-mcp-answers.fixture.js";
import { StdioMcpServer } from "../../fixtures/stdio-mcp-server.fixture.js";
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
  @TestData(false)
  @TestData(true)
  public async givesThePictureThatCameBeforeTheQuestionsWhenTheReplyIsResumedAsync(isLeftAtTheWait: boolean): Promise<void> {
    const ask = { name: "ask_person", arguments: { questions: [LocalQuestionsTests.TARGET] } };
    await using chat = await SharedChat.startAsync({ calls: [{ name: "mcp__notes__picture", arguments: {} }, ask] }, { text: "Seen." });
    chat.server.tell("GET", "/props", { default_generation_settings: { n_ctx: 32768 }, modalities: { vision: true } });
    const servers = [StdioMcpServer.definitionOf("notes", chat.record)];
    const held = Promise.withResolvers<readonly QuestionAnswer[] | null>();
    chat.listener.heldAnswer = held.promise;
    const stop = new AbortController();

    const running = chat.runAsync(servers, { mode: "allow-all", signal: stop.signal });
    await Wait.untilOrSettled(() => chat.listener.questionAsks.length === 1, running);
    const atTheWait = chat.sessions();
    chat.listener.signals.at(-1)?.addEventListener("abort", () => held.reject(new Error("Stopped.")));
    stop.abort();
    const stopped = await running;
    if (isLeftAtTheWait)
      writeFileSync(chat.models.resolve("local-sessions", `${String(stopped.nativeSessionId)}.json`), atTheWait);
    await chat.runAsync(servers, { mode: "allow-all", resume: stopped.nativeSessionId });

    const sent = chat.server.messages(1);
    Assert.areEqual(JSON.stringify(["user", "assistant", "tool", "tool", "user", "user"]), JSON.stringify(sent.map(t => t["role"])));
    Assert.isTrue(String(sent[2]?.["content"]).includes("[image: shown in the next message]"), String(sent[2]?.["content"]));
    Assert.isTrue(JSON.stringify(sent[4]).includes(SharedMcpAnswers.PICTURE), JSON.stringify(sent[4]).slice(0, 300));
  }

  @TestMethod
  public async tellsOfACommandThatEndedMeanwhileInsideTheAnswersAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("run_command", { command: "echo begun; wait go; echo finished", background: true }),
      SharedChat.call("ask_person", { questions: [{ question: "Release name?" }] }), { text: "Done." });
    chat.starter.playsCommands = true;
    const held = Promise.withResolvers<readonly QuestionAnswer[] | null>();
    chat.listener.heldAnswer = held.promise;

    const running = chat.runAsync([], { mode: "allow-all" });
    await Wait.untilOrSettled(() => chat.listener.questionAsks.length === 1, running);
    chat.starter.signal("go");
    await Wait.untilOrSettled(() => chat.listener.taskEnds.length === 1, running);
    held.resolve([new QuestionAnswer("1", [], "Atlas")]);
    await running;

    const told = JsonReader.parse(chat.toldAt(2));
    Assert.areEqual(JSON.stringify(["Atlas"]), JSON.stringify(told.readObjectArray("answers").map(t => t.readString("written"))));
    const notes = told.readStringArray("notes");
    Assert.areEqual(1, notes.length);
    Assert.isTrue(notes[0]?.includes("finished\n[exit code 0]") === true, notes[0]);
  }

  @TestMethod
  public async shortensALongAnswerAndKeepsTheOthersAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync(SharedChat.call("ask_person", { questions: [{ question: "What happened?" }, { question: "Release name?" }] }),
      { text: "Done." });
    chat.server.tell("GET", "/props", { default_generation_settings: { n_ctx: 4096 } });
    chat.listener.answers.push([new QuestionAnswer("1", [], `First\n${"\"quoted\"\n".repeat(3000)}last`), new QuestionAnswer("2", [], "Atlas")]);

    await chat.runAsync([]);

    const told = chat.toldAt(1);
    const [long, short] = JsonReader.parse(told).readObjectArray("answers").map(t => t.readString("written"));
    Assert.isTrue(told.length <= 4096, String(told.length));
    Assert.isTrue(/^First\n[^]*\n\[\d+ characters are left out here\.\]\n[^]*last$/u.test(String(long)), long);
    Assert.areEqual("Atlas", short);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public keepsShortAnswersWholeThatTogetherAreTooLong(hasLongOne: boolean): void {
    const ids = Array.from({ length: 14 }, (_, index) => String(index + 1));
    const questions = ids.map(t => new ApprovalQuestion(t, String.empty, `Is step number ${t.padStart(2, "0")} of the whole plan done now?`, [new QuestionOption("Yes", String.empty)], false, true, false));
    const written = (id: string): string => hasLongOne && id === "3" ? `First ${"long ".repeat(400)}last` : "No";
    const result = new LocalAnswersResult(questions, ids.map(t => new QuestionAnswer(t, ["Yes"], written(t))));

    const text = result.textWithin(256 * 4, []);

    const told = JsonReader.parse(text).readObjectArray("answers");
    Assert.areEqual(JSON.stringify(questions.map(t => [t.text, "Yes"])), JSON.stringify(told.map(t => [t.readString("question"), ...t.readStringArray("chosen")])));
    Assert.areEqual(JSON.stringify(ids.filter(t => !hasLongOne || t !== "3").map(() => "No")),
      JSON.stringify(told.filter((_, index) => !hasLongOne || index !== 2).map(t => t.readString("written"))));
    Assert.isTrue(hasLongOne ? /^First long long \n\[\d+ characters are left out here\.\]\ng long long last$/u.test(told[2]?.readString("written") ?? "") : text === result.output, text);
  }

  @TestMethod
  public shortensLongAnswersToTheirSmallestPartWhenOnlyThatFits(): void {
    const ids = Array.from({ length: 14 }, (_, index) => String(index + 1).padStart(2, "0"));
    const questions = ids.map(t => new ApprovalQuestion(t, String.empty, `Step ${t}?`, [], false, true, false));

    const text = new LocalAnswersResult(questions, ids.map(t => new QuestionAnswer(t, [], "a".repeat(1000)))).textWithin(2000, []);

    Assert.isTrue(text.length <= 2000, String(text.length));
    const half = "a".repeat(16);
    Assert.areEqual(JSON.stringify(ids.map(t => [`Step ${t}?`, `${half}\n[968 characters are left out here.]\n${half}`])),
      JSON.stringify(JsonReader.parse(text).readObjectArray("answers").map(t => [t.readString("question"), t.readString("written")])));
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
