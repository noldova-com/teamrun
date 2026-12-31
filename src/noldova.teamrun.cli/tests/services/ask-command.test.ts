/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { PassThrough } from "node:stream";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CliCommandException, UsageException } from "@noldova/desktop.cli";
import { CliPart } from "@noldova/teamrun.cli";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { TemporaryDataDirectory } from "../fixtures/temporary-data-directory.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";

@TestClass
export class AskCommandTests {
  @TestMethod
  @TestData({})
  @TestData({ provider: "p1", effort: "high" })
  @TestData({ teammate: "Alice", model: "m1" })
  @TestData({ model: "m1" })
  @TestData({ teammate: "Alice", provider: "p1", model: "m1" })
  @TestData({ teammate: "Alice", effort: "high" })
  public async refusesMixedOrIncompleteChoicesBeforeCallingTheRuntime(choice: Readonly<Record<string, string>>): Promise<void> {
    const context = await RecordingCliContext.activateAsync({}, "Question");

    await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { ...choice, text: "-" }), UsageException);
    Assert.areEqual(0, context.requests.length);
  }

  @TestMethod
  public async asksForTheProvidersDefaultWithoutChoosingAModel(): Promise<void> {
    const context = (await RecordingCliContext.activateAsync({}, "Question"))
      .answer("teamrun.modelAsk", () => ({ text: "Answer" }));

    const answer = await context.runAsync("teamrun.ask", { provider: "p1", text: "-" });
    Assert.areEqual("Answer", answer.text);
    Assert.areEqual(JSON.stringify([{ providerId: "p1", text: "Question" }]), JSON.stringify(context.payloadsOf("teamrun.modelAsk")));
  }

  @TestMethod
  @TestData("high")
  @TestData(null)
  public async asksTheChosenModelWithoutLookingUpATeammate(effort: string | null): Promise<void> {
    const context = (await RecordingCliContext.activateAsync({}, "Explain this command"))
      .answer("teamrun.modelAsk", () => ({ text: JSON.stringify("Only text.") }));
    const form = { type: "string" };
    const options: Readonly<Record<string, string>> = Object.isNull(effort) ? {} : { effort };

    const answer = await context.runAsync("teamrun.ask", { provider: "p1", model: "m1", ...options, text: "-", schema: JSON.stringify(form) });

    Assert.areEqual(JSON.stringify("Only text."), answer.text);
    Assert.areEqual(1, context.requests.length);
    Assert.areEqual(JSON.stringify([{ providerId: "p1", model: "m1", ...options, text: "Explain this command", schema: form }]),
      JSON.stringify(context.payloadsOf("teamrun.modelAsk")));
  }

  @TestMethod
  @TestData("teamrun.listAskTeammates", "teamrun.askTeammateList")
  @TestData("teamrun.listAskProviders", "teamrun.askProviderList")
  public async readsOnlyTheShortListForQuestions(command: string, method: string): Promise<void> {
    const context = (await RecordingCliContext.activateAsync({})).answer(method, () => []);

    const result = await context.runAsync(command);

    Assert.areEqual("[]", JSON.stringify(result.value));
    Assert.areEqual(method, context.requests.map(t => t[0]).join());
  }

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
  public async reportsOnlyTheKnownResetTimeWhenUsageRunsOut(): Promise<void> {
    const resetsAt = "2030-01-02T12:00:00.000Z";
    const context = (await RecordingCliContext.activateAsync({}, "Question"))
      .answer("teamrun.modelAsk", () => ({ error: "UsageExhausted", text: "Unavailable", resetsAt, account: "Private" }));

    const failure = await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { provider: "work", model: "fast", text: "-" }), CliCommandException);
    Assert.areEqual("UsageExhausted", failure.code);
    Assert.areEqual(JSON.stringify({ resetsAt }), JSON.stringify(failure.details));
    Assert.areEqual(1, context.requests.length);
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
    Assert.isNull(failure.details);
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
  @TestData("linux")
  @TestData("darwin")
  @TestData("win32")
  public async keepsTheDirectCallerWithoutALauncher(platform: NodeJS.Platform): Promise<void> {
    if (platform === "win32" && process.platform !== "win32")
      return;
    const environment = { SystemRoot: process.env["SystemRoot"], ELECTRON_RUN_AS_NODE: "1" };
    const context = (await RecordingCliContext.activateAsync(environment, "Question", platform))
      .answer("teamrun.teammateList", () => [SampleData.alice.toJson()])
      .answer("teamrun.teammateAsk", () => ({ text: "Answer" }));

    const result = await context.runAsync("teamrun.ask", { teammate: "Alice", text: "-" });

    Assert.areEqual("Answer", result.text);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async refusesTheQuestionIfWindowsCannotIdentifyTheLauncher(hasRoot: boolean): Promise<void> {
    using root = new TemporaryDataDirectory();
    const context = await RecordingCliContext.activateAsync({ SystemRoot: hasRoot ? root.path : undefined, ELECTRON_RUN_AS_NODE: "1" },
      "Question", "win32");
    const failure = await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Alice", text: "-" }), CliCommandException);

    Assert.areEqual("CallerUnavailable", failure.code);
    Assert.areEqual(0, context.requests.length);
  }

  @TestMethod
  @TestData("23")
  @TestData("")
  public async checksTheWindowsLauncherWithoutGivingItTheQuestion(output: string): Promise<void> {
    if (process.platform === "win32")
      return;
    using root = new TemporaryDataDirectory();
    const folder = join(root.path, "System32", "WindowsPowerShell", "v1.0");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "powershell.exe"), `#!/bin/sh
case "$*" in
  *Question*) exit 1 ;;
  *"ProcessId=${process.ppid} AND Name='cmd.exe'"*) echo "${output}" ;;
  *) exit 2 ;;
esac
`, { mode: 0o700 });
    const context = (await RecordingCliContext.activateAsync({ SystemRoot: root.path, ELECTRON_RUN_AS_NODE: "1" }, "Question", "win32"))
      .answer("teamrun.teammateList", () => []);

    await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Alice", text: "-" }), Error);
    Assert.areEqual(1, context.requests.length);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async watchesOnlyTheCallerBehindTeamRunsOwnLauncher(own: boolean): Promise<void> {
    if (process.platform !== "win32" && process.platform !== "linux")
      return;
    using root = new TemporaryDataDirectory();
    const script = own ? "teamrun.cmd" : "report.cmd";
    const wait = "process.stdin.resume(); process.stdout.write('ready')";
    writeFileSync(join(root.path, script), `@echo off\r\n"${process.execPath}" -e "${wait}"\r\n`);
    const relay = process.platform === "win32"
      ? spawn(process.env["ComSpec"] ?? "cmd.exe", ["/d", "/c", `.\\${script}`], { cwd: root.path, windowsHide: true })
      : spawn(process.execPath, ["-e", wait]);
    try {
      const [ready] = await Promise.race([once(relay.stdout, "data", { signal: AbortSignal.timeout(10000) }),
        once(relay.stderr, "data"), once(relay, "exit")]);
      Assert.areEqual("ready", String(ready));
      const ppid = relay.pid;
      Assert.isDefined(ppid);
      const input = new PassThrough();
      const context = new RecordingCliContext();
      const probes: number[] = [];
      const environment = { SystemRoot: process.env["SystemRoot"], ELECTRON_RUN_AS_NODE: "1",
        APPIMAGE: own ? "/tmp/TeamRun.AppImage" : "/tmp/Editor.AppImage", APPDIR: own ? dirname(process.execPath) : "/tmp/editor" };
      await new CliPart(environment, input, process.platform, {
        ppid,
        kill: pid => {
          probes.push(pid);
          if (pid === process.pid || (!own && probes.length === 2))
            throw Object.assign(new Error("Caller ended"), { code: "ESRCH" });
          return true;
        }
      }).activateAsync(context);

      const failure = await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Alice", text: "-" },
        AbortSignal.timeout(15000)), CliCommandException);
      Assert.areEqual("Cancelled", failure.code);
      Assert.areEqual(own ? [ppid, process.pid].join(",") : [ppid, ppid].join(","), probes.join(","));
      Assert.isNull(relay.exitCode);
      Assert.isTrue(input.destroyed);
      Assert.areEqual(0, context.requests.length);
    }
    finally {
      relay.stdin.end();
      if (Object.isNull(relay.exitCode))
        await once(relay, "exit");
    }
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

    const readingStarted = Promise.withResolvers<void>();
    input.on("newListener", event => {
      if (event === "readable")
        readingStarted.resolve();
    });
    const reading = context.runAsync("teamrun.ask", { teammate: "Alice", text: "-" }, controller.signal);
    await readingStarted.promise;
    controller.abort();
    await Assert.throwsAsync(() => reading, Error);

    Assert.isTrue(input.destroyed);
    Assert.areEqual(0, context.requests.length);
  }

  @TestMethod
  public async neverSendsWhenTheTeammateIsUnknown(): Promise<void> {
    const context = (await RecordingCliContext.activateAsync({}, "Question")).answer("teamrun.teammateList", () => []);

    const error = await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Nobody", text: "-" }), CliCommandException);
    Assert.areEqual("TeammateNotFound", error.code);
    Assert.isFalse(error.message.includes("Nobody"));

    Assert.areEqual(1, context.requests.length);
  }
}
