/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { SelectGroup, SelectOption } from "@noldova/ui.components.angular";

export class SelectChoices {
  public static optionsOf(items: readonly (SelectOption | SelectGroup)[]): SelectOption[] {
    return items.filter((t): t is SelectOption => t instanceof SelectOption);
  }

  public static groupsOf(items: readonly (SelectOption | SelectGroup)[]): SelectGroup[] {
    return items.filter((t): t is SelectGroup => t instanceof SelectGroup);
  }

  public static titlesOf(items: readonly (SelectOption | SelectGroup)[]): (string | null)[] {
    return items.map(t => t instanceof SelectOption ? t.title : null);
  }
}
