/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushedRepository } from "@noldova/teamrun.protocol";

export class PushedRepositoryReads {
  public readonly repository: PushedRepository;
  public cancel: (() => void) | null = null;
  public isReading: boolean = false;
  public isOwed: boolean = false;
  public isLarge: boolean = false;
  public readAt: number | null = null;
  public failures: number = 0;

  public constructor(repository: PushedRepository) {
    this.repository = repository;
  }
}
