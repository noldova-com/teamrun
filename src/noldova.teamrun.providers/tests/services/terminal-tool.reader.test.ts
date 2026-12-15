/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources, type TurnDetail } from "@noldova/teamrun.core";
import { DetailKind } from "@noldova/teamrun.protocol";
import { TerminalToolReader, TerminalToolResult } from "@noldova/teamrun.providers";

@TestClass
export class TerminalToolReaderTests {
  private static readonly report: JsonObject = {
    terminal_id: "t1", title: "bash - project", name: null, shell_name: "Bash", method: "AtPrompt", status: "Exited", exit_code: 2, cwd: "/work",
    output: "fail\n",
    omitted_characters: 0, log_file: "/logs/1.log", is_awaiting_secret: false
  };

  @TestMethod
  @TestData("terminal_run", true)
  @TestData("terminal_write", true)
  @TestData("terminal_read", false)
  @TestData("teamrun_check_provider", false)
  public showsOnlyRunAndWriteAsCommandSteps(tool: string, expected: boolean): void {
    Assert.areEqual(expected, TerminalToolReader.isStepTool(tool));
  }

  @TestMethod
  @TestData("bash", "bash")
  @TestData("zsh", "bash")
  @TestData("wsl-Ubuntu", "bash")
  @TestData("git-bash", "bash")
  @TestData("vs-1a2b3c4d-cmd", "bat")
  @TestData("vs-1a2b3c4d-powershell", "powershell")
  @TestData("vs-1a2b3c4d", null)
  @TestData("pwsh", "powershell")
  @TestData("powershell", "powershell")
  @TestData("cmd", "bat")
  @TestData("fish", null)
  @TestData(null, null)
  public givesARunTheLanguageOfTheShellTerminalReports(shell: string | null, expected: string | null): void {
    const report = { ...TerminalToolReaderTests.report, ...(Object.isNull(shell) ? {} : { shell }) };
    const detail = TerminalToolReader.read("terminal_run", { terminal_id: "t1", command: "npm test" }, new TerminalToolResult(report, "fail", false), {}, "item-1");

    Assert.areEqual(expected, /"shellLanguage":"([^"]*)"/.exec(JSON.stringify(detail.payload))?.[1] ?? null);
  }

  @TestMethod
  public namesTheCallAStepServedWithItsKeysAlwaysHidden(): void {
    const run = { terminal_id: "t1", command: "npm test" };
    const shown = [TerminalToolReader.servedFieldsOf("terminal_run", run), TerminalToolReader.servedFieldsOf("terminal_write", { terminal_id: "t1", keys: "y\r" }),
      TerminalToolReader.servedFieldsOf("terminal_write", { terminal_id: "t1", keys: "hunter2\r", explanation: "Sends hunter2" }),
      TerminalToolReader.servedFieldsOf("terminal_write", { keys: "hunter2" })];

    Assert.areEqual(JSON.stringify([
      { servedTool: "terminal_run", servedInput: run },
      { servedTool: "terminal_write", servedInput: { terminal_id: "t1", keys: "••••••••" } },
      { servedTool: "terminal_write", servedInput: { terminal_id: "t1", keys: "••••••••", explanation: "Hidden, because it repeats the typed text." } },
      { servedTool: "terminal_write" }
    ]), JSON.stringify(shown));
  }

  @TestMethod
  public readsARunningCallWithNoTerminalTitleYet(): void {
    const detail = TerminalToolReader.read("terminal_run", { terminal_id: "t1", command: "npm test" }, null, { toolUseId: "u1" }, "item-1", "agent-1");

    Assert.areEqual(DetailKind.Command, detail.kind);
    Assert.areEqual("$ npm test\n", detail.text);
    Assert.areEqual(JSON.stringify({ toolUseId: "u1", tool: "terminal_run", command: "npm test", terminalId: "t1", terminalTitle: null, exitCode: null,
      status: "inProgress", title: "Run in a terminal", shellCommand: "npm test", shellOutput: "" }), JSON.stringify(detail.payload));
    Assert.areEqual("item-1", detail.providerItemId);
    Assert.areEqual("agent-1", detail.parentItemId);
  }

  @TestMethod
  public namesTheTerminalAndShowsTheOutputAndExitCodeFromTerminalsReport(): void {
    const detail = TerminalToolReader.read("terminal_run", { terminal_id: "t1", command: "npm test" },
      new TerminalToolResult(TerminalToolReaderTests.report, "fail\n\n\n[Status: Exited. Exit code: 2.]", false), {}, "item-1");

    Assert.areEqual("$ npm test\nfail\n\n(exit 2)", detail.text);
    Assert.areEqual(JSON.stringify({ tool: "terminal_run", command: "npm test", terminalId: "t1", terminalTitle: "Bash", exitCode: 2,
      status: "completed", title: "Run in Bash", shellCommand: "npm test", shellOutput: "fail\n" }),JSON.stringify(detail.payload));
    Assert.isNull(detail.parentItemId);
  }

  @TestMethod
  public namesNoTerminalWhoseReportedNameAndShellNameAreBlankOrMissing(): void {
    const untitled = TerminalToolReader.read("terminal_run", { terminal_id: "t1", command: "ls" },
      new TerminalToolResult({ ...TerminalToolReaderTests.report, name: "", shell_name: null }, "", false), {}, "u");
    const blank = TerminalToolReader.read("terminal_write", { terminal_id: "t1", keys: "q" },
      new TerminalToolResult({ terminal_id: "t1", title: "bash - project", name: "  ", shell_name: "  " }, "", false), {}, "b");
    const untitledPayload = JsonReader.fromValue(untitled.payload);

    Assert.isNull(untitledPayload.readNullableString("terminalTitle"));
    Assert.areEqual("Run in a terminal", untitledPayload.readString("title"));
    Assert.areEqual("Sent keys to a terminal", JsonReader.fromValue(blank.payload).readString("title"));
  }

  @TestMethod
  @TestData("build", "PowerShell", "Run in build")
  @TestData(null, "PowerShell", "Run in PowerShell")
  @TestData("   ", "PowerShell", "Run in PowerShell")
  public namesTheTerminalAsItsTabDoesNotByTheConsolesTitle(name: string | null, shellName: string, expected: string): void {
    const report = { ...TerminalToolReaderTests.report, title: "Administrator: C:\\Program Files\\PowerShell\\7\\pwsh.exe", name, shell_name: shellName };
    const detail = TerminalToolReader.read("terminal_run", { terminal_id: "t1", command: "dir" }, new TerminalToolResult(report, "", false), {}, "a");

    Assert.areEqual(expected, JsonReader.fromValue(detail.payload).readString("title"));
  }

  @TestMethod
  public saysACommandStillRunsAndFailsOneTerminalKilled(): void {
    const running = TerminalToolReader.read("terminal_run", { command: "sleep 100" },
      new TerminalToolResult({ ...TerminalToolReaderTests.report, status: "Running", exit_code: null, output: "" }, "", false), {}, "r");
    const waiting = TerminalToolReader.read("terminal_run", { command: "read x" },
      new TerminalToolResult({ ...TerminalToolReaderTests.report, status: "AwaitingInput", exit_code: null }, "", false), {}, "w");
    const killed = TerminalToolReader.read("terminal_run", { command: "yes" },
      new TerminalToolResult({ ...TerminalToolReaderTests.report, status: "Killed", exit_code: null, output: "y\n" }, "", false), {}, "k");

    Assert.areEqual("$ sleep 100\n\n(still running in the terminal)", running.text);
    Assert.areEqual("completed", (running.payload as JsonObject)["status"]);
    Assert.areEqual("$ read x\nfail\n\n(still running in the terminal)", waiting.text);
    Assert.areEqual("$ yes\ny\n", killed.text);
    Assert.areEqual("failed", (killed.payload as JsonObject)["status"]);
    Assert.isNull((killed.payload as JsonObject)["terminalId"]);
  }

  @TestMethod
  public showsAFailedCallsMessageWhenTerminalGaveNoReport(): void {
    const detail = TerminalToolReader.read("terminal_run", { terminal_id: "t9", command: "ls" },
      new TerminalToolResult(null, "terminal.notFound: There's no terminal t9.", true), { denied: true }, "f");

    Assert.areEqual("$ ls\nterminal.notFound: There's no terminal t9.", detail.text);
    Assert.areEqual(JSON.stringify({ denied: true, tool: "terminal_run", command: "ls", terminalId: "t9", terminalTitle: null, exitCode: null,
      status: "failed", title: "Run in a terminal", shellCommand: "ls", shellOutput: "terminal.notFound: There's no terminal t9." }), JSON.stringify(detail.payload));
  }

  @TestMethod
  public showsTheKeysTypedEscapedAndNoConfirmationAsOutput(): void {
    const detail = TerminalToolReader.read("terminal_write", { terminal_id: "t1", keys: "y\r" },
      new TerminalToolResult({ terminal_id: "t1", title: "python - project", name: null, shell_name: "Bash" }, "Sent the keys to terminal t1.", false), {},
      "k");

    Assert.areEqual("$ y\\r\n", detail.text);
    Assert.areEqual(JSON.stringify({ tool: "terminal_write", command: "y\\r", terminalId: "t1", terminalTitle: "Bash", exitCode: null,
      status: "completed", title: "Sent keys to Bash" }), JSON.stringify(detail.payload));
  }

  @TestMethod
  public masksAWritesKeysWhileItRunsAndWhenTheTerminalRefusedItForASecretAndShowsThemOnceAnotherResultComes(): void {
    const refusal = "Refused (terminal.awaitingSecret): Terminal t1 waits for a password or another secret. Only the person types it; ask them to.";
    const waits = "The keys weren't sent: the terminal waits for a password or another secret, which only the person types.";
    const masked = TerminalToolReader.read("terminal_write", { terminal_id: "t1", keys: "hunter2\r" }, new TerminalToolResult(null, refusal, true), {}, "s");
    const running = TerminalToolReader.read("terminal_write", { terminal_id: "t1", keys: "hunter2\r" }, null, {}, "r");
    const other = TerminalToolReader.read("terminal_write", { terminal_id: "t1", keys: "ls\r" },
      new TerminalToolResult(null, "Unavailable (terminal.lineInUse): Terminal t1 is busy.", true), {}, "u");

    Assert.areEqual(JSON.stringify([
      [`$ ${CoreResources.maskedSecret}\n`, { tool: "terminal_write", command: CoreResources.maskedSecret }],
      [`$ ${CoreResources.maskedSecret}\n${waits}`, { tool: "terminal_write", command: CoreResources.maskedSecret }],
      ["$ ls\\r\nThe call failed, so the keys may not have been sent.", { tool: "terminal_write", command: "ls\\r" }]
    ]), JSON.stringify([running, masked, other].map(t => TerminalToolReaderTests.stepOf(t))));
    Assert.isFalse(JSON.stringify([running.text, running.payload, masked.text, masked.payload]).includes("hunter2"));
  }

  @TestMethod
  @TestData("Unavailable (terminal.lineInUse): Terminal t1 has text on its line, or the person just typed in it, so the keys would join their line and "
    + "nothing was sent. Read it with terminal_read, and write once its line is empty.", "The keys weren't sent: the terminal's line wasn't empty.")
  @TestData("Refused (terminal.ended): Terminal t1 has ended.\n", "The keys weren't sent: the terminal has ended.")
  @TestData("NotFound (terminal.notFound): No terminal t1 that this session opened or that the person shared with it. terminal_list lists them.",
    "The keys weren't sent: there's no such terminal.")
  @TestData("Refused (terminal.stale): Terminal t1 changed after the person allowed the action, so nothing was sent.",
    "The keys weren't sent: the terminal changed after the person allowed the call.")
  @TestData("Refused (terminal.ended): Terminal t1 has ended. Input: hunter2", "The call failed, so the keys may not have been sent.")
  @TestData("hunter2 Refused (terminal.ended): Terminal t1 has ended.", "The call failed, so the keys may not have been sent.")
  @TestData("Refused (terminal.invalidInput): hunter2", "The call failed, so the keys may not have been sent.")
  public saysWhyKeysWerentSentOnlyForAReasonOfTerminalsMatchedWhole(text: string, expected: string): void {
    const step = TerminalToolReader.read("terminal_write", { terminal_id: "t1", keys: "y" }, new TerminalToolResult(null, text, true), {}, "w");

    Assert.areEqual(expected, TerminalToolReader.writeFailureOf(text, false));
    Assert.areEqual("The keys weren't sent: the call was denied.", TerminalToolReader.writeFailureOf(text, true));
    Assert.areEqual(`$ y\n${expected}`, step.text);
  }

  @TestMethod
  @TestData("terminal_run", null, "$ terminal_run\n")
  @TestData("terminal_write", null, "$ terminal_write\n")
  @TestData("terminal_run", [], "$ terminal_run\n")
  @TestData("terminal_write", { keys: 1 }, "$ terminal_write\n")
  public namesTheToolWhenTheCallHoldsNoCommandOrKeys(tool: string, input: JsonValue, expected: string): void {
    Assert.areEqual(expected, TerminalToolReader.read(tool, input, null, {}, "n").text);
  }

  @TestMethod
  public keepsTheLastCharactersOfALongOutput(): void {
    const output = `${"a".repeat(10)}${"b".repeat(4000)}`;
    const detail = TerminalToolReader.read("terminal_run", { command: "cat big" },
      new TerminalToolResult({ ...TerminalToolReaderTests.report, exit_code: 0, output: 7 }, "", false), {}, "o");
    const long = TerminalToolReader.read("terminal_run", { command: "cat big" },
      new TerminalToolResult({ ...TerminalToolReaderTests.report, exit_code: 1.5, output }, "", false), {}, "l");

    Assert.areEqual("$ cat big\n\n(exit 0)", detail.text);
    Assert.areEqual(`$ cat big\n…${"b".repeat(4000)}`, long.text);
    Assert.isNull((long.payload as JsonObject)["exitCode"]);
  }

  private static stepOf(detail: TurnDetail): readonly unknown[] {
    const payload = JsonReader.fromValue(detail.payload);
    return [detail.text, { tool: payload.readString("tool"), command: payload.readString("command") }];
  }
}
