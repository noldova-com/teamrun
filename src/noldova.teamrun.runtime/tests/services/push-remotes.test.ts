/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type IGitRemoteAddress, type IGitRepositories, PushRemotes } from "@noldova/teamrun.runtime";

@TestClass
export class PushRemotesTests {
  private static repositoriesOf(answer: () => Promise<IGitRemoteAddress | null>): IGitRepositories {
    return { readRemoteAsync: answer };
  }

  @TestMethod
  public async readsARemotesAddressOnceTheGitModuleRuns(): Promise<void> {
    let found: IGitRepositories | null = null;
    const remotes = new PushRemotes(() => found);
    const early = remotes.isReady;
    const none = await remotes.readAsync("/a", "origin");
    found = PushRemotesTests.repositoriesOf(() => Promise.resolve({ host: "github.com", path: "noldova-com/app" }));

    const address = await remotes.readAsync("/a", "origin");

    Assert.isFalse(early);
    Assert.isNull(none);
    Assert.isTrue(remotes.isReady);
    Assert.areEqual("github.com noldova-com/app", `${address?.host} ${address?.path}`);
  }

  @TestMethod
  public async givesNoAddressForAFolderOutsideAnyRepositoryOrAnAddressThatNamesNone(): Promise<void> {
    const answers = [PushRemotesTests.repositoriesOf(() => Promise.resolve(null)), PushRemotesTests.repositoriesOf(() => Promise.resolve({ host: null, path: "a" })),
      PushRemotesTests.repositoriesOf(() => Promise.resolve({ host: "a", path: null })),
      PushRemotesTests.repositoriesOf(() => Promise.reject(new MethodFailureException(new Failure(FailureCode.NotFound, "No repository."))))];

    for (const answer of answers)
      Assert.isNull(await new PushRemotes(() => answer).readAsync("/a", "origin"));
    const failing = new PushRemotes(() => PushRemotesTests.repositoriesOf(() => Promise.reject(new Error("broken"))));
    await Assert.throwsAsync(() => failing.readAsync("/a", "origin"), Error);
  }

  @TestMethod
  public async readsThePushedMessagesOfAGitModuleThatGivesThem(): Promise<void> {
    let answer: () => Promise<readonly string[] | null> = () => Promise.resolve(["Fix #12"]);
    let found: IGitRepositories | null = null;
    const remotes = new PushRemotes(() => found);
    const early = [remotes.hasMessages, await remotes.readMessagesAsync("/a", "origin", "fix", "f1")];
    found = PushRemotesTests.repositoriesOf(() => Promise.resolve(null));
    const older = [remotes.hasMessages, await remotes.readMessagesAsync("/a", "origin", "fix", "f1")];
    const asked: string[] = [];
    found = {
      readRemoteAsync: () => Promise.resolve(null),
      readPushedMessagesAsync: (folder, remote, branch, commit) => {
        asked.push(`${folder} ${remote}/${branch} ${commit}`);
        return answer();
      }
    };

    const messages = await remotes.readMessagesAsync("/a", "origin", "fix", "f1");
    answer = () => Promise.reject(new MethodFailureException(new Failure(FailureCode.NotFound, "No repository.")));
    const outside = await remotes.readMessagesAsync("/b", "origin", "fix", "f1");
    answer = () => Promise.reject(new Error("broken"));

    Assert.areEqual("false,,false,", [...early, ...older].join());
    Assert.isTrue(remotes.hasMessages);
    Assert.areEqual("Fix #12", messages?.join());
    Assert.isNull(outside);
    Assert.areEqual("/a origin/fix f1,/b origin/fix f1", asked.join());
    await Assert.throwsAsync(() => remotes.readMessagesAsync("/a", "origin", "fix", "f1"), Error);
  }
}
