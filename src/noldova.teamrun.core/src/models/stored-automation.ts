/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject } from "@noldova/context.json";
import { Automation, AutomationOffer, AutomationRule, SenderAutomation } from "@noldova/teamrun.protocol";

import type { IAutomationChange } from "../interfaces/i-automation-change.js";
import { Resources } from "../resources.js";
import { AutomationEvent } from "./automation-event.js";
import { AutomationMode } from "./automation-mode.js";
import { AutomationModes } from "./automation-modes.js";
import { AutomationOrigin } from "./automation-origin.js";

export class StoredAutomation {
  public readonly id: string;
  public readonly rule: AutomationRule;
  public readonly mode: AutomationMode;
  public readonly isOn: boolean;
  public readonly dueAt: number | null;
  public readonly zone: string;
  public readonly ownChatId: string | null;
  public readonly failures: number;
  public readonly note: string | null;
  public readonly unread: string | null;
  public readonly cursor: string | null;
  public readonly origin: AutomationOrigin | null;
  public readonly events: readonly AutomationEvent[];
  public readonly starts: readonly number[];
  public readonly generation: number;

  public constructor(id: string, rule: AutomationRule, mode: AutomationMode, isOn: boolean, dueAt: number | null,
    zone: string, ownChatId: string | null, failures: number, note: string | null, unread: string | null, cursor: string | null,
    origin: AutomationOrigin | null, events: readonly AutomationEvent[], starts: readonly number[], generation: number) {
    this.id = id;
    this.rule = rule;
    this.mode = mode;
    this.isOn = isOn;
    this.dueAt = dueAt;
    this.zone = zone;
    this.ownChatId = ownChatId;
    this.failures = failures;
    this.note = note;
    this.unread = unread;
    this.cursor = cursor;
    this.origin = origin;
    this.events = [...events];
    this.starts = [...starts];
    this.generation = generation;
  }

  public static create(id: string, rule: AutomationRule, mode: AutomationMode, dueAt: number | null, zone: string): StoredAutomation {
    return new StoredAutomation(id, rule, mode, true, dueAt, zone, null, 0, null, null, null, null, [], [], 0);
  }

  public static fromJson(value: unknown): StoredAutomation {
    const reader = JsonReader.fromValue(value);
    return new StoredAutomation(reader.readNonBlankString(Resources.idField), AutomationRule.fromReader(reader.readObject(Resources.ruleField)),
      new AutomationMode(reader.readNonBlankString(Resources.modeKindField), reader.readNullableString(Resources.modeIdField),
        reader.readNullableInteger(Resources.modeLevelField), reader.readNullableString(Resources.modeNameField)), reader.readBoolean(Resources.isOnField),
      reader.readNullableInteger(Resources.dueAtField), reader.readNonBlankString(Resources.zoneField), reader.readNullableString(Resources.ownChatIdField),
      reader.readInteger(Resources.failuresField), StoredAutomation.noteFrom(reader, Resources.noteField),
      reader.hasField(Resources.unreadField) ? StoredAutomation.noteFrom(reader, Resources.unreadField) : null,
      reader.hasField(Resources.cursorField) ? reader.readNullableString(Resources.cursorField) : null,
      StoredAutomation.originFrom(reader),
      reader.hasField(Resources.eventsField) ? reader.readObjectArray(Resources.eventsField).map(t => AutomationEvent.fromReader(t)) : [],
      reader.hasField(Resources.startsField) ? reader.readNumberArray(Resources.startsField) : [],
      reader.hasField(Resources.generationField) ? reader.readInteger(Resources.generationField) : 0);
  }

  private static noteFrom(reader: JsonReader, field: string): string | null {
    const note = reader.readNullableString(field);
    return note === Resources.automationKeyringNote ? null : note;
  }

  private static originFrom(reader: JsonReader): AutomationOrigin | null {
    const origin = reader.hasField(Resources.originField) ? reader.readNullableObject(Resources.originField) : null;
    return Object.isNull(origin) ? null : AutomationOrigin.fromReader(origin);
  }

  public with(change: IAutomationChange): StoredAutomation {
    return new StoredAutomation(this.id, change.rule ?? this.rule, change.mode ?? this.mode, change.isOn ?? this.isOn,
      Object.isUndefined(change.dueAt) ? this.dueAt : change.dueAt, change.zone ?? this.zone,
      Object.isUndefined(change.ownChatId) ? this.ownChatId : change.ownChatId, change.failures ?? this.failures,
      Object.isUndefined(change.note) ? this.note : change.note, Object.isUndefined(change.unread) ? this.unread : change.unread,
      Object.isUndefined(change.cursor) ? this.cursor : change.cursor, Object.isUndefined(change.origin) ? this.origin : change.origin,
      change.events ?? this.events, change.starts ?? this.starts, change.generation ?? this.generation);
  }

  public unwatched(): StoredAutomation {
    return this.with({ unread: null, cursor: null, origin: null, events: [], generation: this.generation + 1 });
  }

  public get sender(): SenderAutomation {
    return new SenderAutomation(this.id, this.mode.kind, this.mode.id, this.mode.level);
  }

  public get watchKey(): string {
    return JSON.stringify([this.generation, this.origin]);
  }

  public get isUnagreed(): boolean {
    return AutomationModes.isRaisedNote(this.note);
  }

  public offerOf(now: AutomationMode): AutomationOffer | null {
    return Object.isNull(now.level) || !this.mode.isRaisedTo(now) ? null
      : new AutomationOffer(JSON.stringify([this.id, this.generation, now.kind, now.id, now.level]), Resources.formatAutomationLevelOffer(now.level));
  }

  public toAutomation(offer: AutomationOffer | null): Automation {
    const note = !this.isUnagreed ? this.note ?? this.unread : Object.isNull(offer) ? Resources.automationModeChanged : Resources.automationModeOffered;
    return new Automation(this.id, this.rule, this.isOn, !this.isOn || Object.isNull(this.dueAt) ? null : new Date(this.dueAt).toISOString(),
      this.mode.name, note, offer, this.mode.shown);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.ruleField]: this.rule.toJson(),
      [Resources.modeKindField]: this.mode.kind,
      [Resources.modeIdField]: this.mode.id,
      [Resources.modeLevelField]: this.mode.level,
      [Resources.modeNameField]: this.mode.name,
      [Resources.isOnField]: this.isOn,
      [Resources.dueAtField]: this.dueAt,
      [Resources.zoneField]: this.zone,
      [Resources.ownChatIdField]: this.ownChatId,
      [Resources.failuresField]: this.failures,
      [Resources.noteField]: this.note,
      [Resources.unreadField]: this.unread,
      [Resources.cursorField]: this.cursor,
      [Resources.originField]: this.origin?.toJson() ?? null,
      [Resources.eventsField]: this.events.map(t => t.toJson()),
      [Resources.startsField]: this.starts,
      [Resources.generationField]: this.generation
    };
  }
}
