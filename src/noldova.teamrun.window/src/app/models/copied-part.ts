/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ToolCall, ToolCallOutputState } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { FormatterService } from "../services/formatter.service";

export class CopiedPart {
  public static readonly missing: CopiedPart = new CopiedPart(String.empty, String.empty, false);

  public readonly text: string;
  public readonly markdown: string;
  public readonly isBlock: boolean;

  private constructor(text: string, markdown: string, isBlock: boolean) {
    this.text = text;
    this.markdown = markdown;
    this.isBlock = isBlock;
  }

  public static of(part: CopiedPart | string): CopiedPart {
    return part instanceof CopiedPart ? part : CopiedPart.words(part);
  }

  public static words(...words: readonly string[]): CopiedPart {
    const line = words.join(String.empty).trim();
    return new CopiedPart(line, line, false);
  }

  public static block(text: string): CopiedPart {
    return new CopiedPart(text.trim(), text.trim(), true);
  }

  public static markdown(text: string): CopiedPart {
    return new CopiedPart(FormatterService.plainTextOf(text).trim(), text.trim(), true);
  }

  public static call(call: ToolCall): readonly CopiedPart[] {
    const input = Object.isNull(call.input) || String.isNullOrWhitespace(call.input.text) ? []
      : [CopiedPart.words(Resources.copiedInputLabel), CopiedPart.block(call.input.text)];
    const output = Object.isNull(call.output) || String.isNullOrWhitespace(call.output) ? [] : [CopiedPart.words(Resources.copiedOutputLabel), CopiedPart.block(call.output)];
    const isCut = Object.isNull(call.output) && call.outputState !== ToolCallOutputState.None;
    return [...input, ...output, ...isCut ? [CopiedPart.missing] : []];
  }
}
