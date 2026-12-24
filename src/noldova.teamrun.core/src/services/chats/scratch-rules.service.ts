/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChangeOperation } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import { ChatIdParams, ChatScratchCleanParams, ChatScratchMeasureParams, ChatScratchSize, ErrorCode, ScratchRules, ScratchRulesResult,
  type ScratchRulesRunParams } from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../../enums/change-entity.js";
import type { IChatScratchService } from "../../interfaces/i-chat-scratch.service.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IScratchRulesService } from "../../interfaces/i-scratch-rules.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { ScratchUse } from "../../models/scratch-use.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { NodeTimer } from "../node-timer.js";

export class ScratchRulesService implements IScratchRulesService {
  private readonly context: DatabaseContext;
  private readonly scratch: IChatScratchService;
  private readonly log: ILog | null;
  private readonly timer: ITimer;

  public constructor(context: DatabaseContext, scratch: IChatScratchService, log: ILog | null = null, timer: ITimer = new NodeTimer()) {
    this.context = context;
    this.scratch = scratch;
    this.log = log;
    this.timer = timer;
  }

  public async readAsync(): Promise<ScratchRules> {
    const json = await this.readPreferenceAsync(Resources.scratchRulesPreference);
    return Object.isNull(json) ? ScratchRules.usual : ScratchRules.fromJson(JsonReader.parse(json).toJson());
  }

  public async saveAsync(rules: ScratchRules): Promise<ScratchRules> {
    await this.savePreferenceAsync(Resources.scratchRulesPreference, JSON.stringify(rules.toJson()));
    return rules;
  }

  public async planAsync(signal?: AbortSignal): Promise<readonly ChatScratchSize[]> {
    return (await this.chooseAsync(await this.readAsync(), signal)).map(t => new ChatScratchSize(t.chatId, t.size, t.usedAt));
  }

  public async runAsync(params: ScratchRulesRunParams): Promise<ScratchRulesResult> {
    const asked = new Map(params.chats.map(t => [t.chatId, t.usedAt]));
    return await this.cleanAsync((await this.chooseAsync(await this.readAsync())).filter(t => asked.get(t.chatId) === t.usedAt));
  }

  public async noteRestoredAsync(transaction: SqlTransaction): Promise<void> {
    await this.storePreferenceAsync(Resources.scratchRestoredPreference, JSON.stringify({ [Resources.scratchRestoredField]: this.timer.now() }), transaction);
  }

  public async followAsync(signal: AbortSignal): Promise<void> {
    for (let wait = Resources.scratchRulesStartWait; !signal.aborted && await this.waitAsync(wait, signal); wait = Resources.scratchRulesCheckWait)
      await this.followOnceAsync(signal);
  }

  private waitAsync(milliseconds: number, signal: AbortSignal): Promise<boolean> {
    return this.timer.delayAsync(milliseconds, signal).then(() => !signal.aborted, () => false);
  }

  private async followOnceAsync(signal: AbortSignal): Promise<void> {
    try {
      const rules = await this.readAsync();
      if (!rules.isAutomatic || !await this.isDueAsync())
        return;
      const uses = rules.cleansUnused || rules.limitsTotal ? await this.usesAsync(signal) : [];
      await this.savePreferenceAsync(Resources.scratchFollowedPreference, JSON.stringify({ [Resources.scratchFollowedField]: this.timer.now() }));
      const result = await this.cleanAutomaticallyAsync(uses, signal);
      if (result.cleaned + result.kept > 0)
        this.log?.write(Resources.formatScratchRulesFollowed(result.cleaned, result.kept));
    }
    catch (error) {
      if (!signal.aborted)
        this.log?.write(Resources.formatScratchRulesFailed(Resources.formatFailureKind(error)));
    }
  }

  private async isDueAsync(): Promise<boolean> {
    const json = await this.readPreferenceAsync(Resources.scratchFollowedPreference);
    if (Object.isNull(json))
      return true;
    const since = this.timer.now() - JsonReader.parse(json).readNumber(Resources.scratchFollowedField);
    return since < 0 || since >= Resources.millisecondsPerDay;
  }

  private async readRestoredAsync(): Promise<number> {
    const json = await this.readPreferenceAsync(Resources.scratchRestoredPreference);
    return Object.isNull(json) ? 0 : JsonReader.parse(json).readNumber(Resources.scratchRestoredField);
  }

  private async chooseAsync(rules: ScratchRules, signal?: AbortSignal): Promise<readonly ScratchUse[]> {
    if (!rules.cleansUnused && !rules.limitsTotal)
      return [];
    const uses = await this.usesAsync(signal);
    const restoredAt = await this.readRestoredAsync();
    let total = ScratchRulesService.sizeOf(uses);
    const chosen: ScratchUse[] = [];
    for (const use of uses.filter(t => !t.isInUse)) {
      if (!this.choosesOne(rules, use, total, restoredAt))
        continue;
      total -= use.size;
      chosen.push(use);
    }
    return chosen;
  }

