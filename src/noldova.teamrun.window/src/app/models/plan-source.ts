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
    return UnseenCharacters.escapeFileText(text) !== text || Resources.planHiddenParts.some(t => t.test(text)) || PlanSource.hasDroppedCell(text);
  }

  private static hasDroppedCell(text: string): boolean {
    let columns = 0;
    return text.split(Resources.lineBreak).some(line => {
      const cells = PlanSource.cellsOf(line);
      if (Resources.planTableDelimiter.test(line))
        columns = cells;
      else if (String.isNullOrWhitespace(line))
        columns = 0;
      return columns > 0 && cells > columns;
    });
  }

  private static cellsOf(line: string): number {
    return line.trimEnd().replace(Resources.planTableEdges, String.empty).split(Resources.planTableCellEnd).length;
  }
}
