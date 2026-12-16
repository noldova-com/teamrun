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

import { ApprovalOutcome } from "../enums/approval-outcome.js";
import { ApprovalScope } from "../enums/approval-scope.js";
import { Resources } from "../resources.js";

export class ApprovalOption {
  public readonly id: string;
  public readonly label: string;
  public readonly outcome: ApprovalOutcome;
  public readonly scope: ApprovalScope;
  public readonly endedLabel: string | null;

  public constructor(id: string, label: string, outcome: ApprovalOutcome, scope: ApprovalScope, endedLabel: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(label, Resources.labelField);
    if (!Object.isNull(endedLabel))
      ArgumentException.throwIfNullOrWhitespace(endedLabel, Resources.endedLabelField);

    this.id = id;
    this.label = label;
    this.outcome = outcome;
    this.scope = scope;
    this.endedLabel = endedLabel;
  }

  public static fromJson(value: unknown, path?: string): ApprovalOption {
    return ApprovalOption.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ApprovalOption {
    return new ApprovalOption(
      reader.readNonBlankString(Resources.idField),
      reader.readNonBlankString(Resources.labelField),
      reader.readOneOf(Resources.outcomeField, Object.values(ApprovalOutcome)),
      reader.readOneOf(Resources.scopeField, Object.values(ApprovalScope)),
      reader.hasField(Resources.endedLabelField) ? reader.readNonBlankString(Resources.endedLabelField) : null);
  }

  public ended(): ApprovalOption {
    return Object.isNull(this.endedLabel) ? this : new ApprovalOption(this.id, this.endedLabel, this.outcome, this.scope);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.labelField]: this.label,
      [Resources.outcomeField]: this.outcome,
      [Resources.scopeField]: this.scope,
      ...Object.isNull(this.endedLabel) ? {} : { [Resources.endedLabelField]: this.endedLabel }
    };
  }
}
