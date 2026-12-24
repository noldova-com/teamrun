/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ReleaseRequest, Resources } from "@noldova/teamrun.providers";

import { DroppingServer } from "../../fixtures/dropping-server.fixture.js";
import { LocalHttpServer } from "../../fixtures/local-http-server.fixture.js";

@TestClass
export class ReleaseRequestTests {
  private static readonly refusing: string = "http://localhost:2/release";

  @TestMethod
  public asksOnceMoreOnANewConnectionWhenTheServerDropsAKeptHttp1ConnectionWithoutAWord(): Promise<void> {
    return ReleaseRequestTests.asksOnceMore(false, "1.1");
  }

  @TestMethod
  public asksOnceMoreOnANewConnectionWhenTheServerDropsAKeptHttp2ConnectionWithoutAWord(): Promise<void> {
    return ReleaseRequestTests.asksOnceMore(true, "2.0");
  }

  @TestMethod
  public async failsAsFetchDoesWhenTheServerDropsTheSecondTryToo(): Promise<void> {
    for (const speaksHttp2 of [false, true]) {
      await using server = await DroppingServer.start(speaksHttp2, () => true);

      const failure = await Assert.throwsAsync(() => ReleaseRequest.send(server.url("/release"), {}), TypeError);

      Assert.isInstanceOf(failure.cause, Error);
      Assert.areEqual(2, server.versions.length, server.versions.join(","));
    }
  }

  @TestMethod
  public async asksNoSecondTimeOnceItIsStopped(): Promise<void> {
    const stop = new AbortController();
    await using server = await DroppingServer.start(false, () => {
      stop.abort(new Error("stopped"));
      return true;
    });

    const failure = await Assert.throwsAsync(() => ReleaseRequest.send(server.url("/release"), { signal: stop.signal }), Error);

    Assert.areEqual("stopped", failure.message);
    Assert.areEqual(1, server.versions.length);
  }

  @TestMethod
  public async asksNoSecondTimeAfterAnErrorStatusAnAnswerThatBreaksOffOrARefusedConnection(): Promise<void> {
    await using server = await LocalHttpServer.start();
    server.serve("/busy", Buffer.from("busy"), 503).cut("/cut", Buffer.from("a rel"));

    const busy = await ReleaseRequest.send(server.url("/busy"), {});
    await busy.text();
    const cut = await ReleaseRequest.send(server.url("/cut"), {});
    await Assert.throwsAsync(() => cut.text(), TypeError);
    const fetching = globalThis.fetch;
    let asked = 0;
    globalThis.fetch = (input, init) => {
      asked++;
      return fetching(input, init);
    };
    try {
      const refused = await Assert.throwsAsync(() => ReleaseRequest.send(ReleaseRequestTests.refusing, {}), TypeError);
      Assert.areEqual("ECONNREFUSED", (refused.cause as NodeJS.ErrnoException).code);
    }
    finally {
      globalThis.fetch = fetching;
    }

    Assert.areEqual(503, busy.status);
    Assert.areEqual("/busy,/cut", server.requests.map(t => t.split(" ")[0]).join(","));
    Assert.areEqual(1, asked);
    Assert.areEqual("ECONNRESET,EPIPE,UND_ERR_SOCKET", Resources.droppedConnectionCodes.join(","));
  }

  private static async asksOnceMore(speaksHttp2: boolean, version: string): Promise<void> {
    let drops = 0;
    await using server = await DroppingServer.start(speaksHttp2, isKept => isKept && drops++ === 0);
    const answers: string[] = [];

    while (server.dropped === 0 && answers.length < 10)
      answers.push(await (await ReleaseRequest.send(server.url("/release"), {})).text());

    Assert.areEqual(1, server.dropped);
    Assert.isTrue(answers.every(t => t === "a release"), answers.join(","));
    Assert.areEqual(answers.length + 1, server.versions.length);
    Assert.isTrue(server.versions.every(t => t === version), server.versions.join(","));
  }
}
