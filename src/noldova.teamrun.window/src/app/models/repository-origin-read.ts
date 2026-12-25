/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { HostRepositoryOrigin } from "@noldova/git.hosting.protocol";

export class RepositoryOriginRead {
  public readonly answer: Promise<HostRepositoryOrigin>;
  private until: number;

  public constructor(answer: Promise<HostRepositoryOrigin>, until: number) {
    this.until = until;
    this.answer = answer.then(t => {
      if (!Object.isNull(t.path))
        this.until = Infinity;
      return t;
    });
  }

  public isKept(now: number): boolean {
    return now < this.until;
  }
}
