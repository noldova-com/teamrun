/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type SqlConnection, SqlQuery } from "@noldova/context.data.sql";
import { Resources } from "@noldova/teamrun.core";

export class StoredFacts {
  private static readonly SAVED: string = "SELECT m.id || ' ' || json_array(f.chatId, f.sequence, f.teammateId, f.endedAt, f.isFinished, f.hasUsage, f.hasAttachments, "
    + "f.hasPlan, f.hasSubAgent, f.hasRunningSubAgent, f.hasWrites) || ' ' || iif(t.rowid IS NULL, 'no entry', coalesce(t.text, '-')) AS line "
    + "FROM messages m LEFT JOIN messageFacts f ON f.messageId = m.id LEFT JOIN messageText t ON t.rowid = m.rowid ORDER BY m.chatId, m.sequence";
  private static readonly RUNNING: string = "@running";
  private static readonly RUNS_SUB_AGENT: string = "EXISTS (SELECT 1 FROM json_each(m.json, '$.details') d "
    + "WHERE json_extract(d.value, '$.kind') = 'SubAgent' AND json_extract(d.value, '$.payload.status') = 'Running')";
  private static readonly TOLD: string = "SELECT m.id || ' ' || json_array(m.chatId, m.sequence, "
    + `CASE WHEN (${Resources.formatFinishedReply("m")}) OR (${Resources.formatHasUsage("m")}) THEN json_extract(m.json, '$.teammateId') END, `
    + `CASE WHEN ${Resources.formatFinishedReply("m")} THEN json_extract(m.json, '$.endedAt') END, iif(${Resources.formatFinishedReply("m")}, 1, 0), `
    + `${Resources.formatHasUsage("m")}, ${Resources.formatHasAttachments("m")}, ${Resources.formatHasPlanDetail("m")}, ${Resources.formatHasSubAgent("m")}, `
    + `${StoredFacts.RUNNING}, ${Resources.formatHasWrites("m")}) || ' ' `
    + `|| iif(${Resources.formatSettled("m")}, coalesce(${Resources.formatMessageText("m")}, '-'), 'no entry') AS line FROM messages m ORDER BY m.chatId, m.sequence`;

  public static async readSavedAsync(connection: SqlConnection): Promise<string> {
    return StoredFacts.readAsync(connection, StoredFacts.SAVED);
  }

  public static async readToldByJsonAsync(connection: SqlConnection): Promise<string> {
    return StoredFacts.readAsync(connection, StoredFacts.TOLD.replace(StoredFacts.RUNNING, StoredFacts.RUNS_SUB_AGENT));
  }

  public static async readToldByIndexesAsync(connection: SqlConnection): Promise<string> {
    return StoredFacts.readAsync(connection, StoredFacts.TOLD.replace(StoredFacts.RUNNING, Resources.formatMayRunSubAgent("m")));
  }

  public static async countAsync(connection: SqlConnection): Promise<number> {
    return (await connection.queryAsync(new SqlQuery("SELECT count(*) AS count FROM messageFacts")))[0]?.readInteger("count") ?? -1;
  }

  public static async readFoldersAsync(connection: SqlConnection): Promise<string> {
    return StoredFacts.readAsync(connection, "SELECT messageId || ' ' || coalesce(json_extract(writtenFolders, '$.folders'), '-') AS line "
      + "FROM messageFacts ORDER BY chatId, sequence");
  }

  public static async forgetFoldersAsync(connection: SqlConnection): Promise<void> {
    await connection.executeAsync(new SqlQuery("UPDATE messageFacts SET writtenFolders = NULL"));
  }

  private static async readAsync(connection: SqlConnection, statement: string): Promise<string> {
    return (await connection.queryAsync(new SqlQuery(statement))).map(t => t.readString("line")).join("\n");
  }
}
