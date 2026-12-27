/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ChatRewindScope {
  public readonly wholeFolderReason: string | null;
  public readonly replies: number | null;
  public readonly noRestoreReason: string | null;
  public readonly keepsSession: boolean | null;
  public readonly lostSessionTitle: string | null;
  public readonly lostSessionReason: string | null;
  public readonly startReason: string | null;

  public constructor(wholeFolderReason: string | null, replies: number | null = null, noRestoreReason: string | null = null,
    keepsSession: boolean | null = null, lostSessionTitle: string | null = null, lostSessionReason: string | null = null,
    startReason: string | null = null) {
    this.wholeFolderReason = wholeFolderReason;
    this.replies = replies;
    this.noRestoreReason = noRestoreReason;
    this.keepsSession = keepsSession;
    this.lostSessionTitle = lostSessionTitle;
    this.lostSessionReason = lostSessionReason;
    this.startReason = startReason;
  }

  public static fromJson(value: unknown, path?: string): ChatRewindScope {
    const reader = JsonReader.fromValue(value, path);
    return new ChatRewindScope(reader.readNullableString(Resources.wholeFolderReasonField),
      reader.hasField(Resources.repliesField) ? reader.readNullableInteger(Resources.repliesField) : null,
      reader.hasField(Resources.noRestoreReasonField) ? reader.readNullableString(Resources.noRestoreReasonField) : null,
      Object.isNullOrUndefined(reader.toJson()[Resources.keepsSessionField]) ? null : reader.readBoolean(Resources.keepsSessionField),
      reader.hasField(Resources.lostSessionTitleField) ? reader.readNullableString(Resources.lostSessionTitleField) : null,
      reader.hasField(Resources.lostSessionReasonField) ? reader.readNullableString(Resources.lostSessionReasonField) : null,
      reader.hasField(Resources.startReasonField) ? reader.readNullableString(Resources.startReasonField) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.wholeFolderReasonField]: this.wholeFolderReason,
      [Resources.repliesField]: this.replies,
      [Resources.noRestoreReasonField]: this.noRestoreReason,
      [Resources.keepsSessionField]: this.keepsSession,
      [Resources.lostSessionTitleField]: this.lostSessionTitle,
      [Resources.lostSessionReasonField]: this.lostSessionReason,
      [Resources.startReasonField]: this.startReason
    };
  }
}
