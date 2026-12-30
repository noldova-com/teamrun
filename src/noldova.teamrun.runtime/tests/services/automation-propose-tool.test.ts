/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { PermissionDecision, ToolCall, ToolRisk } from "@noldova/desktop.runtime";
import { AutomationMode } from "@noldova/teamrun.core";
import { type AutomationSaveParams, AutomationsPayload, ErrorCode } from "@noldova/teamrun.protocol";
import { AutomationProposeTool, Resources } from "@noldova/teamrun.runtime";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeServices } from "../fixtures/change-services.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";
import { ToolFailureText } from "../fixtures/tool-failure-text.fixture.js";

@TestClass
export class AutomationProposeToolTests {
  private static readonly DAILY: JsonObject = { name: "Morning check", text: "Look at what is new", repeat: "Daily", time: "08:00" };

  private readonly saved: AutomationSaveParams[] = [];
  private modes: readonly AutomationMode[] = [new AutomationMode("fake", "ask", 1, "Ask first")];
  private failure: Error | null = null;

  @TestMethod
  public async showsTheTaskTheTimeAndTheModeAndSavesOnlyOnceAllowed(): Promise<void> {
    const permissions = new ScriptedPermissions(() => {
      Assert.areEqual(0, this.saved.length);
      return PermissionDecision.AllowedOnce;
    });

    await this.toolOf().handleAsync(AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, permissions));

