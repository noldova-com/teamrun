/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { pathToFileURL } from "node:url";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApiKeyGrant, ApiKeyCommand } from "@noldova/teamrun.providers";

import { ModuleImports } from "../../fixtures/module-imports.fixture.js";

@TestClass
export class ApiKeyCommandTests {
  @TestMethod
  public quotesTheRuntimeScriptAndTokenFileForShOnPosixAndCmdOnWindowsAndForShOnEveryPlatformWhenAskedWithoutTheToken(): void {
    const grant = new ApiKeyGrant(4100, "secret-token", "/tmp/teamrun-key-1/it's token");
    const posix = new ApiKeyCommand("linux", "/opt/Team Run/teamrun", "/opt/app/print-api-key.js");
    const windows = new ApiKeyCommand("win32", "C:\\Program Files\\TeamRun\\TeamRun.exe", "C:\\app\\print-api-key.js");
    const windowsGrant = new ApiKeyGrant(4100, "secret-token", "C:\\Users\\me\\AppData\\Local\\Temp\\teamrun-key-1\\token");

    Assert.areEqual("ELECTRON_RUN_AS_NODE=1 '/opt/Team Run/teamrun' '/opt/app/print-api-key.js' 4100 '/tmp/teamrun-key-1/it'\\''s token'", posix.commandOf(grant));
    Assert.areEqual("set ELECTRON_RUN_AS_NODE=1&& \"C:\\Program Files\\TeamRun\\TeamRun.exe\" \"C:\\app\\print-api-key.js\" 4100 "
      + "\"C:\\Users\\me\\AppData\\Local\\Temp\\teamrun-key-1\\token\"", windows.commandOf(windowsGrant));
    Assert.areEqual(posix.commandOf(grant), posix.posixCommandOf(grant));
    Assert.areEqual("ELECTRON_RUN_AS_NODE=1 'C:\\Program Files\\TeamRun\\TeamRun.exe' 'C:\\app\\print-api-key.js' 4100 "
      + "'C:\\Users\\me\\AppData\\Local\\Temp\\teamrun-key-1\\token'", windows.posixCommandOf(windowsGrant));
    Assert.isFalse(posix.commandOf(grant).includes("secret-token") || windows.commandOf(windowsGrant).includes("secret-token"));
  }

  @TestMethod
  public hasEachChildProcessLoadOnlyTheModulesItsWorkNeeds(): void {
    const printer = pathToFileURL(new ApiKeyCommand(process.platform).script);

    const printing = ModuleImports.loadedBy(printer);
    const reading = ModuleImports.loadedBy(new URL("../claude/read-claude-policy.js", printer));

    Assert.areEqual("@noldova/context.core,api-key-printer.js,api-key-resources.js,node:fs/promises,node:http,print-api-key.js", printing.join(","));
    Assert.areEqual("../keys/api-key-resources.js,@anthropic-ai/claude-agent-sdk,@noldova/context.core,claude-key-resources.js,claude-managed-policy.js,"
      + "claude-policy.reader.js,read-claude-policy.js", reading.join(","));
  }
}
