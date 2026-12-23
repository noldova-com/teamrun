/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ILinkReferenceSource } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { FormatterService } from "../services/formatter.service";
import { ChatLinks } from "./chat-links";
import { WorkLines } from "./work-lines";

export class RowBody {
  private readonly titleOf: (chatId: string) => string | null;
  private readonly references: ILinkReferenceSource | null;

  public constructor(titleOf: (chatId: string) => string | null, references: ILinkReferenceSource | null) {
    this.titleOf = titleOf;
    this.references = references;
  }

  public isWholeThought(text: string, shown: string): boolean {
    return FormatterService.isWholeThought(text, shown) && !this.hasLink(text);
  }

  public openedThought(text: string, title: string): string {
    const end = text.indexOf(Resources.lineSeparator);
    const first = end < 0 ? text : text.slice(0, end);
    const rest = text.slice(first.length).replace(Resources.blankStartPattern, String.empty);
    return String.isNullOrWhitespace(rest) || !this.isWholeThought(first, title) || Resources.openBlockPattern.test(text) ? text : rest;
  }

  public isWholeMessage(text: string): boolean {
    return WorkLines.isWhole(text) && !this.hasLink(text);
  }

  public hasLink(text: string): boolean {
    const written = text.replace(Resources.markdownEscapePattern, String.empty).replace(Resources.markdownCodeSpanPattern, " ");
    return Resources.bodyLinkPattern.test(written) || ChatLinks.linkedWhole(text, this.titleOf) !== text || (this.references?.findText?.(written) ?? []).length > 0;
  }
}
