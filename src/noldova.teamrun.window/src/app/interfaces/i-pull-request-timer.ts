/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IPullRequestTimer {
  now(): number;
  isFocused(): boolean;
  isHidden(): boolean;
  onShown(listener: () => void): () => void;
  onHidden(listener: () => void): () => void;
  onBack(listener: () => void): () => void;
  after(milliseconds: number, tick: () => void): () => void;
}
