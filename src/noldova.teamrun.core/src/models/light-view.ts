/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Message, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { ILightRow } from "../interfaces/i-light-row.js";
import { Resources } from "../resources.js";

export class LightView {
  public readonly messages: Message[] = [];
  public readonly folded: Set<string> = new Set();
  private readonly light: Set<ILightRow> = new Set();
  private readonly fewest: number;
  private readonly isFilledBefore: boolean;
  private filled: number;
  private length: number = 0;
  private count: number = 0;
  private isInLine: boolean = false;
  private hasClosed: boolean = false;
  private hasEnough: boolean = false;

  public constructor(fewest: number = Resources.fewestLightRows, height: number = 0) {
    this.fewest = fewest;
    this.filled = height;
    this.isFilledBefore = height >= Resources.tallViewHeight;
  }

  public get height(): number {
    return this.filled;
  }

  public get isFull(): boolean {
    return this.hasEnough;
  }

  public isLight(row: ILightRow): boolean {
    return this.light.has(row);
  }

  public choose(rows: Iterable<ILightRow>): readonly ILightRow[] {
    const chosen: ILightRow[] = [];
    for (const row of rows) {
      chosen.push(row);
      this.add(row);
      if (this.hasEnough)
        break;
    }
    return chosen;
  }

  private add(row: ILightRow): void {
    this.count++;
    this.length += row.isFolded ? 0 : row.length;
    if (row.mayBeLight && (row.isFolded || this.length > Resources.wholeStepsLength))
      this.light.add(row);
    if (row.isFolded && row.length <= Resources.wholeStepsLength)
      this.folded.add(row.id);
    this.filled += row.closesLine ? row.height : this.isInLine ? 0 : Resources.rowHeight;
    this.isInLine = !row.closesLine;
    this.hasClosed ||= row.closesLine;
    this.hasEnough = (row.closesLine || this.hasClosed && this.isFilledBefore) && this.filled >= Resources.tallViewHeight
      && (this.count >= this.fewest || this.length >= ProtocolResources.messagePageLength);
  }
}
