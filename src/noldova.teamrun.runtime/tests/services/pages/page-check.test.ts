/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { PagePingRounds } from "../../fixtures/page-ping-rounds.fixture.js";
import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";
import { PagesServing } from "../../fixtures/pages-serving.fixture.js";

@TestClass
export class PageCheckTests {
  @TestMethod
  public async leavesAViewThatIsStillOpeningAloneForTenSecondsAndThenReportsItWhenItsPageNeverLoads(): Promise<void> {
    using harness = new PagesHarness();
    const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
    try {
      serving.views = [PagesServing.viewOf("v1", id)];
      serving.webViews.raiseViewEvent(PagePingRounds.openedOf("v1", id));
      serving.load("v1", true);
      serving.load("v1", false, "about:blank");
      serving.load("v1", false, "");
      serving.load("v1", true);
      serving.webViews.relay.answer("sendAsync", () => Promise.reject(PagesServing.timedOut()));
      await PagePingRounds.roundAsync(timer);
      const early = serving.webViews.relay.callsOf("sendAsync").length;
      await PagePingRounds.roundAsync(timer);

      Assert.areEqual(0, early);
      Assert.areEqual(1, serving.publishedOf("teamrun.pageStopped").length);
      Assert.areEqual("A page view missed its ping 10 s after it opened; its page hadn't loaded.", harness.lines.join(" "));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async startsAgainWhenThePageLoadsAgainOrMovesToAnotherAddressAndNotForAFragment(): Promise<void> {
    using harness = new PagesHarness();
    const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
    try {
      serving.views = [PagesServing.viewOf("v1", id)];
      serving.webViews.relay.answer("sendAsync", () => Promise.resolve(1));
      const pings: number[] = [];
      const address = "http://127.0.0.1:4000/pages/p1";
      const loads = [(): void => serving.load("v1", false, address), (): void => serving.load("v1", true, address),
        (): void => serving.load("v1", true, `${address}?v=2`), (): void => serving.load("v1", true, `${address}?v=2#costs`),
        (): void => serving.load("v1", false, `${address}?v=2#costs`)];
      for (const load of loads) {
        load();
        await PagePingRounds.roundAsync(timer);
        pings.push(serving.webViews.relay.callsOf("sendAsync").length);
      }

      Assert.areEqual("1,1,1,2,3", pings.join(","));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async reportsAMissOnceUntilThePageLoadsAgainAndCountsTheSilenceFromTheFirstMiss(): Promise<void> {
    using harness = new PagesHarness();
    const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
    try {
      serving.views = [PagesServing.viewOf("v1", id)];
      serving.load("v1", false);
      const answers = [false, false, false, true];
      serving.webViews.relay.answer("sendAsync", () => answers.shift() === true ? Promise.resolve(1) : Promise.reject(PagesServing.timedOut()));
      const sent: string[] = [];
      for (let round = 0; round < 4; round++) {
        if (round === 2) {
          serving.load("v1", true);
          serving.load("v1", false);
        }
        await PagePingRounds.roundAsync(timer);
        sent.push(PagePingRounds.sentOf(serving));
      }

      Assert.areEqual("1/0,1/0,2/0,2/1", sent.join(","));
      Assert.areEqual(["A page view missed its ping 5 s after it opened; its page had loaded.",
        "A page view missed its ping 15 s after it opened; its page had loaded.",
        "A page view answered its ping again 15 s after it missed one."].join("\n"), harness.lines.join("\n"));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }
}
