/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind, FileChangeReader, type Message, MessageDetail, Resources as ProtocolResources, StepShortener } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { ConversationHistorySource } from "../models/conversation-history-source";
import { StepTextCandidate } from "../models/step-text-candidate";
import type { ClippedContentService } from "./clipped-content.service";
import type { ClockService } from "./clock.service";

export class StepTextBudget {
  private static readonly changes: FileChangeReader = new FileChangeReader();

  private readonly lengths: WeakMap<Message, number> = new WeakMap();
  private stop: (() => void) | null = null;

  public constructor(private readonly clock: ClockService, private readonly sources: () => readonly ConversationHistorySource[],
    private readonly isOpened: (message: Message) => boolean, private readonly clipped: ClippedContentService) {
  }

  public schedule(): void {
    if (Object.isNull(this.stop))
      this.stop = this.clock.after(Resources.stepTextDelayMilliseconds, () => {
        this.stop = null;
        this.trim();
      });
  }

  public dispose(): void {
    if (!Object.isNull(this.stop))
      this.stop();
    this.stop = null;
  }

  private trim(): void {
    const sources = this.sources();
    let total = sources.flatMap(t => t.held).reduce((sum, t) => sum + this.lengthOf(t), 0);
    if (total <= Resources.stepTextLimit)
      return;
    const swapped = new Map<ConversationHistorySource, Message[]>();
    for (const { source, message } of this.candidatesIn(sources)) {
      if (total <= Resources.stepTextTarget)
        break;
      total -= this.lengthOf(message);
      swapped.set(source, [...swapped.get(source) ?? [], this.shortened(message)]);
    }
    for (const [source, messages] of swapped)
      source.swap(messages);
  }

  private candidatesIn(sources: readonly ConversationHistorySource[]): readonly StepTextCandidate[] {
    return sources.filter(t => !t.hasSelection()).flatMap(source => {
      const drawn = source.drawnRows();
      const isInView = drawn.length > 0;
      return source.held.filter(t => this.lengthOf(t) > 0 && !drawn.includes(t.sequence) && !this.isOpened(t))
        .map(t => new StepTextCandidate(source, t, isInView, isInView ? Math.min(...drawn.map(u => Math.abs(u - t.sequence))) : source.length() - t.sequence));
    }).toSorted((a, b) => Number(a.isInView) - Number(b.isInView) || b.distance - a.distance);
  }

  private lengthOf(message: Message): number {
    if (Object.isNull(message.endedAt) || message.hasEarlierDetails)
      return 0;
    const known = this.lengths.get(message);
    if (!Object.isUndefined(known))
      return known;
    const length = StepTextBudget.stepsIn(message).reduce((sum, t) => sum + StepTextBudget.savedIn(t), 0);
    this.lengths.set(message, length);
    return length;
  }

  private shortened(message: Message): Message {
    const steps = new Set(StepTextBudget.stepsIn(message));
    const details = message.details.map(t => steps.has(t)
      ? MessageDetail.fromJson(structuredClone(StepShortener.shortened(t.toJson(), ProtocolResources.contentShortPreviewLength))) : t);
    const next = this.clipped.following(message, message.withDetails(details).withFiles(message.files));
    this.lengths.set(next, 0);
    return next;
  }

  private static stepsIn(message: Message): readonly MessageDetail[] {
    const items = message.details.map(t => t.toJson());
    const steps = new Set<JsonObject>(StepShortener.stepsIn(items));
    const changing = StepTextBudget.changes.sequencesOf(message.details);
    return message.details.filter((t, index) => {
      const item = items[index];
      return !Object.isUndefined(item) && steps.has(item) && t.kind !== DetailKind.FileChange && t.cuts.length === 0 && !changing.includes(t.sequence)
        && !StepTextBudget.changes.mayChangeFiles(t.payload);
    });
  }

  private static savedIn(step: MessageDetail): number {
    const least = StepShortener.leastTextOf({ [ProtocolResources.kindField]: step.kind }, step.text);
    return StepTextBudget.savedOf(step.text, [ProtocolResources.textField], least) + StepTextBudget.savedOf(step.payload, [ProtocolResources.payloadField], 0);
  }

  private static savedOf(value: JsonValue, segments: readonly string[], least: number): number {
    if (Object.isString(value))
      return StepShortener.staysWhole(segments) ? 0
        : Math.max(0, value.length - Math.max(ProtocolResources.contentShortPreviewLength, least, StepShortener.leastOf(value, segments)));
    return !Object.isObject(value) ? 0 : Object.entries(Object.getOwnPropertyDescriptors(value))
      .reduce((sum, [key, t]) => sum + (Object.isUndefined(t.get) ? StepTextBudget.savedOf(t.value, [...segments, key], least) : 0), 0);
  }
}
