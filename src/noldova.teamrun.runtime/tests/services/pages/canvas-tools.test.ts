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
export class CanvasToolsTests {
  @TestMethod
  public listsTheFiveCanvasToolsAfterThePageToolsEachLowRiskWithTheReadToolNext(): void {
    const tools = Pages.tools.slice(4);

    Assert.areEqual("teamrun_canvas_create,teamrun_canvas_read,teamrun_canvas_add_artboard,teamrun_canvas_revise_artboard,teamrun_canvas_arrange",
      tools.map(t => t.name).join());
    Assert.isTrue(tools.every(t => t.nextTool === "teamrun_canvas_read"));
    Assert.isTrue(tools.every(t => JSON.stringify(t.risk) === JSON.stringify({ default: ToolRisk.Low, maximum: ToolRisk.Low })));
    Assert.isTrue(tools.every(t => JSON.stringify(t.deadline) === JSON.stringify({ default: 30_000, maximum: 120_000 })));
    Assert.areEqual("false,true,false,false,false", tools.map(t => t.hints?.isReadOnly).join());
    Assert.areEqual("true,false,true,true,true", tools.map(t => t.marksSending).join());
  }

  @TestMethod
  public requiresEachToolsOwnArgumentsAndRefusesAnyOther(): void {
    const schemas = Pages.tools.slice(4).map(t => JsonReader.fromValue(t.inputSchema));

    Assert.areEqual(JSON.stringify([["title"], ["canvas_id"], ["canvas_id", "base_version", "path", "title"], ["canvas_id", "base_version", "artboard_id"],
      ["canvas_id", "base_version"]]), JSON.stringify(schemas.map(t => t.readStringArray("required"))));
    Assert.isTrue(schemas.every(t => !t.readBoolean("additionalProperties")));
  }

  @TestMethod
  public placesAnArtboardWithAnyXAndYAndAPositiveWidthAndHeight(): void {
    const properties = JsonReader.fromValue(Pages.tools[6]?.inputSchema).readObject("properties");

    Assert.areEqual("canvas_id,base_version,path,title,canvas_page,x,y,width,height", Object.keys(properties.toJson()).join());
    Assert.isFalse(properties.readObject("x").hasField("exclusiveMinimum"));
    Assert.areEqual("0,0", ["width", "height"].map(t => properties.readObject(t).readInteger("exclusiveMinimum")).join());
  }

  @TestMethod
  public arrangesArtboardsByIdAndRenamesPagesWithAGroupThatMayBeCleared(): void {
    const properties = JsonReader.fromValue(Pages.tools[8]?.inputSchema).readObject("properties");
    const artboard = properties.readObject("artboards").readObject("items");
    const page = properties.readObject("pages").readObject("items");

    Assert.areEqual(JSON.stringify(["id"]), JSON.stringify(artboard.readStringArray("required")));
    Assert.areEqual(JSON.stringify(["string", "null"]), JSON.stringify(artboard.readObject("properties").readObject("group").readStringArray("type")));
    Assert.areEqual(JSON.stringify(["name"]), JSON.stringify(page.readStringArray("required")));
    Assert.areEqual("id,name", Object.keys(page.readObject("properties").toJson()).join());
  }
}
