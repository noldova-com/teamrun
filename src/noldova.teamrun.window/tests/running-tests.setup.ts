/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { commands } from "vitest/browser";

declare module "vitest/browser" {
  interface BrowserCommands {
    noldovaTestStarted: (name: string) => Promise<void>;
    noldovaTestEnded: (name: string) => Promise<void>;
  }
}

beforeEach(async ({ task }) => {
  await commands.noldovaTestStarted(task.fullName);
  return async () => {
    await commands.noldovaTestEnded(task.fullName);
  };
});
