/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash, randomBytes } from "node:crypto";

import "@noldova/context.core";

import { SessionTokenEntry } from "../../models/session-token-entry.js";
import { Resources } from "../../resources.js";

export class SessionTokens {
  private readonly now: () => number;
  private readonly entries: Map<string, SessionTokenEntry> = new Map();
  private readonly sessions: Map<string, string> = new Map();

  public constructor(now: () => number = Date.now) {
    this.now = now;
  }

  public open(session: string, owner: string): void {
    this.sessions.set(session, owner);
  }

  public close(session: string): void {
    this.sessions.delete(session);
    for (const [hash, entry] of this.entries) {
      if (!entry.sessions.includes(session))
        continue;
      if (entry.kept)
        this.entries.set(hash, new SessionTokenEntry(entry.sessions.filter(t => t !== session), entry.owner, this.now(), true));
      else
        this.entries.delete(hash);
    }
  }

  public issue(session: string): string {
    return this.add(session, false);
  }

  public issueKept(session: string): string {
    return this.add(session, true);
  }

  public adopt(token: string, session: string): boolean {
    const hash = SessionTokens.hashOf(token);
    const entry = this.entries.get(hash);
    const owner = this.sessions.get(session);
    if (Object.isUndefined(entry) || !entry.kept || this.isExpired(entry) || entry.owner !== owner)
      return false;
    this.entries.set(hash, new SessionTokenEntry([...entry.sessions.filter(t => t !== session), session], entry.owner, entry.usedAt, true));
    return true;
  }

  public renew(token: string, session: string): string | null {
    const entry = this.entries.get(SessionTokens.hashOf(token));
    const owner = this.sessions.get(session);
    return Object.isUndefined(entry) || Object.isUndefined(owner) || !entry.kept || entry.owner !== owner ? null : this.issueKept(session);
  }

  public find(token: string): string | null {
    const hash = SessionTokens.hashOf(token);
    const entry = this.entries.get(hash);
    if (Object.isUndefined(entry))
      return null;
    const session = entry.sessions.findLast(t => this.sessions.has(t));
    if (!Object.isUndefined(session))
      return session;
    if (this.isLapsed(entry))
      this.drop(hash, entry);
    return null;
  }

  public ownerOf(token: string): string | null {
    const entry = this.entries.get(SessionTokens.hashOf(token));
    return Object.isUndefined(entry) || this.isLapsed(entry) ? null : entry.owner;
  }

  public revoke(token: string): void {
    this.entries.delete(SessionTokens.hashOf(token));
  }

  private add(session: string, kept: boolean): string {
    for (const [hash, entry] of this.entries) {
      if (this.isLapsed(entry))
        this.drop(hash, entry);
    }
    const token = randomBytes(Resources.mcpTokenBytes).toString("base64url");
    this.entries.set(SessionTokens.hashOf(token), new SessionTokenEntry([session], this.sessions.get(session) ?? null, this.now(), kept));
    return token;
  }

  private isLapsed(entry: SessionTokenEntry): boolean {
    return this.isExpired(entry) || !entry.kept && !this.isInUse(entry);
  }

  private drop(hash: string, entry: SessionTokenEntry): void {
    if (entry.kept && !Object.isNull(entry.owner))
      this.entries.set(hash, new SessionTokenEntry([], entry.owner, Number.NEGATIVE_INFINITY, true));
    else
      this.entries.delete(hash);
  }

  private isExpired(entry: SessionTokenEntry): boolean {
    return !this.isInUse(entry) && this.now() - entry.usedAt >= Resources.sessionTokenLifetime;
  }

  private isInUse(entry: SessionTokenEntry): boolean {
    return entry.sessions.some(t => this.sessions.has(t));
  }

  private static hashOf(token: string): string {
    return createHash("sha256").update(token).digest("base64url");
  }
}
