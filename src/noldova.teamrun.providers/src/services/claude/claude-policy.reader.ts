/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Settings } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";

import type { IClaudeKeyPrinterHost } from "../../interfaces/i-claude-key-printer-host.js";
import { ClaudeKeyResources } from "./claude-key-resources.js";
import { ClaudeManagedPolicy } from "./claude-managed-policy.js";

export class ClaudePolicyReader {
  private readonly host: IClaudeKeyPrinterHost;
  private readonly readManaged: () => Promise<readonly Settings[]>;

  public constructor(host: IClaudeKeyPrinterHost = process, readManaged: () => Promise<readonly Settings[]> = ClaudeManagedPolicy.readAsync) {
    this.host = host;
    this.readManaged = readManaged;
  }

  public async runAsync(main: boolean): Promise<void> {
    if (!main)
      return;
    let managed: readonly Settings[];
    try {
      managed = await this.readManaged();
    }
    catch {
      this.host.exit(ClaudeKeyResources.failedExit);
      return;
    }
    this.host.stdout.write(ClaudeManagedPolicy.verdictOf(managed), () => this.host.exit(0));
  }
}
