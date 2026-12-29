/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export class TemporaryDataDirectory implements Disposable {
  private static readonly PREFIX: string = "teamrun-test-";

  public readonly home: string;
  public readonly path: string;

  public constructor(...inside: readonly string[]) {
    this.home = mkdtempSync(join(tmpdir(), TemporaryDataDirectory.PREFIX));
    this.path = join(this.home, ...inside);
    mkdirSync(this.path, { recursive: true });
  }

  public [Symbol.dispose](): void {
    rmSync(this.home, { recursive: true, force: true });
  }
}
