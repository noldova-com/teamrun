/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ChatDetailProviderCase {
  public readonly provider: string;
  public readonly model: string;
  public readonly text: string;
  public readonly step: Record<string, unknown>;
  public readonly reportsTokens: boolean;
  public readonly wakes: boolean;

  public constructor(provider: string, model: string, text: string, step: Record<string, unknown>, reportsTokens: boolean, wakes: boolean) {
    this.provider = provider;
    this.model = model;
    this.text = text;
    this.step = step;
    this.reportsTokens = reportsTokens;
    this.wakes = wakes;
  }
}
