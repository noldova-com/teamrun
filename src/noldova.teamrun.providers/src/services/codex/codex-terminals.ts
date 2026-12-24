/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ILog } from "@noldova/teamrun.core";

import type { IOrphanSweep } from "../../interfaces/i-orphan-sweep.js";
import { Resources } from "../../resources.js";
import type { AppServerClient } from "./app-server-client.js";

export class CodexTerminals {
  private readonly client: AppServerClient;
  private readonly sweep: IOrphanSweep | null;
  private readonly log: ILog | null;

  public constructor(client: AppServerClient, sweep: IOrphanSweep | null, log: ILog | null) {
    this.client = client;
    this.sweep = sweep;
    this.log = log;
  }

  public async cleanAsync(threadIds: readonly string[], timeout: number): Promise<void> {
    const clean = async (): Promise<void> => {
      await Promise.all(threadIds.map(t => this.client.request(Resources.backgroundTerminalsCleanMethod, { threadId: t }, timeout)
        .then(() => undefined, () => undefined)));
    };
    const serverId = this.client.processId;
    if (Object.isNull(this.sweep) || Object.isNull(serverId)) {
      await clean();
      return;
    }
    const ended = await this.sweep.endOrphaned(serverId, () => this.client.processId === serverId, threadIds, clean).catch(() => []);
    if (ended.length > 0)
      this.log?.write(Resources.formatCodexOrphansEnded(threadIds.join(", "), ended));
  }
}
