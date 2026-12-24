/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename, join } from "node:path";

import "@noldova/context.core";
import { ServiceException } from "@noldova/teamrun.services";
import { type ChatIdParams, ChatScratch, type ChatScratchCleanParams, ChatScratchCleanResult, type ChatScratchMeasureParams, ChatScratchSize, ErrorCode,
  ScratchItem, ScratchItemKind } from "@noldova/teamrun.protocol";

import { ScratchTrashOutcome } from "../../enums/scratch-trash-outcome.js";
import type { IChatEngine } from "../../interfaces/i-chat-engine.js";
import type { IChatScratchService } from "../../interfaces/i-chat-scratch.service.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IScratchTrash } from "../../interfaces/i-scratch-trash.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { CountedSize } from "../../models/counted-size.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { NodeTimer } from "../node-timer.js";
import { LinkTargets } from "./link-targets.js";
import { ScratchMeter } from "./scratch-meter.js";

export class ChatScratchService implements IChatScratchService {
  private readonly context: DatabaseContext;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly engine: IChatEngine;
  private readonly trash: IScratchTrash | null;
  private readonly log: ILog | null;
  private readonly timer: ITimer;
  private readonly createLinks: () => LinkTargets;
  private readonly chatMeter: ScratchMeter = new ScratchMeter();
  private readonly itemMeter: ScratchMeter = new ScratchMeter();
  private readonly sizes: Map<string, CountedSize> = new Map();
  private cleanings: number = 0;

  public constructor(context: DatabaseContext, chats: IChatsService, messages: IMessagesService, engine: IChatEngine, trash: IScratchTrash | null,
    log: ILog | null = null, timer: ITimer = new NodeTimer(), createLinks: () => LinkTargets = () => new LinkTargets()) {
    this.context = context;
    this.chats = chats;
    this.messages = messages;
    this.engine = engine;
    this.trash = trash;
    this.log = log;
    this.timer = timer;
    this.createLinks = createLinks;
  }

  public async listAsync(signal?: AbortSignal): Promise<readonly ChatScratchSize[]> {
    const sizes: ChatScratchSize[] = [];
    for (const chatId of this.context.chatScratch.list()) {
      signal?.throwIfAborted();
      const folder = this.context.chatScratch.findOwn(chatId);
      const usedAt = !Object.isNull(folder) && await ScratchMeter.holdsAsync(folder) ? await this.findLastUseAsync(chatId) : null;
      if (!Object.isNull(usedAt))
        sizes.push(new ChatScratchSize(chatId, this.keptSizeOf(chatId), usedAt));
    }
    return sizes;
  }

  public async findLastUseAsync(chatId: string): Promise<string | null> {
    const chat = await this.chats.findAsync(chatId);
    if (Object.isNull(chat))
      return null;
    return await this.isInUseAsync(chatId) ? new Date().toISOString() : await this.messages.findLastUseAsync(chatId) ?? chat.createdAt;
  }

  public async isInUseAsync(chatId: string): Promise<boolean> {
    try {
      await this.requireUnusedAsync(chatId);
      return this.context.scratchActivity.isUsed(chatId);
    }
    catch (error) {
      if (error instanceof ServiceException && error.info.name === ErrorCode.Conflict)
        return true;
      throw error;
    }
  }

  public async readAsync(params: ChatIdParams): Promise<ChatScratch> {
    await this.requireChatAsync(params.chatId);
    const folder = this.context.chatScratch.findOwn(params.chatId);
    if (Object.isNull(folder))
      return new ChatScratch(this.context.chatScratch.pathOf(params.chatId), false, [], 0);
    return new ChatScratch(folder, true, await ChatScratchService.itemsAsync(folder, this.createLinks()), this.keptSizeOf(params.chatId));
  }

  public async measureAsync(params: ChatScratchMeasureParams, signal?: AbortSignal): Promise<number> {
    if (!Object.isNull(params.name))
      ChatScratchService.requireName(params.name);
    await this.requireChatAsync(params.chatId);
    const folder = this.context.chatScratch.findOwn(params.chatId);
    if (Object.isNull(folder))
      return 0;
    if (!Object.isNull(params.name))
      return await this.itemMeter.measureAsync(join(folder, params.name), signal);
    const kept = this.sizes.get(params.chatId);
    if (!Object.isUndefined(kept) && this.timer.now() - kept.countedAt < Resources.scratchSizeKeptTime)
      return kept.size;
    const cleanings = this.cleanings;
    const size = await this.chatMeter.measureAsync(folder, signal);
    if (cleanings === this.cleanings)
      this.sizes.set(params.chatId, new CountedSize(size, this.timer.now()));
    return size;
  }

