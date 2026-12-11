/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeKeyGate, Resources } from "@noldova/teamrun.protocol";

@TestClass
export class ClaudeKeyGateTests {
  @TestMethod
  public readsTheDescriptorFromTheGateOnAndCountsAPrereleaseOfTheGateAsBelowIt(): void {
    const versions = ["2.1.300 (Claude Code)", "2.1.301", "2.2.0", "3.0.0", "2.1.301-rc.1", "2.1.300-rc.1", "2.1.299", "2.0.999", "1.9.9", "2.1",
      "not a version", null];

    const read = versions.map(t => ClaudeKeyGate.readsDescriptor(t));

    Assert.areEqual(JSON.stringify([true, true, true, true, true, false, false, false, false, false, false, false]), JSON.stringify(read));
    Assert.areEqual(Resources.claudeKeyDescriptorVersion, Resources.claudeKeyDescriptorParts.join("."));
  }
}
