/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StoredKeyPlace {
  public readonly work: string;
  public readonly selectRows: string;
  public readonly selectCandidates: string;
  public readonly update: string;

  public constructor(work: string, selectRows: string, selectCandidates: string, update: string) {
    this.work = work;
    this.selectRows = selectRows;
    this.selectCandidates = selectCandidates;
    this.update = update;
  }
}
