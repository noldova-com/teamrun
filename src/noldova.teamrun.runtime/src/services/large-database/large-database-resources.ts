/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LargeChatShape } from "../../models/large-database/large-chat-shape.js";

export class LargeDatabaseResources {
  public static readonly moduleId: string = "teamrun";
  public static readonly sizeOption: string = "--gigabytes";
  public static readonly sizePattern: RegExp = /^\d{1,6}(?:\.\d{1,3})?$/u;
  public static readonly bytesPerGigabyte: number = 1_000_000_000;
  public static readonly usage: string = "Usage: npm run seed:large -- --gigabytes <size>, with a size above 0, such as 10 or 2.5; the smallest database it writes is about 1 GB.\n";
  public static readonly shapes: readonly LargeChatShape[] = [new LargeChatShape(10, 20, 1), new LargeChatShape(5, 250, 1), new LargeChatShape(1, 5000, 100)];
  public static readonly copiedTables: readonly string[] =
    ["chats", "messages", "messageFacts", "approvals", "backgroundTasks", "chatWakes", "pages", "pageVersions", "__changes"];
  public static readonly projects: number = 5;
  public static readonly days: number = 730;
  public static readonly millisecondsPerDay: number = 86_400_000;
  public static readonly dayLength: number = 10;
  public static readonly markLength: number = 12;
  public static readonly hexRadix: number = 16;
  public static readonly padding: string = "0";
  public static readonly sequenceDigits: number = 8;
  public static readonly writtenShare: number = 0.9;
  public static readonly progressSteps: number = 10;
  public static readonly roomFactor: number = 1.1;
  public static readonly templateBytesPerPair: number = 150_000;
  public static readonly nameColumn: string = "name";
  public static readonly typeColumn: string = "type";
  public static readonly keyColumn: string = "pk";
  public static readonly lastColumn: string = "last";
  public static readonly sizeColumn: string = "size";
  public static readonly integerType: string = "INTEGER";
  public static readonly textType: string = "TEXT";
  public static readonly columnSeparator: string = ", ";
  public static readonly selectColumns: string = "SELECT name, type, pk FROM pragma_table_info(?)";
  public static readonly selectSize: string = "SELECT page_count * page_size AS size FROM pragma_page_count(), pragma_page_size()";
  public static readonly messagesTable: string = "messages";
  public static readonly searchTable: string = "messageText";
  public static readonly searchColumns: string = "rowid, text";
  public static readonly copiedSearchText: string = `t.rowid + ?, ${LargeDatabaseResources.formatCopiedText("text")}`;
  public static readonly pageFileName: string = "page.html";
  public static readonly showPageTool: string = "teamrun_show_page";
  public static readonly pathArgument: string = "path";
  public static readonly titleArgument: string = "title";
  public static readonly idField: string = "id";
  public static readonly pageDeadlineMilliseconds: number = 30_000;
  public static readonly pageTitle: string = "Synthetic report";
  public static readonly pageRows: number = 1000;
  public static readonly attachmentInterval: number = 25;
  public static readonly approvalInterval: number = 10;
  public static readonly taskInterval: number = 10;
  public static readonly taskKind: string = "command";
  public static readonly wakeKind: string = "Command";
  public static readonly wakeState: string = "Delivered";
  public static readonly longReplyInterval: number = 25;
  public static readonly longReplySteps: number = 300;
  public static readonly largeDiffInterval: number = 100;
  public static readonly largeDiffLines: number = 24_000;
  public static readonly toolSteps: number = 3;
  public static readonly toolResultLines: number = 24;
  public static readonly commandKinds: number = 3;
  public static readonly commandTool: string = "Bash";
  public static readonly command: string = "npm test";
  public static readonly allowedLabel: string = "Allow once";
  public static readonly allowedDecision: string = "allow";
  public static readonly readTool: string = "Read";
  public static readonly updateKind: string = "update";
  public static readonly completedStatus: string = "completed";
  public static readonly diffText: string = "Changed a file";
  public static readonly reasoning: string = "Compares the earlier answer with the files before it changes one.";

  public static formatProjectFolder(index: number): string {
    return `large-database-${index + 1}`;
  }

  public static formatTitle(pairs: number, mark: string): string {
    return `${pairs * 2} messages ${mark}`;
  }

  public static formatMark(value: number): string {
    return value.toString(LargeDatabaseResources.hexRadix).padStart(LargeDatabaseResources.markLength, LargeDatabaseResources.padding);
  }

  public static formatMessageId(sequence: number, mark: string): string {
    return `${LargeDatabaseResources.formatSequence(sequence)}-0000-7000-8000-${mark}`;
  }

  public static formatApprovalId(sequence: number, mark: string): string {
    return `${LargeDatabaseResources.formatSequence(sequence)}-0000-7001-8000-${mark}`;
  }

  public static formatTaskId(sequence: number, mark: string): string {
    return `${LargeDatabaseResources.formatSequence(sequence)}-0000-7002-8000-${mark}`;
  }

