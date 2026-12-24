/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

declare global {
  interface Window {
    __opening: Promise<number | null>;
  }
}

export interface IOpeningWatch {
  readonly mark: string;
  readonly event: string | null;
  readonly limit: number;
}
