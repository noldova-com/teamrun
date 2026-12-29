/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { type JsonObject, JsonReader } from "@noldova/context.json";

import { WorkCheckState } from "../enums/work-check-state.js";
import { Resources } from "../resources.js";
import { CheckedPoint } from "./checked-point.js";
import { CheckedRun } from "./checked-run.js";

export class WorkCheck {
  public readonly chatId: string;
  public readonly messageId: string;
  public readonly checkerId: string;
  public readonly checker: string;
  public readonly provider: string;
  public readonly writer: string;
  public readonly state: WorkCheckState;
  public readonly at: string;
  public readonly step: string;
  public readonly what: string;
  public readonly why: string;
  public readonly files: number;
  public readonly added: number;
  public readonly removed: number;
  public readonly found: number;
  public readonly points: readonly CheckedPoint[];
  public readonly runs: readonly CheckedRun[];
  public readonly unsure: readonly string[];
  public readonly limits: readonly string[];
  public readonly changedSince: readonly string[];

  public constructor(chatId: string, messageId: string, checkerId: string, checker: string, provider: string, writer: string, state: WorkCheckState, at: string,
    step: string = String.empty, what: string = String.empty, why: string = String.empty, files: number = 0, added: number = 0, removed: number = 0,
    found: number = 0, points: readonly CheckedPoint[] = [], runs: readonly CheckedRun[] = [], unsure: readonly string[] = [],
    limits: readonly string[] = [], changedSince: readonly string[] = []) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);

    this.chatId = chatId;
    this.messageId = messageId;
    this.checkerId = checkerId;
    this.checker = checker;
    this.provider = provider;
    this.writer = writer;
    this.state = state;
    this.at = at;
    this.step = step;
    this.what = what;
    this.why = why;
    this.files = files;
    this.added = added;
    this.removed = removed;
    this.found = found;
    this.points = [...points];
    this.runs = [...runs];
    this.unsure = [...unsure];
    this.limits = [...limits];
    this.changedSince = [...changedSince];
  }

  public get isRunning(): boolean {
    return this.state === WorkCheckState.Running;
  }

  public with(changes: Partial<WorkCheck>): WorkCheck {
    const next = { ...this, ...changes };
    return new WorkCheck(this.chatId, this.messageId, this.checkerId, this.checker, this.provider, this.writer, next.state, next.at, next.step, next.what,
      next.why, next.files, next.added, next.removed, next.found, next.points, next.runs, next.unsure, next.limits, next.changedSince);
  }

  public static fromJson(value: unknown, path?: string): WorkCheck {
    return WorkCheck.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): WorkCheck {
    return new WorkCheck(reader.readNonBlankString(Resources.chatIdField),
      reader.readNonBlankString(Resources.messageIdField),
      reader.readString(Resources.checkerIdField),
      reader.readString(Resources.checkerField),
      reader.readString(Resources.providerField),
      reader.readString(Resources.writerField),
      reader.readOneOf(Resources.stateField, Object.values(WorkCheckState)),
      reader.readString(Resources.atField),
      reader.readString(Resources.stepField),
      reader.readString(Resources.whatField),
      reader.readString(Resources.whyField),
      reader.readInteger(Resources.filesField),
      reader.readInteger(Resources.addedField),
      reader.readInteger(Resources.removedField),
      reader.readInteger(Resources.foundField),
      reader.readObjectArray(Resources.pointsField).map(t => CheckedPoint.fromReader(t)),
      reader.readObjectArray(Resources.runsField).map(t => CheckedRun.fromReader(t)),
      reader.readStringArray(Resources.unsureField),
      reader.readStringArray(Resources.limitsField),
      reader.readStringArray(Resources.changedSinceField));
  }

  public toJson(): JsonObject {
    return {
      chatId: this.chatId, messageId: this.messageId, checkerId: this.checkerId, checker: this.checker, provider: this.provider, writer: this.writer,
      state: this.state, at: this.at, step: this.step, what: this.what, why: this.why, files: this.files, added: this.added, removed: this.removed,
      found: this.found, points: this.points.map(t => t.toJson()), runs: this.runs.map(t => t.toJson()), unsure: [...this.unsure],
      limits: [...this.limits], changedSince: [...this.changedSince]
    };
  }
}
