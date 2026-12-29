/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import {
  type AnsweredFlag, AttachmentInput, type Draft, DraftDiscardParams, DraftReadParams, DraftSaveParams, MessageAttachment, MethodName
} from "@noldova/teamrun.protocol";

import { DeferredResponse } from "./deferred-response.fixture";
import { DraftRows } from "./draft-rows.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { Required } from "./required.fixture";

export class StoredDrafts {
  private readonly context: FakeWindowPartContext;
  private readonly rows: DraftRows = new DraftRows();
  private readonly files: Map<string, string> = new Map();
  private readonly heldReads: DeferredResponse[] = [];
  private readonly heldSaves: DeferredResponse[] = [];
  private readonly heldDiscards: DeferredResponse[] = [];
  private readonly late: (() => void)[] = [];

  public refusesReads: boolean = false;
  public refusesSaves: boolean = false;
  public losesSaves: boolean = false;
  public losesDiscards: boolean = false;
  public delaysWrites: boolean = false;

  public constructor(context: FakeWindowPartContext) {
    this.context = context;
    context.answer(MethodName.DraftRead, t => this.read(DraftReadParams.fromJson(t)))
      .answer(MethodName.DraftSave, t => this.save(DraftSaveParams.fromJson(t)))
      .answer(MethodName.DraftDiscard, t => this.discard(DraftDiscardParams.fromJson(t)))
      .answer(MethodName.AttachmentPrepare, t => this.prepare(AttachmentInput.fromJson(t)));
  }

  public textOf(chatId: string): string | null {
    return this.rows.draftOf(chatId)?.text ?? null;
  }

  public flagsOf(chatId: string): readonly AnsweredFlag[] {
    return this.rows.draftOf(chatId)?.answeredFlags ?? [];
  }

  public filesOf(chatId: string): readonly string[] {
    return this.rows.draftOf(chatId)?.attachments.map(t => t.name) ?? [];
  }

  public contentsOf(chatId: string): readonly (string | null)[] {
    return this.rows.draftOf(chatId)?.attachments.map(t => this.contentAt(t.path)) ?? [];
  }

  public contentAt(path: string | null): string | null {
    const data = this.files.get(path ?? String.empty);
    return Object.isUndefined(data) ? null : atob(data);
  }

  public store(chatId: string, text: string, files: readonly AttachmentInput[] = [], answeredFlags: readonly AnsweredFlag[] = []): Draft {
    return this.keep(new DraftSaveParams(chatId, text, files, null, null, answeredFlags));
  }

  public drop(chatId: string): void {
    this.rows.discard(new DraftDiscardParams(chatId));
  }

  public arriveLate(): void {
    for (const write of this.late.splice(0))
      write();
  }

  public holdRead(): DeferredResponse {
    const held = new DeferredResponse();
    this.heldReads.push(held);
    return held;
  }

  public holdSave(): DeferredResponse {
    const held = new DeferredResponse();
    this.heldSaves.push(held);
    return held;
  }

  public holdDiscard(): DeferredResponse {
    const held = new DeferredResponse();
    this.heldDiscards.push(held);
    return held;
  }

  private async read(params: DraftReadParams): Promise<JsonValue> {
    const refused = this.refusesReads;
    const state = this.rows.read(params).toJson();
    await this.heldReads.shift()?.promise;
    if (refused)
      throw new RuntimeRequestException(FailureCode.Disconnected, "unreadable");
    return state;
  }

  private async save(params: DraftSaveParams): Promise<JsonValue> {
    await this.heldSaves.shift()?.promise;
    if (this.refusesSaves)
      throw new RuntimeRequestException(FailureCode.Internal, "disk full");
    this.postpone(() => this.keep(params));
    const kept = this.keep(params).toJson();
    if (this.losesSaves)
      throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
    return kept;
  }

  private async discard(params: DraftDiscardParams): Promise<JsonValue> {
    await this.heldDiscards.shift()?.promise;
    this.postpone(() => this.rows.discard(params));
    const state = this.rows.discard(params).toJson();
    if (this.losesDiscards)
      throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
    return state;
  }

  private postpone(write: () => void): void {
    if (!this.delaysWrites)
      return;
    this.late.push(write);
    throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
  }

  private async prepare(input: AttachmentInput): Promise<JsonValue> {
    const index = this.context.grantedFiles.findIndex((_, t) => input.grant === `grant-${t + 1}`);
    const data = btoa(await Required.of(this.context.grantedFiles.at(index)).text());
    const path = `D:/data/attachments/prepared/${index}/${input.name}`;
    this.files.set(path, data);
    return new MessageAttachment(input.name, input.mediaType, atob(data).length, path).toJson();
  }

  private keep(params: DraftSaveParams): Draft {
    return this.rows.save(params, () => params.attachments.map(t => this.keepFile(params.chatId, t)));
  }

  private keepFile(chatId: string, input: AttachmentInput): MessageAttachment {
    const directory = `D:/data/attachments/drafts/${chatId}/`;
    const data = input.data ?? this.files.get(input.path ?? String.empty);
    let path = input.path?.startsWith(directory) ? input.path : `${directory}${input.name}`;
    if (path !== input.path && this.files.has(path))
      path = `${directory}${this.files.size}-${input.name}`;
    if (!Object.isUndefined(data))
      this.files.set(path, data);
    return new MessageAttachment(input.name, input.mediaType, Object.isUndefined(data) ? 0 : atob(data).length, path);
  }
}
