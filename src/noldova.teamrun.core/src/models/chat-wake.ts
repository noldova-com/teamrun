/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { ChatWakeKind } from "../enums/chat-wake-kind.js";
import { ChatWakeState } from "../enums/chat-wake-state.js";
import { Resources } from "../resources.js";
import { JsonObjects } from "./json-objects.js";
import { WakeLink } from "./wake-link.js";

export class ChatWake {
  public readonly id: string;
  public readonly kind: ChatWakeKind;
  public readonly chatId: string;
  public readonly sourceMessageId: string;
  public readonly watchedChatId: string;
  public readonly watchedIds: readonly string[];
  public readonly firstWatchedId: string;
  public readonly state: ChatWakeState;
  public readonly text: string | null;
  public readonly hop: number | null;
  public readonly createdAt: string;
  public readonly view: JsonObject | null;
  public readonly turns: number | null;
  public readonly continued: readonly WakeLink[];
  public readonly place: number | null;
  public readonly rank: number | null;
  public readonly isQuiet: boolean;
  public readonly recipientId: string | null;
  public readonly askedId: string | null;

  public constructor(id: string, kind: ChatWakeKind, chatId: string, sourceMessageId: string, watchedChatId: string, watchedIds: readonly string[],
    state: ChatWakeState, text: string | null, hop: number | null, createdAt: string, view: JsonObject | null = null, turns: number | null = null,
    continued: readonly WakeLink[] = [], place: number | null = null, rank: number | null = null,
    isQuiet: boolean = false, recipientId: string | null = null, askedId: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idParameterName);
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdParameterName);
    ArgumentException.throwIfNullOrWhitespace(sourceMessageId, Resources.sourceMessageIdParameterName);
    ArgumentException.throwIfNullOrWhitespace(watchedChatId, Resources.watchedChatIdParameterName);
    const [first, ...rest] = watchedIds;
    if (Object.isUndefined(first))
      throw new ArgumentException(Resources.wakeWatchesNothing, Resources.watchedIdsParameterName);

    this.id = id;
    this.kind = kind;
    this.chatId = chatId;
    this.sourceMessageId = sourceMessageId;
    this.watchedChatId = watchedChatId;
    this.watchedIds = [first, ...rest];
    this.firstWatchedId = first;
    this.state = state;
    this.text = text;
    this.hop = hop;
    this.createdAt = createdAt;
    this.view = view;
    this.turns = turns;
    this.continued = continued;
    this.place = place;
    this.rank = rank;
    this.isQuiet = isQuiet;
    this.recipientId = recipientId;
    this.askedId = askedId;
  }

  public static fromJson(value: unknown): ChatWake {
    const reader = JsonReader.fromValue(value);
    const view = reader.toJson()[Resources.viewField];
    return new ChatWake(
      reader.readNonBlankString(Resources.idColumn),
      reader.readOneOf(Resources.kindField, Object.values(ChatWakeKind)),
      reader.readNonBlankString(Resources.chatIdField),
      reader.readNonBlankString(Resources.sourceMessageIdField),
      reader.readNonBlankString(Resources.watchedChatIdField),
      reader.readStringArray(Resources.watchedIdsField),
      reader.readOneOf(Resources.stateField, Object.values(ChatWakeState)),
      reader.readNullableString(Resources.textField),
      reader.readNullableInteger(Resources.hopField),
      reader.readNonBlankString(Resources.createdAtField),
      JsonObjects.is(view) ? view : null,
      reader.hasField(Resources.turnsField) ? reader.readNullableInteger(Resources.turnsField) : null,
      reader.hasField(Resources.continuedField) ? reader.readObjectArray(Resources.continuedField).map(t => WakeLink.fromReader(t)) : [],
      reader.hasField(Resources.placeField) ? reader.readNullableInteger(Resources.placeField) : null,
      reader.hasField(Resources.rankField) ? reader.readNullableInteger(Resources.rankField) : null,
      reader.hasField(Resources.quietField) && reader.readBoolean(Resources.quietField),
      reader.hasField(Resources.recipientIdField) ? reader.readNullableString(Resources.recipientIdField) : null,
      reader.hasField(Resources.askedIdField) ? reader.readNullableString(Resources.askedIdField) : null);
  }

  public settled(state: ChatWakeState, text: string, hop: number | null, turns: number | null, view: JsonObject | null = this.view): ChatWake {
    return new ChatWake(this.id, this.kind, this.chatId, this.sourceMessageId, this.watchedChatId, this.watchedIds, state, text, hop, this.createdAt, view, turns,
      this.continued, this.place, this.rank, this.isQuiet, this.recipientId, this.askedId);
  }

  public withPlace(place: number, rank: number): ChatWake {
    return new ChatWake(this.id, this.kind, this.chatId, this.sourceMessageId, this.watchedChatId, this.watchedIds, this.state, this.text, this.hop, this.createdAt,
      this.view, this.turns, this.continued, place, rank, this.isQuiet, this.recipientId, this.askedId);
  }

  public get turnsSoFar(): number {
    return this.turns ?? 0;
  }

  public get starterIds(): readonly string[] {
    const starters = this.view?.[Resources.startedByIdsField];
    return Array.isArray(starters) ? starters.filter(t => Object.isString(t)) : [this.sourceMessageId];
  }

  public get ownerIds(): readonly string[] {
    const owners = this.view?.[Resources.ownerIdsField];
    return Array.isArray(owners) ? owners.filter(t => Object.isString(t)) : this.starterIds;
  }

  public isContinuedFrom(replyId: string): boolean {
    return this.watchedIds.includes(replyId) || this.continued.some(t => t.from === replyId);
  }

  public continuedBy(replyId: string, continuationId: string, isMove: boolean = false): ChatWake {
    const current = this.currentOf(replyId);
    if (current === continuationId)
      return this;
    const watchedIds = [...new Set(this.watchedIds.map(t => t === current ? continuationId : t))];
    return new ChatWake(this.id, this.kind, this.chatId, this.sourceMessageId, this.watchedChatId, watchedIds,
      this.state, this.text, this.hop, this.createdAt, this.view, this.turns, [...this.continued, new WakeLink(current, continuationId, isMove)],
      this.place, this.rank, this.isQuiet, this.recipientId, this.askedId);
  }

  public takenOver(replyId: string, standInId: string, askedId: string | null = null): ChatWake {
    return this.watching(this.id, this.watchedIds.map(t => t === replyId ? standInId : t),
      this.continued.map(t => t.to === replyId ? new WakeLink(t.from, standInId, t.isMove) : t), askedId ?? this.askedId);
  }

  public only(replyIds: readonly string[], id: string = this.id): ChatWake {
    return this.watching(id, replyIds, this.continued.filter(t => replyIds.includes(this.currentOf(t.from))));
  }

  public compactedAfter(replyId: string, compactionId: string): ChatWake {
    return new ChatWake(this.id, this.kind, this.chatId, this.sourceMessageId, this.watchedChatId, this.watchedIds, this.state, this.text, this.hop, this.createdAt,
      this.view, this.turns, [...this.continued, new WakeLink(compactionId, this.currentOf(replyId))], this.place, this.rank,
      this.isQuiet, this.recipientId, this.askedId);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idColumn]: this.id,
      [Resources.kindField]: this.kind,
      [Resources.chatIdField]: this.chatId,
      [Resources.sourceMessageIdField]: this.sourceMessageId,
      [Resources.watchedChatIdField]: this.watchedChatId,
      [Resources.watchedIdsField]: [...this.watchedIds],
      [Resources.stateField]: this.state,
      [Resources.textField]: this.text,
      [Resources.hopField]: this.hop,
      [Resources.turnsField]: this.turns,
      [Resources.continuedField]: this.continued.map(t => t.toJson()),
      [Resources.createdAtField]: this.createdAt,
      ...Object.isNull(this.place) ? {} : { [Resources.placeField]: this.place },
      ...Object.isNull(this.rank) ? {} : { [Resources.rankField]: this.rank },
      ...this.isQuiet ? { [Resources.quietField]: true } : {},
      ...Object.isNull(this.recipientId) ? {} : { [Resources.recipientIdField]: this.recipientId },
      ...Object.isNull(this.askedId) ? {} : { [Resources.askedIdField]: this.askedId },
      ...Object.isNull(this.view) ? {} : { [Resources.viewField]: this.view }
    };
  }

  private watching(id: string, watchedIds: readonly string[], continued: readonly WakeLink[], askedId: string | null = this.askedId): ChatWake {
    return new ChatWake(id, this.kind, this.chatId, this.sourceMessageId, this.watchedChatId, watchedIds, this.state, this.text, this.hop, this.createdAt,
      this.view, this.turns, continued, this.place, this.rank, this.isQuiet, this.recipientId, askedId);
  }

  private currentOf(replyId: string): string {
    const next = this.continued.find(t => t.from === replyId);
    return Object.isUndefined(next) ? replyId : this.currentOf(next.to);
  }
}
