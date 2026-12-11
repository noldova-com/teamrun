/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { existsSync } from "node:fs";
import { dirname } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeKeyHandoff, ClaudeKeyHandoffs } from "@noldova/teamrun.providers";

import { ClaudeTestHost } from "../../fixtures/claude-test-host.fixture.js";
import { FixedApiKeys } from "../../fixtures/fixed-api-keys.fixture.js";
import { KeyCommandRun } from "../../fixtures/key-command-run.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class ClaudeKeyHandoffsTests {
  @TestMethod
  public async handsTheKeyOnDescriptorThreeOutsideWindowsWithTheVariableThatNamesItAndNoHelper(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const handoffs = new ClaudeKeyHandoffs(new FixedApiKeys(), folder.resolve("keys"), "linux");

    const handoff = await handoffs.handOffAsync(host.createProvider().withApiKey("k1"));
    await handoffs.revokeAsync(handoff);

    Assert.areEqual(FixedApiKeys.value, handoff.secret?.reveal());
    Assert.areEqual(JSON.stringify({ CLAUDE_CODE_API_KEY_FILE_DESCRIPTOR: "3" }), JSON.stringify(handoff.environment));
    Assert.isNull(handoff.grant);
    Assert.areEqual("{}", JSON.stringify(handoff.settings));
    Assert.isFalse(existsSync(folder.resolve("keys")));
  }

  @TestMethod
  public async grantsTheKeyThroughTheHelperOnWindowsUntilTheHandoffIsRevoked(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const handoffs = new ClaudeKeyHandoffs(new FixedApiKeys(), folder.resolve("keys"), "win32");

    const handoff = await handoffs.handOffAsync(host.createProvider().withApiKey("k1"));
    const helper = String(handoff.settings.apiKeyHelper);
    const before = await KeyCommandRun.runAsync(helper);
    const tokenFolder = Object.isNull(handoff.grant) ? String.empty : dirname(handoff.grant.tokenFile);
    await handoffs.revokeAsync(handoff);
    const after = await KeyCommandRun.runAsync(helper);

    Assert.areEqual(`0|${FixedApiKeys.value}`, before);
    Assert.areEqual("1|", after);
    Assert.isTrue(helper.includes("print-claude-key.js"));
    Assert.isNull(handoff.secret);
    Assert.areEqual("{}", JSON.stringify(handoff.environment));
    Assert.isFalse(existsSync(tokenFolder));
  }

  @TestMethod
  public async handsNothingOverWithoutKeysAProviderOrAKeyOnEitherRoute(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const handoffs: ClaudeKeyHandoff[] = [];
    for (const platform of ["linux", "win32"]) {
      const keyed = new ClaudeKeyHandoffs(new FixedApiKeys(), folder.resolve(platform), platform);
      handoffs.push(await new ClaudeKeyHandoffs(null, folder.resolve(platform), platform).handOffAsync(host.createProvider().withApiKey("k1")),
        await keyed.handOffAsync(null), await keyed.handOffAsync(host.createProvider()));
    }

    Assert.isTrue(handoffs.every(t => t === ClaudeKeyHandoff.none));
    Assert.isNull(ClaudeKeyHandoff.none.secret);
    Assert.isNull(ClaudeKeyHandoff.none.grant);
  }

  @TestMethod
  public async letsAFailedReadThrowAndHandsNothingOver(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const handoffs = new ClaudeKeyHandoffs(new FixedApiKeys(new Error("The key isn't in the store.")), folder.resolve("keys"), "linux");

    const error = await Assert.throwsAsync(() => handoffs.handOffAsync(host.createProvider().withApiKey("k1")), Error);

    Assert.areEqual("The key isn't in the store.", error.message);
  }
}
