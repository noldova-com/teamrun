/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type Message, type MessageDetail, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { DamagedSteps } from "./damaged-steps.js";
import { StoredValues } from "./stored-values.js";

export class UnreadableSteps {
  private readonly message: JsonObject;
  private readonly expanded: string;
  private readonly steps: ReadonlyMap<string, JsonValue>;

  public constructor(stored: string, expanded: string) {
    this.message = StoredValues.messageOf(stored);
    this.expanded = expanded;
    const read = UnreadableSteps.detailsOf(StoredValues.messageOf(expanded));
    const steps = new Map<string, JsonValue>();
    for (const [index, step] of UnreadableSteps.detailsOf(this.message).entries())
      for (const shown of [read[index], ...StoredValues.unreadableFormsOf(step)])
        steps.set(JSON.stringify(shown), step);
    this.steps = steps;
  }

  public knows(message: Message): boolean {
    return message.details.map(t => UnreadableSteps.storedJsonOf(t)).every(t => Object.isNull(t) || t === this.expanded || this.steps.has(t));
  }

  public putBack(message: Message): string | null {
    const notes = message.details.map(t => UnreadableSteps.storedJsonOf(t));
    if (notes.includes(this.expanded))
      return null;
    const marks = this.message[Resources.storedMarksField];
    return JSON.stringify({
      ...message.toJson(),
      [ProtocolResources.detailsField]: message.details.map((t, index) => this.storedOf(notes[index] ?? null, index) ?? t.toJson()),
      ...(Object.isUndefined(marks) ? {} : { [Resources.storedMarksField]: marks })
    });
  }

  private storedOf(note: string | null, place: number): JsonValue | undefined {
    if (Object.isNull(note))
      return undefined;
    const known = this.steps.get(note);
    const step = UnreadableSteps.detailsOf(this.message)[place];
    return !Object.isUndefined(known) || Object.isUndefined(step) || DamagedSteps.isDamaged(step) ? known : step;
  }

  private static detailsOf(message: JsonObject): readonly JsonValue[] {
    const details = message[ProtocolResources.detailsField];
    return Array.isArray(details) ? details : [];
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static storedJsonOf(detail: MessageDetail): string | null {
    const stored = detail.isUnreadable && UnreadableSteps.isObject(detail.payload) ? detail.payload[ProtocolResources.storedJsonField] : null;
    return Object.isString(stored) ? stored : null;
  }
}
