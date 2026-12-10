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
import { Pages } from "@noldova/teamrun.runtime";

@TestClass
export class PageToolsTests {
  @TestMethod
  public listsTheFourPageToolsFirstEachLowRiskWithAThirtySecondDeadlineUpToTwoMinutes(): void {
    const tools = Pages.tools.slice(0, 4);

    Assert.areEqual("teamrun_show_page,teamrun_list_pages,teamrun_read_page,teamrun_edit_page", tools.map(t => t.name).join());
    Assert.isTrue(tools.every(t => JSON.stringify(t.risk) === JSON.stringify({ default: ToolRisk.Low, maximum: ToolRisk.Low })));
    Assert.isTrue(tools.every(t => JSON.stringify(t.deadline) === JSON.stringify({ default: 30_000, maximum: 120_000 })));
    Assert.isTrue(tools.every(t => t.hints?.isDestructive === false && t.hints.isOpenWorld === false));
  }

  @TestMethod
  public requiresEachToolsOwnArgumentsAndRefusesAnyOther(): void {
    const schemas = Pages.tools.slice(0, 4).map(t => JsonReader.fromValue(t.inputSchema));

    Assert.areEqual(JSON.stringify([["path", "title"], [], ["page_id"], ["page_id", "base_version"]]),
      JSON.stringify(schemas.map(t => t.readStringArray("required"))));
    Assert.isTrue(schemas.every(t => !t.readBoolean("additionalProperties")));
    Assert.areEqual("page_id,version", Object.keys(schemas[2]?.readObject("properties").toJson() ?? {}).join());
  }

  @TestMethod
  public letsAnEditGiveHtmlOrAtLeastOneExactFindAndReplace(): void {
    const properties = JsonReader.fromValue(Pages.tools[3]?.inputSchema).readObject("properties");
    const edits = properties.readObject("edits");
    const edit = edits.readObject("items");

    Assert.areEqual("page_id,base_version,html,edits,title", Object.keys(properties.toJson()).join());
    Assert.areEqual(1, edits.readInteger("minItems"));
    Assert.areEqual(JSON.stringify(["find", "replace"]), JSON.stringify(edit.readStringArray("required")));
    Assert.areEqual(1, edit.readObject("properties").readObject("find").readInteger("minLength"));
    Assert.isFalse(edit.readObject("properties").readObject("replace").hasField("minLength"));
  }
}
