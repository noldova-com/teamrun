/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ObservedSettings, QuestionAnswer } from "@noldova/teamrun.protocol";
import { AcpTurn, AntigravityQuestionReader, Resources } from "@noldova/teamrun.providers";
import { AntigravityToolsRecording } from "../../fixtures/antigravity-tools.recording.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";

@TestClass
export class AntigravityQuestionReaderTests {
  private static readonly reader: AntigravityQuestionReader = new AntigravityQuestionReader();

  @TestMethod
  public async asksTheRecordedElicitationAsOneQuestionWithItsChoicesAndAFreeAnswerAndAnswersWithTheChosenChoicesValue(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.answers.push([new QuestionAnswer("q1", ["Blue"], null)]);
    const turn = await AntigravityQuestionReaderTests.turnAsync(listener);

    const reply = await turn.onRequest("question-0", Resources.acpElicitationCreate, JsonReader.fromValue(AntigravityQuestionReaderTests.recorded()));

    Assert.areEqual(JSON.stringify({ action: "accept", content: { q1: "2" } }), JSON.stringify(reply));
    Assert.areEqual("0|antigravity-session:question-0|elicitation/create", [listener.asks.length,
      ...listener.questionAsks.map(t => `${t.providerRequestId}|${t.nativeKind}`)].join("|"));
    Assert.areEqual(JSON.stringify(["q1||Which color do you prefer, red or blue?|Red,Blue|false|true|false"]),
      JSON.stringify(listener.questionAsks.flatMap(t => t.questions).map(t => [t.id, t.header, t.text, t.options.map(u => u.label).join(","), t.multiple, t.other,
        t.secret].join("|"))));
  }

  @TestMethod
  public answersAFreeAnswerInTheOtherFieldBesideAnyChoiceAndCancelsWhenThePersonSkips(): void {
    const params = JsonReader.fromValue(AntigravityQuestionReaderTests.recorded());
    const reply = (answers: readonly QuestionAnswer[] | null): string => JSON.stringify(AntigravityQuestionReaderTests.reader.reply(params, answers));
    const cancelled = JSON.stringify({ action: "cancel" });

    Assert.areEqual([cancelled, cancelled, JSON.stringify({ action: "accept", content: { q1_other: "Green" } }),
      JSON.stringify({ action: "accept", content: { q1: "1", q1_other: "dark red" } }), JSON.stringify({ action: "accept", content: {} })].join(","), [
      reply(null), reply([]), reply([new QuestionAnswer("q1", [], "Green")]), reply([new QuestionAnswer("q1", ["Red"], "dark red")]),
      reply([new QuestionAnswer("q9", ["Red"], null)])
    ].join(","));
  }

  @TestMethod
  public readsAMultipleChoiceQuestionWithoutAFreeAnswerAndAnswersItsChoicesAsAList(): void {
    const params = JsonReader.fromValue(AntigravityQuestionReaderTests.form({ q1: { type: "array", title: "Which?", items: { type: "string", oneOf: [{ const: "1", title: "A" },
      { const: "2", title: "B" }] } } }));

    const [question] = AntigravityQuestionReaderTests.reader.read(params) ?? [];

    Assert.areEqual("q1|Which?|A,B|true|false", [question?.id, question?.text, question?.options.map(t => t.label).join(","), question?.multiple, question?.other].join("|"));
    Assert.areEqual(JSON.stringify({ action: "accept", content: { q1: ["1", "2"] } }),
      JSON.stringify(AntigravityQuestionReaderTests.reader.reply(params, [new QuestionAnswer("q1", ["A", "B"], null)])));
  }

  @TestMethod
  public claimsOnlyAFormOfChoiceQuestionsWhoseFreeAnswersEachBelongToOne(): void {
    const choice = { type: "string", title: "Which?", oneOf: [{ const: "1", title: "A" }] };
    const claims = (value: JsonObject): boolean => AntigravityQuestionReaderTests.reader.claims(JsonReader.fromValue(value));

    Assert.areEqual("true,true,false,false,false,false,false,false", [
      claims(AntigravityQuestionReaderTests.recorded()),
      claims(AntigravityQuestionReaderTests.form({ q1: choice })),
      claims(AntigravityQuestionReaderTests.form({ name: { type: "string", title: "Name" } })),
      claims(AntigravityQuestionReaderTests.form({ q1_other: { type: "string", title: "Other" } })),
      claims(AntigravityQuestionReaderTests.form({ q1: choice, q2_other: { type: "string", title: "Other" } })),
      claims(AntigravityQuestionReaderTests.form({})),
      claims({ ...AntigravityQuestionReaderTests.form({ q1: choice }), mode: "url" }),
      claims({ mode: "form", message: "The agent has a question." })
    ].join(","));
  }

  @TestMethod
  public async leavesAFormItDoesntClaimToTheGeneralElicitationAndCancelsOneForAnotherSession(): Promise<void> {
    const listener = new RecordingTurnListener();
    listener.answers.push([new QuestionAnswer("name", [], "Ada")]);
    const turn = await AntigravityQuestionReaderTests.turnAsync(listener);
    const named = { ...AntigravityQuestionReaderTests.form({ name: { type: "string", title: "Name" } }), [Resources.sessionIdField]: "antigravity-session" };

    const general = await turn.onRequest("1", Resources.acpElicitationCreate, JsonReader.fromValue(named));
    const other = await turn.onRequest("2", Resources.acpElicitationCreate,
      JsonReader.fromValue({ ...AntigravityQuestionReaderTests.recorded(), [Resources.sessionIdField]: "other-session" }));

    Assert.areEqual(JSON.stringify([{ action: "accept", content: { name: "Ada" } }, { action: "cancel" }]), JSON.stringify([general, other]));
  }

  private static async turnAsync(listener: RecordingTurnListener): Promise<AcpTurn> {
    const turn = new AcpTurn("antigravity", "Antigravity", "Antigravity tool", listener, new AbortController().signal, 1, undefined, null, undefined, undefined, undefined,
      AntigravityQuestionReaderTests.reader);
    await turn.beginAsync("antigravity-session", false, new ObservedSettings("antigravity", null, null, null));
    return turn;
  }

  private static recorded(): JsonObject {
    const asked = AntigravityToolsRecording.question.find(t => t["method"] === Resources.acpElicitationCreate);
    if (asked === undefined)
      throw new Error("The recording asks no question.");
    return { [Resources.sessionIdField]: "antigravity-session", ...JsonReader.fromValue(asked).readObject("params").toJson() };
  }

  private static form(properties: JsonObject): JsonObject {
    return { mode: "form", message: "The agent has a question.", requestedSchema: { type: "object", properties } };
  }
}
