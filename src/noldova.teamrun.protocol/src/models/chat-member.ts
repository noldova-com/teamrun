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

import { Resources } from "../resources.js";
import { ChatMemberSettings } from "./chat-member-settings.js";
import { ForkedSession } from "./forked-session.js";
import { KeptSession } from "./kept-session.js";
import { TeammateFallback } from "./teammate-fallback.js";

export class ChatMember {
  public readonly chatId: string;
  public readonly teammateId: string;
  public readonly joinedAt: string;
  public readonly nativeSessionId: string | null;
  public readonly resumedNativeSession: boolean;
  public readonly mode: string | null;
  public readonly settings: ChatMemberSettings | null;
  public readonly sessionProviderId: string | null;
  public readonly forkedSession: ForkedSession | null;
  public readonly keptSessions: readonly KeptSession[];
  public readonly unfitProviderIds: readonly string[];
  public readonly worksOn: TeammateFallback | null;
  public readonly followsDefaultMode: boolean;

  public constructor(
    chatId: string,
    teammateId: string,
    joinedAt: string,
    nativeSessionId: string | null,
    resumedNativeSession: boolean,
    mode: string | null = null,
    settings: ChatMemberSettings | null = null,
    sessionProviderId: string | null = null,
    forkedSession: ForkedSession | null = null,
    keptSessions: readonly KeptSession[] = [],
    unfitProviderIds: readonly string[] = [],
    worksOn: TeammateFallback | null = null,
    followsDefaultMode: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    ArgumentException.throwIfNullOrWhitespace(joinedAt, Resources.joinedAtField);
    if (!Object.isNull(nativeSessionId))
      ArgumentException.throwIfNullOrWhitespace(nativeSessionId, Resources.nativeSessionIdField);
    if (resumedNativeSession && Object.isNull(nativeSessionId))
      throw new ArgumentException(Resources.resumedWithoutSession, Resources.resumedNativeSessionField);
    if (!Object.isNull(mode))
      ArgumentException.throwIfNullOrWhitespace(mode, Resources.modeField);
    if (!Object.isNull(sessionProviderId))
      ArgumentException.throwIfNullOrWhitespace(sessionProviderId, Resources.sessionProviderIdField);
    if (!Object.isNull(sessionProviderId) && Object.isNull(nativeSessionId))
      throw new ArgumentException(Resources.sessionProviderWithoutSession, Resources.sessionProviderIdField);

    this.chatId = chatId;
    this.teammateId = teammateId;
    this.joinedAt = joinedAt;
    this.nativeSessionId = nativeSessionId;
    this.resumedNativeSession = resumedNativeSession;
    this.mode = mode;
    this.settings = settings;
    this.sessionProviderId = sessionProviderId;
    this.forkedSession = forkedSession;
    this.keptSessions = ChatMember.onePerProvider(keptSessions, nativeSessionId, sessionProviderId);
    this.unfitProviderIds = [...unfitProviderIds];
    this.worksOn = worksOn;
    this.followsDefaultMode = followsDefaultMode;
  }

  public static fromJson(value: unknown, path?: string): ChatMember {
    const reader = JsonReader.fromValue(value, path);
    return new ChatMember(
      reader.readNonBlankString(Resources.chatIdField),
      reader.readNonBlankString(Resources.teammateIdField),
      reader.readNonBlankString(Resources.joinedAtField),
      reader.readNullableString(Resources.nativeSessionIdField),
      reader.readBoolean(Resources.resumedNativeSessionField),
      reader.hasField(Resources.modeField) ? reader.readNullableString(Resources.modeField) : null,
      ChatMember.readSettings(reader),
      reader.hasField(Resources.sessionProviderIdField) ? reader.readNullableString(Resources.sessionProviderIdField) : null,
      ChatMember.readFork(reader),
      reader.hasField(Resources.keptSessionsField) ? reader.readObjectArray(Resources.keptSessionsField).map(t => KeptSession.fromReader(t)) : [],
      reader.hasField(Resources.unfitProviderIdsField) ? reader.readStringArray(Resources.unfitProviderIdsField) : [],
      ChatMember.readWorksOn(reader),
      reader.hasField(Resources.followsDefaultModeField) && reader.readBoolean(Resources.followsDefaultModeField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.teammateIdField]: this.teammateId,
      [Resources.joinedAtField]: this.joinedAt,
      [Resources.nativeSessionIdField]: this.nativeSessionId,
      [Resources.resumedNativeSessionField]: this.resumedNativeSession,
      [Resources.modeField]: this.mode,
      [Resources.settingsField]: this.settings?.toJson() ?? null,
      [Resources.sessionProviderIdField]: this.sessionProviderId,
      ...Object.isNull(this.forkedSession) ? {} : { [Resources.forkedSessionField]: this.forkedSession.toJson() },
      ...this.keptSessions.length === 0 ? {} : { [Resources.keptSessionsField]: this.keptSessions.map(t => t.toJson()) },
      ...this.unfitProviderIds.length === 0 ? {} : { [Resources.unfitProviderIdsField]: [...this.unfitProviderIds] },
      ...Object.isNull(this.worksOn) ? {} : { [Resources.worksOnField]: this.worksOn.toJson() },
      ...this.followsDefaultMode ? { [Resources.followsDefaultModeField]: true } : {}
    };
  }

