/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolRisk } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Harness, MethodName } from "@noldova/teamrun.protocol";
import { ChangeGuard, Resources, TeamRunChanges } from "@noldova/teamrun.runtime";

@TestClass
export class TeamRunChangesTests {
  @TestMethod
  public describesEachChangeOnceAsASendingToolThatTakesOnlyItsOwnArgumentsIsDestructiveAboveLowRiskAndCanRiseAboveItsDefaultOnlyForATeammateUpdate(): void {
    const descriptors = [...TeamRunChanges.all.map(t => t.descriptor), TeamRunChanges.send, TeamRunChanges.messageReport];

    Assert.areEqual(descriptors.length, new Set(descriptors.map(t => t.name)).size);
    for (const descriptor of descriptors) {
      const schema = JsonReader.fromValue(descriptor.inputSchema);
      Assert.isTrue(descriptor.marksSending ?? false, descriptor.name);
      Assert.isFalse(schema.readBoolean("additionalProperties"), descriptor.name);
      Assert.areEqual(descriptor.name === Resources.updateTeammateTool ? ToolRisk.High : descriptor.risk?.default, descriptor.risk?.maximum, descriptor.name);
      Assert.areEqual(descriptor.risk?.default !== ToolRisk.Low, descriptor.hints?.isDestructive, descriptor.name);
    }
  }

  @TestMethod
  public fillsANewTeammatesPayloadFromItsArgumentsOverItsDefaults(): void {
    const change = TeamRunChanges.all.find(t => t.descriptor.name === Resources.createTeammateTool);

    const payload = change?.payloadOf({ [Resources.nameArgument]: "Ada", [Resources.providerIdArgument]: "p1", [Resources.modelArgument]: "opus" });

    Assert.areEqual(MethodName.TeammateCreate, change?.method);
    Assert.isTrue(change?.asks ?? false);
    Assert.areEqual(JSON.stringify({
      [Resources.roleField]: null, [Resources.harnessField]: Harness.Provider, [Resources.modelField]: "opus", [Resources.effortField]: null,
      [Resources.nameField]: "Ada", [Resources.providerIdField]: "p1"
    }), JSON.stringify(payload));
  }

  @TestMethod
  public asksForEachChatFolderChangeGuardedAsAChatFolderWithOnlyTheFolderRequired(): void {
    const folders = TeamRunChanges.all.filter(t => [MethodName.ChatFolderAttach, MethodName.ChatFolderAdd, MethodName.ChatFolderRemove].includes(t.method));

    Assert.areEqual(3, folders.length);
    for (const change of folders) {
      Assert.isTrue(change.asks, change.descriptor.name);
      Assert.areEqual(ChangeGuard.ChatFolder, change.guard, change.descriptor.name);
      Assert.areEqual(JSON.stringify([Resources.folderArgument]), JSON.stringify(JsonReader.fromValue(change.descriptor.inputSchema).readStringArray("required")));
    }
  }

  @TestMethod
  public describesSendingAMessageAndMessagingAReportAsMediumRiskWithTheirRequiredArguments(): void {
    const required = [TeamRunChanges.send, TeamRunChanges.messageReport].map(t => JsonReader.fromValue(t.inputSchema).readStringArray("required"));

    Assert.areEqual(JSON.stringify([Resources.sendMessageTool, Resources.messageReportTool]),
      JSON.stringify([TeamRunChanges.send.name, TeamRunChanges.messageReport.name]));
    Assert.areEqual(JSON.stringify([[Resources.chatIdArgument, Resources.textArgument], [Resources.teammateIdArgument, Resources.textArgument]]),
      JSON.stringify(required));
    Assert.areEqual(JSON.stringify([ToolRisk.Medium, ToolRisk.Medium]), JSON.stringify([TeamRunChanges.send.risk?.default, TeamRunChanges.messageReport.risk?.default]));
  }
}
