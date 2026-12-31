/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";

export class RecipientMode {
  public readonly name: string;
  public readonly unrestricted: boolean;
  public readonly countsNext: boolean;

  public constructor(name: string, unrestricted: boolean, countsNext: boolean = false) {
    this.name = name;
    this.unrestricted = unrestricted;
    this.countsNext = countsNext;
  }

  public get text(): string {
    return this.countsNext ? `${this.name}${Resources.nextReplySuffix}` : this.name;
  }
}
