/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Chat, OrganizationChat } from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { SendOrderService } from "../../../src/app/services/send-order.service";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("SendOrderService", () => {
  const listed = new Chat("org-alice", null, "Organization · Alice", SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [],
    false, false, null, new OrganizationChat("my-organization", "alice"));
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let order: SendOrderService;

  beforeEach(() => {
    context = SampleData.createContext();
    store = ChatStoreService.of(context);
    vi.spyOn(store, "conversation").mockImplementation(t => t === listed.id ? listed : null);
    order = SendOrderService.of(store);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    ChatStoreService.release(context);
  });

  it("is the same for every view of one store", () => {
    expect(SendOrderService.of(store)).toBe(order);
  });

  it("puts a place behind the last one of the same chat alone, and forgets the chat once every place is left", async () => {
    const first = order.reserve("c1");
    const second = order.reserve("c1");
    const other = order.reserve("c2");

    first.leave();
    await second.earlier;
    const third = order.reserve("c1");
    second.leave();
    third.leave();
    await third.left;
    await Promise.resolve();

    expect([first.earlier, second.earlier === first.left, other.earlier, third.earlier === second.left, order.reserve("c1").earlier])
      .toEqual([null, true, null, true, null]);
  });

  it("counts a teammate's Organization chat as one, reserved by its teammate, by its listed chat or by the chat just opened", () => {
    const group = order.reserveOf("my-organization", "alice");
    const chat = order.reserve("org-alice");
    const unlisted = order.reserve("org-bob");
    order.noteOpened("org-bob", "my-organization", "bob");

    expect([chat.earlier === group.left, unlisted.earlier, order.reserveOf("my-organization", "bob").earlier]).toEqual([true, null, null]);
    expect(order.reserve("org-bob").earlier).not.toBeNull();
  });
});
