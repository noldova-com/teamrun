/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { SendFailureService } from "../../../src/app/services/send-failure.service";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("SendFailureService", () => {
  it("keeps each chat's last failure for every view of one store until it is cleared", () => {
    const context = SampleData.createContext();
    const store = ChatStoreService.of(context);
    const failures = SendFailureService.of(store);

    failures.note("c1", "Not read.");
    failures.note("c1", "Not allowed.");
    failures.note("c2", "Not read.");
    const noted = ["c1", "c2", "c3"].map(t => SendFailureService.of(store).failureOf(t));
    failures.clear("c1");

    expect([noted, ["c1", "c2"].map(t => failures.failureOf(t))]).toEqual([["Not allowed.", "Not read.", null], [null, "Not read."]]);
    ChatStoreService.release(context);
  });
});