  public static formatWakeId(sequence: number, mark: string): string {
    return `${LargeDatabaseResources.formatSequence(sequence)}-0000-7003-8000-${mark}`;
  }

  public static formatWake(id: string, chatId: string, messageId: string, taskId: string, createdAt: string): string {
    return JSON.stringify({
      id, kind: LargeDatabaseResources.wakeKind, chatId, sourceMessageId: messageId, watchedChatId: chatId, watchedIds: [taskId], state: LargeDatabaseResources.wakeState,
      text: LargeDatabaseResources.command, hop: null, turns: null, continued: [], createdAt
    });
  }

  public static templateBytesOf(shapes: readonly LargeChatShape[]): number {
    return shapes.reduce((total, t) => total + t.chats * t.pairs * LargeDatabaseResources.templateBytesPerPair, 0);
  }

  public static formatRequest(turn: number, mark: string): string {
    return `Request ${turn} of ${mark}: look at the measurements again and say what changed.`;
  }

  public static formatAnswer(turn: number): string {
    return Array.from({ length: 1 + turn % 6 }, (_, index) => `Part ${index + 1} of answer ${turn}. The reader stays on the same text while the rows around it are measured. `
      + "Short requests and long explanations take turns with code, tables and recorded steps. **This is synthetic content**, with `inline code` and enough words to wrap.").join("\n\n");
  }

  public static formatCommandOutput(turn: number, step: number): string {
    const lines = Array.from({ length: 10 + (turn * 7 + step * 13) % 40 }, (_, index) => `PASS check-${turn}-${step}-${index + 1}: synthetic output, not a test that ran`);
    return `$ ${LargeDatabaseResources.command}\n${lines.join("\n")}`;
  }

  public static formatToolResult(turn: number, step: number): string {
    return Array.from({ length: LargeDatabaseResources.toolResultLines }, (_, index) => `${index + 1}\texport const measured${turn}x${step}x${index} = read(${index * turn});`).join("\n");
  }

  public static formatDiff(turn: number): string {
    const length = turn % LargeDatabaseResources.largeDiffInterval === 0 ? LargeDatabaseResources.largeDiffLines : 20 + turn * 37 % 800;
    const lines = Array.from({ length }, (_, index) => `${index % 3 === 0 ? "-" : "+"}  const value${index} = compute(${turn}, ${index * 31 % 997}, "synthetic");`);
    return `@@ -1,${length} +1,${length} @@\n${lines.join("\n")}`;
  }

  public static formatPage(): string {
    const rows = Array.from({ length: LargeDatabaseResources.pageRows }, (_, index) => `<tr><td>${index + 1}</td><td>${index * 31 % 997}</td><td>A synthetic row of a synthetic report</td></tr>`);
    return `<!doctype html><title>${LargeDatabaseResources.pageTitle}</title><table>${rows.join("\n")}</table>`;
  }

  public static formatLastRow(table: string): string {
    return `SELECT COALESCE(MAX(rowid), 0) AS last FROM "${table}"`;
  }

  public static formatCopiedColumn(column: string): string {
    return `"${column}"`;
  }

  public static formatCopiedText(column: string): string {
    return `replace(replace(replace(t."${column}", n.chatMark, n.newChatMark), n.pageMark, n.newPageMark), n.day, n.newDay)`;
  }

  public static formatCopiedValue(column: string): string {
    return `t."${column}"`;
  }

  public static formatCopy(table: string, columns: string, values: string): string {
    return `INSERT INTO "${table}" (${columns}) SELECT ${values} FROM "${table}" t CROSS JOIN (SELECT ? AS chatMark, ? AS newChatMark, ? AS pageMark, ? AS newPageMark, `
      + "? AS day, ? AS newDay) n WHERE t.rowid > ? AND t.rowid <= ? ORDER BY t.rowid";
  }

  public static formatExisting(file: string): string {
    return `${file} already exists; name a data folder without a TeamRun database.`;
  }

  public static formatNoRoom(needed: number, free: number): string {
    return `The database needs ${LargeDatabaseResources.formatGigabytes(needed)} GB on the disk, and ${LargeDatabaseResources.formatGigabytes(free)} GB is free.`;
  }

  public static formatProgress(bytes: number, milliseconds: number): string {
    return `${LargeDatabaseResources.formatGigabytes(bytes)} GB after ${Math.round(milliseconds / 1000)} s\n`;
  }

  public static formatSeeded(file: string, bytes: number, chats: number, milliseconds: number): string {
    return `Wrote ${file}: ${LargeDatabaseResources.formatGigabytes(bytes)} GB with ${chats} chats in ${Math.round(milliseconds / 1000)} s.\n`;
  }

  private static formatGigabytes(bytes: number): string {
    return (bytes / LargeDatabaseResources.bytesPerGigabyte).toFixed(2);
  }

  private static formatSequence(sequence: number): string {
    return sequence.toString(LargeDatabaseResources.hexRadix).padStart(LargeDatabaseResources.sequenceDigits, LargeDatabaseResources.padding);
  }
}
