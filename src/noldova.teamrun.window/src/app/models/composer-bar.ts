/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { AccessWidths } from "./access-widths";
import type { FoldWidths } from "./fold-widths";

export class ComposerBar {
  public static readonly unfolded: number = 0;
  public static readonly lineHidden: number = 1;
  public static readonly buttonShort: number = 2;
  public static readonly gaugeText: number = 3;
  public static readonly accessIcon: number = 4;
  public static readonly gaugeHidden: number = 5;
  public static readonly accessInMenu: number = 6;
  public static readonly shortestName: number = 5;

  private static readonly tolerance: number = 0.01;

  public readonly width: number;
  public readonly inset: number;
  public readonly cardMaxWidth: number;
  public readonly cardChrome: number;
  public readonly gap: number;
  public readonly ends: number;
  public readonly access: AccessWidths;
  public readonly gauge: FoldWidths | null;
  public readonly picker: FoldWidths;
  public readonly pickerMinimum: number;
  public readonly line: number | null;

  public constructor(width: number, inset: number, cardMaxWidth: number, cardChrome: number, gap: number, ends: number, access: AccessWidths,
    gauge: FoldWidths | null, picker: FoldWidths, pickerMinimum: number, line: number | null) {
    this.width = width;
    this.inset = inset;
    this.cardMaxWidth = cardMaxWidth;
    this.cardChrome = cardChrome;
    this.gap = gap;
    this.ends = ends;
    this.access = access;
    this.gauge = gauge;
    this.picker = picker;
    this.pickerMinimum = pickerMinimum;
    this.line = line;
  }

  public fold(): number {
    for (let fold = ComposerBar.unfolded; fold < ComposerBar.accessInMenu; fold++)
      if (this.need(fold) <= this.room)
        return fold;
    return ComposerBar.accessInMenu;
  }

  public hasRoomBesideAccess(extra: number): boolean {
    const fold = this.fold();
    if (fold >= ComposerBar.accessIcon)
      return false;
    const cut = fold >= ComposerBar.buttonShort ? this.access.labelled - this.access.short : 0;
    return this.need(fold) + cut + extra <= this.room;
  }

  private get room(): number {
    return Math.min(this.width - this.inset, this.cardMaxWidth) - this.cardChrome + ComposerBar.tolerance;
  }

  private need(fold: number): number {
    const short = fold >= ComposerBar.buttonShort;
    const access = fold >= ComposerBar.accessIcon ? this.access.glyph : short ? this.access.short : this.access.labelled;
    const picker = fold >= ComposerBar.gaugeHidden ? Math.min(this.picker.folded, this.pickerMinimum) : this.picker.widthAt(short);
    const items = [access, picker, ...(Object.isNull(this.line) || fold >= ComposerBar.lineHidden ? [] : [this.line]),
      ...(Object.isNull(this.gauge) || fold >= ComposerBar.gaugeHidden ? [] : [this.gauge.widthAt(fold >= ComposerBar.gaugeText)])];
    return this.ends + items.reduce((total, t) => total + t, 0) + this.gap * (items.length + 2);
  }
}
