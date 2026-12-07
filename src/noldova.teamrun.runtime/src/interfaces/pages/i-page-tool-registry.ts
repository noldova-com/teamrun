/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IToolDescriptor, IToolHandler, Registration } from "@noldova/desktop.runtime";

export interface IPageToolRegistry {
  register(descriptor: IToolDescriptor, handler: IToolHandler): Registration;
}
