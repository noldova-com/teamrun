/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolDescriptor, ToolRisk } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TeamRunTool } from "@noldova/teamrun.runtime";

@TestClass
export class TeamRunToolTests {
  @TestMethod
  public keepsItsCommandAndGivesNoValuesWithoutArgumentsOrDefaults(): void {
    const tool = new TeamRunTool(TeamRunToolTests.descriptor(), "list-chats");

    Assert.areEqual("list-chats", tool.command);
    Assert.areEqual("{}", JSON.stringify(tool.toValues({ chat_id: "c1" })));
  }

  @TestMethod
  public fillsTheValuesFromItsDefaultsAndEachGivenArgumentButAFalseFlag(): void {
    const tool = new TeamRunTool(TeamRunToolTests.descriptor(), "list-messages",
      new Map([["chat_id", "chatId"], ["limit", "limit"], ["all", "all"], ["before", "before"]]), { limit: 20 });

    const values = tool.toValues({ chat_id: "c1", limit: 5, all: false, other: "x" });
    const flagged = tool.toValues({ all: true });

    Assert.areEqual(JSON.stringify({ limit: 5, chatId: "c1" }), JSON.stringify(values));
    Assert.areEqual(JSON.stringify({ limit: 20, all: true }), JSON.stringify(flagged));
  }

  @TestMethod
  public givesTheCallersIdOrAnEmptyTextOnlyToAToolThatTakesOneWhateverTheArgumentsSay(): void {
    const plain = new TeamRunTool(TeamRunToolTests.descriptor(), "list-chats", new Map([["caller", "caller"]]));
    const listing = new TeamRunTool(TeamRunToolTests.descriptor(), "list-teammates", new Map([["caller", "caller"]]), {}, "caller");

    const named = listing.toValues({ caller: "t9" }, "t1");
    const unnamed = listing.toValues({}, null);
    const ignored = plain.toValues({}, "t1");

    Assert.areEqual("false true", `${String(plain.takesCaller)} ${String(listing.takesCaller)}`);
    Assert.areEqual(JSON.stringify({ caller: "t1" }), JSON.stringify(named));
    Assert.areEqual(JSON.stringify({ caller: "" }), JSON.stringify(unnamed));
    Assert.areEqual("{}", JSON.stringify(ignored));
  }

  private static descriptor(): IToolDescriptor {
    return {
      name: "teamrun_list",
      description: "Lists something.",
      inputSchema: { type: "object" },
      hints: { isReadOnly: true },
      risk: { default: ToolRisk.Low, maximum: ToolRisk.Low },
      deadline: { default: 1000, maximum: 10_000 }
    };
  }
}
