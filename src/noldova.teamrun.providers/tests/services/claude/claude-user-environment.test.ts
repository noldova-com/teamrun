/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeUserEnvironment, ConfigurationUnreadableException } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class ClaudeUserEnvironmentTests {
  @TestMethod
  public async readsOnlyTheStringValuesOfTheUserSettingsEnvAndNoneWithoutTheFileOrItsEnv(): Promise<void> {
    using directory = new TemporaryDirectory();
    const profile = directory.resolve("profile");
    const bare = directory.resolve("bare");
    mkdirSync(profile, { recursive: true });
    mkdirSync(bare, { recursive: true });
    writeFileSync(directory.resolve("profile", "settings.json"), JSON.stringify({ env: { HTTPS_PROXY: "http://proxy.example:8080", DEBUG: 1 } }));
    writeFileSync(directory.resolve("bare", "settings.json"), JSON.stringify({ model: "opus" }));

    const read = await ClaudeUserEnvironment.readAsync(profile);
    const missing = await ClaudeUserEnvironment.readAsync(directory.resolve("missing"));
    const unset = await ClaudeUserEnvironment.readAsync(bare);

    Assert.areEqual(JSON.stringify([{ HTTPS_PROXY: "http://proxy.example:8080" }, {}, {}]), JSON.stringify([read, missing, unset]));
  }

  @TestMethod
  public async refusesUserSettingsThatArentJsonOrWhoseEnvIsntAnObject(): Promise<void> {
    using directory = new TemporaryDirectory();
    mkdirSync(directory.resolve("broken"), { recursive: true });
    mkdirSync(directory.resolve("listed"), { recursive: true });
    writeFileSync(directory.resolve("broken", "settings.json"), "{");
    writeFileSync(directory.resolve("listed", "settings.json"), JSON.stringify({ env: ["HTTPS_PROXY"] }));

    const refusals = [await Assert.throwsAsync(() => ClaudeUserEnvironment.readAsync(directory.resolve("broken")), ConfigurationUnreadableException),
      await Assert.throwsAsync(() => ClaudeUserEnvironment.readAsync(directory.resolve("listed")), ConfigurationUnreadableException)];

    Assert.isTrue(refusals.every(t => t.message.includes("settings.json")), refusals.map(t => t.message).join("\n"));
  }
}