  private choosesOne(rules: ScratchRules, use: ScratchUse, total: number, restoredAt: number): boolean {
    const unusedUntil = this.timer.now() - rules.unusedDays * Resources.millisecondsPerDay;
    return restoredAt <= unusedUntil
      && (rules.cleansUnused && Date.parse(use.usedAt) <= unusedUntil || rules.limitsTotal && total > rules.totalGigabytes * Resources.bytesPerGigabyte);
  }

  private async usesAsync(signal: AbortSignal | undefined): Promise<readonly ScratchUse[]> {
    const uses: ScratchUse[] = [];
    for (const { chatId } of await this.scratch.listAsync(signal)) {
      const use = await this.findUseAsync(chatId, signal);
      if (!Object.isNull(use))
        uses.push(use);
    }
    return uses.sort((a, b) => ScratchUse.compare(a, b));
  }

  private async findUseAsync(chatId: string, signal: AbortSignal | undefined): Promise<ScratchUse | null> {
    try {
      const size = await this.scratch.measureAsync(new ChatScratchMeasureParams(chatId), signal);
      const isInUse = await this.scratch.isInUseAsync(chatId);
      const usedAt = size > 0 ? await this.scratch.findLastUseAsync(chatId) : null;
      return Object.isNull(usedAt) ? null : new ScratchUse(chatId, usedAt, size, isInUse);
    }
    catch (error) {
      if (error instanceof ServiceException && (error.info.name === ErrorCode.NotFound || error.info.name === ErrorCode.Unavailable))
        return null;
      throw error;
    }
  }

  private async cleanAsync(chosen: readonly ScratchUse[]): Promise<ScratchRulesResult> {
    let cleaned = 0;
    let size = 0;
    for (const use of chosen) {
      const left = await this.cleanOneAsync(use);
      size += Math.max(0, use.size - left);
      if (left === 0)
        cleaned++;
    }
    return new ScratchRulesResult(cleaned, chosen.length - cleaned, size);
  }

  private async cleanAutomaticallyAsync(uses: readonly ScratchUse[], signal: AbortSignal): Promise<ScratchRulesResult> {
    const before = ScratchRulesService.sizeOf(uses);
    const restoredAt = await this.readRestoredAsync();
    let total = before;
    let cleaned = 0;
    let kept = 0;
    for (const use of uses.filter(t => !t.isInUse)) {
      signal.throwIfAborted();
      const rules = await this.readAsync();
      if (!rules.isAutomatic)
        break;
      if (!this.choosesOne(rules, use, total, restoredAt))
        continue;
      const left = await this.cleanOneAsync(use);
      total -= Math.max(0, use.size - left);
      if (left === 0)
        cleaned++;
      else
        kept++;
    }
    return new ScratchRulesResult(cleaned, kept, before - total);
  }

  private async cleanOneAsync(use: ScratchUse): Promise<number> {
    try {
      const { items } = await this.scratch.readAsync(new ChatIdParams(use.chatId));
      if (await this.scratch.findLastUseAsync(use.chatId) !== use.usedAt)
        return use.size;
      const { refused } = await this.scratch.cleanAsync(new ChatScratchCleanParams(use.chatId, items.map(t => t.name)));
      return refused.length === 0 ? 0 : await this.countLeftAsync(use);
    }
    catch (error) {
      if (error instanceof ServiceException && (error.info.name === ErrorCode.Conflict || error.info.name === ErrorCode.NotFound))
        return use.size;
      throw error;
    }
  }

  private async countLeftAsync(use: ScratchUse): Promise<number> {
    try {
      return await this.scratch.measureAsync(new ChatScratchMeasureParams(use.chatId));
    }
    catch (error) {
      if (error instanceof ServiceException && error.info.name === ErrorCode.Unavailable)
        return use.size;
      throw error;
    }
  }

  private static sizeOf(uses: readonly ScratchUse[]): number {
    return uses.reduce((sum, t) => sum + t.size, 0);
  }

  private async readPreferenceAsync(name: string, transaction?: SqlTransaction): Promise<string | null> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectPreference, [name]));
    return Object.isUndefined(record) ? null : record.readString(Resources.jsonColumn);
  }

  private async savePreferenceAsync(name: string, json: string): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => this.storePreferenceAsync(name, json, transaction));
  }

  private async storePreferenceAsync(name: string, json: string, transaction: SqlTransaction): Promise<void> {
    const operation = Object.isNull(await this.readPreferenceAsync(name, transaction)) ? ChangeOperation.Insert : ChangeOperation.Update;
    await transaction.executeAsync(new SqlQuery(Resources.upsertPreference, [name, json, new Date().toISOString()]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Preference, name, operation, json, transaction);
  }
}
