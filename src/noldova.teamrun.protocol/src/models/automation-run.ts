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

import { AutomationRunState } from "../enums/automation-run-state.js";
import { Resources } from "../resources.js";

export class AutomationRun {
  public readonly id: string;
  public readonly automationId: string;
  public readonly name: string;
  public readonly state: AutomationRunState;
  public readonly dueAt: string;
  public readonly startedAt: string | null;
  public readonly endedAt: string | null;
  public readonly reason: string | null;
  public readonly chatId: string | null;
  public readonly replyId: string | null;

  public constructor(id: string, automationId: string, name: string, state: AutomationRunState, dueAt: string, startedAt: string | null,
    endedAt: string | null, reason: string | null, chatId: string | null, replyId: string | null) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(automationId, Resources.automationIdField);
    ArgumentException.throwIfNullOrWhitespace(name, Resources.nameField);
    ArgumentException.throwIfNullOrWhitespace(dueAt, Resources.dueAtField);

    this.id = id;
    this.automationId = automationId;
    this.name = name;
    this.state = state;
    this.dueAt = dueAt;
    this.startedAt = startedAt;
    this.endedAt = endedAt;
    this.reason = reason;
    this.chatId = chatId;
    this.replyId = replyId;
  }

  public get isOpen(): boolean {
    return this.state === AutomationRunState.Working || this.state === AutomationRunState.WaitsForPerson;
  }

  public static fromReader(reader: JsonReader): AutomationRun {
    return new AutomationRun(reader.readNonBlankString(Resources.idField), reader.readNonBlankString(Resources.automationIdField),
      reader.readNonBlankString(Resources.nameField), reader.readOneOf(Resources.stateField, Object.values(AutomationRunState)),
      reader.readNonBlankString(Resources.dueAtField), reader.readNullableString(Resources.startedAtField), reader.readNullableString(Resources.endedAtField),
      reader.readNullableString(Resources.reasonField), reader.readNullableString(Resources.chatIdField), reader.readNullableString(Resources.replyIdField));
  }

  public withState(state: AutomationRunState, endedAt: string | null, reason: string | null = this.reason): AutomationRun {
    return new AutomationRun(this.id, this.automationId, this.name, state, this.dueAt, this.startedAt, endedAt, reason, this.chatId, this.replyId);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.automationIdField]: this.automationId,
      [Resources.nameField]: this.name,
      [Resources.stateField]: this.state,
      [Resources.dueAtField]: this.dueAt,
      [Resources.startedAtField]: this.startedAt,
      [Resources.endedAtField]: this.endedAt,
      [Resources.reasonField]: this.reason,
      [Resources.chatIdField]: this.chatId,
      [Resources.replyIdField]: this.replyId
    };
  }
}
