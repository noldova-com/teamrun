/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ValueReturn } from "../../enums/value-return.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IStoredContentSource } from "../../interfaces/i-stored-content-source.js";
import { Resources } from "../../resources.js";
import type { StepPace } from "../step-pace.js";
import { DatabaseDamage } from "./database-damage.js";
import type { MessageTable } from "./message-table.js";

export class MissingValuesRepair {
  private readonly table: MessageTable;
  private readonly pace: StepPace;
  private readonly log: ILog | null;

  public constructor(table: MessageTable, pace: StepPace, log: ILog | null) {
    this.table = table;
    this.pace = pace;
    this.log = log;
  }

  public async runAsync(missing: string, source: IStoredContentSource, signal: AbortSignal): Promise<number> {
    const seen = new Set<string>();
    const lost = new Map<string, string[]>();
    let backCount = 0;
    try {
      for (const value of missing.split(Resources.lineSeparator).filter(t => t.length > 0).map(t => JsonReader.parse(t))) {
        if (signal.aborted)
          break;
        const messageId = value.readString(Resources.messageIdColumn);
        const hash = value.readString(Resources.hashColumn);
        const content = await DatabaseDamage.recoverAsync(async () => source.read(messageId, hash), async () => null);
        const started = performance.now();
        const result = await this.table.bringBackAsync(messageId, hash, content);
        if (result === ValueReturn.Back)
          backCount++;
        if (result === ValueReturn.Lost && !seen.has(hash)) {
          const kind = Resources.formatLostValueKind(value.readString(ProtocolResources.kindField));
          lost.set(kind, [...lost.get(kind) ?? [], messageId]);
          seen.add(hash);
        }
        await this.pace.restAsync(performance.now() - started, signal);
      }
    }
    finally {
      if (backCount + seen.size > 0)
        this.log?.write(Resources.formatMissingValues(backCount, lost));
    }
    return backCount;
  }
}
