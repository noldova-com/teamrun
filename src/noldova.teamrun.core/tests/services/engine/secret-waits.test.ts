/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type ISecretWait, Resources } from "@noldova/teamrun.core";
import { type Message, MessageIdParams, MessageSendParams, MessageStatus, RequestedSettings, SenderEnvironment, SharedMcpProviderSetParams, SharedMcpSecretSetParams,
  SharedMcpServerDefinition, SharedMcpTransport, SubAgentStartParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class SecretWaitsTests {
  private static readonly note: string = Resources.secretWaitingOn(process.platform);
  private static readonly reference: string = "teamrun.mcpSecret0123456789abcdef0123456789abcdef";

  @TestMethod
  public async saysInAReplyThatItWaitsForASavedSecretAndEndsItAtAStopWithoutTheAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    let waits = 0;
    host.adapter.holdTurn = async () => {
      const reading = SecretWaitsTests.waitOf(host).awaitAsync(new Promise<string>(() => undefined));
      waits += 1;
      await reading;
    };
    const replyId = await SecretWaitsTests.sendAsync(host, (await host.createProviderAsync()).id);
    await host.until("the wait", () => waits === 1);

    host.timer.advance(Resources.secretWaitDelay);
    await host.until("the note", async () => SecretWaitsTests.notesOf(await host.messages.findAsync(replyId)) === 1);
    await host.engine.cancelAsync(new MessageIdParams(replyId));
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(replyId))?.status);
  }

  @TestMethod
  public async saysThatAReplyWaitsForASharedServersSavedValueAndStartsItOnceTheValueIsRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const held = Promise.withResolvers<void>();
    const providerId = await SecretWaitsTests.savedValueAsync(host, held.promise);
    const replyId = await SecretWaitsTests.sendAsync(host, providerId);
    await host.until("the read", () => host.secrets.reads.length === 1);

    host.timer.advance(Resources.secretWaitDelay);
    await host.until("the note", async () => SecretWaitsTests.notesOf(await host.messages.findAsync(replyId)) === 1);
    const early = host.adapter.requests.length;
    held.resolve();
    await host.engine.waitForIdle();

    const reply = await host.messages.findAsync(replyId);
    Assert.areEqual(`0 1 search ${MessageStatus.Completed} 1`,
      [early, host.adapter.requests.length, host.adapter.requests[0]?.sharedServers.map(t => t.name).join(), reply?.status, SecretWaitsTests.notesOf(reply)].join(" "));
  }

  @TestMethod
  public async startsNoProviderForAReplyStoppedWhileASharedServersSavedValueIsRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const providerId = await SecretWaitsTests.savedValueAsync(host, new Promise(() => undefined));
    const replyId = await SecretWaitsTests.sendAsync(host, providerId);
    await host.until("the read", () => host.secrets.reads.length === 1);

    await host.engine.cancelAsync(new MessageIdParams(replyId));
    await host.engine.waitForIdle();

    const reply = await host.messages.findAsync(replyId);
    Assert.areEqual(`0 ${MessageStatus.Cancelled}`, `${host.adapter.requests.length} ${reply?.status}`);
    Assert.isFalse(reply?.details.some(t => t.text.includes(Resources.secretWaitStopped)) ?? true);
  }

  @TestMethod
  public async saysInTheReplyWhatItsSubAgentWaitsForAndEndsBothAtAStop(): Promise<void> {
    await using host = await CoreHost.createAsync();
    let waits = 0;
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      const wait = SecretWaitsTests.waitOf(host);
      if (!Object.isNull(token))
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      else {
        const reading = wait.awaitAsync(new Promise<string>(() => undefined));
        waits += 1;
        await reading;
      }
      await wait.untilStoppedAsync(new Promise<void>(() => undefined));
    };
    const replyId = await SecretWaitsTests.sendAsync(host, (await host.createProviderAsync()).id);
    await host.until("the sub-agent's wait", () => waits === 1);

    host.timer.advance(Resources.secretWaitDelay);
    await host.until("the note", async () => SecretWaitsTests.notesOf(await host.messages.findAsync(replyId)) === 1);
    await host.engine.cancelAsync(new MessageIdParams(replyId));
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(replyId))?.status);
  }

  private static async savedValueAsync(host: CoreHost, hold: Promise<void>): Promise<string> {
    host.adapter.sharedServerUnavailable = () => null;
    host.adapter.savedSecretsUnavailable = () => null;
    const provider = await host.createProviderAsync();
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], ["SEARCH_KEY"], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));
    host.secrets.values.set(SecretWaitsTests.reference, "saved-value-7f3c9a1e");
    await host.sharedServers.setSecretAsync(new SharedMcpSecretSetParams(server.id, "SEARCH_KEY", SecretWaitsTests.reference));
    host.secrets.reads.length = 0;
    host.secrets.readHold = hold;
    return provider.id;
  }

  private static async sendAsync(host: CoreHost, providerId: string): Promise<string> {
    const chat = await host.createChatAsync();
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Hi", null, null),
      new RequestedSettings("fake", null, null, null, null), providerId));
    return Listed.at(sent.replies, 0).id;
  }

  private static waitOf(host: CoreHost): ISecretWait {
    const wait = host.adapter.lastListener?.secretWait;
    if (Object.isNullOrUndefined(wait))
      throw new Error("The turn has no wait for a secret.");
    return wait;
  }

  private static notesOf(message: Message | null): number {
    return message?.details.filter(t => t.text === SecretWaitsTests.note).length ?? 0;
  }
}
