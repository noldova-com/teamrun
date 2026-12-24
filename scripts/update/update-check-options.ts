/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import "@noldova/context.core";

export class UpdateCheckOptions {
  private static readonly EXTENSION: string = ".pkg";

  public readonly released: string;
  public readonly next: string;

  public constructor(released: string, next: string) {
    this.released = released;
    this.next = next;
  }

  public static parse(args: readonly string[], folder: string): UpdateCheckOptions | null {
    const [released, next] = args;
    if (args.length !== 2 || Object.isUndefined(released) || Object.isUndefined(next) || !args.every(t => t.endsWith(UpdateCheckOptions.EXTENSION)))
      return null;
    const files = new UpdateCheckOptions(path.resolve(folder, released), path.resolve(folder, next));
    return files.released === files.next ? null : files;
  }
}
