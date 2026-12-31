/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type IToolCallPermissions, PermissionDecision, PermissionOutcome, PermissionQuestion, ToolCall, ToolRisk } from "@noldova/desktop.runtime";
import { AutomationMode, PermissionAnswer, type PermissionAsk } from "@noldova/teamrun.core";
import { type AutomationRule, AutomationsPayload, ErrorCode } from "@noldova/teamrun.protocol";
import { AutomationProposeTool, PermissionAnswerer, Resources } from "@noldova/teamrun.runtime";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeServices } from "../fixtures/change-services.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";
import { ToolFailureText } from "../fixtures/tool-failure-text.fixture.js";

@TestClass
export class AutomationProposeToolTests {
  private static readonly DAILY: JsonObject = { name: "Morning check", text: "Look at what is new", repeat: "Daily", time: "08:00" };

  private readonly saved: AutomationRule[] = [];
  private readonly shown: AutomationMode[] = [];
  private mode: AutomationMode = new AutomationMode("fake", "ask", 1, "Ask first");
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
    Assert.areEqual(JSON.stringify([["Morning check", "t1", "p1", null, "ask"]]), JSON.stringify(this.saved.map(t =>
      [t.name, t.teammateId, t.projectId, t.chatId, t.mode])));
    Assert.areEqual(1, this.shown.length);
    Assert.areEqual(this.mode, this.shown[0]);
  }

  @TestMethod
  public async savesNothingWhenDeniedForARunAnAutomationStartedAnEndedTurnOrNoTeammate(): Promise<void> {
    const denying = new ScriptedPermissions(() => PermissionDecision.Denied);
    const allowing = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    const failures = [
      await ToolFailureText.ofAsync(this.toolOf(), AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, denying)),
      await ToolFailureText.ofAsync(this.toolOf(true), AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, allowing)),
      await ToolFailureText.ofAsync(this.toolOf(false, null), AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, allowing)),
      await ToolFailureText.ofAsync(this.toolOf(), AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, allowing, "c2/default")),
      await ToolFailureText.ofAsync(this.toolOf(), AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, allowing, "c2/gone"))
    ];

    Assert.isTrue(failures[1]?.endsWith(Resources.automationRunRefused) ?? false, failures[1]);
    Assert.isTrue(failures[2]?.endsWith(Resources.automationNoRunningTurn) ?? false, failures[2]);
    Assert.isTrue(failures[3]?.endsWith(Resources.automationNeedsTeammate) ?? false, failures[3]);
    Assert.isTrue(failures[4]?.endsWith(Resources.automationNoRunningTurn) ?? false, failures[4]);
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

    Assert.areEqual(JSON.stringify([null, "c2"]), JSON.stringify(this.saved.flatMap(t => [t.projectId, t.chatId])));
    Assert.isFalse(permissions.requests[0]?.details[3]?.value === "A chat of its own");
  }

  @TestMethod
  @TestData(3, "Everything", "Everything. A run works without asking you, also while you are away")
  @TestData(null, "Bold", "Bold. TeamRun doesn't know what this mode allows, so a run may work without asking you")
  @TestData(1, null, "The teammate's own")
  public async warnsOfAModeThatAsksNothing(level: number | null, name: string | null, words: string): Promise<void> {
    this.mode = new AutomationMode("fake", "m", level, name);
    const permissions = new ScriptedPermissions(() => PermissionDecision.AllowedOnce);

    await this.toolOf().handleAsync(AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, permissions));

    Assert.areEqual(words, permissions.requests[0]?.details[2]?.value);
  }

  @TestMethod
  @TestData(PermissionAnswer.AllowedOnce, 1)
  @TestData(PermissionAnswer.Denied, 0)
  public async asksWithARequestNoModeAnswersByItselfAndSavesNothingWhileItWaits(answer: PermissionAnswer, saved: number): Promise<void> {
    const asked = Promise.withResolvers<PermissionAsk>();
    const answered = Promise.withResolvers<PermissionAnswer>();
    const answerer = new PermissionAnswerer({
      askPermissionAsync: (_session, _module, ask) => {
        asked.resolve(ask);
        return answered.promise;
      }
    });
    const permissions: IToolCallPermissions = {
      requestAsync: async request => new PermissionOutcome(await answerer.answerAsync(new PermissionQuestion("teamrun", "s1", "c2/t1", request),
        new AbortController().signal))
    };

    const ended = this.toolOf().handleAsync(AutomationProposeToolTests.callOf(AutomationProposeToolTests.DAILY, permissions)).then(() => true, () => false);
    const { payload, remembersInChat, offersAllowOnce, isSessionOwned } = await asked.promise;
    const whileWaiting = this.saved.length;
    answered.resolve(answer);

    Assert.areEqual(saved === 1, await ended);
    Assert.areEqual("High false true false", [JsonReader.fromValue(payload).readString("risk"), remembersInChat, offersAllowOnce, isSessionOwned].join(" "));
    Assert.areEqual(0, whileWaiting);
    Assert.areEqual(saved, this.saved.length);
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
      addAsync: (rule, shown) => {
        if (this.failure instanceof Error)
          return Promise.reject(this.failure);
        this.saved.push(rule);
        this.shown.push(shown);
        return Promise.resolve(new AutomationsPayload([], [], false, false));
      }
    }, {
      automationModeAsync: () => Promise.resolve(this.mode),
      startedByItselfAsync: () => Promise.resolve(isStartedByItself)
    }, { senderTokenOf: () => token }, services.chatsService, services.teammatesService);
  }

  private static callOf(input: JsonObject, permissions: IToolCallPermissions, scope: string = "c2/t1"): ToolCall {
    return new ToolCall("s1", scope, {}, input, 30_000, new AbortController().signal, permissions);
  }
}
