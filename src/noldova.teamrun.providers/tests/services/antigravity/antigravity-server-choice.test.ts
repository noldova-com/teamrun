/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { rmSync, utimesSync, writeFileSync } from "node:fs";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AntigravityServer, AntigravityServerChoice, ExecutableSource, ProcessCommand } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class AntigravityServerChoiceTests {
  @TestMethod
  public runsAChosenCliAloneAndNothingWhenItIsntThere(): void {
    const chosen = new AntigravityServer(new ProcessCommand("/opt/agy", []), ExecutableSource.Override);
    const managed = new AntigravityServer(new ProcessCommand("/data/1.5.28/agy", []), ExecutableSource.Managed);
    const choice = new AntigravityServerChoice(t => t === "/opt/agy" ? [chosen] : t === "/missing" ? [] : [managed]);

    Assert.areEqual(chosen, choice.locate("/opt/agy"));
    Assert.isNull(choice.locate("/missing"));
    Assert.areEqual(managed, choice.locate(null));
    Assert.isNull(choice.current());
    Assert.isNull(new AntigravityServerChoice(() => []).locate(null));
  }

  @TestMethod
  public async runsTheOwnCliOnlyOnceItsVersionReadsAsAcceptedWhileTeamRunsIsInstalled(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("agy");
    writeFileSync(path, "own");
    const own = new AntigravityServer(new ProcessCommand(path, []), ExecutableSource.Path);
    const managed = new AntigravityServer(new ProcessCommand(directory.resolve("1.5.28", "agy"), []), ExecutableSource.Managed);
    const choice = new AntigravityServerChoice(() => [own, managed]);
    const versions = ["1.5.30", "1.5.27"];
    const seen: (AntigravityServer | null)[] = [];
    Assert.areEqual(managed, choice.locate(null));

    const read = await choice.readAsync(() => {
      seen.push(choice.locate(null));
      return Promise.resolve(versions.shift() ?? null);
    });
    const again = await choice.readAsync(() => Promise.reject(new Error("The CLI was started again.")));

    Assert.areEqual(`${path} 1.5.30`, `${read?.path} ${read?.version}`);
    Assert.areEqual(read, again);
    Assert.areEqual(read, choice.current());
    Assert.areEqual(own, choice.locate(null));
    utimesSync(path, new Date(2020, 0, 1), new Date(2020, 0, 1));
    Assert.isNull(choice.current());
    Assert.areEqual(managed, choice.locate(null));
    const changed = await choice.readAsync(() => {
      seen.push(choice.locate(null));
      return Promise.resolve(versions.shift() ?? null);
    });
    Assert.areEqual("1.5.27", changed?.version ?? null);
    Assert.areEqual(managed, choice.locate(null));
    Assert.areEqual(2, seen.filter(t => t === own).length);
  }

  @TestMethod
  public async runsTeamRunsCliForEveryOtherLaunchWhileTheOwnCliIsStartedToReadItsVersion(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("agy");
    writeFileSync(path, "own");
    const own = new AntigravityServer(new ProcessCommand(path, []), ExecutableSource.Path);
    const managed = new AntigravityServer(new ProcessCommand(directory.resolve("1.5.28", "agy"), []), ExecutableSource.Managed);
    const choice = new AntigravityServerChoice(() => [own, managed]);
    const answer = Promise.withResolvers<string | null>();
    const seen: (AntigravityServer | null)[] = [];

    const read = choice.readAsync(async () => {
      await Promise.resolve();
      seen.push(choice.locate(null));
      return answer.promise;
    });
    await Promise.resolve();
    const outside = choice.locate(null);
    answer.resolve("1.5.20");
    const found = await read;

    Assert.areEqual(managed, outside);
    Assert.areEqual(own, seen[0]);
    Assert.areEqual("1.5.20", found?.version ?? null);
    Assert.areEqual(managed, choice.locate(null));
  }

  @TestMethod
  public async runsTheOwnCliWhateverItsVersionWhileTeamRunsIsntInstalled(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("agy");
    writeFileSync(path, "own");
    const own = new AntigravityServer(new ProcessCommand(path, []), ExecutableSource.LocalBin);
    const choice = new AntigravityServerChoice(() => [own]);

    Assert.areEqual(own, choice.locate(null));
    Assert.isNull((await choice.readAsync(() => Promise.reject(new Error("The CLI closed before it answered."))))?.version ?? null);
    Assert.areEqual(own, choice.locate(null));
  }

  @TestMethod
  public async readsNothingWithoutAnOwnCliAndForgetsOneThatIsNoLongerFoundOrWhoseFileIsGone(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("agy");
    writeFileSync(path, "own");
    writeFileSync(directory.resolve("other"), "other");
    const own = new AntigravityServer(new ProcessCommand(path, []), ExecutableSource.Path);
    const other = new AntigravityServer(new ProcessCommand(directory.resolve("other"), []), ExecutableSource.LocalBin);
    const managed = new AntigravityServer(new ProcessCommand(directory.resolve("1.5.28", "agy"), []), ExecutableSource.Managed);
    let found = [managed];
    let reads = 0;
    const choice = new AntigravityServerChoice(() => found);

    Assert.isNull(await choice.readAsync(() => Promise.resolve(`1.5.${++reads}`)));
    Assert.areEqual(0, reads);
    found = [own, managed];
    Assert.areEqual("1.5.28", (await choice.readAsync(() => Promise.resolve("1.5.28")))?.version ?? null);
    Assert.areEqual(own, choice.locate(null));
    found = [other, managed];
    Assert.isNull(choice.current());
    Assert.areEqual(managed, choice.locate(null));
    found = [own, managed];
    Assert.areEqual(own, choice.locate(null));
    rmSync(path);
    Assert.isNull(choice.current());
    Assert.areEqual(managed, choice.locate(null));
    Assert.isTrue(Number.isNaN((await choice.readAsync(() => Promise.resolve("1.5.28")))?.stamp));
    Assert.areEqual(managed, choice.locate(null));
  }

  @TestMethod
  public async stopsRunningTheOwnCliForTheReadOnceTheReadFails(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("agy");
    writeFileSync(path, "own");
    const own = new AntigravityServer(new ProcessCommand(path, []), ExecutableSource.Path);
    const managed = new AntigravityServer(new ProcessCommand(directory.resolve("1.5.28", "agy"), []), ExecutableSource.Managed);
    const choice = new AntigravityServerChoice(() => [own, managed]);

    await Assert.throwsAsync(() => choice.readAsync(() => {
      throw new Error("The CLI couldn't start.");
    }), Error);

    Assert.areEqual(managed, choice.locate(null));
    Assert.isNull(choice.current());
  }
}
