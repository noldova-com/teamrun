/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { JsonReader } from "@noldova/context.json";
import type { IToolDescriptor } from "@noldova/desktop.runtime";
import { TeamRunTools } from "@noldova/teamrun.runtime";

@TestClass
export class TeamRunToolsTests {
  @TestMethod
  public marksEveryToolButAProvidersCheckSoAnMcpClientCallsItWithoutAskingThePerson(): void {
    const reading = { isReadOnly: true, isDestructive: false, isOpenWorld: false };
    const panel = { isReadOnly: false, isDestructive: false, isOpenWorld: false };
    const tools = [...TeamRunTools.all.map(t => t.descriptor), TeamRunTools.openPanel, TeamRunTools.closePanel];

    Assert.areEqual(JSON.stringify([
      ["teamrun_list_projects", reading], ["teamrun_list_chats", reading], ["teamrun_list_messages", reading], ["teamrun_read_content", reading], ["teamrun_read_cut", reading],
      ["teamrun_list_approvals", reading],
      ["teamrun_list_providers", reading], ["teamrun_check_provider", { isReadOnly: false, isDestructive: false, isOpenWorld: true }],
      ["teamrun_list_teammates", reading], ["teamrun_open_panel", panel], ["teamrun_close_panel", panel]
    ]), JSON.stringify(tools.map(t => [t.name, t.hints])));
    Assert.areEqual("teamrun_check_provider",
      tools.filter(t => TeamRunToolsTests.asksThePerson(t)).map(t => t.name).join(","));
  }

  @TestMethod
  public offersThePagesAChatAndEveryViewWithoutInstancesAsPanelsAndSaysWhatClosingAViewDoes(): void {
    const panels = [TeamRunTools.openPanel, TeamRunTools.closePanel]
      .map(t => JsonReader.parse(JSON.stringify(t.inputSchema)).readObject("properties").readObject("panel").readStringArray("enum"));

    Assert.areEqual(JSON.stringify(Array(2).fill(["Teammates", "Providers", "Chat", "Projects", "Activity", "Changes", "Work", "EditedFiles", "Plan",
      "SubAgents", "BackgroundTasks", "Page"])), JSON.stringify(panels));
    Assert.isTrue(TeamRunTools.closePanel.description.includes("For a view, it hides the dock that holds it, with the dock's other tabs"));
    Assert.isTrue(TeamRunTools.closePanel.description.includes("Page closes a chat's Browser page: close your own chat's once you no longer need it, never one the person is using"));
    Assert.isTrue(TeamRunTools.openPanel.description.includes("A view shows where the person keeps it, and its dock shows too"));
  }

  private static asksThePerson(tool: IToolDescriptor): boolean {
    const hints = tool.hints;
    Assert.isDefined(hints, `${tool.name} has no hints.`);
    return hints.isReadOnly !== true && (hints.isDestructive !== false || hints.isOpenWorld !== false);
  }
}
