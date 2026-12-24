/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { RealPlaces, Resources } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

@TestClass
export class RealPlacesTests {
  @TestMethod
  public async givesWhereAPathLeadsAndThePathItselfWhenItCannotBeRead(): Promise<void> {
    const timer = new ManualTimer();
    const places = new RealPlaces(t => t === "/gone" ? Promise.reject(new Error("Gone.")) : Promise.resolve(`/real${t}`), timer);

    Assert.areEqual("/real/a,/gone,/real/b", (await Promise.all(["/a", "/gone", "/b"].map(t => places.readAsync(t)))).join());
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async takesPathsAsWrittenWhileOneDoesNotAnswerAndReadsAgainOnceItDid(): Promise<void> {
    const timer = new ManualTimer();
    const held = Promise.withResolvers<string>();
    const asked: string[] = [];
    const places = new RealPlaces(t => {
      asked.push(t);
      return t === "/away" ? held.promise : Promise.resolve(`/real${t}`);
    }, timer);

    const begun = timer.delayed;
    const reading = Promise.all([places.readAsync("/away"), places.readAsync("/a")]);
    await begun;
    timer.advance(Resources.folderCheckDeadline);

    Assert.areEqual("/away,/a", (await reading).join());
    Assert.areEqual("/away", asked.join());
    held.resolve("/real/away");
    await new Promise<void>(resolve => setImmediate(resolve));
    Assert.areEqual("/real/a", await places.readAsync("/a"));
  }

  @TestMethod
  public async followsLinksBySystemUnlessToldOtherwise(): Promise<void> {
    Assert.areEqual("/nowhere/at/all", await new RealPlaces().readAsync("/nowhere/at/all"));
  }
}