  public async cleanAsync(params: ChatScratchCleanParams): Promise<ChatScratchCleanResult> {
    for (const name of params.names)
      ChatScratchService.requireName(name);
    await this.requireChatAsync(params.chatId);
    if (Object.isNull(this.trash))
      throw new ServiceException(ErrorCode.Unavailable, Resources.scratchTrashUnavailable, [params.chatId]);
    const release = this.context.scratchActivity.tryClean(params.chatId);
    if (Object.isNull(release))
      throw ChatScratchService.inUse(params.chatId);
    try {
      await this.requireUnusedAsync(params.chatId);
      return await this.moveAsync(this.trash, params);
    }
    finally {
      this.cleanings++;
      this.sizes.delete(params.chatId);
      release();
    }
  }

  private async requireUnusedAsync(chatId: string): Promise<void> {
    if (this.engine.owesWake(chatId) || !Object.isNull(await this.messages.findOpenReplyAsync(chatId)))
      throw ChatScratchService.inUse(chatId);
    await this.engine.requireNothingRunningAsync(chatId, Resources.chatScratchCleanChange);
  }

  private async moveAsync(trash: IScratchTrash, params: ChatScratchCleanParams): Promise<ChatScratchCleanResult> {
    const moved: string[] = [];
    const refused: string[] = [];
    const listed = await this.listedAsync(params.chatId);
    for (const name of new Set(params.names)) {
      const folder = listed.has(name) ? this.context.chatScratch.findOwn(params.chatId) : null;
      if (Object.isNull(folder))
        continue;
      const outcome = await this.moveOneAsync(trash, folder, name, params.chatId);
      if (outcome === ScratchTrashOutcome.Moved)
        moved.push(name);
      else if (outcome === ScratchTrashOutcome.Refused)
        refused.push(name);
    }
    return new ChatScratchCleanResult(moved, refused);
  }

  private async moveOneAsync(trash: IScratchTrash, folder: string, name: string, chatId: string): Promise<ScratchTrashOutcome> {
    try {
      return await trash.moveAsync(folder, name);
    }
    catch (error) {
      this.log?.write(Resources.formatScratchItemNotMoved(chatId, Resources.formatFailureKind(error)));
      return ScratchTrashOutcome.Refused;
    }
  }

  private async listedAsync(chatId: string): Promise<ReadonlySet<string>> {
    const listed = new Set<string>();
    const folder = this.context.chatScratch.findOwn(chatId);
    if (!Object.isNull(folder))
      await ScratchMeter.readNamesAsync(folder, names => {
        for (const name of names)
          listed.add(name);
        return Promise.resolve();
      });
    return listed;
  }

  private async requireChatAsync(chatId: string): Promise<void> {
    if (Object.isNull(await this.chats.findAsync(chatId)))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatChatNotFound(chatId), [chatId]);
  }

  private keptSizeOf(chatId: string): number | null {
    return this.sizes.get(chatId)?.size ?? null;
  }

  private static async itemsAsync(folder: string, links: LinkTargets): Promise<readonly ScratchItem[]> {
    const items: ScratchItem[] = [];
    await ScratchMeter.readNamesAsync(folder, async names => {
      const found = await Promise.all(names.map(t => ChatScratchService.itemAsync(folder, t, links)));
      items.push(...found.filter(t => !Object.isNull(t)));
    });
    return items;
  }

  private static async itemAsync(folder: string, name: string, links: LinkTargets): Promise<ScratchItem | null> {
    const stats = await ScratchMeter.statAsync(join(folder, name));
    if (Object.isNull(stats))
      return null;
    const kind = stats.isSymbolicLink() ? ScratchItemKind.Link : stats.isDirectory() ? ScratchItemKind.Folder : ScratchItemKind.File;
    return new ScratchItem(name, kind, kind === ScratchItemKind.Folder ? null : stats.size, stats.mtime.toISOString(),
      kind === ScratchItemKind.Link ? await links.findAsync(folder, name) : null);
  }

  private static requireName(name: string): void {
    if (basename(name) !== name || name === Resources.currentDirectory || name === Resources.parentDirectory || name.includes(Resources.nullSeparator))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.scratchNameInvalid, [name]);
  }

  private static inUse(chatId: string): ServiceException {
    return new ServiceException(ErrorCode.Conflict, Resources.scratchInUse, [chatId]);
  }
}
