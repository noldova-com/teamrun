/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import type { IStoredContentSource, PreparedContent } from "@noldova/teamrun.core";

export class FakeContentSource implements IStoredContentSource {
  private readonly contentOf: (hash: string) => PreparedContent | null;
  private readonly stepOf: () => JsonValue | null;

  public constructor(contentOf: (hash: string) => PreparedContent | null = () => null, stepOf: () => JsonValue | null = () => null) {
    this.contentOf = contentOf;
    this.stepOf = stepOf;
  }

  public read(_: string, hash: string): PreparedContent | null {
    return this.contentOf(hash);
  }

  public readStep(): JsonValue | null {
    return this.stepOf();
  }
}
