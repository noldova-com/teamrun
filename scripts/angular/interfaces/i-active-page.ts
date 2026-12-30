/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IPageSample } from "./i-page-sample.ts";

export interface IActivePage {
  readonly file: string;
  readonly start: number;
  seen: number;
  ended?: boolean;
  sample?: IPageSample;
}
