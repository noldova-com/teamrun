/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ComposerActions {
  public readonly focus: () => void;
  public readonly isFresh: () => boolean;
  public readonly openSettings: () => void;
  public readonly isTyping: () => boolean;
  public readonly quote: (markdown: string) => void;

  public constructor(focus: () => void, isFresh: () => boolean, openSettings: () => void, isTyping: () => boolean, quote: (markdown: string) => void) {
    this.focus = focus;
    this.isFresh = isFresh;
    this.openSettings = openSettings;
    this.isTyping = isTyping;
    this.quote = quote;
  }
}
