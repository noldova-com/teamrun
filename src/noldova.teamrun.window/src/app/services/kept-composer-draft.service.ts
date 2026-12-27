/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type FactoryProvider, inject, signal, untracked, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";

import { Resources } from "../../resources";
import type { IComposerDraft } from "../interfaces/i-composer-draft";
import type { IComposerDrafts } from "../interfaces/i-composer-drafts";
import type { IDraftView } from "../interfaces/i-draft-view";
import type { IKeptDrafts } from "../interfaces/i-kept-drafts";
import type { ComposerAttachment } from "../models/composer-attachment";
import { ComposerDraft } from "../models/composer-draft";
import { GroupMiss } from "../models/group-miss";
import { GroupSends } from "../models/group-sends";
import { KeptDraft } from "../models/kept-draft";
import { KeptDraftEntry } from "../models/kept-draft-entry";
import { ReturnedDrafts } from "../models/returned-drafts";

export class KeptComposerDraftService implements IComposerDrafts, IKeptDrafts {
  public static readonly provider: FactoryProvider = {
    provide: KeptComposerDraftService,
    useFactory: (): KeptComposerDraftService => KeptComposerDraftService.of(inject(WindowPartTokens.context))
  };

  private static readonly services: WeakMap<IWindowPartContext, KeptComposerDraftService> = new WeakMap();

  private readonly attachments: Map<string, readonly ComposerAttachment[]> = new Map();
  private readonly opened: Set<KeptDraft> = new Set();
  private readonly takenOver: Set<string> = new Set();
  private readonly sends: Map<KeptDraft, ComposerDraft> = new Map();
  private readonly rests: Map<string, ComposerDraft> = new Map();
  private readonly reached: Map<string, Map<string, Set<string>>> = new Map();
  private readonly missed: WritableSignal<ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>> = signal(new Map());
  private readonly boxes: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly groups: Map<string, GroupSends> = new Map();
  private readonly orders: Map<KeptDraft, number> = new Map();
  private readonly returned: Map<string, ReturnedDrafts> = new Map();
  private started: number = 0;

  public static of(context: IWindowPartContext): KeptComposerDraftService {
    const found = KeptComposerDraftService.services.get(context);
    if (!Object.isUndefined(found))
      return found;
    const service = new KeptComposerDraftService();
    KeptComposerDraftService.services.set(context, service);
    return service;
  }

  public groupSendsOf(organizationId: string): GroupSends {
    const sends = this.groups.get(organizationId) ?? new GroupSends();
    this.groups.set(organizationId, sends);
    return sends;
  }

  public open(key: string, view: IDraftView): IComposerDraft {
    const content = this.restOf(key);
    const missing = this.isSending(key) || content.attachments.length > 0 ? [] : KeptComposerDraftService.read().get(key)?.files ?? [];
    const draft = new KeptDraft(content, this, view, missing);
    this.opened.add(draft);
    return draft;
  }

  public release(draft: KeptDraft): void {
    this.opened.delete(draft);
  }

  public keep(draft: KeptDraft): void {
    const content = draft.take();
    const key = content.conversationId;
    if (this.sends.has(draft))
      this.sends.set(draft, content);
    else if (this.isSending(key))
      this.rests.set(key, content);
    this.store(key, this.isSending(key) ? this.restOf(key) : content);
  }

  public startSending(draft: KeptDraft): void {
    const content = draft.take();
    this.sends.set(draft, content);
    this.orders.set(draft, ++this.started);
    this.rests.set(content.conversationId, content.emptied());
    this.noteBox(content.conversationId, null);
  }

  public endSending(draft: KeptDraft, isSent: boolean): void {
    const sent = this.sends.get(draft);
    const order = this.orders.get(draft);
    if (Object.isUndefined(sent) || Object.isUndefined(order))
      return;
    const key = sent.conversationId;
    const rest = this.restOf(key);
    this.sends.delete(draft);
    this.orders.delete(draft);
    if (isSent)
      sent.dispose();
    if (!this.isSending(key))
      this.rests.delete(key);
    this.setRest(key, isSent ? rest : this.takeBack(order, sent, rest));
  }

  public reachedBy(key: string, text: string, sources: readonly string[]): Set<string> {
    const message = Resources.formatOrganizationFanOutRetry(text, sources);
    const messages = this.reached.get(key) ?? new Map<string, Set<string>>();
    const reached = messages.get(message) ?? new Set();
    this.reached.set(key, messages.set(message, reached));
    return reached;
  }

