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

  public constructor(issue: string, teammateId: string | null) {
    ArgumentException.throwIfNullOrWhitespace(issue, Resources.issueField);
    if (!Object.isNull(teammateId))
      ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);

    this.issue = issue;
    this.teammateId = teammateId;
  }

  public static fromJson(value: unknown, path?: string): TeammateIssueGiveParams {
    const reader = JsonReader.fromValue(value, path);
    return new TeammateIssueGiveParams(reader.readNonBlankString(Resources.issueField), Object.isNull(reader.readNullableString(Resources.teammateIdField))
      ? null : reader.readNonBlankString(Resources.teammateIdField));
  }

  public toJson(): JsonObject {
    return { [Resources.issueField]: this.issue, [Resources.teammateIdField]: this.teammateId };
  }
}
