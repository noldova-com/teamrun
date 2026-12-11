/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Settings } from "@anthropic-ai/claude-agent-sdk";

import type { ClaudeKeyGrant } from "./claude-key-grant.js";
import type { ProcessSecret } from "./process-secret.js";

export class ClaudeKeyHandoff {
  public static readonly none: ClaudeKeyHandoff = new ClaudeKeyHandoff(null, null, {}, {});

  public readonly grant: ClaudeKeyGrant | null;
  public readonly secret: ProcessSecret | null;
  public readonly settings: Settings;
  public readonly environment: Readonly<Record<string, string>>;

  public constructor(grant: ClaudeKeyGrant | null, secret: ProcessSecret | null, settings: Settings, environment: Readonly<Record<string, string>>) {
    this.grant = grant;
    this.secret = secret;
    this.settings = settings;
    this.environment = environment;
  }
}
