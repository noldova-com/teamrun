/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IShownChats {
  isShown(conversationId: string): boolean;
  onShown(listener: (conversationId: string) => void): () => void;
}
