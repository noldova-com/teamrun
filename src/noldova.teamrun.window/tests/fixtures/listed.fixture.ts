/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";

export class Listed {
  public static at<T>(items: readonly T[], index: number): T {
    const item = items.at(index);
    if (Object.isUndefined(item))
      throw new Error(`The list holds no item ${index}.`);
    return item;
  }

  public static withId<T extends { readonly id: string }>(items: readonly T[], id: string): T {
    const item = items.find(t => t.id === id);
    if (Object.isUndefined(item))
      throw new Error(`The list holds no item with the id ${id}.`);
    return item;
  }
}
