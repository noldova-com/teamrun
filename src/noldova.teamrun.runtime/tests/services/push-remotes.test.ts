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
    const readAsync = (): Promise<readonly string[] | null> => remotes.readMessagesAsync("/a", "origin", "fix", "f2", "f1");
    const early = remotes.hasMessages;
    await Assert.throwsAsync(readAsync, MethodFailureException);
    found = PushRemotesTests.repositoriesOf(() => Promise.resolve(null));
    const older = remotes.hasMessages;
    await Assert.throwsAsync(readAsync, MethodFailureException);
    const asked: string[] = [];
    found = {
      readRemoteAsync: () => Promise.resolve(null),
      readPushedMessagesAsync: (folder, remote, branch, commit, _signal, previous) => {
        asked.push(`${folder} ${remote}/${branch} ${previous}..${commit}`);
        return answer();
      }
    };

    const messages = await readAsync();
    answer = () => Promise.resolve(null);
    const gone = await readAsync();
    answer = () => Promise.reject(new MethodFailureException(new Failure(FailureCode.NotFound, "No repository.")));

    Assert.areEqual("false false", `${early} ${older}`);
    Assert.isTrue(remotes.hasMessages);
    Assert.areEqual("Fix #12", messages?.join());
    Assert.isNull(gone);
    Assert.areEqual("/a origin/fix f1..f2,/a origin/fix f1..f2", asked.join());
    await Assert.throwsAsync(readAsync, MethodFailureException);
  }
}
