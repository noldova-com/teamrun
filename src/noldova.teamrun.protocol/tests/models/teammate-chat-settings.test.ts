/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatMemberSettings, TeammateChatSettings } from "@noldova/teamrun.protocol";

@TestClass
export class TeammateChatSettingsTests {
  @TestMethod
  public preservesItsFieldsAndRejectsABlankOne(): void {
    const own = new TeammateChatSettings("c1", "Fix login", "bypassPermissions", new ChatMemberSettings("opus", "high", "fast"));
    const plain = new TeammateChatSettings("c2", "Docs", null, null);
    const following = new TeammateChatSettings("c3", "Notes", null, null, true);

    for (const settings of [own, plain, following])
      Assert.areEqual(JSON.stringify(settings.toJson()), JSON.stringify(TeammateChatSettings.fromJson(settings.toJson()).toJson()));
    Assert.areEqual("false, true", [plain, following].map(t => TeammateChatSettings.fromJson(t.toJson()).followsDefaultMode).join(", "));
    Assert.areEqual("$.input.title", Assert.throws(() => TeammateChatSettings.fromJson({ ...own.toJson(), title: " " }, "$.input"), JsonException).path);
    Assert.throws(() => new TeammateChatSettings(" ", "Docs", null, null), ArgumentException);
    Assert.throws(() => new TeammateChatSettings("c1", " ", null, null), ArgumentException);
    Assert.throws(() => new TeammateChatSettings("c1", "Docs", " ", null), ArgumentException);
  }
}
