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

import { TeammateMoveRefusal } from "../enums/teammate-move-refusal.js";
import { Resources } from "../resources.js";
import { TeammateFallback } from "./teammate-fallback.js";

export class TeammateMoveResult {
  public readonly teammateId: string;
  public readonly worksOn: TeammateFallback | null;
  public readonly reason: TeammateMoveRefusal | null;
  public readonly resetsAt: string | null;
  public readonly message: string;

  public constructor(teammateId: string, worksOn: TeammateFallback | null, reason: TeammateMoveRefusal | null, resetsAt: string | null, message: string) {
    ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    ArgumentException.throwIfNullOrWhitespace(message, Resources.messageField);

    this.teammateId = teammateId;
    this.worksOn = worksOn;
    this.reason = reason;
    this.resetsAt = resetsAt;
    this.message = message;
  }

  public static fromJson(value: unknown, path?: string): TeammateMoveResult {
    const reader = JsonReader.fromValue(value, path);
    const worksOn = reader.readNullableObject(Resources.worksOnField);
    return new TeammateMoveResult(reader.readNonBlankString(Resources.teammateIdField), Object.isNull(worksOn) ? null : TeammateFallback.fromReader(worksOn),
      Object.isNull(reader.readNullableString(Resources.reasonField)) ? null : reader.readOneOf(Resources.reasonField, Object.values(TeammateMoveRefusal)),
      reader.readNullableString(Resources.resetsAtField), reader.readNonBlankString(Resources.messageField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.teammateIdField]: this.teammateId,
      [Resources.worksOnField]: this.worksOn?.toJson() ?? null,
      [Resources.reasonField]: this.reason,
      [Resources.resetsAtField]: this.resetsAt,
      [Resources.messageField]: this.message
    };
  }
}
