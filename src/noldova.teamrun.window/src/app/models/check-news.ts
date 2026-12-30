/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { WorkCheckChanges } from "@noldova/teamrun.protocol";

export class CheckNews {
  public readonly at: string;
  public readonly files: readonly string[];
  public readonly uncompared: readonly string[];
  public readonly key: string;
  public readonly isRead: boolean;

  private constructor(at: string, files: readonly string[], uncompared: readonly string[], key: string, isRead: boolean) {
    this.at = at;
    this.files = files;
    this.uncompared = uncompared;
    this.key = key;
    this.isRead = isRead;
  }

  public static of({ at, files, uncompared, filesKey }: WorkCheckChanges): CheckNews {
    return new CheckNews(at, files, uncompared, filesKey, true);
  }

  public static unread(at: string): CheckNews {
    return new CheckNews(at, [], [], String.empty, false);
  }

  public asUnseen(): CheckNews {
    return new CheckNews(this.at, this.files, this.uncompared, String.empty, this.isRead);
  }

  public get isNaming(): boolean {
    return this.files.length > 0 || this.uncompared.length > 0;
  }

  public get said(): string {
    if (!this.isRead)
      return "The files can't be read now";
    if (!this.isNaming)
      return "Nothing changed since";
    const [changed, left] = [this.files.length, this.uncompared.length];
    return [
      ...changed === 0 ? [] : [`${changed} ${changed === 1 ? "file" : "files"} changed since`],
      ...left === 0 ? [] : [`${left}${changed > 0 ? String.empty : left === 1 ? " path" : " paths"} couldn't be compared`]
    ].join(", ");
  }

  public get names(): string {
    const [changed, left] = [this.files.join(", "), this.uncompared.join(", ")];
    if (this.uncompared.length === 0)
      return changed;
    return `${this.files.length === 0 ? String.empty : `${changed}; not compared: `}${left}; later changes there may go undetected`;
  }
}
