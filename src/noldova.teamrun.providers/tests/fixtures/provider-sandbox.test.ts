/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope } from "@noldova/teamrun.protocol";
import { ProcessCommand, StartedProcess } from "@noldova/teamrun.providers";

import { CodexTestHost } from "./codex-test-host.fixture.js";
import { GivenProcessStarter } from "./given-process-starter.fixture.js";
import { ProviderSandbox } from "./provider-sandbox.fixture.js";
import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";
import { WatchingProcessStarter } from "./watching-process-starter.fixture.js";

@TestClass
export class ProviderSandboxTests {
  @TestMethod
  public async startsBothTheVersionReaderAndTheDirectClientInTheCodexHostsOwnFolders(): Promise<void> {
    await using host = new CodexTestHost(true);
    const record = host.directory.resolve("record.cjs");
    const log = host.directory.resolve("starts.txt");
    writeFileSync(record, String.raw`const fs = require("node:fs"); fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify([fs.realpathSync(process.cwd()), process.env.HOME]) + "\n");`);
    const command = new ProcessCommand(process.execPath, ["--require", record, CodexTestHost.FAKE_SERVER_PATH]);

    Assert.areEqual("9.9.9", await host.versionReader.read(command, host.environment));
    const client = host.createClient(undefined, command.withArguments("app-server"));
    await client.start();
    await client.stop();

    const expected = JSON.stringify([realpathSync(host.directory.path), host.environment["HOME"]]);
    Assert.areEqual([expected, expected].join("\n"), readFileSync(log, "utf8").trim());
  }

  @TestMethod
  public keepsVersionChecksAndTurnsInsideTheirOwnFolders(): void {
    using work = new TemporaryDirectory();
    const project = work.resolve("project");
    mkdirSync(project);
    const recorder = new WatchingProcessStarter(() => undefined, new GivenProcessStarter(new StartedProcess()));
    const command = new ProcessCommand("fixture", []);
    let home: string;
    {
      using sandbox = new ProviderSandbox(work, recorder);
      home = sandbox.homeDirectory;
      Assert.isTrue(existsSync(home));
      Assert.isFalse(home === work.path);
      sandbox.start(command, sandbox.environment, null);
      sandbox.start(command, sandbox.environment, project);
      Assert.throws(() => sandbox.start(command, sandbox.environment, process.cwd()), Error);
      Assert.throws(() => sandbox.start(command, { ...sandbox.environment, HOME: work.path }, null), Error);
      Assert.throws(() => sandbox.start(command, { ...sandbox.environment, USERPROFILE: work.path }, null), Error);
      Assert.areEqual(JSON.stringify([realpathSync(work.path), realpathSync(project)]), JSON.stringify(recorder.directories));
      for (const env of recorder.environments) {
        Assert.areEqual(home, env["HOME"]);
        Assert.areEqual(home, env["USERPROFILE"]);
        for (const name of ["APPDATA", "LOCALAPPDATA", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "TMPDIR"])
          Assert.isTrue(env[name]?.startsWith(home) === true, name);
        for (const name of ["CODEX_HOME", "CLAUDE_CONFIG_DIR", "NODE_OPTIONS", "SSH_AUTH_SOCK"])
          Assert.isFalse(Object.hasOwn(env, name), name);
      }
    }
    Assert.isFalse(existsSync(home));
  }

  @TestMethod
  public async refusesAnUnlistedRequestEvenWithTheSameSummaryAndConsumesEachPermissionOnce(): Promise<void> {
    const listener = new RecordingTurnListener();
    const options = [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
    const request = (tool: string, text: string): Promise<string> => listener.onApprovalRequested(new ApprovalAsk("1", ApprovalKind.Tool, tool,
      "Write a note", { tool, input: { text } }, options));
    listener.allowOnce("write", { tool: "write", input: { text: "hello" } }, "allow");

    Assert.areEqual("deny", await request("other", "hello"));
    Assert.areEqual("deny", await request("write", "another note"));
    Assert.areEqual("allow", await request("write", "hello"));
    Assert.areEqual("deny", await request("write", "hello"));
    Assert.areEqual("decline", await listener.onApprovalRequested(new ApprovalAsk("2", ApprovalKind.Command, "command", "Print hello",
      { command: "echo hello" }, [new ApprovalOption("decline", "Decline", ApprovalOutcome.Denied, ApprovalScope.Once)])));
  }
}
