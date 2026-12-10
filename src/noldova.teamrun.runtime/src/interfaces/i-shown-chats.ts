/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IShownChats {
  isShown(chatId: string): boolean;
  onShown(listener: (chatId: string) => void): () => void;
}
