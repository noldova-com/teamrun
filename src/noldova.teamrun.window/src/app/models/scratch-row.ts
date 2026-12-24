/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { LinkTargetKind, type ScratchItem, ScratchItemKind } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { UnseenCharacters } from "./unseen-characters";

export class ScratchRow {
  public readonly name: string;
  public readonly label: string;
  public readonly isFolder: boolean;
  public readonly isLink: boolean;
  public readonly shortcut: string | null;
  public readonly place: string;
  public readonly size: number | null;
  public readonly changedAt: string;

  public constructor(item: ScratchItem, counted: number | null) {
    this.name = item.name;
    this.label = UnseenCharacters.escapeName(item.name);
    this.isFolder = item.kind === ScratchItemKind.Folder || item.target?.kind === LinkTargetKind.Folder;
    this.isLink = item.kind === ScratchItemKind.Link;
    this.place = UnseenCharacters.escapeName(item.target?.path ?? String.empty);
    this.shortcut = Object.isNull(item.target) ? null : Resources.formatScratchShortcut(this.place, item.target.kind);
    this.size = item.size ?? counted;
    this.changedAt = item.changedAt;
  }

  public static compare(first: ScratchRow, second: ScratchRow): number {
    return ScratchRow.sortSizeOf(second) - ScratchRow.sortSizeOf(first) || first.label.localeCompare(second.label);
  }

  public static sizeOf(rows: readonly ScratchRow[]): number {
    return rows.reduce((sum, t) => sum + (t.size ?? 0), 0);
  }

  private static sortSizeOf(row: ScratchRow): number {
    return row.isLink ? -1 : row.size ?? Number.MAX_VALUE;
  }
}
