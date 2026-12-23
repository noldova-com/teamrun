/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { mkdirSync } from "node:fs";

import { AuthStatus, Event, EventName, RequestedSettings } from "@noldova/teamrun.protocol";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import { ChatTitle } from "../../models/chat-title.js";
import { SharedMcpValues } from "../../models/shared-mcp-values.js";
import { TitleLanguage } from "../../models/title-language.js";
import { TitleAsker } from "../../models/title-asker.js";
import { TitleModel } from "../../models/title-model.js";
import { TurnRequest } from "../../models/turn-request.js";
import { Resources } from "../../resources.js";
import { TitleTurn } from "./title-turn.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";

export class ChatTitles {
  private readonly asks: Map<string, AbortController> = new Map();
  private readonly firstTurns: Map<string, string> = new Map();
  private readonly running: Set<Promise<void>> = new Set();
  private readonly chats: IChatsService;
  private readonly providers: IProvidersService;
  private readonly registry: ProviderKindRegistry;
  private readonly events: IEventSink;
  private readonly folder: string;
  private readonly readChoice: () => string;
  private readonly readEditsAsync: () => Promise<ReadonlyMap<string, string>>;
  private readonly log: ILog | null;
  private readonly timeout: number;

  public constructor(
    chats: IChatsService,
    providers: IProvidersService,
    registry: ProviderKindRegistry,
    events: IEventSink,
    folder: string,
    readChoice: () => string,
    readEditsAsync: () => Promise<ReadonlyMap<string, string>>,
    log: ILog | null = null,
    timeout: number = Resources.titleAskTimeout) {
    this.chats = chats;
    this.providers = providers;
    this.registry = registry;
    this.events = events;
    this.folder = folder;
    this.readChoice = readChoice;
    this.readEditsAsync = readEditsAsync;
    this.log = log;
    this.timeout = timeout;
  }

  public async beginAsync(chatId: string, opening: string, chatModel: TitleModel | null): Promise<void> {
    this.firstTurns.set(chatId, opening.slice(0, Resources.titleOpeningLength));
    const ask = new AbortController();
    this.asks.set(chatId, ask);
    const models = await this.modelsOfAsync(chatModel);
    if (models.length === 0 || ask.signal.aborted) {
      if (this.asks.get(chatId) === ask)
        this.asks.delete(chatId);
      return;
    }
    const run: Promise<void> = this.askAsync(chatId, opening, models, ask.signal)
      .catch(() => this.log?.write(Resources.titleNotKept))
      .finally(() => {
        if (this.asks.get(chatId) === ask)
          this.asks.delete(chatId);
        this.running.delete(run);
      });
    this.running.add(run);
  }

  public async offerAsync(chatId: string, title: string): Promise<void> {
    const text = ChatTitle.ofAnswer(title);
    const opening = this.firstTurns.get(chatId);
    if (Object.isUndefined(opening) || Object.isNull(text) || !this.inLanguageOf(text, opening))
      return;
    this.firstTurns.delete(chatId);
    this.asks.get(chatId)?.abort();
    this.asks.delete(chatId);
    await this.applyAsync(chatId, text);
  }

  public end(chatId: string): void {
    this.firstTurns.delete(chatId);
  }

  public forget(chatIds: readonly string[]): void {
    for (const chatId of chatIds) {
      this.firstTurns.delete(chatId);
      this.asks.get(chatId)?.abort();
    }
  }

  public async shutdown(): Promise<void> {
    for (const ask of this.asks.values())
      ask.abort();
    await Promise.all(this.running);
  }

  private async modelsOfAsync(chatModel: TitleModel | null): Promise<readonly TitleAsker[]> {
    const chosen = await this.chosenOrNoneAsync();
    const models = Object.isNull(chosen) ? [] : [chosen];
    if (!Object.isNull(chatModel) && !models.some(t => t.isSameAs(chatModel)))
      models.push(chatModel);
    return models.flatMap(t => {
      const adapter = this.registry.has(t.kind) ? this.registry.get(t.kind) : null;
      if (Object.isNull(adapter) || Object.isUndefined(adapter.askIsolated))
        return [];
      return [new TitleAsker(t, (request: TurnRequest, signal: AbortSignal): Promise<string | null> =>
        this.registry.usingAsync(adapter, () => TitleTurn.ask(adapter, request, signal), signal))];
    });
  }

  private async chosenOrNoneAsync(): Promise<TitleModel | null> {
    try {
      return await this.chosenModelAsync();
    }
    catch {
      this.log?.write(Resources.titleChoiceNotRead);
      return null;
    }
  }

  private async chosenModelAsync(): Promise<TitleModel | null> {
    const choice = this.readChoice();
    const separator = choice.indexOf(Resources.titleModelSeparator);
    if (separator <= 0 || separator === choice.length - 1)
      return null;
    const provider = await this.providers.findAsync(choice.slice(0, separator));
    return Object.isNull(provider) || !provider.enabled || provider.authStatus === AuthStatus.LoggedOut ? null
      : new TitleModel(provider, provider.kind, choice.slice(separator + 1));
  }

  private async askAsync(chatId: string, opening: string, models: readonly TitleAsker[], signal: AbortSignal): Promise<void> {
    for (const asker of models) {
      const title = await this.askModel(asker.model, asker.ask, opening, signal);
      if (signal.aborted)
        return;
      if (!Object.isNull(title)) {
        this.firstTurns.delete(chatId);
        await this.applyAsync(chatId, title);
        return;
      }
    }
  }

  private async askModel(model: TitleModel, ask: (request: TurnRequest, signal: AbortSignal) => Promise<string | null>, opening: string,
    signal: AbortSignal): Promise<string | null> {
    const timed = AbortSignal.any([signal, AbortSignal.timeout(this.timeout)]);
    const stopped = Promise.withResolvers<null>();
    timed.addEventListener(Resources.abortEvent, () => stopped.resolve(null), { once: true });
    try {
      mkdirSync(this.folder, { recursive: true });
      const read = opening.slice(0, Resources.titleOpeningLength);
      const request = new TurnRequest(model.provider, this.folder, Resources.formatTitlePrompt(read),
        new RequestedSettings(model.kind, model.model, null, null, null), null, [], null, null, {}, false, null, [], null, undefined, SharedMcpValues.none, null, true,
        null, false, null, [], null, true, await this.readEditsAsync());
      const answer = await Promise.race([ask(request, timed), stopped.promise]);
      const title = Object.isNull(answer) ? null : ChatTitle.ofAnswer(answer);
      return Object.isNull(title) || !this.inLanguageOf(title, read) ? null : title;
    }
    catch {
      this.log?.write(Resources.formatTitleAskFailed(model.kind));
      return null;
    }
  }

  private inLanguageOf(title: string, opening: string): boolean {
    if (TitleLanguage.fits(title, opening))
      return true;
    this.log?.write(Resources.titleNotInLanguage);
    return false;
  }

  private async applyAsync(chatId: string, title: string): Promise<void> {
    if (!Object.isNull(await this.chats.giveTitleAsync(chatId, title)))
      this.events.publish(new Event(EventName.StateInvalidated, null));
  }
}
