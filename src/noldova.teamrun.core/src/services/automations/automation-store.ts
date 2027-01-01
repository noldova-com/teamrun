/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { access, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { AutomationRun } from "@noldova/teamrun.protocol";

import type { ILog } from "../../interfaces/i-log.js";
import { StoredAutomation } from "../../models/stored-automation.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class AutomationStore {
  private readonly context: DatabaseContext;
  private readonly log: ILog | null;
  private readonly skipped: Set<string> = new Set();
  private readonly heldFile: string;
  private isHoldUnsaved: boolean = false;

  public constructor(context: DatabaseContext, log: ILog | null) {
    this.context = context;
    this.log = log;
    this.heldFile = join(context.dataDirectory, Resources.automationsHeldFileName);
  }

  public async listAsync(): Promise<readonly StoredAutomation[]> {
    return this.read(await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectAutomations, [])), t => StoredAutomation.fromJson(t))
      .toSorted((t, u) => t.rule.name.localeCompare(u.rule.name) || t.id.localeCompare(u.id));
  }

  public async listRunsAsync(): Promise<readonly AutomationRun[]> {
    return this.read(await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectAutomationRuns, [])),
      t => AutomationRun.fromReader(JsonReader.fromValue(t)));
  }

  public async isHoldUnsavedAsync(): Promise<boolean> {
    return this.isHoldUnsaved || await this.isHoldMarkedAsync();
  }

  public async isHoldLostOnCloseAsync(): Promise<boolean> {
    return this.isHoldUnsaved && !await this.isHoldMarkedAsync();
  }

  private async isHoldMarkedAsync(): Promise<boolean> {
    return await access(this.heldFile).then(() => true, () => false);
  }

  public async isHeldAsync(): Promise<boolean> {
    if (await this.isHoldUnsavedAsync())
      return true;
    const [record] = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectPreference, [Resources.automationsHeldPreference]));
    return !Object.isUndefined(record) && JsonReader.parse(record.readString(Resources.jsonColumn)).readBoolean(Resources.isHeldField);
  }

  public async holdAsync(isHeld: boolean, withdrawn: StoredAutomation | null): Promise<void> {
    try {
      await this.saveHoldAsync(isHeld, withdrawn);
    }
    catch (error) {
      if (isHeld)
        await this.markHoldAsync();
      throw error;
    }
    await rm(this.heldFile, { force: true });
    this.isHoldUnsaved = false;
  }

  private async markHoldAsync(): Promise<void> {
    this.isHoldUnsaved = true;
    try {
      await writeFile(this.heldFile, String.empty);
    }
    catch (error) {
      this.log?.write(Resources.formatHoldNotMarked(Resources.formatFailureKind(error)));
    }
  }

  private async saveHoldAsync(isHeld: boolean, withdrawn: StoredAutomation | null): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await transaction.executeAsync(new SqlQuery(Resources.upsertPreference,
        [Resources.automationsHeldPreference, JSON.stringify({ [Resources.isHeldField]: isHeld }), new Date().toISOString()]));
      if (!Object.isNull(withdrawn))
        await this.putAsync(withdrawn, transaction);
    });
  }

  public async putAsync(automation: StoredAutomation, transaction?: SqlTransaction): Promise<void> {
    await (transaction ?? this.context.database.connection).executeAsync(new SqlQuery(Resources.upsertAutomation,
      [automation.id, JSON.stringify(automation.toJson()), new Date().toISOString()]));
  }

  private async putRunAsync(run: AutomationRun, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.upsertAutomationRun,
      [run.id, run.automationId, JSON.stringify(run.toJson()), new Date().toISOString()]));
  }

  public async putBothAsync(automation: StoredAutomation | null, runs: readonly AutomationRun[], open?: SqlTransaction): Promise<void> {
    if (Object.isUndefined(open)) {
      await this.context.database.connection.runInTransactionAsync(t => this.putBothAsync(automation, runs, t));
      return;
    }
    if (!Object.isNull(automation))
      await this.putAsync(automation, open);
    for (const run of runs)
      await this.putRunAsync(run, open);
    await open.executeAsync(new SqlQuery(Resources.deleteOldAutomationRuns, [Resources.automationRunsKept]));
  }

  public async removeAsync(id: string): Promise<void> {
    await this.context.database.connection.executeAsync(new SqlQuery(Resources.deleteAutomation, [id]));
  }

  private read<T>(rows: readonly DataRecord[], readRow: (value: unknown) => T): readonly T[] {
    return rows.flatMap(t => {
      try {
        return [readRow(JsonReader.parse(t.readString(Resources.jsonColumn)).toJson())];
      }
      catch (error) {
        const id = t.readString(Resources.idColumn);
        if (!this.skipped.has(id))
          this.log?.write(Resources.formatAutomationSkipped(id, Resources.formatFailureKind(error)));
        this.skipped.add(id);
        return [];
      }
    });
  }
}
