/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { commands } from "vitest/browser";

import { PageActivity } from "./fixtures/page-activity.fixture";
import type { PageSample } from "./fixtures/page-sample.fixture";

declare module "vitest/browser" {
  interface BrowserCommands {
    noldovaTestStarted: (name: string, id: string, file: string) => Promise<void>;
    noldovaTestEnded: (name: string, id: string, sample: PageSample) => Promise<void>;
    noldovaPageSample: (id: string, sample: PageSample) => Promise<void>;
  }
}

beforeEach(async ({ task }) => {
  await commands.noldovaTestStarted(task.fullName, task.id, task.file.name);
  const activity = new PageActivity(window.__vitest_browser_runner__.commands, sample => commands.noldovaPageSample(task.id, sample));
  return async () => {
    await commands.noldovaTestEnded(task.fullName, task.id, activity.end());
  };
});
