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

import { Resources } from "../resources.js";

export class SenderAutomation {
  public readonly automationId: string;
  public readonly kind: string;
  public readonly modeId: string | null;
  public readonly modeLevel: number | null;

  public constructor(automationId: string, kind: string, modeId: string | null, modeLevel: number | null) {
    ArgumentException.throwIfNullOrWhitespace(automationId, Resources.automationIdField);
    ArgumentException.throwIfNullOrWhitespace(kind, Resources.kindField);
    if (!Object.isNull(modeLevel) && (!Number.isInteger(modeLevel) || modeLevel < 0))
      throw new ArgumentException(Resources.automationLevelInvalid, Resources.modeLevelField);

    this.automationId = automationId;
    this.kind = kind;
    this.modeId = modeId;
    this.modeLevel = modeLevel;
  }

  public static fromReader(reader: JsonReader): SenderAutomation {
    return new SenderAutomation(reader.readNonBlankString(Resources.automationIdField), reader.readNonBlankString(Resources.kindField),
      reader.readNullableString(Resources.modeIdField), reader.readNullableInteger(Resources.modeLevelField));
  }

  public get isLevelOnly(): boolean {
    return Object.isNull(this.modeId) && !Object.isNull(this.modeLevel);
  }

  public hasModeOf(other: SenderAutomation): boolean {
    return this.kind === other.kind && this.modeId === other.modeId && this.modeLevel === other.modeLevel;
  }

  public withLevelOnly(modeLevel: number): SenderAutomation {
    return new SenderAutomation(this.automationId, this.kind, null, modeLevel);
  }

  public toJson(): JsonObject {
    return { [Resources.automationIdField]: this.automationId, [Resources.kindField]: this.kind, [Resources.modeIdField]: this.modeId,
      [Resources.modeLevelField]: this.modeLevel };
  }
}
