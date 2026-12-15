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
    await Promise.all(approval.clips.filter(t => t.length <= Resources.outputShownLength).map(t => this.readClipAsync(approval, t)));
  }

  private async readClipAsync(approval: Approval, clip: ContentClip): Promise<void> {
    const key = ApprovalContentService.keyOf(approval, clip);
    if (this.reading.has(key) || this.readSignal().has(key))
      return;
    this.reading.add(key);
    try {
      const text = await this.readTextAsync(approval.id, clip);
      this.readSignal.update(t => ApprovalContentService.kept(new Map(t).set(key, text)));
    }
    catch (error) {
      this.log(clip.path, error);
    }
    finally {
      this.reading.delete(key);
    }
  }

  private async readTextAsync(approvalId: string, clip: ContentClip): Promise<string> {
    const parts: string[] = [];
    let offset = 0;
    for (;;) {
      const range = ContentRange.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.ApprovalContentRead),
        new ApprovalContentReadParams(approvalId, clip.path, offset).toJson()));
      parts.push(range.text);
      if (range.isEnd)
        return parts.join(String.empty);
      if (range.next <= offset)
        throw new ContentReadStalledException(clip.path, offset);
      offset = range.next;
    }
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
