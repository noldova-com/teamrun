/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IKeyInput {
  readonly at: number;
  readonly contentsId: number;
  readonly isPage: boolean;
  readonly type: string;
  readonly isFocused: boolean;
}
