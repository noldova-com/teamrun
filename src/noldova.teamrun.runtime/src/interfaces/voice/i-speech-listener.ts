/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface ISpeechListener {
  said(index: number, sound: string): void;
  ended(): void;
  failed(reason: string): void;
}
