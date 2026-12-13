/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { pathToFileURL } from "node:url";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeKeyGrant, ClaudeKeyCommand } from "@noldova/teamrun.providers";

import { ModuleImports } from "../../fixtures/module-imports.fixture.js";

@TestClass
export class ClaudeKeyCommandTests {
  @TestMethod
  public quotesTheRuntimeScriptAndTokenFileForShOnPosixAndCmdOnWindowsWithoutTheToken(): void {
    const grant = new ClaudeKeyGrant(4100, "secret-token", "/tmp/teamrun-key-1/it's token");
    const posix = new ClaudeKeyCommand("linux", "/opt/Team Run/teamrun", "/opt/app/print-claude-key.js");
    const windows = new ClaudeKeyCommand("win32", "C:\\Program Files\\TeamRun\\TeamRun.exe", "C:\\app\\print-claude-key.js");
    const windowsGrant = new ClaudeKeyGrant(4100, "secret-token", "C:\\Users\\me\\AppData\\Local\\Temp\\teamrun-key-1\\token");

    Assert.areEqual("ELECTRON_RUN_AS_NODE=1 '/opt/Team Run/teamrun' '/opt/app/print-claude-key.js' 4100 '/tmp/teamrun-key-1/it'\\''s token'", posix.commandOf(grant));
    Assert.areEqual("set ELECTRON_RUN_AS_NODE=1&& \"C:\\Program Files\\TeamRun\\TeamRun.exe\" \"C:\\app\\print-claude-key.js\" 4100 "
      + "\"C:\\Users\\me\\AppData\\Local\\Temp\\teamrun-key-1\\token\"", windows.commandOf(windowsGrant));
    Assert.areEqual(JSON.stringify({ apiKeyHelper: posix.commandOf(grant) }), JSON.stringify(posix.settingsOf(grant)));
    Assert.isFalse(posix.commandOf(grant).includes("secret-token") || windows.commandOf(windowsGrant).includes("secret-token"));
  }

  @TestMethod
  public hasEachChildProcessLoadOnlyTheModulesItsWorkNeeds(): void {
    const printer = pathToFileURL(new ClaudeKeyCommand(process.platform).script);

    const printing = ModuleImports.loadedBy(printer);
    const reading = ModuleImports.loadedBy(new URL("read-claude-policy.js", printer));

    Assert.areEqual("@noldova/context.core,claude-key-printer.js,claude-key-resources.js,node:fs/promises,node:http,print-claude-key.js", printing.join(","));
    Assert.areEqual("@anthropic-ai/claude-agent-sdk,@noldova/context.core,claude-key-resources.js,claude-managed-policy.js,claude-policy.reader.js,"
      + "read-claude-policy.js", reading.join(","));
  }
}
