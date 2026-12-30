/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IPageSample } from "./interfaces/i-page-sample.ts";

export class PagePeak {
  public readonly id: string;
  public readonly file: string;
  public readonly sample: IPageSample;

  public constructor(id: string, file: string, sample: IPageSample) {
    this.id = id;
    this.file = file;
    this.sample = sample;
  }
}
