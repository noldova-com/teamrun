/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { Provider } from "@noldova/teamrun.protocol";

export class Listed {
  public static at<T>(items: readonly T[], index: number): T {
    const item = items.at(index);
    if (Object.isUndefined(item))
      throw new Error(`The list holds no item ${index}.`);
    return item;
  }

  public static providerOf(providers: readonly Provider[], id: string): Provider {
    const provider = providers.find(t => t.id === id);
    if (Object.isUndefined(provider))
      throw new Error(`The list holds no provider with the id ${id}.`);
    return provider;
  }
}
