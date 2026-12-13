/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { fileURLToPath } from "node:url";

import type { ApiKeyGrant } from "../../models/api-key-grant.js";
import { Resources } from "../../resources.js";

export class ApiKeyCommand {
  private static readonly SCRIPT: URL = new URL(`./${Resources.apiKeyScriptName}`, import.meta.url);

  public readonly program: string;
  public readonly script: string;
  private readonly platform: string;

  public constructor(platform: string, program: string = process.execPath, script: string = fileURLToPath(ApiKeyCommand.SCRIPT)) {
    this.platform = platform;
    this.program = program;
    this.script = script;
  }

  public commandOf(grant: ApiKeyGrant): string {
    return this.platform === Resources.windowsPlatform
      ? Resources.formatWindowsKeyCommand(this.program, this.script, grant.port, grant.tokenFile)
      : this.posixCommandOf(grant);
  }

  public posixCommandOf(grant: ApiKeyGrant): string {
    return Resources.formatPosixKeyCommand(this.program, this.script, grant.port, grant.tokenFile);
  }
}
