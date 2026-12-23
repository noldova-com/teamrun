/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ITurnListener, TurnRequest, TurnResult } from "@noldova/teamrun.core";

import { LocalChatCommands } from "./local-chat-commands.js";
import { LocalModuleSearch } from "./local-module-search.js";
import type { LocalSources } from "./local-sources.js";
import { LocalWakes } from "./local-wakes.js";

export class LocalCommands {
  private readonly sources: LocalSources;
  private readonly run: (request: TurnRequest, listener: ITurnListener, signal: AbortSignal) => Promise<TurnResult>;
  private readonly search: LocalModuleSearch;
  private readonly chats: Map<string, LocalChatCommands> = new Map<string, LocalChatCommands>();

  public constructor(sources: LocalSources, run: (request: TurnRequest, listener: ITurnListener, signal: AbortSignal) => Promise<TurnResult>) {
    this.sources = sources;
    this.run = run;
    this.search = new LocalModuleSearch(sources);
  }

  public beginTurn(sessionId: string, request: TurnRequest, listener: ITurnListener): LocalChatCommands {
    const chat = this.chats.get(sessionId) ?? new LocalChatCommands(this.sources, this.search, new LocalWakes(sessionId, this.run), request, listener);
    this.chats.set(sessionId, chat);
    chat.beginTurn(request, listener);
    return chat;
  }

  public endTurn(sessionId: string, isStopped: boolean): void {
    const chat = this.chats.get(sessionId);
    if (chat?.isEmpty === true)
      this.chats.delete(sessionId);
    else
      chat?.endTurn(isStopped);
  }

  public async closeAsync(sessionIds: readonly string[]): Promise<void> {
    const closing = sessionIds.map(t => this.chats.get(t)).filter(t => !Object.isUndefined(t));
    for (const sessionId of sessionIds)
      this.chats.delete(sessionId);
    await Promise.all(closing.map(t => t.closeAsync()));
  }

  public closeAllAsync(): Promise<void> {
    this.search.stop();
    return this.closeAsync([...this.chats.keys()]);
  }
}
