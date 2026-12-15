/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type FactoryProvider, inject, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { Approval, ApprovalContentReadParams, type ContentClip, ContentRange, ErrorCode, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ContentReadStalledException } from "../exceptions/content-read-stalled.exception";
import { ListNotArrayException } from "../exceptions/list-not-array.exception";

export class ApprovalContentService {
  public static readonly provider: FactoryProvider = {
    provide: ApprovalContentService,
    useFactory: (): ApprovalContentService => ApprovalContentService.of(inject(WindowPartTokens.context))
  };

  private static readonly services: WeakMap<IWindowPartContext, ApprovalContentService> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly readSignal: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  private readonly reading: Set<string> = new Set();

  private constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public static of(context: IWindowPartContext): ApprovalContentService {
    const found = ApprovalContentService.services.get(context);
    if (!Object.isUndefined(found))
      return found;
    const service = new ApprovalContentService(context);
    ApprovalContentService.services.set(context, service);
    return service;
  }

  public withRead(approval: Approval): Approval {
    if (!approval.isPartial)
      return approval;
    const read = this.readSignal();
    let item: JsonObject = approval.toJson();
    const left: ContentClip[] = [];
    for (const clip of approval.clips) {
      const text = read.get(ApprovalContentService.keyOf(approval, clip));
      if (Object.isUndefined(text))
        left.push(clip);
      else
        item = clip.filledIn(item, text);
    }
    return left.length === approval.clips.length ? approval : Approval.fromJson({ ...item, [ProtocolResources.clipsField]: left.map(t => t.toJson()) });
  }

  public async readAsync(approval: Approval): Promise<void> {
    const clips = approval.clips.filter(t => t.length <= Resources.outputShownLength && !this.isKnown(ApprovalContentService.keyOf(approval, t)));
    const keys = clips.map(t => ApprovalContentService.keyOf(approval, t));
    keys.forEach(t => this.reading.add(t));
    try {
      await this.readClipsAsync(approval, clips);
    }
    finally {
      keys.forEach(t => this.reading.delete(t));
    }
  }

  private isKnown(key: string): boolean {
    return this.reading.has(key) || this.readSignal().has(key);
  }

  private async readClipsAsync(approval: Approval, clips: readonly ContentClip[]): Promise<void> {
    const ranges: ContentRange[] = [];
    for (const [index, clip] of clips.entries())
      try {
        const text = await this.readTextAsync(approval.id, clips.slice(index), clip.path, ranges);
        this.readSignal.update(t => ApprovalContentService.kept(new Map(t).set(ApprovalContentService.keyOf(approval, clip), text)));
      }
      catch (error) {
        this.log(clip.path, error);
        return;
      }
  }

  private async readTextAsync(approvalId: string, clips: readonly ContentClip[], path: string, ranges: ContentRange[]): Promise<string> {
    const parts: string[] = [];
    let offset = 0;
    for (;;) {
      if (ranges.length === 0)
        ranges.push(...await this.readRangesAsync(new ApprovalContentReadParams(approvalId, clips.map(t => t.path), offset)));
      const range = ranges.shift();
      if (Object.isUndefined(range) || !range.isEnd && range.next <= offset)
        throw new ContentReadStalledException(path, offset);
      parts.push(range.text);
      if (range.isEnd)
        return parts.join(String.empty);
      offset = range.next;
    }
  }

  private async readRangesAsync(params: ApprovalContentReadParams): Promise<readonly ContentRange[]> {
    const read = await this.context.requestAsync(Resources.formatQualifiedName(MethodName.ApprovalContentRead), params.toJson());
    if (!Array.isArray(read))
      throw new ListNotArrayException(Resources.formatValueKind(read));
    return read.map(t => ContentRange.fromJson(t));
  }

  private log(path: string, error: unknown): void {
    const code = error instanceof RuntimeRequestException ? error.code : error instanceof Error ? error.name : Resources.failureWithoutError;
    const isOwnText = error instanceof ContentReadStalledException || (error instanceof RuntimeRequestException && code !== ErrorCode.Internal);
    try {
      this.context.log(Resources.formatClippedContentUnread(MethodName.ApprovalContentRead, path, code, isOwnText ? error.message : code));
    }
    catch {
      return;
    }
  }

  private static kept(read: Map<string, string>): ReadonlyMap<string, string> {
    let total = [...read.values()].reduce((sum, t) => sum + t.length, 0);
    for (const [key, text] of read) {
      if (total <= Resources.loadedContentLength)
        break;
      total -= text.length;
      read.delete(key);
    }
    return read;
  }

  private static keyOf(approval: Approval, clip: ContentClip): string {
    return JSON.stringify([approval.id, clip.path, clip.length]);
  }
}
