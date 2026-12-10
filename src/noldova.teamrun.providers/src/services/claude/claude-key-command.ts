/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { fileURLToPath } from "node:url";

import type { Settings } from "@anthropic-ai/claude-agent-sdk";

import type { ClaudeKeyGrant } from "../../models/claude-key-grant.js";
import { Resources } from "../../resources.js";

export class ClaudeKeyCommand {
  private static readonly SCRIPT: URL = new URL("./print-claude-key.js", import.meta.url);

  public readonly program: string;
  public readonly script: string;
  private readonly platform: string;

  public constructor(platform: string, program: string = process.execPath, script: string = fileURLToPath(ClaudeKeyCommand.SCRIPT)) {
    this.platform = platform;
    this.program = program;
    this.script = script;
  }

  public commandOf(grant: ClaudeKeyGrant): string {
    return this.platform === Resources.windowsPlatform
      ? Resources.formatWindowsKeyCommand(this.program, this.script, grant.port, grant.tokenFile)
      : Resources.formatPosixKeyCommand(this.program, this.script, grant.port, grant.tokenFile);
  }

  public settingsOf(grant: ClaudeKeyGrant): Settings {
    return { apiKeyHelper: this.commandOf(grant) };
  }
}
