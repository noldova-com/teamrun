/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message, Teammate } from "@noldova/teamrun.protocol";

import type { FormatterService } from "../services/formatter.service";
import type { ActivityEntry } from "./activity-entry";
import { KeptRunWords } from "./kept-run-words";
import { SentMessage } from "./sent-message";

export class RunWords {
  private readonly formatter: FormatterService;
  private readonly kept: Map<number, KeptRunWords> = new Map();

  public constructor(formatter: FormatterService) {
    this.formatter = formatter;
  }

  public of(message: Message, key: number, entries: readonly ActivityEntry[], teammates: readonly Teammate[]): string {
    const before = this.kept.get(key);
    if (before?.isOf(entries) === true && before.names(message, teammates))
      return before.text;
    const hasSent = entries.some(t => !Object.isNull(SentMessage.of(t)));
    const words = hasSent
      ? new KeptRunWords(entries, this.formatter.activitySummary(entries, null, this.formatter.sentOf(message, entries), teammates), message, teammates)
      : new KeptRunWords(entries, this.formatter.activitySummary(entries));
    this.kept.set(key, words);
    return words.text;
  }
}
