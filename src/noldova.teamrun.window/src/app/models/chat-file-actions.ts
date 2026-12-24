/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ChatFileActions {
  public readonly open: (path: string, messageId: string | null, sourceChatId: string) => void;
  public readonly show: (path: string, sourceChatId: string) => void;

  public constructor(open: (path: string, messageId: string | null, sourceChatId: string) => void, show: (path: string, sourceChatId: string) => void) {
    this.open = open;
    this.show = show;
  }
}
