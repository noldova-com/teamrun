/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SharedMcpValues, TurnMemory, TurnRequest } from "@noldova/teamrun.core";
import { AuthStatus, Provider, RequestedSettings, Resources as ProtocolResources, SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";
import { ClaudeLaunch, Resources } from "@noldova/teamrun.providers";

import type { ILaunchChange } from "../interfaces/i-launch-change.js";

@TestClass
export class ClaudeLaunchTests {
  @TestMethod
  public namesEachChangeThatNeedsANewClaudeCode(): void {
    const { launch, provider, request } = ClaudeLaunchTests;
    const settings = (model: string | null, speed: string | null, mode: string | null, planFirst: boolean, contextWindow: number | null): TurnRequest =>
      request({ requested: new RequestedSettings("claude", model, null, speed, mode, planFirst, contextWindow) });
    const cases: ReadonlyMap<string, ClaudeLaunch> = new Map([
      [Resources.claudeProgramCause, ClaudeLaunch.of("/other/claude", request(), "high", "/profile", ["terminal_run"], 5)],
      [Resources.claudeProviderCause, launch(request({ provider: provider("acc-2", "key-2", "http://other.example", true) }))],
      [Resources.claudeApiKeyCause, launch(request({ provider: provider("acc-1", "key-2") }))],
      [Resources.claudeProfileCause, ClaudeLaunch.of("/bin/claude", request(), "high", "/other", ["terminal_run"], 5)],
      [Resources.claudeServerAddressCause, launch(request({ provider: provider("acc-1", "key-1", "http://other.example") }))],
      [Resources.claudeOwnServersCause, launch(request({ provider: provider("acc-1", "key-1", null, true) }))],
      [Resources.claudeWorkingDirectoryCause, launch(request({ workingDirectory: "/other" }))],
      [Resources.claudeInstructionsCause, launch(request({ instructions: "Be brief." }))],
      [Resources.claudeModelCause, launch(settings("opus", null, null, false, null))],
      [Resources.claudeEffortCause, ClaudeLaunch.of("/bin/claude", request(), "low", "/profile", ["terminal_run"], 5)],
      [Resources.claudeSpeedCause, launch(settings(null, "fast", null, false, null))],
      [Resources.claudeModeCause, launch(settings(null, null, "acceptEdits", false, null))],
      [Resources.claudePlanFirstCause, launch(settings(null, null, null, true, null))],
      [Resources.claudeContextWindowCause, launch(settings(null, null, null, false, 200_000))],
      [Resources.claudeEnvironmentCause, launch(request({ environment: { REGION: "eu" } }))],
      [Resources.claudeSharedServersCause, launch(request({ servers: ["search", "docs"] }))],
      [Resources.claudeSharedValuesCause, launch(request({ value: "dummy-two" }))],
      [Resources.claudeToolsCause, ClaudeLaunch.of("/bin/claude", request(), "high", "/profile", ["terminal_run", "computer_click"], 5)],
      [Resources.claudeScratchCause, launch(request({ scratchDirectory: "/scratch" }))],
      [Resources.claudeExtraFoldersCause, launch(request({ extraDirectories: ["/extra"] }))],
      [Resources.claudeMemoryCause, launch(request({ memory: new TurnMemory("/memory", true, []) }))],
      [Resources.claudeStepLimitCause, ClaudeLaunch.of("/bin/claude", request(), "high", "/profile", ["terminal_run"], null)]
    ]);

    Assert.areEqual(22, cases.size);
    for (const [cause, next] of cases)
      Assert.areEqual(cause, launch(request()).causesOf(next).join());
  }

  @TestMethod
  public namesNoCauseForTheSameLaunchOrAnotherSenderAndEveryCauseOfSeveralInOneSentence(): void {
    const { launch, request } = ClaudeLaunchTests;
    const first = launch(request({ environment: { [ProtocolResources.senderTokenVariable]: "dummy-one" } }));
    const both = first.causesOf(ClaudeLaunch.of("/bin/claude", request({ instructions: "Be brief.", workingDirectory: "/other" }), "low", "/profile", ["terminal_run"], 5));

    Assert.areEqual(0, first.causesOf(launch(request({ environment: { [ProtocolResources.senderTokenVariable]: "dummy-two" } }))).length);
    Assert.areEqual("TeamRun started Claude Code again because the chat's folder changed, the teammate's instructions changed and the effort changed.",
      Resources.formatClaudeStartedAgain(both));
  }

  private static launch(request: TurnRequest): ClaudeLaunch {
    return ClaudeLaunch.of("/bin/claude", request, "high", "/profile", ["terminal_run"], 5);
  }

  private static provider(id: string, apiKeyId: string, serverAddress: string | null = null, ownMcpServers: boolean = false): Provider {
    return new Provider(id, "claude", "Work", "/profile", AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z", true, ownMcpServers, null, apiKeyId,
      serverAddress);
  }

  private static request(change: ILaunchChange = {}): TurnRequest {
    const servers = (change.servers ?? ["search"]).map(t => new SharedMcpServerDefinition(t, SharedMcpTransport.Stdio, "npx", [], ["SEARCH_KEY"], null, [], null));
    return new TurnRequest(change.provider ?? ClaudeLaunchTests.provider("acc-1", "key-1"), change.workingDirectory ?? "/work", "Hello",
      change.requested ?? new RequestedSettings("claude", null, null), null, [], change.instructions ?? null, null, change.environment ?? {}, false, null, servers, null,
      undefined, new SharedMcpValues(new Map([["search", new Map([["SEARCH_KEY", change.value ?? "dummy-one"]])]])), null, false, null, false,
      change.scratchDirectory ?? null, change.extraDirectories ?? [], change.memory ?? null);
  }
}
