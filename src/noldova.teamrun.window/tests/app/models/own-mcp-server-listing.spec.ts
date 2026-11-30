/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OwnMcpServer, OwnMcpServerState } from "@noldova/teamrun.protocol";

import { OwnMcpServerListing } from "../../../src/app/models/own-mcp-server-listing";

describe("OwnMcpServerListing", () => {
  it("keeps a profile's servers, or why they couldn't be read, and is offered by default", () => {
    const servers = [new OwnMcpServer("node_repl", OwnMcpServerState.Enabled)];
    const listing = new OwnMcpServerListing("D:/profiles/codex", servers);

    expect([listing.profileDir, listing.servers, listing.error, listing.isOffered]).toEqual(["D:/profiles/codex", servers, null, true]);
  });

  it("is reading only while offered with neither servers nor an error", () => {
    expect([new OwnMcpServerListing("D:/p"), new OwnMcpServerListing("D:/p", []), new OwnMcpServerListing("D:/p", null, "No access."),
      new OwnMcpServerListing("D:/p", null, null, false)].map(t => t.isReading)).toEqual([true, false, false, false]);
  });
});
