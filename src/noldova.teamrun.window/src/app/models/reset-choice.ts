/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Provider } from "@noldova/teamrun.protocol";

export class ResetChoice {
  public readonly provider: Provider;
  public readonly resetId: string | null;
  public readonly name: string;
  public readonly question: string;
  public readonly description: string | null;

  public constructor(provider: Provider, resetId: string | null, name: string, question: string, description: string | null = null) {
    this.provider = provider;
    this.resetId = resetId;
    this.name = name;
    this.question = question;
    this.description = description;
  }
}
