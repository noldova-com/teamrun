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

export class ChatMemberSettings {
  public readonly model: string | null;
  public readonly effort: string | null;
  public readonly speed: string | null;
  public readonly providerId: string | null;
  public readonly usesDefaultEffort: boolean;
  public readonly usesDefaultSpeed: boolean;

  public constructor(model: string | null, effort: string | null, speed: string | null = null, providerId: string | null = null,
    usesDefaultEffort: boolean = false, usesDefaultSpeed: boolean = false) {
    if (!Object.isNull(model))
      ArgumentException.throwIfNullOrWhitespace(model, Resources.modelField);
    if (!Object.isNull(effort))
      ArgumentException.throwIfNullOrWhitespace(effort, Resources.effortField);
    if (!Object.isNull(speed))
      ArgumentException.throwIfNullOrWhitespace(speed, Resources.speedField);
    if (!Object.isNull(providerId))
      ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);
    if (usesDefaultEffort && !Object.isNull(effort))
      throw new ArgumentException(Resources.defaultAndChosen, Resources.usesDefaultEffortField);
    if (usesDefaultSpeed && !Object.isNull(speed))
      throw new ArgumentException(Resources.defaultAndChosen, Resources.usesDefaultSpeedField);

    this.model = model;
    this.effort = effort;
    this.speed = speed;
    this.providerId = providerId;
    this.usesDefaultEffort = usesDefaultEffort;
    this.usesDefaultSpeed = usesDefaultSpeed;
  }

  public static fromJson(value: unknown, path?: string): ChatMemberSettings {
    return ChatMemberSettings.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ChatMemberSettings {
    return new ChatMemberSettings(reader.readNullableString(Resources.modelField), reader.readNullableString(Resources.effortField),
      reader.hasField(Resources.speedField) ? reader.readNullableString(Resources.speedField) : null,
      reader.hasField(Resources.providerIdField) ? reader.readNullableString(Resources.providerIdField) : null,
      reader.hasField(Resources.usesDefaultEffortField) && reader.readBoolean(Resources.usesDefaultEffortField),
      reader.hasField(Resources.usesDefaultSpeedField) && reader.readBoolean(Resources.usesDefaultSpeedField));
  }

  public filledFrom(own: ChatMemberSettings): ChatMemberSettings {
    return new ChatMemberSettings(this.model ?? own.model, this.usesDefaultEffort ? null : this.effort ?? own.effort,
      this.usesDefaultSpeed ? null : this.speed ?? own.speed, this.providerId, this.usesDefaultEffort, this.usesDefaultSpeed);
  }

  public toJson(): JsonObject {
    return {
      [Resources.modelField]: this.model,
      [Resources.effortField]: this.effort,
      [Resources.speedField]: this.speed,
      ...Object.isNull(this.providerId) ? {} : { [Resources.providerIdField]: this.providerId },
      ...this.usesDefaultEffort ? { [Resources.usesDefaultEffortField]: true } : {},
      ...this.usesDefaultSpeed ? { [Resources.usesDefaultSpeedField]: true } : {}
    };
  }
}
