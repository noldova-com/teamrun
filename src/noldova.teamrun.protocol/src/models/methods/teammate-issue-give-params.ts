/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";
import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class TeammateIssueGiveParams {
  public readonly issue: string;
  public readonly teammateId: string | null;
  public readonly seenTeammateId: string | null | undefined;

  public constructor(issue: string, teammateId: string | null, seenTeammateId: string | null | undefined = undefined) {
    ArgumentException.throwIfNullOrWhitespace(issue, Resources.issueField);
    if (!Object.isNull(teammateId))
      ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    if (!Object.isNullOrUndefined(seenTeammateId))
      ArgumentException.throwIfNullOrWhitespace(seenTeammateId, Resources.seenTeammateIdField);

    this.issue = issue;
    this.teammateId = teammateId;
    this.seenTeammateId = seenTeammateId;
  }

  public static fromJson(value: unknown, path?: string): TeammateIssueGiveParams {
    const reader = JsonReader.fromValue(value, path);
    return new TeammateIssueGiveParams(reader.readNonBlankString(Resources.issueField), TeammateIssueGiveParams.readTeammate(reader, Resources.teammateIdField),
      reader.hasField(Resources.seenTeammateIdField) ? TeammateIssueGiveParams.readTeammate(reader, Resources.seenTeammateIdField) : undefined);
  }

  public toJson(): JsonObject {
    return {
      [Resources.issueField]: this.issue,
      [Resources.teammateIdField]: this.teammateId,
      ...Object.isUndefined(this.seenTeammateId) ? {} : { [Resources.seenTeammateIdField]: this.seenTeammateId }
    };
  }

  private static readTeammate(reader: JsonReader, field: string): string | null {
    return Object.isNull(reader.readNullableString(field)) ? null : reader.readNonBlankString(field);
  }
}
