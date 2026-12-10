/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface ILocalChatListener {
  onText(delta: string): void;
  onReasoning(delta: string): void;
}
