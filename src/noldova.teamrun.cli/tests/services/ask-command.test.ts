/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PassThrough } from "node:stream";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CliCommandException, UsageException } from "@noldova/desktop.cli";
import { CliPart } from "@noldova/teamrun.cli";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";

@TestClass
export class AskCommandTests {
  @TestMethod
  @TestData("wrong")
  @TestData("[]")
  @TestData("{\"type\":\"date\"}")
  @TestData("{\"description\":3}")
  @TestData("{\"enum\":[]}")
  @TestData("{\"items\":{\"pattern\":\".\"}}")
  @TestData("{\"properties\":{\"command\":{\"$ref\":\"file:///private\"}}}")
  @TestData("{\"required\":[\"x\",\"x\"]}")
  @TestData("{\"additionalProperties\":1}")
  @TestData("{\"items\":".repeat(12) + "{}" + "}".repeat(12))
  @TestData(JSON.stringify({ description: "å".repeat(8192) }))
  public async refusesUnsupportedFormsBeforeCallingTheRuntime(schema: string): Promise<void> {
    const context = await RecordingCliContext.activateAsync({}, "Question");

    await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Alice", text: "-", schema }), UsageException);
    Assert.areEqual(0, context.requests.length);
  }

  @TestMethod
  @TestData("InvalidAnswer")
  @TestData("IsolationUnavailable")
  @TestData("NotSignedIn")
  @TestData("UsageExhausted")
  @TestData("Cancelled")
  @TestData("DeadlineExceeded")
  public async reportsTheNamedFailureWithoutTryingAnotherProvider(error: string): Promise<void> {
    const context = (await RecordingCliContext.activateAsync({}, "Question"))
      .answer("teamrun.teammateList", () => [SampleData.alice.toJson()])
      .answer("teamrun.teammateAsk", () => ({ error, text: "Unavailable" }));

    const failure = await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Alice", text: "-" }), CliCommandException);
    Assert.areEqual(error, failure.code);
    Assert.areEqual(2, context.requests.length);
  }

  @TestMethod
  @TestData("unparseable")
  @TestData("null")
  @TestData("{}")
  @TestData("{\"steps\":[2.5]}")
  @TestData("{\"steps\":[3]}")
  @TestData("{\"steps\":[1],\"extra\":true}")
  public async refusesAnInvalidAnswerOnce(text: string): Promise<void> {
    const schema = JSON.stringify({ type: "object", properties: { steps: { type: "array", items: { type: "integer", enum: [1, 2] } } },
      required: ["steps"], additionalProperties: false });
    const context = (await RecordingCliContext.activateAsync({}, "Question"))
      .answer("teamrun.teammateList", () => [SampleData.alice.toJson()])
      .answer("teamrun.teammateAsk", () => ({ text }));

    const failure = await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Alice", text: "-", schema }), CliCommandException);
    Assert.areEqual("InvalidAnswer", failure.code);
    Assert.areEqual(2, context.requests.length);
  }

  @TestMethod
  public async checksTheAnswerWithoutDependingOnPropertyOrder(): Promise<void> {
    const form = { description: "One step", enum: [{ steps: [1], done: true }] };
    const text = JSON.stringify({ done: true, steps: [1] });
    const context = (await RecordingCliContext.activateAsync({}, "Question"))
      .answer("teamrun.teammateList", () => [SampleData.alice.toJson()])
      .answer("teamrun.teammateAsk", () => ({ text }));

    const result = await context.runAsync("teamrun.ask", { teammate: "Alice", text: "-", schema: JSON.stringify(form) });
    Assert.areEqual(text, result.text);
    Assert.areEqual(JSON.stringify([{ teammateId: "t1", text: "Question", schema: form }]), JSON.stringify(context.payloadsOf("teamrun.teammateAsk")));
  }

  @TestMethod
  @TestData("t1")
  @TestData("alice")
  public async asksOnlyTheChosenTeammateByIdOrName(teammate: string): Promise<void> {
    const context = (await RecordingCliContext.activateAsync({}, "@Chat GPT read a file\r\nthen run a command\r\n"))
      .answer("teamrun.teammateList", () => [SampleData.alice.toJson(), SampleData.chat.toJson()])
      .answer("teamrun.teammateAsk", () => ({ text: "Only text." }));
    const controller = new AbortController();

    const result = await context.runAsync("teamrun.ask", { teammate, text: "-" }, controller.signal);

    Assert.areEqual("Only text.", result.text);
    Assert.areEqual(JSON.stringify({ text: "Only text." }), JSON.stringify(result.value));
    Assert.areEqual("teamrun.teammateList,teamrun.teammateAsk", context.requests.map(t => t[0]).join(","));
    Assert.areEqual(JSON.stringify([{ teammateId: "t1", text: "@Chat GPT read a file\nthen run a command" }]),
      JSON.stringify(context.payloadsOf("teamrun.teammateAsk")));
    Assert.isTrue(context.signals.every(t => !t.aborted));
    controller.abort();
    Assert.isTrue(context.signals.every(t => t.aborted));
  }

  @TestMethod
  public async refusesAnArgumentInPlaceOfStandardInput(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();

    await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Alice", text: "question" }), UsageException);

    Assert.areEqual(0, context.requests.length);
  }

  @TestMethod
  public async discardsAnAnswerThatArrivesAfterCancellation(): Promise<void> {
    const controller = new AbortController();
    const context = (await RecordingCliContext.activateAsync({}, "Question"))
      .answer("teamrun.teammateList", () => [SampleData.alice.toJson()])
      .answer("teamrun.teammateAsk", () => {
        controller.abort();
        return { text: "Late answer" };
      });

    await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Alice", text: "-" }, controller.signal), Error);
    Assert.isTrue(context.signals.every(t => t.aborted));
    Assert.areEqual(2, context.requests.length);
  }

  @TestMethod
  public async stopsReadingWhenTheCallerExitsButNotWhenTheProbeIsDenied(): Promise<void> {
    const input = new PassThrough();
    const context = new RecordingCliContext();
    const probes: string[] = [];
    await new CliPart({}, input, "win32", {
      ppid: 42,
      kill: (pid, signal) => {
        probes.push(`${pid}/${signal}`);
        const code = probes.length === 1 ? "EPERM" : "ESRCH";
        throw Object.assign(new Error(code), { code });
      }
    }).activateAsync(context);
    const failure = await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Alice", text: "-" },
      AbortSignal.timeout(10000)), CliCommandException);
    Assert.areEqual("Cancelled", failure.code);
    Assert.areEqual("42/0,42/0", probes.join(","));
    Assert.isTrue(input.destroyed);
    Assert.areEqual(0, context.requests.length);
  }

  @TestMethod
  public async stopsReadingWhenTheCallerCancels(): Promise<void> {
    const input = new PassThrough();
    const context = await RecordingCliContext.activateAsync({}, input);
    const controller = new AbortController();

    const reading = context.runAsync("teamrun.ask", { teammate: "Alice", text: "-" }, controller.signal);
    controller.abort();
    await Assert.throwsAsync(() => reading, Error);

    Assert.isTrue(input.destroyed);
    Assert.areEqual(0, context.requests.length);
  }

  @TestMethod
  public async neverSendsWhenTheTeammateIsUnknown(): Promise<void> {
    const context = (await RecordingCliContext.activateAsync({}, "Question")).answer("teamrun.teammateList", () => []);

    await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Nobody", text: "-" }), CliCommandException);

    Assert.areEqual(1, context.requests.length);
  }
}
