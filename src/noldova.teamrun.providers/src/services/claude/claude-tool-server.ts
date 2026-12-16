/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { McpServerConfig } from "@anthropic-ai/claude-agent-sdk";

import { Resources } from "../../resources.js";

export class ClaudeToolServer {
  public static of(url: string, token: string): McpServerConfig {
    return { type: Resources.claudeHttpServerType, url, headers: { [Resources.authorizationHeader]: Resources.formatBearerValue(token) },
      timeout: Resources.claudeToolTimeout };
  }
}
