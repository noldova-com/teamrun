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

import type { ILog } from "../../interfaces/i-log.js";
import type { IStoredContentSource } from "../../interfaces/i-stored-content-source.js";
import { RepairTally } from "../../models/repair-tally.js";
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
    const values = new RepairTally();
    const steps = new RepairTally();
    try {
      for (const line of missing.split(Resources.lineSeparator).filter(t => t.length > 0).map(t => JsonReader.parse(t))) {
        if (signal.aborted)
          break;
        const messageId = line.readString(Resources.messageIdColumn);
        const kind = line.readString(ProtocolResources.kindField);
        const isStep = line.hasField(Resources.stepField);
        const started = isStep ? await this.bringStepBackAsync(messageId, line.readInteger(Resources.stepField), kind, source, steps)
          : await this.bringValueBackAsync(messageId, line.readString(Resources.hashColumn), kind, source, values);
        await this.pace.restAsync(performance.now() - started, signal);
      }
    }
    finally {
      if (!values.isEmpty)
        this.log?.write(Resources.formatMissingValues(values.backCount, values.lost));
      if (!steps.isEmpty)
        this.log?.write(Resources.formatDamagedSteps(steps.backCount, steps.lost));
    }
    return values.backCount + steps.backCount;
  }

  private async bringValueBackAsync(messageId: string, hash: string, kind: string, source: IStoredContentSource, tally: RepairTally): Promise<number> {
    const content = await DatabaseDamage.recoverAsync(async () => source.read(messageId, hash), async () => null);
    const started = performance.now();
    tally.add(await this.table.bringBackAsync(messageId, hash, content), hash, kind, messageId);
    return started;
  }

  private async bringStepBackAsync(messageId: string, place: number, kind: string, source: IStoredContentSource, tally: RepairTally): Promise<number> {
    const step = await DatabaseDamage.recoverAsync(async () => source.readStep(messageId, place), async () => null);
    const started = performance.now();
    tally.add(await this.table.bringStepBackAsync(messageId, place, step), JSON.stringify([messageId, place]), kind, messageId);
    return started;
  }
}