  public withSession(nativeSessionId: string | null, resumedNativeSession: boolean, sessionProviderId: string | null = null): ChatMember {
    const kept = Object.isNull(sessionProviderId) ? this.keptSessions
      : (sessionProviderId === this.sessionProviderId ? this.keptSessions : this.allSessions).filter(t => t.providerId !== sessionProviderId);
    return this.withSessions(nativeSessionId, resumedNativeSession, Object.isNull(nativeSessionId) ? null : sessionProviderId, kept);
  }

  public withSessionPutAside(): ChatMember {
    return this.withSessions(null, false, null, this.allSessions);
  }

  public withSessionsOf(other: ChatMember): ChatMember {
    return this.withSessions(other.nativeSessionId, other.resumedNativeSession, other.sessionProviderId, other.keptSessions,
      other.forkedSession);
  }

  public withoutSessions(): ChatMember {
    return this.withSessions(null, false, null, []);
  }

  public withoutKeptSession(providerId: string): ChatMember {
    return this.withSessions(this.nativeSessionId, this.resumedNativeSession, this.sessionProviderId,
      this.keptSessions.filter(t => t.providerId !== providerId), this.forkedSession);
  }

  public withoutSessionsIn(nativeSessionIds: ReadonlySet<string>): ChatMember {
    return this.withSessions(this.nativeSessionId, this.resumedNativeSession, this.sessionProviderId,
      this.keptSessions.filter(t => !nativeSessionIds.has(t.nativeSessionId)), this.forkedSession);
  }

  public keptSessionOn(providerId: string): string | null {
    return this.keptSessions.find(t => t.providerId === providerId)?.nativeSessionId ?? null;
  }

  public withForkedSession(fork: ForkedSession): ChatMember {
    return new ChatMember(this.chatId, this.teammateId, this.joinedAt, fork.nativeSessionId, true, this.mode, this.settings, fork.providerId, fork,
      this.keptSessions, [], this.worksOn);
  }

  public withMode(mode: string | null): ChatMember {
    return new ChatMember(this.chatId, this.teammateId, this.joinedAt, this.nativeSessionId, this.resumedNativeSession, mode, this.settings,
      this.sessionProviderId, this.forkedSession, this.keptSessions, [], this.worksOn);
  }

  public withSettings(settings: ChatMemberSettings | null): ChatMember {
    return new ChatMember(this.chatId, this.teammateId, this.joinedAt, this.nativeSessionId, this.resumedNativeSession, this.mode, settings,
      this.sessionProviderId, this.forkedSession, this.keptSessions, [], this.worksOn);
  }

  public withWorksOn(entry: TeammateFallback | null): ChatMember {
    return new ChatMember(this.chatId, this.teammateId, this.joinedAt, this.nativeSessionId, this.resumedNativeSession, this.mode, this.settings,
      this.sessionProviderId, this.forkedSession, this.keptSessions, [], entry);
  }

  public withUnfitProviders(ids: Iterable<string>): ChatMember {
    return new ChatMember(this.chatId, this.teammateId, this.joinedAt, this.nativeSessionId, this.resumedNativeSession, this.mode, this.settings,
      this.sessionProviderId, this.forkedSession, this.keptSessions, [...ids], this.worksOn);
  }

  public followingDefaultMode(): ChatMember {
    return new ChatMember(this.chatId, this.teammateId, this.joinedAt, this.nativeSessionId, this.resumedNativeSession, this.mode, this.settings,
      this.sessionProviderId, this.forkedSession, this.keptSessions, this.unfitProviderIds, this.worksOn, true);
  }

  private get allSessions(): readonly KeptSession[] {
    return Object.isNull(this.nativeSessionId) || Object.isNull(this.sessionProviderId) || !Object.isNull(this.forkedSession) ? this.keptSessions
      : [...this.keptSessions, new KeptSession(this.sessionProviderId, this.nativeSessionId)];
  }

  private withSessions(nativeSessionId: string | null, resumedNativeSession: boolean, sessionProviderId: string | null,
    keptSessions: readonly KeptSession[], forkedSession: ForkedSession | null = null): ChatMember {
    return new ChatMember(this.chatId, this.teammateId, this.joinedAt, nativeSessionId, resumedNativeSession, this.mode, this.settings, sessionProviderId,
      forkedSession, keptSessions, [], this.worksOn);
  }

  private static onePerProvider(sessions: readonly KeptSession[], nativeSessionId: string | null, sessionProviderId: string | null): readonly KeptSession[] {
    const others = sessions.filter(t => t.providerId !== sessionProviderId && t.nativeSessionId !== nativeSessionId);
    return [...new Map(others.map(t => [t.providerId, t])).values()];
  }

  private static readFork(reader: JsonReader): ForkedSession | null {
    const fork = reader.hasField(Resources.forkedSessionField) ? reader.readNullableObject(Resources.forkedSessionField) : null;

    return Object.isNull(fork) ? null : ForkedSession.fromReader(fork);
  }

  private static readWorksOn(reader: JsonReader): TeammateFallback | null {
    const entry = reader.hasField(Resources.worksOnField) ? reader.readNullableObject(Resources.worksOnField) : null;

    return Object.isNull(entry) ? null : TeammateFallback.fromReader(entry);
  }

  private static readSettings(reader: JsonReader): ChatMemberSettings | null {
    const settings = reader.hasField(Resources.settingsField) ? reader.readNullableObject(Resources.settingsField) : null;

    return Object.isNull(settings) ? null : ChatMemberSettings.fromReader(settings);
  }
}
