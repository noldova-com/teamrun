/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";

@TestClass
export class BranchPushesServiceTests {
  @TestMethod
  public async namesTheNextUnmatchedBranchesAfterTheOneLastAskedAbout(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const names = Array.from({ length: 23 }, (_, index) => `b${index + 10}`);
    await PushRecording.recorderOf(host).recordAsync(await PushRecording.askAsync(host, chat, "Push", null,
      PushRecording.ended(`git push origin ${names.join(" ")}`, "a"), () => {
        for (const name of names)
          clone.push(name, new Date().toISOString());
      }));

    const first = await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "b10"));
    const second = await PushRecording.matchAfterAsync(host, "noldova-com/app", first.unmatchedBranches.at(-1) ?? null, PushRecording.openedOf(1, "b10"));

    Assert.areEqual(names.slice(1, 21).join(), first.unmatchedBranches.join());
    Assert.areEqual([...names.slice(21), ...names.slice(1, 19)].join(), second.unmatchedBranches.join());
  }
}
