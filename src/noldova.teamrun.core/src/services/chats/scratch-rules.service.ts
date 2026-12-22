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
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IScratchRulesService } from "../../interfaces/i-scratch-rules.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { ScratchUse } from "../../models/scratch-use.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { NodeTimer } from "../node-timer.js";

export class ScratchRulesService implements IScratchRulesService {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly scratch: IChatScratchService;
  private readonly log: ILog | null;
  private readonly timer: ITimer;

  public constructor(context: DatabaseContext, chats: IChatsService, messages: IMessagesService, scratch: IChatScratchService, log: ILog | null = null,
    timer: ITimer = new NodeTimer()) {
    this.context = context;
    this.chats = chats;
    this.messages = messages;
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
    return (await this.chooseAsync(await this.readAsync(), signal)).map(t => new ChatScratchSize(t.chatId, t.size));
  }

  public async runAsync(params: ScratchRulesRunParams): Promise<ScratchRulesResult> {
    const asked = new Set(params.chatIds);
    return await this.cleanAsync((await this.chooseAsync(await this.readAsync())).filter(t => asked.has(t.chatId)));
  }

  public async followAsync(signal: AbortSignal): Promise<void> {
    try {
      await this.timer.delayAsync(Resources.scratchRulesStartWait, signal);
      while (!signal.aborted) {
        await this.followOnceAsync(signal);
        await this.timer.delayAsync(Resources.scratchRulesCheckWait, signal);
      }
    }
    catch (error) {
      if (!signal.aborted)
        this.log?.write(Resources.formatScratchRulesFailed(Resources.formatFailureKind(error)));
    }
  }

  private async followOnceAsync(signal: AbortSignal): Promise<void> {
    try {
      const rules = await this.readAsync();
      if (!rules.isAutomatic || !await this.isDueAsync())
        return;
      const chosen = await this.chooseAsync(rules, signal);
      await this.savePreferenceAsync(Resources.scratchFollowedPreference, JSON.stringify({ [Resources.scratchFollowedField]: this.timer.now() }));
      const result = await this.cleanAsync(chosen, signal);
      if (chosen.length > 0)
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

  private async chooseAsync(rules: ScratchRules, signal?: AbortSignal): Promise<readonly ScratchUse[]> {
    if (!rules.cleansUnused && !rules.limitsTotal)
      return [];
    const uses = (await this.usesAsync(signal)).sort((a, b) => ScratchUse.compare(a, b));
    const oldest = this.timer.now() - rules.unusedDays * Resources.millisecondsPerDay;
    const limit = rules.totalGigabytes * Resources.bytesPerGigabyte;
    let total = uses.reduce((sum, t) => sum + t.size, 0);
    const chosen: ScratchUse[] = [];
    for (const use of uses) {
      const isUnused = rules.cleansUnused && Date.parse(use.usedAt) <= oldest;
      if (use.isInUse || !isUnused && !(rules.limitsTotal && total > limit))
        continue;
      total -= use.size;
      chosen.push(use);
    }
    return chosen;
  }

  private async usesAsync(signal: AbortSignal | undefined): Promise<ScratchUse[]> {
    const uses: ScratchUse[] = [];
    for (const { chatId } of await this.scratch.listAsync(signal)) {
      const use = await this.findUseAsync(chatId, signal);
      if (!Object.isNull(use))
        uses.push(use);
    }
    return uses;
  }

  private async findUseAsync(chatId: string, signal: AbortSignal | undefined): Promise<ScratchUse | null> {
    try {
      const size = await this.scratch.measureAsync(new ChatScratchMeasureParams(chatId), signal);
      const chat = size > 0 ? await this.chats.findAsync(chatId) : null;
      return Object.isNull(chat) ? null : new ScratchUse(chat, size, !Object.isNull(await this.messages.findOpenReplyAsync(chatId)));
    }
    catch (error) {
      if (error instanceof ServiceException && error.info.name === ErrorCode.NotFound)
        return null;
      throw error;
    }
  }

  private async cleanAsync(chosen: readonly ScratchUse[], signal?: AbortSignal): Promise<ScratchRulesResult> {
    let cleaned = 0;
    let size = 0;
    for (const use of chosen) {
      signal?.throwIfAborted();
      const left = await this.cleanOneAsync(use);
      size += Math.max(0, use.size - left);
      if (left === 0)
        cleaned++;
    }
    return new ScratchRulesResult(cleaned, chosen.length - cleaned, size);
  }

  private async cleanOneAsync(use: ScratchUse): Promise<number> {
    if ((await this.chats.findAsync(use.chatId))?.updatedAt !== use.usedAt)
      return use.size;
    try {
      const { items } = await this.scratch.readAsync(new ChatIdParams(use.chatId));
      const { refused } = await this.scratch.cleanAsync(new ChatScratchCleanParams(use.chatId, items.map(t => t.name)));
      return refused.length === 0 ? 0 : await this.scratch.measureAsync(new ChatScratchMeasureParams(use.chatId));
    }
    catch (error) {
      if (error instanceof ServiceException && (error.info.name === ErrorCode.Conflict || error.info.name === ErrorCode.NotFound))
        return use.size;
      throw error;
    }
  }

  private async readPreferenceAsync(name: string, transaction?: SqlTransaction): Promise<string | null> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectPreference, [name]));
    return Object.isUndefined(record) ? null : record.readString(Resources.jsonColumn);
  }

  private async savePreferenceAsync(name: string, json: string): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      const operation = Object.isNull(await this.readPreferenceAsync(name, transaction)) ? ChangeOperation.Insert : ChangeOperation.Update;
      await transaction.executeAsync(new SqlQuery(Resources.upsertPreference, [name, json, new Date().toISOString()]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Preference, name, operation, json, transaction);
    });
  }
}
