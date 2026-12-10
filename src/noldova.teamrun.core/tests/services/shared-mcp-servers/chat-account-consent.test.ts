/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatAccountConsent, GitHubAccountAsks, PermissionAnswer, Resources } from "@noldova/teamrun.core";
import { PermissionPayload } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakePermissionRun } from "../../fixtures/fake-permission-run.fixture.js";

@TestClass
export class ChatAccountConsentTests {
  @TestMethod
  public async asksOnceNamingTheAccountAndOriginAndRemembersAnAllowInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const run = new FakePermissionRun(PermissionAnswer.AllowedAlways);
    const consent = new ChatAccountConsent(chat.id, host.chats, run, new GitHubAccountAsks(), new AbortController().signal);

    Assert.isTrue(await consent.allowsAsync("octo", "github.com/noldova-com/private"));
    Assert.isTrue(await consent.allowsAsync("octo", "github.com/noldova-com/private"));

    Assert.areEqual(1, run.asks.length);
    const ask = run.asks[0];
    Assert.isDefined(ask);
    Assert.areEqual(Resources.gitHubAccountAction, ask.action);
    Assert.areEqual(Resources.teamRunModule, PermissionPayload.fromJson(ask.payload).module);
    Assert.areEqual(Resources.formatGitHubAccountTitle("octo"), ask.title);
    Assert.isTrue(ask.remembersInChat);
    const payload = PermissionPayload.fromJson(ask.payload);
    Assert.areEqual("github.com/noldova-com/private", payload.subject);
    Assert.areEqual(`${Resources.gitHubAccountLabel}=octo ${Resources.gitHubOriginLabel}=github.com/noldova-com/private`,
      payload.details.map(t => `${t.label}=${t.value}`).join(" "));
    const saved = await host.chats.findAsync(chat.id);
    Assert.isNotNull(saved);
    Assert.areEqual(true, saved.gitHubAccountAnswerOf("octo"));
    Assert.areEqual(chat.updatedAt, saved.updatedAt);
  }

  @TestMethod
  public async remembersAnyOtherAnswerAsARefusal(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const run = new FakePermissionRun(PermissionAnswer.Denied);
    const consent = new ChatAccountConsent(chat.id, host.chats, run, new GitHubAccountAsks(), new AbortController().signal);

    Assert.isFalse(await consent.allowsAsync("octo", "github.com/noldova-com/private"));
    Assert.isFalse(await consent.allowsAsync("octo", "github.com/noldova-com/private"));

    Assert.areEqual(1, run.asks.length);
    const saved = await host.chats.findAsync(chat.id);
    Assert.isNotNull(saved);
    Assert.areEqual(false, saved.gitHubAccountAnswerOf("octo"));
  }

  @TestMethod
  public async refusesWithoutRememberingWhenTheReplyIsStoppedWhileAsking(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const abort = new AbortController();
    const run = new FakePermissionRun(PermissionAnswer.AllowedAlways, abort);
    const consent = new ChatAccountConsent(chat.id, host.chats, run, new GitHubAccountAsks(), abort.signal);

    Assert.isFalse(await consent.allowsAsync("octo", "github.com/noldova-com/private"));

    Assert.areEqual(1, run.asks.length);
    const saved = await host.chats.findAsync(chat.id);
    Assert.isNotNull(saved);
    Assert.isNull(saved.gitHubAccountAnswerOf("octo"));
  }

  @TestMethod
  public async refusesWithoutRememberingWhenTheQuestionFailsBeforeThePersonDecides(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const run = new FakePermissionRun(null);
    const consent = new ChatAccountConsent(chat.id, host.chats, run, new GitHubAccountAsks(), new AbortController().signal);

    const first = await consent.allowsAsync("octo", "github.com/noldova-com/private");
    const second = await consent.allowsAsync("octo", "github.com/noldova-com/private");

    const saved = await host.chats.findAsync(chat.id);
    Assert.isNotNull(saved);
    Assert.areEqual(JSON.stringify([false, false, 2]), JSON.stringify([first, second, run.asks.length]));
    Assert.isNull(saved.gitHubAccountAnswerOf("octo"));
  }

  @TestMethod
  public async asksOnceForTurnsOfAChatThatNeedTheSameAccountAtOnceAndGivesEachTheAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    const asks = new GitHubAccountAsks();
    const run = new FakePermissionRun(PermissionAnswer.AllowedAlways);
    run.hold();
    const signal = new AbortController().signal;
    const [first, second] = [new ChatAccountConsent(chat.id, host.chats, run, asks, signal), new ChatAccountConsent(chat.id, host.chats, run, asks, signal)];
    const [third, fourth] = [new ChatAccountConsent(chat.id, host.chats, run, asks, signal), new ChatAccountConsent(other.id, host.chats, run, asks, signal)];

    const origin = "github.com/noldova-com/private";
    const asking = [first.allowsAsync("octo", origin), second.allowsAsync("octo", origin), third.allowsAsync("hubot", origin),
      fourth.allowsAsync("octo", origin)];
    while (run.asks.length < 3)
      await new Promise(resolve => setImmediate(resolve));
    const asked = run.asks.map(t => t.title).sort();
    run.release();
    const answers = await Promise.all(asking);

    Assert.areEqual(JSON.stringify([true, true, true, true]), JSON.stringify(answers));
    Assert.areEqual(JSON.stringify(["hubot", "octo", "octo"].map(t => Resources.formatGitHubAccountTitle(t))), JSON.stringify(asked));
    Assert.areEqual(3, run.asks.length);
  }

  @TestMethod
  public async asksAgainForATurnThatWasWaitingOnTheQuestionOfATurnStoppedBeforeThePersonAnswered(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const asks = new GitHubAccountAsks();
    const run = new FakePermissionRun(PermissionAnswer.AllowedAlways);
    run.hold();
    const stopped = new AbortController();
    const asker = new ChatAccountConsent(chat.id, host.chats, run, asks, stopped.signal);
    const joiner = new ChatAccountConsent(chat.id, host.chats, run, asks, new AbortController().signal);

    const asking = asker.allowsAsync("octo", "github.com/noldova-com/private");
    const joining = joiner.allowsAsync("octo", "github.com/noldova-com/private");
    while (run.asks.length < 1)
      await new Promise(resolve => setImmediate(resolve));
    stopped.abort();
    const refused = await asking;
    while (run.asks.length < 2)
      await new Promise(resolve => setImmediate(resolve));
    run.release();
    const allowed = await joining;

    const saved = await host.chats.findAsync(chat.id);
    Assert.isNotNull(saved);
    Assert.areEqual(JSON.stringify([false, true, 2, true]), JSON.stringify([refused, allowed, run.asks.length, saved.gitHubAccountAnswerOf("octo")]));
  }

  @TestMethod
  public async letsATurnStoppedWhileItWaitsOnAnotherTurnsQuestionLeaveAtOnceAndTheQuestionGoOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const asks = new GitHubAccountAsks();
    const run = new FakePermissionRun(PermissionAnswer.AllowedAlways);
    run.hold();
    const stopped = new AbortController();
    const asker = new ChatAccountConsent(chat.id, host.chats, run, asks, new AbortController().signal);
    const joiner = new ChatAccountConsent(chat.id, host.chats, run, asks, stopped.signal);

    const asking = asker.allowsAsync("octo", "github.com/noldova-com/private");
    const joining = joiner.allowsAsync("octo", "github.com/noldova-com/private");
    while (run.asks.length < 1)
      await new Promise(resolve => setImmediate(resolve));
    stopped.abort();
    const left = await joining;
    run.release();
    const allowed = await asking;

    Assert.areEqual(JSON.stringify([false, true, 1]), JSON.stringify([left, allowed, run.asks.length]));
    Assert.isFalse(await joiner.allowsAsync("hubot", "github.com/noldova-com/private"));
    Assert.areEqual(1, run.asks.length);
  }

  @TestMethod
  public async refusesWithoutAskingForAChatThatIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const run = new FakePermissionRun(PermissionAnswer.AllowedAlways);
    const consent = new ChatAccountConsent("gone", host.chats, run, new GitHubAccountAsks(), new AbortController().signal);

    Assert.isFalse(await consent.allowsAsync("octo", "github.com/noldova-com/private"));

    Assert.areEqual(0, run.asks.length);
  }
}
