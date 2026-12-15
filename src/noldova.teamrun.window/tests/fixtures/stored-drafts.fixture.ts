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
  AttachmentContent, AttachmentInput, AttachmentReadParams, ChatIdParams, Draft, DraftDiscardParams, DraftSaveParams, ErrorCode, MessageAttachment, MethodName
} from "@noldova/teamrun.protocol";

import { DeferredResponse } from "./deferred-response.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { RefusedError } from "./refused-error.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";

export class StoredDrafts {
  private readonly context: FakeWindowPartContext;
  private readonly drafts: Map<string, Draft> = new Map();
  private readonly files: Map<string, string> = new Map();
  private readonly heldReads: DeferredResponse[] = [];
  private readonly heldSaves: DeferredResponse[] = [];
  private readonly heldDiscards: DeferredResponse[] = [];
  private revision: number = 0;

  public refusesReads: boolean = false;
  public refusesSaves: boolean = false;
  public losesSaves: boolean = false;
  public losesDiscards: boolean = false;

  public constructor(context: FakeWindowPartContext) {
    this.context = context;
    context.answer(MethodName.DraftRead, t => this.read(ChatIdParams.fromJson(t).chatId))
      .answer(MethodName.DraftSave, t => this.save(DraftSaveParams.fromJson(t)))
      .answer(MethodName.DraftDiscard, t => this.discard(DraftDiscardParams.fromJson(t)))
      .answer(MethodName.AttachmentPrepare, t => this.prepare(AttachmentInput.fromJson(t)))
      .answer(MethodName.AttachmentRead, t => this.readFile(AttachmentReadParams.fromJson(t).path));
  }

  public textOf(chatId: string): string | null {
    return this.drafts.get(chatId)?.text ?? null;
  }

  public filesOf(chatId: string): readonly string[] {
    return this.drafts.get(chatId)?.attachments.map(t => t.name) ?? [];
  }

  public contentsOf(chatId: string): readonly (string | null)[] {
    return this.drafts.get(chatId)?.attachments.map(t => this.contentAt(t.path)) ?? [];
  }

  public contentAt(path: string | null): string | null {
    const data = this.files.get(path ?? String.empty);
    return Object.isUndefined(data) ? null : atob(data);
  }

  public store(chatId: string, text: string, files: readonly AttachmentInput[] = []): Draft {
    return this.keep(new DraftSaveParams(chatId, text, files, null));
  }

  public drop(chatId: string): void {
    this.drafts.delete(chatId);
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

  private async read(chatId: string): Promise<JsonValue> {
    const refused = this.refusesReads;
    const draft = this.drafts.get(chatId)?.toJson() ?? null;
    await this.heldReads.shift()?.promise;
    if (refused)
      throw new RuntimeRequestException(FailureCode.Disconnected, "unreadable");
    return draft;
  }

  private async save(params: DraftSaveParams): Promise<JsonValue> {
    await this.heldSaves.shift()?.promise;
    if (this.refusesSaves)
      throw new RuntimeRequestException(FailureCode.Internal, "disk full");
    if (params.revision !== (this.drafts.get(params.chatId)?.revision ?? 0))
      throw new RefusedError("The draft changed.", ErrorCode.Conflict, params.chatId);
    const kept = this.keep(params).toJson();
    if (this.losesSaves)
      throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
    return kept;
  }

  private async discard(params: DraftDiscardParams): Promise<JsonValue> {
    await this.heldDiscards.shift()?.promise;
    if (params.revision === this.drafts.get(params.chatId)?.revision)
      this.drafts.delete(params.chatId);
    if (this.losesDiscards)
      throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
    return null;
  }

  private async prepare(input: AttachmentInput): Promise<JsonValue> {
    const index = this.context.grantedFiles.findIndex((_, t) => input.grant === `grant-${t + 1}`);
    const data = btoa(await Required.of(this.context.grantedFiles.at(index)).text());
    const path = `D:/data/attachments/prepared/${index}/${input.name}`;
    this.files.set(path, data);
    return new MessageAttachment(input.name, input.mediaType, atob(data).length, path).toJson();
  }

  private readFile(path: string): JsonValue {
    const data = this.files.get(path);
    if (Object.isUndefined(data))
      throw new RuntimeRequestException(FailureCode.Internal, "no such file");
    return new AttachmentContent("file", "text/plain", atob(data).length, data).toJson();
  }

  private keep(params: DraftSaveParams): Draft {
    const files = params.attachments.map(t => this.keepFile(params.chatId, t));
    const draft = new Draft(params.chatId, params.text, files, [], ++this.revision, SampleData.timestamp);
    this.drafts.set(params.chatId, draft);
    return draft;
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
