/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Provider } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class ServerAddressCheck {
  public static isRefused(text: string): boolean {
    const trimmed = text.trim();
    return trimmed.length > 0 && Object.isNull(Provider.serverAddressOf(trimmed));
  }

  public static messageOf(text: string): string | null {
    const trimmed = text.trim();
    if (trimmed.length === 0)
      return null;
    const address = Provider.serverAddressOf(trimmed);
    if (Object.isNull(address))
      return Resources.serverAddressRefusal;
    return Provider.isUnencryptedAddress(address) ? Resources.unencryptedServerWarning : null;
  }
}
