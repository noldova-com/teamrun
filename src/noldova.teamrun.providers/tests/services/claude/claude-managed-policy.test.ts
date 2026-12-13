/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeManagedPolicy, Resources } from "@noldova/teamrun.providers";

@TestClass
export class ClaudeManagedPolicyTests {
  @TestMethod
  public putsAReroutingSettingBeforeAPolicyHelperAndClearsAnyOther(): void {
    Assert.areEqual(Resources.claudePolicyReroutes, ClaudeManagedPolicy.verdictOf([{ policyHelper: { path: "/opt/helper" } }, { apiKeyHelper: "echo other" }]));
    Assert.areEqual(Resources.claudePolicyHelper, ClaudeManagedPolicy.verdictOf([{ model: "opus" }, { policyHelper: { path: "/opt/helper" } }]));
    Assert.areEqual(Resources.claudePolicyClear, ClaudeManagedPolicy.verdictOf([{ model: "opus" }]));
    Assert.isTrue(ClaudeManagedPolicy.reroutes({ apiKeyHelper: "echo other" }));
    Assert.isTrue(ClaudeManagedPolicy.reroutes({ env: { ANTHROPIC_AUTH_TOKEN: "other" } }));
    Assert.isFalse(ClaudeManagedPolicy.reroutes({ env: { ANTHROPIC_BASE_URL: "https://api.anthropic.com", OTHER: "1" } }));
    Assert.isFalse(ClaudeManagedPolicy.reroutes({ model: "opus" }));
  }

  @TestMethod
  public async readsTheManagedTierThroughTheAgentSdk(): Promise<void> {
    const managed = await ClaudeManagedPolicy.readAsync();
    const given = await ClaudeManagedPolicy.readAsync({ settingSources: [], managedSettings: { permissions: { deny: ["Bash(teamrun-managed:*)"] } } });

    Assert.isTrue(Array.isArray(managed));
    Assert.isTrue(JSON.stringify(given).includes("Bash(teamrun-managed:*)"), JSON.stringify(given));
  }
}
