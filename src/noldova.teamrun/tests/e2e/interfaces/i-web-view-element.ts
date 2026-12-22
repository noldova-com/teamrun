/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IWebViewElement extends HTMLElement {
  getWebContentsId(): number;
  getURL(): string;
  isLoading(): boolean;
  reload(): void;
}
