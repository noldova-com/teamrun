/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { MessageReadCheck } from "../message-read-check.ts";
import { CheckRepository } from "./fixtures/check-repository.fixture.ts";
import type { CheckRun } from "./fixtures/check-run.fixture.ts";

const CORE = "src/noldova.teamrun.core/src";
const READER = `${CORE}/services/reader.ts`;
const RESOURCES = `export class Resources {
  public static readonly selectOne: string = "SELECT json FROM messages WHERE id = ?";
  public static readonly selectTwice: string = \`\${Resources.selectOne} UNION ALL \${Resources.selectOne}\`;
  public static readonly selectIndexStepRows: string = "SELECT rowid FROM messages";
  public static readonly selectChat: string = "SELECT json FROM chats";

  public static formatPage(order: string): string {
    return \`SELECT json FROM messages ORDER BY \${order}\`;
  }
}
`;

const repositories: CheckRepository[] = [];

const runAsync = async (sources: Readonly<Record<string, string>>): Promise<CheckRun> => {
  const repository = await CheckRepository.createAsync(sources);
  repositories.push(repository);
  return await repository.runAsync(new MessageReadCheck(repository.root, repository.files));
};

const findingAt = (place: string): string => `${place}: reads or writes the messages table outside MessageTable`;

describe("MessageReadCheck", () => {
  afterEach(async () => {
    await Promise.all(repositories.splice(0).map(async t => await t.removeAsync()));
  });

  it("lets a statement on messages into a MessageQuery, other tables' statements anywhere, and the table's own file do what it needs", async () => {
    const { passed, lines } = await runAsync({
      [`${CORE}/resources.ts`]: RESOURCES,
      [`${CORE}/services/messages/message-table.ts`]: "connection.queryAsync(new SqlQuery(Resources.selectOne));\n",
      [READER]: "table.queryAsync(new MessageQuery(Resources.selectOne, [format(id)], MessageReach.ofMessage(id)));\n"
        + "table.queryAsync(new MessageQuery(isPage\n  ? Resources.formatPage(\"id\") : Resources.selectTwice, [], MessageReach.all));\n"
        + "table.queryAsync(MessageQuery.ofPage(Resources.selectTwice, id, null, 1));\nconnection.queryAsync(new SqlQuery(Resources.selectChat));\n"
    });

    assert.deepEqual(lines, ["Checked 3 source files for 4 statements on the messages table."]);
    assert.equal(passed, true);
  });

  it("refuses a statement that reads messages, one made from it, a kept one and SQL of one's own outside a MessageQuery, in every package", async () => {
    const { passed, lines } = await runAsync({
      [`${CORE}/resources.ts`]: RESOURCES,
      [READER]: "table.queryAsync(new MessageQuery(Resources.selectOne, [], MessageReach.none));\nconnection.queryAsync(new SqlQuery(Resources.selectTwice));\n"
        + "const kept = Resources.formatPage(\"id\");\n",
      "src/noldova.teamrun.runtime/src/reader.ts": "\nconst sql = \"SELECT json FROM messages\";\nconst other = CoreResources.selectOne;\n"
    });

    assert.equal(passed, false);
    assert.deepEqual(lines, [findingAt(`${READER}:2`), findingAt(`${READER}:3`), findingAt("src/noldova.teamrun.runtime/src/reader.ts:2"),
      findingAt("src/noldova.teamrun.runtime/src/reader.ts:3"), "Checked 3 source files for 4 statements on the messages table."]);
  });

  it("refuses a statement however its keywords and the table's name are written, and lets a file or a table of a like name pass", async () => {
    const written = ["select json from messages where id = ?", "SELECT json FROM main.messages", 'Select json From \\"main\\".\\"messages\\"', "SELECT json FROM [messages]",
      "SELECT c.id FROM chats c join Messages m", "insert into main . messages (id) VALUES (?)", "update MESSAGES SET json = ?"];
    const direct = await runAsync({ [`${CORE}/resources.ts`]: RESOURCES, [READER]: written.map(t => `const sql = "${t}";\n`).join("") });
    const named = await runAsync({
      [`${CORE}/resources.ts`]: `export class Resources {\n${written.map((t, index) => `  public static readonly statement${index}: string = "${t}";\n`).join("")}}\n`,
      [READER]: written.map((_, index) => `const sql = Resources.statement${index};\n`).join("")
    });
    const passing = await runAsync({
      [`${CORE}/resources.ts`]: RESOURCES,
      [READER]: "import { Reader } from \"messages.reader.js\";\nconst sql = \"SELECT json FROM waitingMessages\";\nconst other = \"SELECT json FROM main.messagesRead\";\n"
    });

    const expected = written.map((_, index) => findingAt(`${READER}:${index + 1}`));
    assert.deepEqual(direct.lines, [...expected, "Checked 2 source files for 4 statements on the messages table."]);
    assert.deepEqual(named.lines, [...expected, `Checked 2 source files for ${written.length} statements on the messages table.`]);
    assert.deepEqual(passing.lines, ["Checked 2 source files for 4 statements on the messages table."]);
    assert.equal(passing.passed, true);
  });

  it("allows a listed statement only in the file it's listed for", async () => {
    const source = "connection.queryAsync(new SqlQuery(Resources.selectIndexStepRows));\n";
    const { passed, lines } = await runAsync({ [`${CORE}/resources.ts`]: RESOURCES, [`${CORE}/services/search-index-rebuild.ts`]: source, [READER]: source });
    const migration = `${CORE}/models/migrations/held-replies-migration.ts`;
    const moving = "for (const statement of Resources.moveHeldReplies)\n  builder.executeSql(statement);\n";
    const moved = await runAsync({
      [`${CORE}/resources.ts`]: "export class Resources {\n"
        + "  public static readonly moveHeldReplies: readonly string[] = [\"UPDATE messages SET sequence = 0\"];\n"
        + "  public static readonly selectOne: string = \"SELECT json FROM messages\";\n}\n",
      [migration]: `${moving}builder.executeSql(Resources.selectOne);\n`,
      [READER]: moving
    });

    assert.equal(passed, false);
    assert.deepEqual(lines, [findingAt(`${READER}:1`), "Checked 3 source files for 4 statements on the messages table."]);
    assert.deepEqual(moved.lines, [findingAt(`${migration}:3`), findingAt(`${READER}:1`), "Checked 3 source files for 2 statements on the messages table."]);
  });

  it("fails when it finds no statement on messages, so a moved file can't turn it off", async () => {
    const gone = await runAsync({ [READER]: "export const value = 1;\n" });
    const empty = await runAsync({ [`${CORE}/resources.ts`]: "export class Resources {\n  public static readonly selectChat: string = \"SELECT json FROM chats\";\n}\n" });

    assert.equal(gone.passed, false);
    assert.equal(empty.passed, false);
    assert.deepEqual([...gone.lines, ...empty.lines], Array(2).fill(`Found no statement on the messages table in ${CORE}/resources.ts, so the check read nothing.`));
  });
});
