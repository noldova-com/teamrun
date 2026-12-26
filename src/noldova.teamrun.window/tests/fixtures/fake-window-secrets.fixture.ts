/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { FakeWindowSecrets as DesktopWindowSecrets } from "@noldova/desktop.window/testing";

export class FakeWindowSecrets extends DesktopWindowSecrets {
  public readonly values: Map<string, string> = new Map();
  public readonly removed: string[] = [];
  public refusal: string | null = null;
  public removalRefusal: string | null = null;
  public hold: Promise<void> | null = null;

  public constructor() {
    super();
    this.answer("saveAsync", (name, value) => this.save(name, value));
    this.answer("removeAsync", name => this.remove(name));
    this.answer("isSetAsync", name => Promise.resolve(this.values.has(name)));
  }

  private async save(name: string, value: string): Promise<void> {
    if (!Object.isNull(this.hold))
      await this.hold;
    if (!Object.isNull(this.refusal))
      throw new RuntimeRequestException(FailureCode.Unavailable, this.refusal);
    this.values.set(name, value);
  }

  private remove(name: string): Promise<void> {
    if (!Object.isNull(this.removalRefusal))
      return Promise.reject(new RuntimeRequestException(FailureCode.Unavailable, this.removalRefusal));
    this.removed.push(name);
    this.values.delete(name);
    return Promise.resolve();
  }
}
