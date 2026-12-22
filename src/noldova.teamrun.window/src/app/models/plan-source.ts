/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import { UnseenCharacters } from "./unseen-characters";

export class PlanSource {
  public static hidesPart(plan: string): boolean {
    const text = plan.replaceAll(Resources.windowsLineBreak, Resources.lineBreak);
    return UnseenCharacters.escapeFileText(text) !== text || Resources.planHiddenParts.some(t => t.test(text)) || PlanSource.hasLinkTitle(text)
      || PlanSource.hasDroppedCell(text);
  }

  private static hasLinkTitle(text: string): boolean {
    for (let start = text.indexOf(Resources.planLinkStart); start >= 0; start = text.indexOf(Resources.planLinkStart, start + 1)) {
      const from = start + Resources.planLinkStart.length;
      const near = text.slice(from, from + Resources.planLinkLength);
      const end = PlanSource.linkEndOf(near);
      if (Object.isNull(end) && near.length === Resources.planLinkLength || Resources.planLinkTitle.test(near.slice(0, end ?? near.length)))
        return true;
    }
    return false;
  }

  private static linkEndOf(text: string): number | null {
    let depth = 0;
    for (let index = 0; index < text.length; index++)
      switch (text.charAt(index)) {
        case Resources.backslash:
          index++;
          break;
        case Resources.openingParenthesis:
          depth++;
          break;
        case Resources.closingParenthesis:
          if (depth === 0)
            return index;
          depth--;
          break;
        default:
          break;
      }
    return null;
  }

  private static hasDroppedCell(text: string): boolean {
    let columns = 0;
    return text.split(Resources.lineBreak).some(line => {
      const cells = PlanSource.cellsOf(line);
      if (Resources.planTableDelimiter.test(line))
        columns = columns === 0 ? cells : Math.min(columns, cells);
      else if (String.isNullOrWhitespace(line))
        columns = 0;
      return columns > 0 && cells > columns;
    });
  }

  private static cellsOf(line: string): number {
    return line.trimEnd().replace(Resources.planTableEdges, String.empty).split(Resources.planTableCellEnd).length;
  }
}
