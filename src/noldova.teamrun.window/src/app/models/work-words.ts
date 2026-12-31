/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import { FormatterService } from "../services/formatter.service";

export class WorkWords {
  public static lineOf(text: string): string {
    const own = text.split(Resources.lineSeparator).filter(t => !Resources.markdownQuoteMarkPattern.test(t)).join(Resources.lineSeparator);
    return [own, text].flatMap(t => FormatterService.plainTextOf(t).split(Resources.lineSeparator)).map(t => t.trim()).find(t => t.length > 0) ?? String.empty;
  }

  public static ofReply(asked: string, said: string, startedWith: string): string {
    const [question, answer, start] = [WorkWords.lineOf(asked), WorkWords.lineOf(said), WorkWords.lineOf(startedWith)];
    if (WorkWords.isTelling(question))
      return question;
    return answer.length === 0 && WorkWords.isTelling(start) ? start : answer;
  }

  private static isTelling(line: string): boolean {
    return [...Resources.wordSegmenter.segment(line)].filter(t => t.isWordLike === true).length >= Resources.fewestWorkWords;
  }
}
