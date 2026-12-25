/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { UnusedCheckpoints, UnusedFilesKind } from "@noldova/teamrun.protocol";

export class UnusedFilesRow {
  public readonly id: string;
  public readonly kind: UnusedFilesKind | null;
  public readonly label: string;
  public readonly path: string | null;
  public readonly size: number;
  public readonly files: number;
  public readonly changed: string | null;
  public readonly checkpoints: UnusedCheckpoints | null;
  public readonly note: string | null;

  public constructor(id: string, kind: UnusedFilesKind | null, label: string, path: string | null, size: number, files: number, changed: string | null,
    checkpoints: UnusedCheckpoints | null, note: string | null = null) {
    this.id = id;
    this.kind = kind;
    this.label = label;
    this.path = path;
    this.size = size;
    this.files = files;
    this.changed = changed;
    this.checkpoints = checkpoints;
    this.note = note;
  }
}
