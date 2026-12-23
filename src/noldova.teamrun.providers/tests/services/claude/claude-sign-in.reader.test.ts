/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AuthStatus } from "@noldova/teamrun.protocol";
import { ClaudeSignInReader, Resources } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class ClaudeSignInReaderTests {
  private static readonly reader: ClaudeSignInReader = new ClaudeSignInReader();

  @TestMethod
  @TestData(null, false)
  @TestData("{}", false)
  @TestData("{\"env\":{},\"model\":\"opus\"}", false)
  @TestData("{\"env\":{\"CLAUDE_CODE_USE_BEDROCK\":\"1\"}}", true)
  @TestData("{\"apiKeyHelper\":\"./key.sh\"}", true)
  @TestData("{ broken", true)
  public async readsWhetherAProjectsOwnSettingsMayBringTheAccess(settings: string | null, expected: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    const read: boolean[] = [];

    for (const file of ["settings.json", "settings.local.json"]) {
      const folder = directory.resolve(file);
      mkdirSync(join(folder, ".claude"), { recursive: true });
      if (!Object.isNull(settings))
        writeFileSync(join(folder, ".claude", file), settings);
      read.push(await ClaudeSignInReaderTests.reader.folderMaySignInAsync(folder));
    }

    Assert.areEqual(`${expected},${expected}`, read.join(","));
  }

  @TestMethod
  public async leavesTheAccessOpenWhenAProjectsSettingsCantBeReadOrAreTooLarge(): Promise<void> {
    using directory = new TemporaryDirectory();
    const [unreadable, large] = [directory.resolve("unreadable"), directory.resolve("large")];
    mkdirSync(join(unreadable, ".claude", "settings.json"), { recursive: true });
    mkdirSync(join(large, ".claude"), { recursive: true });
    writeFileSync(join(large, ".claude", "settings.json"), `{}${" ".repeat(Resources.maximumConfigurationBytes)}`);

    Assert.isTrue(await ClaudeSignInReaderTests.reader.folderMaySignInAsync(unreadable));
    Assert.isTrue(await ClaudeSignInReaderTests.reader.folderMaySignInAsync(large));
  }

  @TestMethod
  public readsEveryStatusShape(): void {
    const signedIn = ClaudeSignInReaderTests.reader.read("noise before {\"loggedIn\":true,\"email\":\"a@b.c\",\"subscriptionType\":\"max\",\"orgName\":\"Org\",\"authMethod\":\"claude.ai\"}", "2.1.0");
    const bare = ClaudeSignInReaderTests.reader.read("{\"loggedIn\":true}", null);
    const signedOut = ClaudeSignInReaderTests.reader.read("{\"loggedIn\":false}", "2.1.0");
    const unknown = ClaudeSignInReaderTests.reader.read("{}", "2.1.0");
    const noJson = ClaudeSignInReaderTests.reader.read("nothing here", "2.1.0");
    const badJson = ClaudeSignInReaderTests.reader.read("{ broken", null);

    Assert.areEqual(AuthStatus.LoggedIn, signedIn.authStatus);
    Assert.areEqual("a@b.c", signedIn.identity?.email);
    Assert.areEqual("max", signedIn.identity?.plan);
    Assert.areEqual("Org", signedIn.identity?.organization);
    Assert.areEqual("claude.ai", signedIn.identity?.authMethod);
    Assert.areEqual("2.1.0", signedIn.harnessVersion);
    Assert.isUndefined(bare.identity?.email);
    Assert.areEqual(AuthStatus.LoggedOut, signedOut.authStatus);
    Assert.areEqual(AuthStatus.LoggedOut, unknown.authStatus);
    Assert.areEqual(AuthStatus.Error, noJson.authStatus);
    Assert.areEqual("Unexpected output from the sign-in check: nothing here", noJson.error);
    Assert.areEqual(AuthStatus.Error, badJson.authStatus);
    Assert.isTrue(badJson.error?.startsWith("Unexpected output from the sign-in check: ") ?? false);
  }
}
