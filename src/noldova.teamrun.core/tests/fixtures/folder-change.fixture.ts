/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import type { MethodName } from "@noldova/teamrun.protocol";

export class FolderChange {
  public readonly method: MethodName;
  public readonly payload: JsonObject;
  public readonly rewound: string;
  public readonly label: string;

  public constructor(method: MethodName, payload: JsonObject, rewound: string, label: string) {
    this.method = method;
    this.payload = payload;
    this.rewound = rewound;
    this.label = label;
  }
}
