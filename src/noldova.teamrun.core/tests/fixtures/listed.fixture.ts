/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Assert } from "@noldova/context.testing";

export class Listed {
  public static at<T>(items: readonly T[], index: number): T {
    const item = items.at(index);
    Assert.isDefined(item);
    return item;
  }
}
