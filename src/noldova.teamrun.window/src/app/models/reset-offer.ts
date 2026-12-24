/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { Provider } from "@noldova/teamrun.protocol";

export class ResetOffer {
  public readonly provider: Provider;
  public readonly resetId: string | null;
  public readonly text: string;
  public readonly question: string;
  public readonly dates: readonly string[];

  public constructor(provider: Provider, resetId: string | null, text: string, question: string, dates: readonly string[]) {
    this.provider = provider;
    this.resetId = resetId;
    this.text = text;
    this.question = question;
    this.dates = dates;
  }
}
