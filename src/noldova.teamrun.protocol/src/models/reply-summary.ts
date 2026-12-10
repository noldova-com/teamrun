/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";

import { DetailKind } from "../enums/detail-kind.js";
import { MessageStatus } from "../enums/message-status.js";
import { ReplyPanel } from "../enums/reply-panel.js";
import { Resources } from "../resources.js";
import { FileChangeReader } from "../services/file-change.reader.js";
import { TextCut } from "../services/text-cut.js";
import { FileChangeSummary } from "./file-change-summary.js";
import { Message } from "./message.js";
import { MessageDetail } from "./message-detail.js";
import { ReplyPlan } from "./reply-plan.js";

export class ReplySummary {
  private static readonly previewFields: readonly string[] = [Resources.toolField, Resources.toolUseIdField, Resources.isErrorField,
    Resources.sourceField, Resources.itemTypeField, Resources.statusField, Resources.deniedField, Resources.changesNoteField,
    Resources.checkpointReasonField, Resources.repeatedNoteField];

  public readonly preview: Message;
  public readonly files: readonly FileChangeSummary[];
  public readonly planCleared: boolean;
  public readonly planSuperseded: boolean;

  public constructor(preview: Message, files: readonly FileChangeSummary[], planCleared: boolean = false, planSuperseded: boolean = false) {
    this.preview = preview;
    this.files = [...files];
    this.planCleared = planCleared;
    this.planSuperseded = planSuperseded;
  }

  public matches(panel: ReplyPanel): boolean {
    if (panel === ReplyPanel.Plan)
      return !this.planCleared && !this.planSuperseded && !Object.isNull(ReplyPlan.ofDetails(this.preview.details));
    if (panel === ReplyPanel.SubAgents)
      return this.preview.details.some(t => t.kind === DetailKind.SubAgent);
    if (panel === ReplyPanel.Changes)
      return this.files.length > 0 || this.preview.details.some(t => ReplySummary.isPayload(t.payload) && t.payload[Resources.changesNoteField] === true
        && t.payload[Resources.repeatedNoteField] !== true);
    return this.preview.details.some(t => {
      const payload = t.payload;
      if (this.preview.status === MessageStatus.Cancelled && t.kind === DetailKind.Note && Resources.cancelledReplyNotes.includes(t.text))
        return false;
      return t.kind !== DetailKind.Text && t.kind !== DetailKind.Error && t.kind !== DetailKind.Plan && !(ReplySummary.isPayload(payload)
        && (payload[Resources.itemTypeField] === Resources.imageGenerationItemType || payload[Resources.sourceField] === Resources.workingTreeSource
          || payload[Resources.sourceField] === Resources.handOffSource || payload[Resources.sourceField] === Resources.usageHandOffSource));
    });
  }

  public static fromMessage(message: Message, planCleared: boolean = false, planSuperseded: boolean = false): ReplySummary {
    const details = message.details.filter(t => t.kind !== DetailKind.Text && !t.isNested).map(detail => {
      if (detail.kind === DetailKind.Plan || detail.kind === DetailKind.SubAgent)
        return detail;
      const payload: Record<string, string | boolean> = {};
      if (ReplySummary.isPayload(detail.payload))
        for (const field of ReplySummary.previewFields) {
          const value = detail.payload[field];
          if (Object.isString(value) || Object.isBoolean(value))
            payload[field] = Object.isString(value) ? TextCut.toUnits(value, Resources.maximumPreviewTitleLength) : value;
        }
      const end = detail.text.indexOf(Resources.lineSeparator);
      const title = TextCut.toUnits(end < 0 ? detail.text : detail.text.slice(0, end), Resources.maximumPreviewTitleLength);
      return new MessageDetail(detail.sequence, detail.kind, title, payload, detail.createdAt);
    });
    const reader = new FileChangeReader();
    const outputs = new Set(reader.commandOutputsOf(message).map(t => t.path));
    return new ReplySummary(message.withDetails(details), reader.editsOf(message).map(t => FileChangeSummary.fromEdit(t, outputs.has(t.path))), planCleared,
      planSuperseded);
  }

  public static fromJson(value: unknown, path?: string): ReplySummary {
    return ReplySummary.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ReplySummary {
    const preview = reader.readObject(Resources.previewField);
    return new ReplySummary(Message.fromReader(preview),
      reader.readObjectArray(Resources.filesField).map(t => FileChangeSummary.fromReader(t)),
      reader.hasField(Resources.planClearedField) && reader.readBoolean(Resources.planClearedField),
      reader.hasField(Resources.planSupersededField) && reader.readBoolean(Resources.planSupersededField));
  }

  public toJson(): JsonObject {
    const json: JsonObject = { [Resources.previewField]: this.preview.toJson(), [Resources.filesField]: this.files.map(t => t.toJson()) };
    return {
      ...json,
      ...this.planCleared ? { [Resources.planClearedField]: true } : {},
      ...this.planSuperseded ? { [Resources.planSupersededField]: true } : {}
    };
  }

  private static isPayload(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
