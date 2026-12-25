/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";

import { Resources } from "../resources.js";

export class HeldPart {
  private readonly request: string | null;
  private readonly work: string;
  private milliseconds: number = 0;

  public constructor(request: string | null, work: string) {
    this.request = request;
    this.work = work;
  }

  public get name(): string {
    const work = Resources.nameStatement(this.work);
    return Object.isNull(this.request) ? work : `${this.request} ${work}`;
  }

  public get time(): number {
    return this.milliseconds;
  }

  public add(milliseconds: number): void {
    this.milliseconds += milliseconds;
  }
}