    Assert.areEqual(JSON.stringify([ToolRisk.High, "Add the automation \"Morning check\", which starts Ada by itself", [["Starts", "Every day at 08:00"],
      ["Task", "Look at what is new"], ["Mode", "Ask first"], ["Chat", "A chat of its own"]]]),
    JSON.stringify([permissions.requests[0]?.risk, permissions.requests[0]?.title, permissions.requests[0]?.details.map(t => [t.label, t.value])]));
    Assert.areEqual(JSON.stringify([[null, "Morning check", "t1", "p1", null, "ask"]]), JSON.stringify(this.saved.map(t =>
      [t.automationId, t.rule.name, t.rule.teammateId, t.rule.projectId, t.rule.chatId, t.rule.mode])));
  }

  @TestMethod
  public async savesNothingWhenDeniedForARunAnAutomationStartedAndForAnEndedTurn(): Promise<void> {
    const denying = new ScriptedPermissions(() => PermissionDecision.Denied);
    const allowing = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    const failures = [
      await ToolFailureText.ofAsync(this.toolOf(), AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, denying)),
      await ToolFailureText.ofAsync(this.toolOf(true), AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, allowing)),
      await ToolFailureText.ofAsync(this.toolOf(false, null), AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, allowing))
    ];

    Assert.isTrue(failures[1]?.endsWith(Resources.automationRunRefused) ?? false, failures[1]);
    Assert.areEqual(3, failures.length);
    Assert.areEqual(0, this.saved.length);
    Assert.areEqual(0, allowing.requests.length);
  }

  @TestMethod
  public async asksForNothingWithAShortIntervalAWrongDayOrRepositoryOrBothStarts(): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const inputs: readonly JsonObject[] = [{ repeat: "Hours", hours: 0 }, { repeat: "Weekdays", time: "08:00", days: ["Someday"] },
      { event: "IssueOpened", repository: "trial" }, { repeat: "Daily", time: "08:00", event: "IssueOpened", repository: "sample/trial" }, {}];

    for (const input of inputs)
      await ToolFailureText.ofAsync(this.toolOf(), AutomationProposeToolTests.callOf({ name: "Check", text: "Look", ...input }, permissions));

    Assert.areEqual(0, permissions.requests.length);
    Assert.areEqual(0, this.saved.length);
  }

  @TestMethod
  @TestData({ repeat: "Weekdays", days: ["Friday", "Monday"], time: "08:00" }, "Monday, Friday at 08:00")
  @TestData({ repeat: "Once", date: "2030-01-15", time: "08:00" }, "Once on 2030-01-15 at 08:00")
  @TestData({ repeat: "Hours", hours: 1 }, "Every hour")
  @TestData({ repeat: "Hours", hours: 4 }, "Every 4 hours")
  @TestData({ event: "CheckFailed", repository: "sample/trial" },
    "When a check fails in sample/trial, by someone who can write there, only on what you opened")
  @TestData({ event: "Commented", repository: "sample/trial", only_mine: false },
    "When an issue or a pull request gets a comment in sample/trial, by someone who can write there")
  public async saysWhenItStarts(start: JsonObject, words: string): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    await this.toolOf().handleAsync(AutomationProposeToolTests.callOf({ name: "Check", text: "Look", ...start }, permissions));

    Assert.areEqual(words, permissions.requests[0]?.details[0]?.value);
    Assert.areEqual(1, this.saved.length);
  }

  @TestMethod
  public async goesOnInThisChatWhenAskedTo(): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    await this.toolOf().handleAsync(AutomationProposeToolTests.callOf({ ...AutomationProposeToolTests.DAILY, in_this_chat: true }, permissions));

    Assert.areEqual(JSON.stringify([null, "c2"]), JSON.stringify(this.saved.flatMap(t => [t.rule.projectId, t.rule.chatId])));
    Assert.isFalse(permissions.requests[0]?.details[3]?.value === "A chat of its own");
  }

  @TestMethod
  @TestData(3, "Everything", "Everything. A run works without asking you, also while you are away")
  @TestData(null, "Bold", "Bold. TeamRun doesn't know what this mode allows, so a run may work without asking you")
  @TestData(1, null, "The teammate's own")
  public async warnsOfAModeThatAsksNothing(level: number | null, name: string | null, words: string): Promise<void> {
    this.modes = [new AutomationMode("fake", "m", level, name)];
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    await this.toolOf().handleAsync(AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, permissions));

    Assert.areEqual(words, permissions.requests[0]?.details[2]?.value);
  }

  @TestMethod
  @TestData("fake", "all", 3)
  @TestData("fake", "ask", 3)
  @TestData("other", "ask", 1)
  public async savesNothingWhenTheModeIsAnotherOnceThePersonAllowsIt(kind: string, id: string, level: number): Promise<void> {
    this.modes = [new AutomationMode("fake", "ask", 1, "Ask first"), new AutomationMode(kind, id, level, "Other")];
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    const failure = await ToolFailureText.ofAsync(this.toolOf(), AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, permissions));

    Assert.areEqual(1, permissions.requests.length);
    Assert.isTrue(failure.endsWith(Resources.automationModeMoved), failure);
    Assert.areEqual(0, this.saved.length);
  }

  @TestMethod
  public async saysWhyItWasNotSavedAndPassesOnWhatIsNoRefusal(): Promise<void> {
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);
    const call = AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, permissions);

    this.failure = new ServiceException(ErrorCode.Conflict, "There are enough.", []);
    const refusal = await ToolFailureText.ofAsync(this.toolOf(), call);
    this.failure = new Error("Broken");
    const broken = await Assert.throwsAsync(() => this.toolOf().handleAsync(call), Error);

    Assert.isTrue(refusal.endsWith("There are enough."), refusal);
    Assert.areEqual("Broken", broken.message);
  }

  private toolOf(isStartedByItself: boolean = false, token: string | null = "token-1"): AutomationProposeTool {
    const services = new ChangeServices();
    return new AutomationProposeTool("teamrun", {
      saveAsync: params => {
        if (this.failure instanceof Error)
          return Promise.reject(this.failure);
        this.saved.push(params);
        return Promise.resolve(new AutomationsPayload([], [], false, false));
      }
    }, {
      automationModeAsync: () => {
        const [mode, ...later] = this.modes;
        this.modes = later.length === 0 ? this.modes : later;
        return Object.isUndefined(mode) ? Promise.reject(new Error("No mode")) : Promise.resolve(mode);
      },
      startedByItselfAsync: () => Promise.resolve(isStartedByItself)
    }, { senderTokenOf: () => token }, services.chatsService, services.teammatesService);
  }

  private static callOf(input: JsonObject, permissions: ScriptedPermissions): ToolCall {
    return new ToolCall("s1", "c2/t1", {}, input, 30_000, new AbortController().signal, permissions);
  }
}
