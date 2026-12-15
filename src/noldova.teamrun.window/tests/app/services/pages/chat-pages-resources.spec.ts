/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageEventName, PageMethodName } from "@noldova/teamrun.protocol";

import { ChatPagesResources } from "../../../../src/app/services/pages/chat-pages-resources";

describe("ChatPagesResources", () => {
  it("qualifies Pages' methods and events by TeamRun's module, starting the name lower-case", () => {
    expect([ChatPagesResources.formatQualifiedName(PageMethodName.PageList), ChatPagesResources.updatedName, ChatPagesResources.formatQualifiedName("x")])
      .toEqual([`teamrun.${PageMethodName.PageList.charAt(0).toLowerCase()}${PageMethodName.PageList.slice(1)}`,
        `teamrun.${PageEventName.PageUpdated.charAt(0).toLowerCase()}${PageEventName.PageUpdated.slice(1)}`, "teamrun.x"]);
  });

  it("says how long ago in minutes under an hour, in hours under a day, then in days", () => {
    expect([0, 0.5, 1, 59, 60, 23 * 60 + 59, 24 * 60, 50 * 60].map(t => ChatPagesResources.formatAgo(t)))
      .toEqual([ChatPagesResources.justNowLabel, ChatPagesResources.justNowLabel, "1 min ago", "59 min ago", "1 h ago", "23 h ago", "1 d ago", "2 d ago"]);
  });

  it("describes a first version by its maker, with its kind when asked, and a later one by its maker and editor", () => {
    const separator = ChatPagesResources.separator;

    expect([ChatPagesResources.formatMeta(1, "Ann", "Bob", "now", false), ChatPagesResources.formatMeta(1, "Ann", "Bob", "now", true),
      ChatPagesResources.formatMeta(2, "Ann", "Bob", "now", true)]).toEqual([["v1", "Made by Ann", "now"].join(separator),
      [ChatPagesResources.pageLabel, "v1", "Made by Ann", "now"].join(separator), ["v2", "Made by Ann", "Edited by Bob", "now"].join(separator)]);
  });

  it("words a step's title and failure, keeping the label alone for a blank reason", () => {
    expect([ChatPagesResources.formatEditing("Ann", 3), ChatPagesResources.formatStepTitle("Showing a page", "Plan"),
      ChatPagesResources.formatStepFailure("Couldn't show a page", "Gone"), ChatPagesResources.formatStepFailure("Couldn't show a page", " "),
      ChatPagesResources.formatReadDetail("Plan", 2), ChatPagesResources.formatEditDetail(1, 2), ChatPagesResources.formatOpen("Plan"),
      ChatPagesResources.formatRowMenu("Plan")]).toEqual([`Ann is editing${ChatPagesResources.separator}v3`, `Showing a page${ChatPagesResources.separator}Plan`,
      "Couldn't show a page: Gone", "Couldn't show a page", "Plan, v2", "v1 to v2", "Open Plan", "Plan actions"]);
  });

  it("counts one page or artboard in the singular and others in the plural", () => {
    expect([0, 1, 2].flatMap(t => [ChatPagesResources.formatPageCount(t), ChatPagesResources.formatArtboardCount(t)]))
      .toEqual(["0 pages", "0 artboards", "1 page", "1 artboard", "2 pages", "2 artboards"]);
  });

  it("finds Pages' tools by their name alone or under TeamRun's server, and no other tool or server's", () => {
    expect(["teamrun_show_page", "mcp__teamrun__teamrun_edit_page", "teamrun.teamrun_canvas_arrange", "teamrun:teamrun_read_page",
      "teamrun/teamrun_list_pages", "teamrun_show_pages", "myteamrun_show_page", "other_tool", "mcp__other__teamrun_show_page", "other.teamrun_show_page"]
      .map(t => ChatPagesResources.toolName.exec(t)?.[1] ?? null))
      .toEqual(["teamrun_show_page", "teamrun_edit_page", "teamrun_canvas_arrange", "teamrun_read_page", "teamrun_list_pages", null, null, null, null, null]);
  });

  it("moves a row's focus by one within the list, or to its ends", () => {
    expect(["ArrowDown", "ArrowUp", "Home", "End"].map(t => [ChatPagesResources.rowKeys.get(t)?.(0, 3), ChatPagesResources.rowKeys.get(t)?.(2, 3)]))
      .toEqual([[1, 2], [0, 1], [0, 0], [2, 2]]);
  });

  it("takes a page's file name after its last slash or backslash", () => {
    expect(["D:\\pages\\plan.html", "/pages/plan.html", "plan.html", "/pages/"].map(t => ChatPagesResources.fileNamePattern.exec(t)?.[0] ?? null))
      .toEqual(["plan.html", "plan.html", "plan.html", null]);
  });
});
