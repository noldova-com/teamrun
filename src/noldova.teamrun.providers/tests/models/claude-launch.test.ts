/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TurnMemory, type TurnRequest } from "@noldova/teamrun.core";
import { RequestedSettings, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ClaudeLaunch, Resources } from "@noldova/teamrun.providers";

import { LaunchRequest } from "../fixtures/launch-request.fixture.js";

@TestClass
export class ClaudeLaunchTests {
  @TestMethod
  public namesEachChangeThatNeedsANewClaudeCode(): void {
    const { launch } = ClaudeLaunchTests;
    const settings = (model: string | null, speed: string | null, mode: string | null, planFirst: boolean, contextWindow: number | null): TurnRequest =>
      LaunchRequest.of(t => t.requested = new RequestedSettings("claude", model, null, speed, mode, planFirst, contextWindow));
    const cases: ReadonlyMap<string, ClaudeLaunch> = new Map([
      [Resources.claudeProgramCause, ClaudeLaunch.of("/other/claude", LaunchRequest.of(), "high", "/profile", ["terminal_run"], 5, false)],
      [Resources.claudeProviderCause, launch(LaunchRequest.of(t => t.provider = LaunchRequest.providerOf("acc-2", "key-2", "http://other.example", true)))],
      [Resources.claudeApiKeyCause, launch(LaunchRequest.of(t => t.provider = LaunchRequest.providerOf("acc-1", "key-2")))],
      [Resources.claudeProfileCause, ClaudeLaunch.of("/bin/claude", LaunchRequest.of(), "high", "/other", ["terminal_run"], 5, false)],
      [Resources.claudeServerAddressCause, launch(LaunchRequest.of(t => t.provider = LaunchRequest.providerOf("acc-1", "key-1", "http://other.example")))],
      [Resources.claudeOwnServersCause, launch(LaunchRequest.of(t => t.provider = LaunchRequest.providerOf("acc-1", "key-1", null, true)))],
      [Resources.claudeWorkingDirectoryCause, launch(LaunchRequest.of(t => t.workingDirectory = "/other"))],
      [Resources.claudeInstructionsCause, launch(LaunchRequest.of(t => t.instructions = "Be brief."))],
      [Resources.claudeModelCause, launch(settings("opus", null, null, false, null))],
      [Resources.claudeEffortCause, ClaudeLaunch.of("/bin/claude", LaunchRequest.of(), "low", "/profile", ["terminal_run"], 5, false)],
      [Resources.claudeSpeedCause, launch(settings(null, "fast", null, false, null))],
      [Resources.claudeModeCause, launch(settings(null, null, "acceptEdits", false, null))],
      [Resources.claudePlanFirstCause, launch(settings(null, null, null, true, null))],
      [Resources.claudeContextWindowCause, launch(settings(null, null, null, false, 200_000))],
      [Resources.claudeEnvironmentCause, launch(LaunchRequest.of(t => t.environment = { REGION: "eu" }))],
      [Resources.claudeSharedServersCause, launch(LaunchRequest.of(t => t.servers = ["search", "docs"]))],
      [Resources.claudeSharedValuesCause, launch(LaunchRequest.of(t => t.value = "dummy-two"))],
      [Resources.claudeToolsCause, ClaudeLaunch.of("/bin/claude", LaunchRequest.of(), "high", "/profile", ["terminal_run", "computer_click"], 5, false)],
      [Resources.claudeScratchCause, launch(LaunchRequest.of(t => t.scratchDirectory = "/scratch"))],
      [Resources.claudeExtraFoldersCause, launch(LaunchRequest.of(t => t.extraDirectories = ["/extra"]))],
      [Resources.claudeMemoryCause, launch(LaunchRequest.of(t => t.memory = new TurnMemory("/memory", true, [])))],
      [Resources.claudeStepLimitCause, ClaudeLaunch.of("/bin/claude", LaunchRequest.of(), "high", "/profile", ["terminal_run"], null, false)],
      [Resources.claudeTrustCause, ClaudeLaunch.of("/bin/claude", LaunchRequest.of(), "high", "/profile", ["terminal_run"], 5, true)]
    ]);

    Assert.areEqual(23, cases.size);
    for (const [cause, next] of cases)
      Assert.areEqual(cause, launch(LaunchRequest.of()).causesOf(next).join());
  }

  @TestMethod
  public namesNoCauseForTheSameLaunchOrAnotherSenderAndEveryCauseOfSeveralInOneSentence(): void {
    const { launch } = ClaudeLaunchTests;
    const first = launch(LaunchRequest.of(t => t.environment = { [ProtocolResources.senderTokenVariable]: "dummy-one" }));
    const both = first.causesOf(ClaudeLaunch.of("/bin/claude", LaunchRequest.of(t => {
      t.instructions = "Be brief.";
      t.workingDirectory = "/other";
    }), "low", "/profile", ["terminal_run"], 5, false));

    Assert.areEqual(0, first.causesOf(launch(LaunchRequest.of(t => t.environment = { [ProtocolResources.senderTokenVariable]: "dummy-two" }))).length);
    Assert.areEqual("TeamRun started Claude Code again because the chat's folder changed, the teammate's instructions changed and the effort changed.",
      Resources.formatClaudeStartedAgain(both));
  }

  @TestMethod
  public takesOnlyTheTrustOfAnotherLaunch(): void {
    const trusted = ClaudeLaunch.of("/bin/claude", LaunchRequest.of(), "low", "/profile", ["terminal_run"], 5, true);
    const other = ClaudeLaunchTests.launch(LaunchRequest.of());

    Assert.areEqual(Resources.claudeEffortCause, trusted.causesOf(other.withTrustOf(trusted)).join("|"));
    Assert.areEqual([Resources.claudeEffortCause, Resources.claudeTrustCause].join("|"), trusted.causesOf(other).join("|"));
  }

  private static launch(request: TurnRequest): ClaudeLaunch {
    return ClaudeLaunch.of("/bin/claude", request, "high", "/profile", ["terminal_run"], 5, false);
  }
}
