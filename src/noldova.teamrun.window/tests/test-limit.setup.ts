/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export {};

declare module "vitest" {
  interface TaskMeta {
    limit?: number;
  }
}

beforeEach(({ task }) => {
  task.meta.limit = task.timeout;
});
