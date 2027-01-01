/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { AutomationRun } from "@noldova/teamrun.protocol";

import type { ILog } from "../../interfaces/i-log.js";
import { AutomationHold } from "../../models/automation-hold.js";
import { StoredAutomation } from "../../models/stored-automation.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";

export class AutomationStore {
  private readonly context: DatabaseContext;
  private readonly log: ILog | null;
  private readonly skipped: Set<string> = new Set();
  private readonly logged: Set<string> = new Set();
  private readonly heldFile: string;
  private isHoldSaved: boolean = false;
  private isHoldPending: boolean = false;
  private isHoldMarked: boolean = false;
  private holdChanges: number = 0;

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

  public async readHoldAsync(): Promise<AutomationHold> {
    const before = this.holdChanges;
    const isMarked = await this.readMarkAsync();
    const isSaved = await this.readSavedHoldAsync();
    if (before !== this.holdChanges)
      return await this.readHoldAsync();
    this.isHoldMarked = isMarked ?? this.isHoldMarked;
    this.isHoldSaved = isSaved ?? this.isHoldSaved;
    this.isHoldPending ||= isMarked === true && !this.isHoldSaved;
    const isUnsaved = this.isHoldPending && !this.isHoldSaved;
    const isHeld = isUnsaved || this.isHoldSaved;
    return new AutomationHold(isHeld, isUnsaved, isUnsaved && !this.isHoldMarked, !isHeld && (Object.isNull(isMarked) || Object.isNull(isSaved)));
  }

  public async holdAsync(withdrawAsync: () => Promise<StoredAutomation | null>): Promise<void> {
    this.isHoldMarked = await this.tryMarkAsync(() => writeFile(this.heldFile, String.empty), t => Resources.formatHoldNotMarked(t));
    try {
      await this.saveHoldAsync(true, await withdrawAsync());
    }
    catch (error) {
      this.isHoldPending = true;
      this.holdChanges++;
      throw error;
    }
    this.isHoldSaved = true;
    this.isHoldPending = false;
    this.holdChanges++;
    await this.clearMarkAsync();
  }

  public async resumeAsync(): Promise<void> {
    await this.saveHoldAsync(false, null);
    this.isHoldSaved = false;
    this.holdChanges++;
    await rm(this.heldFile, { force: true });
    this.isHoldPending = false;
    this.holdChanges++;
  }

  public async retryHoldAsync(withdrawAsync: () => Promise<StoredAutomation | null>): Promise<void> {
    if ((await this.readHoldAsync()).isUnsaved)
      await this.holdAsync(withdrawAsync);
    else if (await this.readSavedHoldAsync() === true)
      await this.clearMarkAsync();
  }

  private async readSavedHoldAsync(): Promise<boolean | null> {
    try {
      const [record] = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectPreference, [Resources.automationsHeldPreference]));
      return !Object.isUndefined(record) && JsonReader.parse(record.readString(Resources.jsonColumn)).readBoolean(Resources.isHeldField);
    }
    catch (error) {
      this.logOnce(Resources.formatHoldUnread(Resources.formatFailureKind(error)));
      return null;
    }
  }

  private async readMarkAsync(): Promise<boolean | null> {
    try {
      await stat(this.heldFile);
      return true;
    }
    catch (error) {
      if (FileSystemErrors.isMissing(error))
        return false;
      this.logOnce(Resources.formatHoldUnread(Resources.formatFailureKind(error)));
      return null;
    }
  }

  private async clearMarkAsync(): Promise<void> {
    await this.tryMarkAsync(() => rm(this.heldFile, { force: true }), t => Resources.formatHoldMarkKept(t));
  }

  private async tryMarkAsync(changeAsync: () => Promise<void>, format: (kind: string) => string): Promise<boolean> {
    try {
      await changeAsync();
      return true;
    }
    catch (error) {
      this.logOnce(format(Resources.formatFailureKind(error)));
      return false;
    }
  }

  private logOnce(line: string): void {
    if (this.logged.has(line))
      return;
    this.logged.add(line);
    this.log?.write(line);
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
