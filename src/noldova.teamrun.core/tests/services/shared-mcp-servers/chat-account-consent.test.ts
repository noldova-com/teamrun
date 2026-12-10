/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatAccountConsent, PermissionAnswer, Resources } from "@noldova/teamrun.core";
import { PermissionPayload } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakePermissionRun } from "../../fixtures/fake-permission-run.fixture.js";

@TestClass
export class ChatAccountConsentTests {
  @TestMethod
  public async asksOnceNamingTheAccountAndOriginAndRemembersAnAllowInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createConversationAsync();
    const run = new FakePermissionRun(PermissionAnswer.AllowedAlways);
    const consent = new ChatAccountConsent(chat.id, host.conversations, run, new AbortController().signal);

    Assert.isTrue(await consent.allowsAsync("octo", "github.com/noldova-com/private"));
    Assert.isTrue(await consent.allowsAsync("octo", "github.com/noldova-com/private"));

    Assert.areEqual(1, run.asks.length);
    const ask = run.asks[0];
    Assert.isDefined(ask);
    Assert.areEqual(Resources.gitHubAccountAction, ask.action);
    Assert.areEqual(Resources.formatGitHubAccountTitle("octo"), ask.title);
    Assert.isTrue(ask.remembersInChat);
    const payload = PermissionPayload.fromJson(ask.payload);
    Assert.areEqual("github.com/noldova-com/private", payload.subject);
    Assert.areEqual(`${Resources.gitHubAccountLabel}=octo ${Resources.gitHubOriginLabel}=github.com/noldova-com/private`,
      payload.details.map(t => `${t.label}=${t.value}`).join(" "));
    const saved = await host.conversations.findAsync(chat.id);
    Assert.isNotNull(saved);
    Assert.areEqual(true, saved.gitHubAccountAnswerOf("octo"));
    Assert.areEqual(chat.updatedAt, saved.updatedAt);
  }

  @TestMethod
  public async remembersAnyOtherAnswerAsARefusal(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createConversationAsync();
    const run = new FakePermissionRun(PermissionAnswer.Denied);
    const consent = new ChatAccountConsent(chat.id, host.conversations, run, new AbortController().signal);

    Assert.isFalse(await consent.allowsAsync("octo", "github.com/noldova-com/private"));
    Assert.isFalse(await consent.allowsAsync("octo", "github.com/noldova-com/private"));

    Assert.areEqual(1, run.asks.length);
    const saved = await host.conversations.findAsync(chat.id);
    Assert.isNotNull(saved);
    Assert.areEqual(false, saved.gitHubAccountAnswerOf("octo"));
  }

  @TestMethod
  public async refusesWithoutRememberingWhenTheReplyIsStoppedWhileAsking(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createConversationAsync();
    const abort = new AbortController();
    const run = new FakePermissionRun(PermissionAnswer.AllowedAlways, abort);
    const consent = new ChatAccountConsent(chat.id, host.conversations, run, abort.signal);

    Assert.isFalse(await consent.allowsAsync("octo", "github.com/noldova-com/private"));

    Assert.areEqual(1, run.asks.length);
    const saved = await host.conversations.findAsync(chat.id);
    Assert.isNotNull(saved);
    Assert.isNull(saved.gitHubAccountAnswerOf("octo"));
  }

  @TestMethod
  public async refusesWithoutAskingForAChatThatIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const run = new FakePermissionRun(PermissionAnswer.AllowedAlways);
    const consent = new ChatAccountConsent("gone", host.conversations, run, new AbortController().signal);

    Assert.isFalse(await consent.allowsAsync("octo", "github.com/noldova-com/private"));

    Assert.areEqual(0, run.asks.length);
  }
}
