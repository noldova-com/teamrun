/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

import type { Settings } from "@anthropic-ai/claude-agent-sdk";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApiKeyCommand, ClaudePolicyReader, Resources } from "@noldova/teamrun.providers";

import { RecordingKeyPrinterHost } from "../../fixtures/recording-key-printer-host.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class ClaudePolicyReaderTests {
  @TestMethod
  public async printsTheVerdictOnTheManagedSettingsAndExitsWithZero(): Promise<void> {
    const rerouted = new RecordingKeyPrinterHost();
    const helped = new RecordingKeyPrinterHost();

    await new ClaudePolicyReader(rerouted, ClaudePolicyReaderTests.managedOf({ apiKeyHelper: "echo other" })).runAsync(true);
    await new ClaudePolicyReader(helped, ClaudePolicyReaderTests.managedOf({ policyHelper: { path: "/opt/policy-helper" } })).runAsync(true);
    await Wait.until(() => rerouted.codes.length + helped.codes.length === 2, "The reader did not exit.");

    Assert.areEqual(`${Resources.claudePolicyReroutes}|0`, `${rerouted.chunks.join("")}|${rerouted.codes.join()}`);
    Assert.areEqual(`${Resources.claudePolicyHelper}|0`, `${helped.chunks.join("")}|${helped.codes.join()}`);
  }

  @TestMethod
  public async printsNothingAndExitsWithOneWhenTheSettingsCannotBeReadAndDoesNothingWhenOnlyLoaded(): Promise<void> {
    const failed = new RecordingKeyPrinterHost();
    const loaded = new RecordingKeyPrinterHost();

    await new ClaudePolicyReader(failed, ClaudePolicyReaderTests.failing).runAsync(true);
    await new ClaudePolicyReader(loaded).runAsync(false);

    Assert.areEqual("|1", `${failed.chunks.join("")}|${failed.codes.join()}`);
    Assert.areEqual("|", `${loaded.chunks.join("")}|${loaded.codes.join()}`);
  }

  @TestMethod
  public async sitsInClaudesFolderBesideTheKeyHelpersFolderAndLoadingItsScriptDoesNothing(): Promise<void> {
    const script = new URL("../claude/read-claude-policy.js", pathToFileURL(new ApiKeyCommand(process.platform).script));

    await import(script.href);

    Assert.isTrue(existsSync(script));
  }

  private static managedOf(settings: Settings): () => Promise<readonly Settings[]> {
    return () => Promise.resolve([settings]);
  }

  private static failing(): Promise<readonly Settings[]> {
    return Promise.reject(new Error("The settings can't be read."));
  }
}
