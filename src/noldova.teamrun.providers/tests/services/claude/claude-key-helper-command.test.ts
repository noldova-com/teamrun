/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeKeyGrant, ClaudeKeyHelperCommand } from "@noldova/teamrun.providers";

@TestClass
export class ClaudeKeyHelperCommandTests {
  @TestMethod
  public quotesTheRuntimeScriptAndTokenFileForShOnPosixAndCmdOnWindowsWithoutTheToken(): void {
    const grant = new ClaudeKeyGrant(4100, "secret-token", "/tmp/teamrun-key-1/it's token");
    const posix = new ClaudeKeyHelperCommand("linux", "/opt/Team Run/teamrun", "/opt/app/print-claude-key.js");
    const windows = new ClaudeKeyHelperCommand("win32", "C:\\Program Files\\TeamRun\\TeamRun.exe", "C:\\app\\print-claude-key.js");
    const windowsGrant = new ClaudeKeyGrant(4100, "secret-token", "C:\\Users\\me\\AppData\\Local\\Temp\\teamrun-key-1\\token");

    Assert.areEqual("ELECTRON_RUN_AS_NODE=1 '/opt/Team Run/teamrun' '/opt/app/print-claude-key.js' 4100 '/tmp/teamrun-key-1/it'\\''s token'", posix.commandOf(grant));
    Assert.areEqual("set ELECTRON_RUN_AS_NODE=1&& \"C:\\Program Files\\TeamRun\\TeamRun.exe\" \"C:\\app\\print-claude-key.js\" 4100 "
      + "\"C:\\Users\\me\\AppData\\Local\\Temp\\teamrun-key-1\\token\"", windows.commandOf(windowsGrant));
    Assert.areEqual(JSON.stringify({ apiKeyHelper: posix.commandOf(grant) }), JSON.stringify(posix.settingsOf(grant)));
    Assert.isFalse(posix.commandOf(grant).includes("secret-token") || windows.commandOf(windowsGrant).includes("secret-token"));
  }
}
