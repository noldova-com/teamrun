/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type FactoryProvider, inject, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { type IWindowPartContext, RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import {
  ContentClip, ContentRange, CutRange, DetailKind, ErrorCode, FileChangeReader, type FileChangeSummary, type Message, MessageContentReadParams,
  MessageDetail, MethodName, Resources as ProtocolResources
} from "@noldova/teamrun.protocol";
import { ToolCallOutputState } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { ContentReadStalledException } from "../exceptions/content-read-stalled.exception";
import { LoadedDetail } from "../models/loaded-detail";
import { ReplyFiles } from "../models/reply-files";
import { ShownMessage } from "../models/shown-message";

export class ClippedContentService {
  public static readonly provider: FactoryProvider = {
    provide: ClippedContentService,
    useFactory: (): ClippedContentService => ClippedContentService.of(inject(WindowPartTokens.context))
  };

  private static readonly services: WeakMap<IWindowPartContext, ClippedContentService> = new WeakMap();
  private static readonly SHOWN_KINDS: readonly DetailKind[] = [DetailKind.Text, DetailKind.Reasoning, DetailKind.Plan, DetailKind.SubAgent, DetailKind.Error];
  private static readonly CUT_OFF_CODES: readonly string[] = [FailureCode.Disconnected, FailureCode.Unavailable, FailureCode.Updating];
  private static readonly changes: FileChangeReader = new FileChangeReader();

  private readonly context: IWindowPartContext;
  private readonly loadedSignal: WritableSignal<ReadonlyMap<string, LoadedDetail>> = signal(new Map());
  private readonly loadingSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly failedSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly shown: WeakMap<Message, ShownMessage> = new WeakMap();
  private readonly calls: Map<string, readonly number[]> = new Map();
  private readonly holders: Map<object, string> = new Map();
  private readonly changeHolders: Map<object, readonly string[]> = new Map();
  private readonly requested: Map<string, string> = new Map();
  private readonly cutOff: Map<string, () => Promise<void>> = new Map();
  private readonly knownFiles: WeakMap<Message, readonly FileChangeSummary[]> = new WeakMap();

  private constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public static of(context: IWindowPartContext): ClippedContentService {
    const found = ClippedContentService.services.get(context);
    if (!Object.isUndefined(found))
      return found;
    const service = new ClippedContentService(context);
    ClippedContentService.services.set(context, service);
    return service;
  }

  public static resync(context: IWindowPartContext): void {
    ClippedContentService.services.get(context)?.readCutOffAgain();
  }

  public withLoaded(message: Message): Message {
    if (!message.details.some(t => t.isPartial))
      return message;
    const loaded = this.loadedSignal();
    const held = this.shown.get(message);
    if (!Object.isUndefined(held) && held.loaded === loaded)
      return held.message;
    const shown = this.filled(message, loaded);
    this.shown.set(message, new ShownMessage(loaded, shown));
    return shown;
  }

  public withDetail(held: Message, detail: MessageDetail): Message {
    const others = held.details.filter(t => t.sequence !== detail.sequence);
    const next = held.withDetails([...others, detail].toSorted((a, b) => a.sequence - b.sequence), held.hasEarlierDetails);
    if (![detail, ...held.details.filter(t => t.sequence === detail.sequence)].some(t => ClippedContentService.mayChangeFiles(t)))
      return this.following(held, next.withFiles(held.files));
    this.knownFiles.set(next, this.filesOf(this.withLoaded(held)).counts);
    return next;
  }

  public following(held: Message, next: Message): Message {
    const known = this.knownFiles.get(held);
    if (!Object.isUndefined(known) && this.isUnread(this.withLoaded(held)))
      this.knownFiles.set(next, known);
    return next;
  }

  public filesOf(message: Message): ReplyFiles {
    return this.isUnread(message) ? new ReplyFiles(message, this.knownFiles.get(message) ?? []) : ReplyFiles.of(message);
  }

  private isUnread(message: Message): boolean {
    return Object.isNull(message.files) && (message.hasEarlierDetails || this.changesLeftOf(message).length > 0);
  }

  private filled(message: Message, loaded: ReadonlyMap<string, LoadedDetail>): Message {
    const details = message.details.map(t => {
      const held = !t.isPartial ? undefined : loaded.get(Resources.formatClippedDetailKey(message.id, t.sequence));
      return !Object.isUndefined(held) && held.clips === ClippedContentService.clipsOf(t) ? held.detail : t;
    });
    if (details.every((t, index) => t === message.details[index]))
      return message;
    const filled = message.withDetails(details, message.hasEarlierDetails).withFiles(message.files);
    const known = this.knownFiles.get(message);
    if (!Object.isUndefined(known))
      this.knownFiles.set(filled, known);
    return filled;
  }

  public outputStateOf(messageId: string, sequence: number, others: readonly number[]): ToolCallOutputState {
    const sequences = [sequence, ...others];
    this.calls.set(Resources.formatClippedDetailKey(messageId, sequence), sequences);
    return this.stateOf(messageId, sequences);
  }

  public stateOf(messageId: string, sequences: readonly number[]): ToolCallOutputState {
    const keys = sequences.map(t => Resources.formatClippedDetailKey(messageId, t));
    if (keys.some(t => this.loadingSignal().has(t)))
      return ToolCallOutputState.Loading;
    return keys.some(t => this.failedSignal().has(t)) ? ToolCallOutputState.Failed : ToolCallOutputState.Idle;
  }

  public async loadCallAsync(message: Message, callId: string): Promise<void> {
    await this.loadAsync(message, this.calls.get(Resources.formatClippedDetailKey(message.id, Number(callId))) ?? [Number(callId)]);
  }

  public async loadAsync(message: Message, sequences: readonly number[]): Promise<void> {
    const details = message.details.filter(t => sequences.includes(t.sequence) && t.isPartial);
    await Promise.all(details.map(t => this.loadDetailAsync(message.id, t)));
  }

  public loadNew(message: Message, sequences: readonly number[]): void {
    for (const detail of message.details.filter(t => sequences.includes(t.sequence) && t.isPartial)) {
      const key = Resources.formatClippedDetailKey(message.id, detail.sequence);
      if (!this.failedSignal().has(key) || this.requested.get(key) !== ClippedContentService.clipsOf(detail))
        void this.loadDetailAsync(message.id, detail);
    }
  }

  public changesLeftOf(message: Message, path: string | null = null): readonly number[] {
    if (!message.details.some(t => t.isPartial))
      return [];
    const payload = ContentClip.pathOf([ProtocolResources.payloadField]);
    const changing = ClippedContentService.changes.sequencesOf(message.details, path);
    return message.details.filter(t => t.isPartial && (changing.includes(t.sequence) || t.cuts.some(u => u.path === payload)
      || t.kind === DetailKind.FileChange && (Object.isNull(path) || t.cuts.length > 0))).map(t => t.sequence);
  }

  public loadShown(holder: object, message: Message, loadsChanges: boolean = true): void {
    const changes = loadsChanges ? this.changesLeftOf(message) : [];
    const shown = message.details.filter(t => t.isPartial && !changes.includes(t.sequence) && ClippedContentService.loadsByItself(t));
    this.holders.set(holder, message.id);
    this.loadNew(message, changes);
    for (const detail of shown)
      void this.loadDetailAsync(message.id, detail);
  }

  public holdChanges(holder: object, messages: readonly Message[]): void {
    this.changeHolders.set(holder, messages.map(t => t.id));
  }

  public release(holder: object): void {
    this.holders.delete(holder);
    this.changeHolders.delete(holder);
  }

  private readCutOffAgain(): void {
    for (const readAsync of [...this.cutOff.values()])
      void readAsync();
  }

  private async loadDetailAsync(messageId: string, detail: MessageDetail): Promise<void> {
    const key = Resources.formatClippedDetailKey(messageId, detail.sequence);
    const clips = ClippedContentService.clipsOf(detail);
    const isLoading = this.loadingSignal().has(key) && this.requested.get(key) === clips;
    if (isLoading || this.loadedSignal().get(key)?.clips === clips)
      return;
    this.requested.set(key, clips);
    this.cutOff.delete(key);
    this.loadingSignal.update(t => new Set([...t, key]));
    this.failedSignal.update(t => new Set([...t].filter(u => u !== key)));
    let method: MethodName = MethodName.MessageContentRead;
    let path = String.empty;
    const isChange = detail.kind === DetailKind.FileChange || ClippedContentService.holdsChange(detail);
    try {
      let item: JsonValue = { ...detail.toJson(), [ProtocolResources.clipsField]: [], [ProtocolResources.cutsField]: [] };
      let length = 0;
      const read: ContentClip[] = [];
      const ranged: ContentClip[] = [];
      for (const cut of detail.cuts.toSorted((a, b) => a.path.length - b.path.length)) {
        if (read.some(t => cut.path.startsWith(t.path)))
          continue;
        method = MethodName.MessageCutRead;
        path = cut.path;
        const range = await this.readCutAsync(messageId, detail.sequence, cut);
        length += JSON.stringify(range.value).length;
        item = cut.filled(item, range.value);
        read.push(cut);
        ranged.push(...range.clips);
      }
      for (const clip of [...detail.clips.filter(t => !read.some(u => t.path.startsWith(u.path))), ...ranged]) {
        method = MethodName.MessageContentRead;
        path = clip.path;
        const value = await this.readAsync(messageId, detail.sequence, clip,
          ClippedContentService.isImage(clip.segments()) || isChange ? Number.POSITIVE_INFINITY : Resources.outputShownLength);
        length += value.length;
        item = clip.filled(item, value);
      }
      const full = MessageDetail.fromJson(item);
      if (this.requested.get(key) !== clips)
        return;
      this.loadedSignal.update(t => {
        const loaded = new Map(t);
        loaded.delete(key);
        return this.kept(loaded.set(key, new LoadedDetail(messageId, clips, full, length)), key);
      });
    }
    catch (error) {
      if (this.requested.get(key) === clips) {
        this.failedSignal.update(t => new Set([...t, key]));
        if (ClippedContentService.isCutOff(error))
          this.cutOff.set(key, () => this.loadDetailAsync(messageId, detail));
      }
      this.log(method, path, error);
    }
    finally {
      if (this.requested.get(key) === clips)
        this.loadingSignal.update(t => new Set([...t].filter(u => u !== key)));
    }
  }

  private async readCutAsync(messageId: string, sequence: number, cut: ContentClip): Promise<CutRange> {
    const ranges: CutRange[] = [];
    let offset = 0;
    for (;;) {
      const range = CutRange.fromJson(await this.requestRangeAsync(MethodName.MessageCutRead,
        new MessageContentReadParams(messageId, sequence, cut.path, offset)));
      ranges.push(range);
      if (range.isEnd)
        return new CutRange(Array.isArray(range.value) ? ranges.flatMap(t => Array.isArray(t.value) ? t.value : [])
          : Object.fromEntries(ranges.flatMap(t => Array.isArray(t.value) ? [] : Object.entries(t.value))), range.next, true,
          ranges.flatMap(t => t.clips));
      if (range.next <= offset)
        throw new ContentReadStalledException(cut.path, offset);
      offset = range.next;
    }
  }

  private async readAsync(messageId: string, sequence: number, clip: ContentClip, limit: number): Promise<string> {
    const parts: string[] = [];
    let offset = 0;
    for (;;) {
      const range = ContentRange.fromJson(await this.requestRangeAsync(MethodName.MessageContentRead,
        new MessageContentReadParams(messageId, sequence, clip.path, offset)));
      parts.push(range.text);
      if (range.isEnd)
        return parts.join(String.empty);
      if (range.next >= limit)
        return `${parts.join(String.empty).slice(0, limit)}\n${Resources.formatOutputShown(limit, clip.length)}`;
      if (range.next <= offset)
        throw new ContentReadStalledException(clip.path, offset);
      offset = range.next;
    }
  }

  private requestRangeAsync(method: MethodName, params: MessageContentReadParams): Promise<JsonValue> {
    return this.context.requestAsync(Resources.formatQualifiedName(method), params.toJson());
  }

  private log(method: MethodName, path: string, error: unknown): void {
    const code = error instanceof RuntimeRequestException ? error.code : error instanceof Error ? error.name : Resources.failureWithoutError;
    const isOwnText = error instanceof ContentReadStalledException || (error instanceof RuntimeRequestException && code !== ErrorCode.Internal);
    try {
      this.context.log(Resources.formatClippedContentUnread(method, path, code, isOwnText ? error.message : code));
    }
    catch {
      return;
    }
  }

  private kept(loaded: Map<string, LoadedDetail>, newest: string): ReadonlyMap<string, LoadedDetail> {
    const held = new Set([...this.holders.values(), ...[...this.changeHolders.values()].flat()]);
    let total = [...loaded.values()].reduce((sum, t) => sum + t.length, 0);
    for (const [key, detail] of loaded) {
      if (total <= Resources.loadedContentLength)
        break;
      if (key === newest || held.has(detail.messageId))
        continue;
      total -= detail.length;
      loaded.delete(key);
    }
    return loaded;
  }

  public static loadsByItself(detail: MessageDetail): boolean {
    return ClippedContentService.SHOWN_KINDS.includes(detail.kind) || ClippedContentService.showsImage(detail);
  }

  private static isCutOff(error: unknown): boolean {
    return error instanceof RuntimeRequestException && ClippedContentService.CUT_OFF_CODES.includes(error.code);
  }

  private static clipsOf(detail: MessageDetail): string {
    return JSON.stringify([...detail.clips, ...detail.cuts].map(t => t.toJson()));
  }

  private static mayChangeFiles(detail: MessageDetail): boolean {
    return detail.kind === DetailKind.FileChange || ClippedContentService.changes.mayChangeFiles(detail.payload)
      || detail.cuts.some(t => t.path === ContentClip.pathOf([ProtocolResources.payloadField]));
  }

  private static holdsChange(detail: MessageDetail): boolean {
    const patch = ContentClip.pathOf([ProtocolResources.payloadField, ProtocolResources.patchField]);
    return ClippedContentService.changes.sequencesOf([detail]).length > 0 || detail.clips.some(t => t.path === patch);
  }

  private static showsImage(detail: MessageDetail): boolean {
    const images = detail.clips.filter(t => ClippedContentService.isImage(t.segments()));
    return images.length > 0 && (detail.kind === DetailKind.Note || images.length === detail.clips.length);
  }

  private static isImage(segments: readonly (string | number)[]): boolean {
    return segments.at(-1) === Resources.imageDataField;
  }
}
