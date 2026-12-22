/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IProviderUpdateNotices {
  offer(kind: string, name: string, version: string): void;
  withdraw(kind: string): void;
  updated(kind: string, name: string, version: string): void;
  failed(kind: string, name: string, version: string, reason: string): void;
}
