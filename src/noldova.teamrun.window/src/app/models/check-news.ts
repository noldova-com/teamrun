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
  public readonly key: string;
  public readonly isRead: boolean;

  private constructor(at: string, files: readonly string[], key: string, isRead: boolean) {
    this.at = at;
    this.files = files;
    this.key = key;
    this.isRead = isRead;
  }

  public static of({ at, files, filesKey }: WorkCheckChanges): CheckNews {
    return new CheckNews(at, files, filesKey, true);
  }

  public static unread(at: string): CheckNews {
    return new CheckNews(at, [], String.empty, false);
  }

  public withKey(key: string): CheckNews {
    return new CheckNews(this.at, this.files, key, this.isRead);
  }

  public get said(): string {
    if (!this.isRead)
      return "The files can't be read now";
    if (this.files.length === 0)
      return "Nothing changed since";
    return `${this.files.length} ${this.files.length === 1 ? "file" : "files"} changed since`;
  }

  public get names(): string {
    return this.files.join(", ");
  }
}
