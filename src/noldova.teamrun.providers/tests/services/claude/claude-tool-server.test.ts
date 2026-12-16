/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.providers";

import { ClaudeToolServer } from "../../../src/services/claude/claude-tool-server.js";

@TestClass
export class ClaudeToolServerTests {
  @TestMethod
  public describesTeamRunsServerAsAnHttpEntryWithTheTokenInItsHeader(): void {
    const server = ClaudeToolServer.of("http://127.0.0.1:4711/mcp", "made-up");

    Assert.areEqual(JSON.stringify({ type: "http", url: "http://127.0.0.1:4711/mcp", headers: { Authorization: "Bearer made-up" },
      timeout: Resources.claudeToolTimeout }), JSON.stringify(server));
  }
}
