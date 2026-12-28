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

import { Resources } from "../../resources.js";

export class TeammateMoveToParams {
  public readonly teammateIds: readonly string[];
  public readonly chatId: string | null;
  public readonly providerId: string;
  public readonly model: string | null | undefined;

  public constructor(teammateIds: readonly string[], chatId: string | null, providerId: string, model?: string | null) {
    for (const id of teammateIds)
      ArgumentException.throwIfNullOrWhitespace(id, Resources.teammateIdsField);
    if (!Object.isNull(chatId))
      ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (Object.isNull(chatId) && teammateIds.length === 0)
      throw new ArgumentException(Resources.teammateMoveUnnamed, Resources.teammateIdsField);
    ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);
    if (!Object.isNullOrUndefined(model))
      ArgumentException.throwIfNullOrWhitespace(model, Resources.modelField);

    this.teammateIds = [...new Set(teammateIds)];
    this.chatId = chatId;
    this.providerId = providerId;
    this.model = model;
  }

  public static fromJson(value: unknown, path?: string): TeammateMoveToParams {
    const reader = JsonReader.fromValue(value, path);
    return new TeammateMoveToParams(reader.hasField(Resources.teammateIdsField) ? reader.readStringArray(Resources.teammateIdsField) : [],
      reader.hasField(Resources.chatIdField) ? reader.readNullableString(Resources.chatIdField) : null,
      reader.readNonBlankString(Resources.providerIdField),
      reader.hasField(Resources.modelField) ? reader.readNullableString(Resources.modelField) : undefined);
  }

  public toJson(): JsonObject {
    return {
      [Resources.teammateIdsField]: [...this.teammateIds],
      [Resources.chatIdField]: this.chatId,
      [Resources.providerIdField]: this.providerId,
      ...Object.isUndefined(this.model) ? {} : { [Resources.modelField]: this.model }
    };
  }
}
