/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { type Message, type MessageSender, Resources as ProtocolResources, SenderAutomation } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { JsonObjects } from "./json-objects.js";

export class AnswerLimit {
  public static readonly none: AnswerLimit = new AnswerLimit(false, null);
  public static readonly outside: AnswerLimit = new AnswerLimit(true, null);
  public readonly isOutside: boolean;
  public readonly automation: SenderAutomation | null;

  public constructor(isOutside: boolean, automation: SenderAutomation | null) {
    this.isOutside = isOutside;
    this.automation = automation;
  }

  public static of(sender: MessageSender | null): AnswerLimit {
    return Object.isNull(sender) ? AnswerLimit.none : new AnswerLimit(sender.outside && !sender.commandLine, sender.automation);
  }

  public static ofMessage(message: Message): AnswerLimit {
    const kept = AnswerLimit.payloadsOf(message)[0];
    if (!Object.isUndefined(kept))
      return AnswerLimit.fromJson(kept);
    const isWake = message.details.some(t => JsonObjects.is(t.payload) && t.payload[ProtocolResources.sourceField] === ProtocolResources.chatWakeSource);
    return isWake ? AnswerLimit.outside : AnswerLimit.of(message.sender);
  }

  public static isKeptBy(message: Message): boolean {
    return AnswerLimit.payloadsOf(message).length > 0;
  }

  public static lowestOf(limits: readonly AnswerLimit[]): AnswerLimit {
    const automations = limits.map(t => t.automation).filter(t => !Object.isNull(t));
    const first = automations[0];
    return new AnswerLimit(limits.some(t => t.isOutside),
      Object.isUndefined(first) ? null : automations.reduce((t, u) => AnswerLimit.lowerOf(t, u), first));
  }

  public get kept(): JsonObject {
    return !this.isOutside && Object.isNull(this.automation) ? {}
      : { [Resources.answerLimitField]: { [ProtocolResources.outsideField]: this.isOutside, [ProtocolResources.automationField]: this.automation?.toJson() ?? null } };
  }

  public equals(other: AnswerLimit): boolean {
    return this.isOutside === other.isOutside && this.automation?.automationId === other.automation?.automationId
      && (Object.isNull(this.automation) || Object.isNull(other.automation) || this.automation.hasModeOf(other.automation));
  }

  private static payloadsOf(message: Message): readonly JsonObject[] {
    return message.details.map(t => t.payload).filter(JsonObjects.is).map(t => t[Resources.answerLimitField]).filter(JsonObjects.is);
  }

  private static fromJson(value: JsonObject): AnswerLimit {
    const reader = JsonReader.fromValue(value);
    const automation = value[ProtocolResources.automationField];
    return new AnswerLimit(reader.readBoolean(ProtocolResources.outsideField),
      Object.isNull(automation) ? null : SenderAutomation.fromReader(reader.readObject(ProtocolResources.automationField)));
  }

  private static lowerOf(one: SenderAutomation, other: SenderAutomation): SenderAutomation {
    if (one.hasModeOf(other) || one.modeLevel === Resources.handOffReadOnlyLevel)
      return one;
    if (Object.isNull(one.modeLevel) || Object.isNull(other.modeLevel))
      return one.withLevelOnly(Resources.handOffReadOnlyLevel);
    if (one.modeLevel !== other.modeLevel)
      return one.modeLevel < other.modeLevel ? one : other;
    return one.modeLevel === Resources.handOffUnrestrictedLevel ? one : one.withLevelOnly(one.modeLevel - 1);
  }
}
