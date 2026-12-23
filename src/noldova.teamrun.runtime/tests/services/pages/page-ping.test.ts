/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ManualTimer } from "@noldova/teamrun.core/testing";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Page } from "@noldova/teamrun.protocol";

import { PagePingRounds } from "../../fixtures/page-ping-rounds.fixture.js";
import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";
import { PagesServing } from "../../fixtures/pages-serving.fixture.js";

@TestClass
export class PagePingTests {
  @TestMethod
  public async pingsEachOpenPageViewEveryFiveSecondsWithAThreeSecondEvaluateOfOneAndNoOtherView(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    serving.views = [PagesServing.viewOf("v1", id), PagesServing.viewOf("v2", id, "image"), PagesServing.viewOf("v3", null)];
    serving.webViews.relay.answer("sendAsync", () => Promise.resolve(1));
    const timer = new ManualTimer();
    await harness.pages.serveAsync(serving, timer);
    serving.load("v1", false);
    serving.load("v2", false);
    serving.load("v3", false);
    try {
      timer.advance(4_999);
      const early = serving.webViews.relay.callsOf("sendAsync").length;
      await PagePingRounds.roundAsync(timer);
      await PagePingRounds.roundAsync(timer);

      Assert.areEqual(0, early);
      Assert.areEqual(JSON.stringify([["v1", "Runtime.evaluate", { expression: "1" }, 3000], ["v3", "Runtime.evaluate", { expression: "1" }, 3000]]),
        JSON.stringify(serving.webViews.relay.callsOf("sendAsync").slice(0, 2)));
      Assert.areEqual(4, serving.webViews.relay.callsOf("sendAsync").length);
      Assert.areEqual(0, serving.publishedOf("teamrun.pageStopped").length);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async sendsPageStoppedOnceForAViewThatTimesOutUntilItAnswersAgain(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    serving.views = [PagesServing.viewOf("v1", id)];
    const answers = [false, false, true, false];
    serving.webViews.relay.answer("sendAsync", () => answers.shift() === true ? Promise.resolve(1) : Promise.reject(PagesServing.timedOut()));
    const timer = new ManualTimer();
    await harness.pages.serveAsync(serving, timer);
    serving.load("v1", false);
    try {
      const stopped: number[] = [];
      for (let round = 0; round < 4; round++) {
        await PagePingRounds.roundAsync(timer);
        stopped.push(serving.publishedOf("teamrun.pageStopped").length);
      }

      Assert.areEqual("1,1,1,2", stopped.join(","));
      Assert.areEqual(id, Page.fromJson(serving.publishedOf("teamrun.pageStopped")[0]).id);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async sendsPageStoppedWithTheCanvasForACanvasViewThatTimesOut(): Promise<void> {
    using harness = new PagesHarness();
    const canvas = (await harness.callAsync("teamrun_canvas_create", { title: "Options" })).readObject("canvas").readString("id");
    const serving = new PagesServing();
    serving.views = [PagesServing.viewOf("v1", canvas, "canvas")];
    serving.webViews.relay.answer("sendAsync", () => Promise.reject(PagesServing.timedOut()));
    const timer = new ManualTimer();
    await harness.pages.serveAsync(serving, timer);
    serving.load("v1", false);
    try {
      await PagePingRounds.roundAsync(timer);

      Assert.areEqual(`${canvas}:Canvas`, serving.publishedOf("teamrun.pageStopped").map(t => Page.fromJson(t)).map(t => `${t.id}:${t.kind}`).join(","));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async leavesAViewThatCrashedOrClosedToItsOwnEventsAndForgetsAClosedViewThatTimedOut(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    serving.views = [PagesServing.viewOf("v1", id)];
    const answers = [PagesServing.crashed(), PagesServing.timedOut(), PagesServing.timedOut()];
    serving.webViews.relay.answer("sendAsync", () => Promise.reject(answers.shift() ?? PagesServing.timedOut()));
    const timer = new ManualTimer();
    await harness.pages.serveAsync(serving, timer);
    serving.load("v1", false);
    try {
      await PagePingRounds.roundAsync(timer);
      const afterCrash = serving.publishedOf("teamrun.pageStopped").length;
      await PagePingRounds.roundAsync(timer);
      serving.views = [];
      await PagePingRounds.roundAsync(timer);
      serving.views = [PagesServing.viewOf("v1", id)];
      serving.load("v1", false);
      await PagePingRounds.roundAsync(timer);

      Assert.areEqual(0, afterCrash);
      Assert.areEqual(2, serving.publishedOf("teamrun.pageStopped").length);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async neitherCoversNorUncoversAViewWhosePingFailsForAnotherReason(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    serving.views = [PagesServing.viewOf("v1", id)];
    serving.webViews.relay.answer("sendAsync", () => Promise.reject(new Error("The relay closed")));
    const timer = new ManualTimer();
    await harness.pages.serveAsync(serving, timer);
    serving.load("v1", false);
    try {
      await PagePingRounds.roundAsync(timer);
      await PagePingRounds.roundAsync(timer);

      Assert.isTrue(serving.webViews.relay.callsOf("sendAsync").length > 0);
      Assert.areEqual("0,0", [serving.publishedOf("teamrun.pageStopped").length, serving.publishedOf("teamrun.pageAnswered").length].join(","));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async logsAListingThatFailsOrAStoppedPageItCantFindAndPingsAgainNextRound(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    serving.webViews.relay.answer("sendAsync", () => Promise.reject(PagesServing.timedOut()));
    const timer = new ManualTimer();
    await harness.pages.serveAsync(serving, timer);
    const failures: unknown[] = [new RangeError("The views are gone."), "gone"];
    serving.webViews.answer("list", () => {
      const failure = failures.shift();
      if (!Object.isUndefined(failure))
        throw failure;
      return [PagesServing.viewOf("v1", id), PagesServing.viewOf("v2", "p-removed")];
    });
    serving.load("v1", false);
    serving.load("v2", false);
    try {
      await PagePingRounds.roundAsync(timer);
      await PagePingRounds.roundAsync(timer);
      await PagePingRounds.roundAsync(timer);

      Assert.areEqual(["The page views could not be listed to ping them (RangeError).", "The page views could not be listed to ping them (string).",
        "A page view missed its ping 15 s after it opened; its page had loaded.", "A page view missed its ping 15 s after it opened; its page had loaded.",
        "The PageStopped event could not be sent (PageException)."].join("\n"), harness.lines.join("\n"));
      Assert.areEqual(1, serving.publishedOf("teamrun.pageStopped").length);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async pingsAViewThatWasOpenBeforeTheRuntimeStartedTenSecondsAfterItFirstSeesIt(): Promise<void> {
    using harness = new PagesHarness();
    const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
    try {
      serving.views = [PagesServing.viewOf("v1", id)];
      serving.webViews.relay.answer("sendAsync", () => Promise.resolve(1));
      const pings: number[] = [];
      for (let round = 0; round < 3; round++) {
        await PagePingRounds.roundAsync(timer);
        pings.push(serving.webViews.relay.callsOf("sendAsync").length);
      }

      Assert.areEqual("0,0,1", pings.join(","));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async ignoresAMissedAnswerWhenThePageBeganToLoadAgainMeanwhile(): Promise<void> {
    using harness = new PagesHarness();
    const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
    try {
      serving.views = [PagesServing.viewOf("v1", id)];
      serving.load("v1", false);
      serving.webViews.relay.answer("sendAsync", () => {
        serving.load("v1", true);
        return Promise.reject(PagesServing.timedOut());
      });
      await PagePingRounds.roundAsync(timer);

      Assert.areEqual(1, serving.webViews.relay.callsOf("sendAsync").length);
      Assert.areEqual(0, serving.publishedOf("teamrun.pageStopped").length);
      Assert.areEqual("", harness.lines.join(" "));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async sendsPageAnsweredOnceAStoppedPageAnswersAndLogsHowLongItTook(): Promise<void> {
    using harness = new PagesHarness();
    const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
    try {
      serving.views = [PagesServing.viewOf("v1", id)];
      serving.load("v1", false);
      const answers = [true, false, false, true, true];
      serving.webViews.relay.answer("sendAsync", () => answers.shift() === true ? Promise.resolve(1) : Promise.reject(PagesServing.timedOut()));
      const sent: string[] = [];
      for (let round = 0; round < 5; round++) {
        await PagePingRounds.roundAsync(timer);
        sent.push(PagePingRounds.sentOf(serving));
      }

      Assert.areEqual("0/0,1/0,1/0,1/1,1/1", sent.join(","));
      Assert.areEqual(id, Page.fromJson(serving.publishedOf("teamrun.pageAnswered")[0]).id);
      Assert.areEqual("A page view missed its ping 10 s after it opened; its page had loaded. A page view answered its ping again 10 s after it missed one.",
        harness.lines.join(" "));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async sendsPageAnsweredOnTheNextAnswerWhenTheFirstCouldNotBeSent(): Promise<void> {
    using harness = new PagesHarness();
    const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
    try {
      serving.views = [PagesServing.viewOf("v1", id)];
      serving.load("v1", false);
      const answers = [false, true, true, true];
      serving.webViews.relay.answer("sendAsync", () => answers.shift() === true ? Promise.resolve(1) : Promise.reject(PagesServing.timedOut()));
      const sent: string[] = [];
      for (let round = 0; round < 4; round++) {
        serving.failingEvent = round === 1 ? "teamrun.pageAnswered" : null;
        await PagePingRounds.roundAsync(timer);
        sent.push(PagePingRounds.sentOf(serving));
      }

      Assert.areEqual("1/0,1/0,1/1,1/1", sent.join(","));
      Assert.areEqual(id, Page.fromJson(serving.publishedOf("teamrun.pageAnswered")[0]).id);
      Assert.areEqual("The PageAnswered event could not be sent (Error).", harness.lines[2]);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async keepsThePageStoppedWhenItCantBeFoundOnItsFirstAnswerAndSendsPageAnsweredOnTheNext(): Promise<void> {
    using harness = new PagesHarness();
    const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
    try {
      serving.views = [PagesServing.viewOf("v1", id)];
      serving.load("v1", false);
      const answers = [false, true, true, true];
      serving.webViews.relay.answer("sendAsync", () => answers.shift() === true ? Promise.resolve(1) : Promise.reject(PagesServing.timedOut()));
      const sent: string[] = [];
      for (let round = 0; round < 4; round++) {
        if (round === 1)
          harness.database.run("UPDATE pages SET json = '[' || json || ']' WHERE id = ?", id);
        if (round === 2)
          harness.database.run("UPDATE pages SET json = substr(json, 2, length(json) - 2) WHERE id = ?", id);
        await PagePingRounds.roundAsync(timer);
        sent.push(PagePingRounds.sentOf(serving));
      }

      Assert.areEqual("1/0,1/0,1/1,1/1", sent.join(","));
      Assert.areEqual(id, Page.fromJson(serving.publishedOf("teamrun.pageAnswered")[0]).id);
      Assert.areEqual(1, harness.lines.filter(t => t.startsWith("The PageAnswered event could not be sent (")).length);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async reportsAStoppedPageAgainWhenItHangsAfterItLoadedAgain(): Promise<void> {
    using harness = new PagesHarness();
    const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
    try {
      serving.views = [PagesServing.viewOf("v1", id)];
      serving.load("v1", false);
      serving.webViews.relay.answer("sendAsync", () => Promise.reject(PagesServing.timedOut()));
      await PagePingRounds.roundAsync(timer);
      serving.load("v1", true);
      serving.load("v1", false);
      await PagePingRounds.roundAsync(timer);

      Assert.areEqual("2/0", PagePingRounds.sentOf(serving));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async sendsPageAnsweredOnlyWhenNoneOfThePagesViewsIsStuckAnyMore(): Promise<void> {
    using harness = new PagesHarness();
    const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
    try {
      const stuck = new Set<string>(["v1", "v2"]);
      serving.views = [PagesServing.viewOf("v1", id), PagesServing.viewOf("v2", id), PagesServing.viewOf("v3", "other")];
      for (const view of serving.views)
        serving.load(view.id, false);
      serving.webViews.relay.answer("sendAsync", view => stuck.has(view) ? Promise.reject(PagesServing.timedOut()) : Promise.resolve(1));
      const sent: string[] = [];
      for (const freed of ["", "v2", "v1"]) {
        stuck.delete(freed);
        await PagePingRounds.roundAsync(timer);
        sent.push(PagePingRounds.sentOf(serving));
      }

      Assert.areEqual("2/0,2/0,2/1", sent.join(","));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async sendsPageAnsweredWhenTheStuckViewClosesOrCrashesAndThePagesOtherViewAnswers(): Promise<void> {
    for (const ending of ["closes", "crashes"]) {
      using harness = new PagesHarness();
      const { serving, timer, id } = await PagePingRounds.serveAsync(harness);
      try {
        const working = PagesServing.viewOf("v2", id);
        serving.views = [PagesServing.viewOf("v1", id), working];
        for (const view of serving.views)
          serving.load(view.id, false);
        let failure = PagesServing.timedOut();
        serving.webViews.relay.answer("sendAsync", view => view === "v1" ? Promise.reject(failure) : Promise.resolve(1));
        await PagePingRounds.roundAsync(timer);
        const before = PagePingRounds.sentOf(serving);
        if (ending === "closes")
          serving.views = [working];
        else
          failure = PagesServing.crashed();
        await PagePingRounds.roundAsync(timer);
        await PagePingRounds.roundAsync(timer);

        Assert.areEqual("1/0,1/1", [before, PagePingRounds.sentOf(serving)].join(","), ending);
      }
      finally {
        await harness.pages.closeAsync();
      }
    }
  }

  @TestMethod
  public async stopsPingingOnceClosed(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    serving.views = [PagesServing.viewOf("v1", id)];
    serving.webViews.relay.answer("sendAsync", () => Promise.resolve(1));
    const timer = new ManualTimer();
    await harness.pages.serveAsync(serving, timer);
    await harness.pages.closeAsync();
    timer.advance(60_000);

    Assert.areEqual(0, timer.pending);
    Assert.areEqual(0, serving.webViews.relay.callsOf("sendAsync").length);
  }
}
