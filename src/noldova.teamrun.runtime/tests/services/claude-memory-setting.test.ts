/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeMemorySetting } from "@noldova/teamrun.runtime";

import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";

@TestClass
export class ClaudeMemorySettingTests {
  @TestMethod
  public followsTheTeammateByDefaultAndKeepsTheUsualFolderOnlyWhenThePersonChoosesItAtEachCall(): void {
    const settings = new DeclaredSettings();
    const read = ClaudeMemorySetting.readerOf(settings);

    Assert.isTrue(read());
    settings.write("teamrun.claudeMemory", "Usual");
    Assert.isFalse(read());
    settings.write("teamrun.claudeMemory", "Teammate");
    Assert.isTrue(read());
  }
}