  public missedOf(key: string): GroupMiss | null {
    const box = this.boxes().get(key);
    const missed = this.missed().get(key);
    if (Object.isUndefined(box) || Object.isUndefined(missed) || missed.size === 0)
      return null;
    const own = missed.get(box);
    return Object.isUndefined(own) ? new GroupMiss([...new Set([...missed.values()].flat())], false) : new GroupMiss(own, true);
  }

  public miss(key: string, text: string, sources: readonly string[], teammateIds: readonly string[]): void {
    const message = Resources.formatOrganizationFanOutRetry(text, sources);
    const missed = new Map(untracked(this.missed).get(key));
    if (teammateIds.length > 0)
      missed.set(message, teammateIds);
    else
      missed.delete(message);
    this.missed.update(t => new Map(t).set(key, missed));
  }

  public takeOver(organizationId: string, keys: ReadonlyMap<string, string>): void {
    if (this.takenOver.has(organizationId))
      return;
    this.takenOver.add(organizationId);
    const entries = new Map(KeptComposerDraftService.read());
    const old = [...entries].filter(([key]) => Resources.recipientsDraftKeyPattern.exec(key)?.[1] === organizationId);
    if (old.length === 0)
      return;
    for (const [key] of old)
      entries.delete(key);
    KeptComposerDraftService.write(entries);
    for (const [key, entry] of old) {
      const target = keys.get(key);
      if (!Object.isUndefined(target))
        this.setRest(target, this.restOf(target).below(new ComposerDraft(target, entry.text, [])));
    }
  }

  private takeBack(order: number, sent: ComposerDraft, rest: ComposerDraft): ComposerDraft {
    const earlier = this.returned.get(sent.conversationId);
    const returned = (earlier?.content.isSame(rest) === true ? earlier : new ReturnedDrafts(rest)).with(order, sent);
    this.returned.set(sent.conversationId, returned);
    return returned.content;
  }

  private isSending(key: string): boolean {
    return this.sentOf(key).length > 0;
  }

  private sentOf(key: string): readonly ComposerDraft[] {
    return [...this.sends.values()].filter(t => t.conversationId === key);
  }

  private restOf(key: string): ComposerDraft {
    return this.rests.get(key) ?? new ComposerDraft(key, KeptComposerDraftService.read().get(key)?.text ?? String.empty, this.attachments.get(key) ?? []);
  }

  private setRest(key: string, rest: ComposerDraft): void {
    if (this.isSending(key))
      this.rests.set(key, rest);
    this.store(key, rest);
    for (const shown of this.opened)
      if (shown.take().conversationId === key && !this.sends.has(shown))
        shown.show(rest);
  }

  private store(key: string, rest: ComposerDraft): void {
    const draft = this.sentOf(key).reduceRight((below, sent) => below.below(sent), rest);
    if (draft.attachments.length > 0)
      this.attachments.set(key, draft.attachments);
    else
      this.attachments.delete(key);
    this.noteBox(key, this.isSending(key) || draft.isEmpty ? null : draft);
    const entries = new Map(KeptComposerDraftService.read());
    if (!draft.isEmpty)
      entries.set(key, KeptDraftEntry.of(draft));
    else {
      this.reached.delete(key);
      this.missed.update(t => new Map([...t].filter(([other]) => other !== key)));
      if (!entries.delete(key))
        return;
    }
    KeptComposerDraftService.write(entries);
  }

  private noteBox(key: string, draft: ComposerDraft | null): void {
    const boxes = new Map(untracked(this.boxes));
    if (Object.isNull(draft))
      boxes.delete(key);
    else
      boxes.set(key, Resources.formatOrganizationFanOutRetry(draft.text.trim(), draft.attachments.map(t => t.key)));
    this.boxes.set(boxes);
  }

  private static read(): ReadonlyMap<string, KeptDraftEntry> {
    let value: unknown;
    try {
      value = JSON.parse(globalThis.localStorage.getItem(Resources.keptComposerDraftsStorageKey) ?? "{}");
    }
    catch {
      return new Map();
    }
    const entries = new Map<string, KeptDraftEntry>();
    if (Object.isPlainObject(value))
      for (const [key, stored] of Object.entries(value)) {
        const entry = KeptDraftEntry.from(stored);
        if (!Object.isNull(entry))
          entries.set(key, entry);
      }
    return entries;
  }

  private static write(entries: ReadonlyMap<string, KeptDraftEntry>): void {
    try {
      const stored = Object.fromEntries([...entries].map(([key, t]) => [key, t.toJson()]));
      globalThis.localStorage.setItem(Resources.keptComposerDraftsStorageKey, JSON.stringify(stored));
    }
    catch {
      return;
    }
  }
}
