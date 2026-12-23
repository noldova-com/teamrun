/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonDepth, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ValueReturn } from "../../enums/value-return.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IStoredContentSource } from "../../interfaces/i-stored-content-source.js";
import { Resources } from "../../resources.js";
import type { StepPace } from "../step-pace.js";
import { DatabaseDamage } from "./database-damage.js";
import type { MessageTable } from "./message-table.js";
import { StoredValues } from "./stored-values.js";

export class MissingValuesRepair {
  private readonly table: MessageTable;
  private readonly pace: StepPace;
  private readonly log: ILog | null;

  public constructor(table: MessageTable, pace: StepPace, log: ILog | null) {
    this.table = table;
    this.pace = pace;
    this.log = log;
  }

  public static get script(): string {
    return Resources.formatMissingValuesScript(new URL(Resources.storedValuesModule, import.meta.url).href);
  }

  public async runAsync(missing: string, source: IStoredContentSource, signal: AbortSignal): Promise<boolean> {
    const seen = new Set<string>();
    const lost = new Map<string, string[]>();
    let backCount = 0;
    let isWhole = true;
    try {
      for (const value of JsonDepth.parse(missing).readObjectArray(Resources.valuesField)) {
        if (signal.aborted)
          return false;
        const messageId = value.readString(Resources.messageIdColumn);
        const hash = value.readString(Resources.hashColumn);
        const packed = await DatabaseDamage.recoverAsync(async () => source.read(hash), async () => String.empty);
        const started = performance.now();
        const result = await this.table.bringBackAsync(messageId, hash,
          Object.isNull(packed) ? null : StoredValues.restored(hash, packed));
        if (result === ValueReturn.Back)
          backCount++;
        if (result === ValueReturn.Lost && !seen.has(hash)) {
          const kind = Resources.formatLostValueKind(value.readString(ProtocolResources.kindField), Object.isNull(packed));
          lost.set(kind, [...lost.get(kind) ?? [], messageId]);
          seen.add(hash);
          isWhole &&= Object.isNull(packed);
        }
        await this.pace.restAsync(performance.now() - started, signal);
      }
      return isWhole;
    }
    finally {
      if (backCount + seen.size > 0)
        this.log?.write(Resources.formatMissingValues(backCount, lost));
    }
  }
}
