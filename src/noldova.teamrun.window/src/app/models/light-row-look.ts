/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageAuthor } from "@noldova/ui.components.angular";
import type { MarkdownLightTextOptions } from "@noldova/ui.components.angular/markdown";

import type { EditedFilesSummary } from "./edited-files-summary";

export class LightRowLook {
  public readonly shape: string;
  public readonly author: MessageAuthor;
  public readonly classes: readonly string[];
  public readonly messageId: string;
  public readonly text: string | null;
  public readonly options: MarkdownLightTextOptions;
  public readonly at: Date;
  public readonly time: string;
  public readonly fullTime: string;
  public readonly name: string | null;
  public readonly minimum: readonly string[];
  public readonly worked: string;
  public readonly stats: string | null;
  public readonly files: EditedFilesSummary | null;
  public readonly error: string | null;
  public readonly outcome: string | null;
  public readonly check: string | null;

  public constructor(shape: string, author: MessageAuthor, classes: readonly string[], messageId: string, text: string | null,
    options: MarkdownLightTextOptions, at: Date, time: string, fullTime: string, name: string | null,
    minimum: readonly string[], worked: string, stats: string | null,
    files: EditedFilesSummary | null, error: string | null, outcome: string | null, check: string | null) {
    this.shape = shape;
    this.author = author;
    this.classes = classes;
    this.messageId = messageId;
    this.text = text;
    this.options = options;
    this.at = at;
    this.time = time;
    this.fullTime = fullTime;
    this.name = name;
    this.minimum = minimum;
    this.worked = worked;
    this.stats = stats;
    this.files = files;
    this.error = error;
    this.outcome = outcome;
    this.check = check;
  }

  public hasAuthorOf(other: LightRowLook): boolean {
    const [own, others] = [this.author, other.author];
    return own.id === others.id && own.name === others.name && own.kind === others.kind && own.avatar === others.avatar && own.initials === others.initials
      && own.accent === others.accent && own.avatarColor === others.avatarColor && own.unavailable === others.unavailable;
  }
}
