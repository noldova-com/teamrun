/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IPreparedUpdates {
  readonly isUpdating: boolean;
  readonly lastUpdate: number;
  untilUpdateEndsAsync(): Promise<void>;
  hasRefusedSince(update: number, kind: string, providerId: string | null): boolean;
}
