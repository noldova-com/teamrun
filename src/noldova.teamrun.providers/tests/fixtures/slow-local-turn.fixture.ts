/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { HttpMcpServer } from "./http-mcp-server.fixture.js";
import { SharedChat } from "./shared-chat.fixture.js";

export class SlowLocalTurn {
  public static readonly heldPath: string = "/held";
  public static readonly waiting: string = "waiting";
  public static readonly missing: string = "The turn ended without the request it was to wait for.";
  private static readonly CHAT_PATH: string = "/v1/chat/completions";

  public static async waitForModelAsync(begins: boolean): Promise<readonly string[]> {
    await using chat = await SharedChat.startAsync({ text: "Done at last." });
    const control = Promise.withResolvers<string>();
    chat.server.beforeEnd = async (path, begin): Promise<void> => {
      if (path !== SlowLocalTurn.CHAT_PATH && path !== SlowLocalTurn.heldPath)
        return;
      if (begins)
        await begin();
      if (path === SlowLocalTurn.CHAT_PATH)
        control.resolve(SlowLocalTurn.failureOfFetchAsync(chat));
      await control.promise;
    };

    const result = await chat.runAsync([]);
    control.reject(new Error(SlowLocalTurn.missing));

    return [await control.promise, result.outcome, String(result.error ?? chat.listener.details.at(-1)?.text)];
  }

  public static async waitForToolAsync(isCalled: boolean): Promise<readonly string[]> {
    await using web = await HttpMcpServer.startAsync();
    await using chat = await SharedChat.startAsync(...isCalled ? [SharedChat.call("mcp__web__count")] : [], { text: "Counted." });
    const control = Promise.withResolvers<string>();
    chat.server.beforeEnd = async (path): Promise<void> => {
      if (path === SlowLocalTurn.heldPath)
        await control.promise;
    };
    web.heldMethod = "tools/call";
    web.onHeld = (): void => control.resolve(SlowLocalTurn.failureOfFetchAsync(chat));
    void control.promise.then(() => web.release(), () => undefined);

    const result = await chat.runAsync([web.definitionOf("web")], { mode: "allow-all" });
    control.reject(new Error(SlowLocalTurn.missing));

    return [await control.promise, result.outcome, chat.toldAt(1)];
  }

  private static async failureOfFetchAsync(chat: SharedChat): Promise<string> {
    process.stdout.write(`${SlowLocalTurn.waiting}\n`);
    return await fetch(`${chat.server.address}${SlowLocalTurn.heldPath}`).then(t => t.text()).catch((error: unknown) => String(error));
  }
}
