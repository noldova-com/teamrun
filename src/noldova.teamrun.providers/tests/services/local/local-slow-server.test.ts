/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod, Timeout } from "@noldova/context.testing";
import { SharedMcpFailureKind, TurnOutcome } from "@noldova/teamrun.core";
import { SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";

import { ClosedPort } from "../../fixtures/closed-port.fixture.js";
import { HttpMcpServer } from "../../fixtures/http-mcp-server.fixture.js";
import { SharedChat } from "../../fixtures/shared-chat.fixture.js";
import { SlowLocalTurn } from "../../fixtures/slow-local-turn.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class LocalSlowServerTests {
  private static readonly LIFETIME: number = 30_000;
  private static readonly SHORT_LIMITS: string = `await fetch("data:,ready");
    const [first, second] = ["1", "2"].map(t => Symbol.for("undici.globalDispatcher." + t));
    const Agent = globalThis[second].constructor;
    class ShortLimits extends Agent {
      dispatch(options, handler) {
        const isSlow = ["/held", "/v1/chat/completions", "/mcp"].includes(options.path);
        return super.dispatch(isSlow ? { ...options, headersTimeout: 200, bodyTimeout: 200 } : options, handler);
      }
    }
    globalThis[first] = new ShortLimits();
    globalThis[second] = new ShortLimits();`;

  @TestMethod
  @Timeout(60_000)
  @TestData("waitForModelAsync(false)", "TypeError: fetch failed", "Done at last.")
  @TestData("waitForModelAsync(true)", "TypeError: terminated", "Done at last.")
  @TestData("waitForToolAsync(true)", "TypeError: fetch failed", "count 1")
  public async waitsForAnAnswerLongerThanTheRuntimesOwnRequestsDoAsync(step: string, control: string, text: string): Promise<void> {
    const [told, errors, end] = await LocalSlowServerTests.playAsync(step, LocalSlowServerTests.SHORT_LIMITS, () => undefined);

    Assert.areEqual(`${SlowLocalTurn.waiting}\n${JSON.stringify([control, TurnOutcome.Completed, text])} 0`, `${told} ${end}`, errors);
  }

  @TestMethod
  @Timeout(60_000)
  public async endsATrialWhoseTurnNeverSendsTheSlowRequestAsync(): Promise<void> {
    const [told, errors, end] = await LocalSlowServerTests.playAsync("waitForToolAsync(false)", LocalSlowServerTests.SHORT_LIMITS, () => undefined);

    Assert.areEqual(JSON.stringify([String.empty, "1"]), JSON.stringify([told, end]));
    Assert.isTrue(errors.includes(SlowLocalTurn.missing), errors);
  }

  @TestMethod
  @Timeout(60_000)
  public async stopsATrialWhoseOwnRequestNeverGivesUpAsync(): Promise<void> {
    const [told, errors, end] = await LocalSlowServerTests.playAsync("waitForModelAsync(false)", String.empty, stop => stop());

    Assert.areEqual(JSON.stringify([SlowLocalTurn.waiting, "SIGKILL"]), JSON.stringify([told, end]), errors);
  }

  @TestMethod
  public async saysThatAnAnswerBrokeOffWhenTheServerClosesTheConnectionAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "Lost." });
    chat.server.beforeEnd = async (path, begin): Promise<void> => {
      if (path !== "/v1/chat/completions")
        return;
      await begin();
      chat.server.drop();
    };

    const result = await chat.runAsync([]);

    Assert.areEqual(`${TurnOutcome.Failed} The model server's answer ended before it finished.`, `${result.outcome} ${String(result.error)}`);
  }

  @TestMethod
  public async saysThatTheServerClosedTheConnectionBeforeItsAnswerAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "Lost." });
    chat.server.beforeEnd = (path): Promise<void> => {
      if (path === "/v1/chat/completions")
        chat.server.drop();
      return Promise.resolve();
    };

    const result = await chat.runAsync([]);

    Assert.areEqual(`${TurnOutcome.Failed} The server closed the connection or couldn't be reached (ECONNRESET).`, `${result.outcome} ${String(result.error)}`);
  }

  @TestMethod
  public async leavesOutASharedServerWhoseSecureAddressNothingAnswersAsync(): Promise<void> {
    await using chat = await SharedChat.startAsync({ text: "Done." });
    const server = new SharedMcpServerDefinition("web", SharedMcpTransport.Http, null, [], [], `https://127.0.0.1:${String(ClosedPort.number)}/mcp`, [], null);

    const result = await chat.runAsync([server]);

    Assert.areEqual(TurnOutcome.Completed, result.outcome);
    Assert.areEqual(`web ${SharedMcpFailureKind.Connection}`, chat.listener.sharedFailures.map(t => `${t.server} ${t.kind}`).join());
  }

  @TestMethod
  public async endsASharedServersSessionThatAnswersWithoutContentAsync(): Promise<void> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync({ text: "Done." });
    web.deleteStatus = 204;

    await chat.runAsync([web.definitionOf("web")]);
    await chat.adapter.shutdown();

    Assert.areEqual(1, web.countOf("DELETE"));
  }

  private static async playAsync(step: string, limits: string, onWaiting: (stop: () => void) => void): Promise<readonly [string, string, string]> {
    using directory = new TemporaryDirectory();
    const url = new URL("../../fixtures/slow-local-turn.fixture.js", import.meta.url).href;
    const script = `${limits}
      const { SlowLocalTurn } = await import(${JSON.stringify(url)});
      console.log(JSON.stringify(await SlowLocalTurn.${step}));`;
    const run = spawn(process.execPath, ["--input-type=module", "-e", script], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
      timeout: LocalSlowServerTests.LIFETIME, killSignal: "SIGKILL", env: { ...process.env, TMPDIR: directory.path, TEMP: directory.path, TMP: directory.path } });
    const ended = new Promise<string>((resolve, reject) => run.once("error", reject).once("close", (code, signal) => resolve(String(code ?? signal))));
    let told = String.empty;
    let errors = String.empty;
    run.stdout.setEncoding("utf8").on("data", (part: string) => {
      told += part;
      if (told.trim() === SlowLocalTurn.waiting)
        onWaiting(() => run.kill("SIGKILL"));
    });
    run.stderr.setEncoding("utf8").on("data", (part: string) => errors += part);

    const end = await ended;

    return [told.trim(), errors, end];
  }
}
