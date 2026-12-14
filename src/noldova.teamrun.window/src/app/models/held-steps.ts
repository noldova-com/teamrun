/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { ContentClip, type Message, MessageDetail, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { FormatterService } from "../services/formatter.service";

export class HeldSteps {
  private readonly formatter: FormatterService;
  private readonly limit: number;
  private readonly shown: Map<object, readonly string[]> = new Map();
  private readonly sizes: WeakMap<MessageDetail, number> = new WeakMap();
  private readonly dropped: WeakSet<MessageDetail> = new WeakSet();

  public constructor(formatter: FormatterService, limit: number = Resources.stepTextBytes) {
    this.formatter = formatter;
    this.limit = limit;
  }

  public show(holder: object, messages: readonly Message[]): void {
    this.shown.set(holder, messages.map(t => t.id));
  }

  public hide(holder: object): void {
    this.shown.delete(holder);
  }

  public hasDropped(message: Message): boolean {
    return message.details.some(t => this.dropped.has(t));
  }

  public bytesOf(message: Message): number {
    return message.details.reduce((sum, t) => sum + this.sizeOf(t), 0);
  }

  public overLimit(chats: readonly (readonly Message[])[], openOf: (message: Message) => ReadonlySet<number>): readonly Message[] {
    const shown = new Set([...this.shown.values()].flat());
    const messages = chats.flatMap(t => t.toReversed());
    const kept = messages.filter(t => shown.has(t.id) || this.formatter.isActive(t));
    let total = kept.reduce((sum, t) => sum + this.bytesOf(t), 0);
    let isFull = false;
    const shortened: Message[] = [];
    for (const message of messages.filter(t => !kept.includes(t))) {
      const size = this.bytesOf(message);
      isFull ||= total + size > this.limit;
      const left = isFull ? this.shortened(message, openOf(message)) : message;
      total += left === message ? size : this.bytesOf(left);
      if (left !== message)
        shortened.push(left);
    }
    return shortened;
  }

  public restored(held: Message, read: Message): Message {
    const whole = new Map(read.details.map(t => [t.sequence, t]));
    return held.withDetails(held.details.map(t => this.dropped.delete(t) ? whole.get(t.sequence) ?? t : t), held.hasEarlierDetails);
  }

  private shortened(message: Message, open: ReadonlySet<number>): Message {
    const closed = new Set(this.formatter.closedCommandsOf(message).filter(t => !open.has(t.detail.sequence))
      .flatMap(t => Object.isNull(t.result) ? [t.detail] : [t.detail, t.result]));
    const details = message.details.map(t => closed.has(t) ? this.cut(t) : t);
    return details.every((t, index) => t === message.details[index]) ? message : message.withDetails(details, message.hasEarlierDetails);
  }

  private cut(detail: MessageDetail): MessageDetail {
    if (detail.isPartial || this.sizeOf(detail) < Resources.droppedStepMinimumBytes)
      return detail;
    const clips: ContentClip[] = [];
    const end = detail.text.indexOf(Resources.lineSeparator);
    const kept = (end < 0 ? detail.text.length : end) + Resources.droppedStepStart;
    const text = detail.text.length > kept ? HeldSteps.startOf(detail.text, kept) : detail.text;
    if (text !== detail.text)
      clips.push(new ContentClip(ContentClip.pathOf([ProtocolResources.textField]), detail.text.length));
    let payload = detail.payload;
    if (HeldSteps.isObject(payload))
      for (const field of [ProtocolResources.shellOutputField, ProtocolResources.outputField]) {
        const value: JsonValue | undefined = payload[field];
        if (!Object.isString(value) || value.length <= Resources.droppedStepStart)
          continue;
        payload = { ...payload, [field]: HeldSteps.startOf(value, Resources.droppedStepStart) };
        clips.push(new ContentClip(ContentClip.pathOf([ProtocolResources.payloadField, field]), value.length));
      }
    if (clips.length === 0)
      return detail;
    const left = new MessageDetail(detail.sequence, detail.kind, text, payload, detail.createdAt, detail.parentSequence, clips);
    this.dropped.add(left);
    return left;
  }

  private sizeOf(detail: MessageDetail): number {
    const known = this.sizes.get(detail);
    if (!Object.isUndefined(known))
      return known;
    const size = HeldSteps.bytesOfText(detail.text) + HeldSteps.bytesOfValue(detail.payload);
    this.sizes.set(detail, size);
    return size;
  }

  private static startOf(text: string, length: number): string {
    return Array.from(text.slice(0, length)).join(String.empty);
  }

  private static bytesOfValue(value: JsonValue): number {
    if (Object.isString(value))
      return HeldSteps.bytesOfText(value);
    if (!Object.isObject(value))
      return 0;
    return Object.values(Object.getOwnPropertyDescriptors(value)).reduce((sum, t) => sum + HeldSteps.bytesOfValue(t.value ?? null), 0);
  }

  private static bytesOfText(text: string): number {
    return Resources.wideCharacter.test(text) ? text.length * 2 : text.length;
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
