/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A remote's address as the Git module reads it: its host and path, each null when the address has none, such as a local folder's.
export interface IGitRemoteAddress {
  readonly host: string | null;
  readonly path: string | null;
}
