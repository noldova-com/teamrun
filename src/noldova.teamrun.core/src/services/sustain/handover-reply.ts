/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { HandoverForm } from "../../enums/handover-form.js";
import { Resources } from "../../resources.js";
import { Handover } from "./handover.js";
import type { HandoverStep } from "./handover-step.js";

export class HandoverReply {
  private readonly steps: readonly HandoverStep[];
  private readonly message: number;
  private readonly edits: ReadonlyMap<string, string>;
  private readonly texts: Map<number, string>;
  private readonly short: Set<number> = new Set<number>();
  private used: number;

  public constructor(steps: readonly HandoverStep[], message: number, edits: ReadonlyMap<string, string>) {
    this.steps = steps;
    this.message = message;
    this.edits = edits;
    this.texts = new Map(steps.map(t => [t.sequence, t.textOf(HandoverForm.Whole, message, edits)]));
    this.used = [...this.texts.values()].reduce((sum, t) => sum + HandoverReply.sizeOf(t), 0);
  }

  public get shortened(): number {
    return this.short.size;
  }

  public get leftOut(): number {
    return this.steps.length - this.texts.size;
  }

  public get isCut(): boolean {
    return this.shortened + this.leftOut > 0;
  }

  public textOf(sequence: number): string {
    return this.texts.get(sequence) ?? String.empty;
  }

  public fit(wanted: number, room: number): void {
    const older = this.steps.slice(0, this.steps.length - this.newestWithin(room / Resources.handoverNewestShare));
    this.shorten(older, HandoverForm.Cut, wanted);
    this.shorten(older, HandoverForm.Line, wanted);
    this.shorten(this.steps, HandoverForm.Cut, room);
    this.shorten(this.steps, HandoverForm.Line, room);
    for (const { sequence } of this.steps.filter(t => this.texts.has(t.sequence))) {
      if (this.used <= room)
        return;
      this.used -= HandoverReply.sizeOf(this.textOf(sequence));
      this.texts.delete(sequence);
      this.short.delete(sequence);
    }
  }

  private shorten(steps: readonly HandoverStep[], form: HandoverForm, most: number): void {
    for (const step of steps) {
      if (this.used <= most)
        return;
      const text = step.textOf(form, this.message, this.edits);
      const saved = HandoverReply.sizeOf(this.textOf(step.sequence)) - HandoverReply.sizeOf(text);
      if (saved <= 0)
        continue;
      this.texts.set(step.sequence, text);
      this.short.add(step.sequence);
      this.used -= saved;
    }
  }

  private newestWithin(most: number): number {
    let used = 0;
    const last = this.steps.findLastIndex(t => {
      used += HandoverReply.sizeOf(this.textOf(t.sequence));
      return used > most;
    });
    return this.steps.length - 1 - last;
  }

  private static sizeOf(text: string): number {
    return Handover.bytesOf(text + Resources.transcriptSeparator);
  }
}
