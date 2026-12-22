/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export const GrokMovedCommandRecording: { readonly source: string; readonly running: readonly JsonObject[]; readonly moved: readonly JsonObject[] } = {
  "source": "Grok 1.0.116, one turn whose 15-second command moved to the background through x.ai/terminal/background after 3 seconds, recorded 2026-12-22",
  "running": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "CALL",
          "title": "run_terminal_command",
          "rawInput": {
            "command": "sleep 15; echo done",
            "description": "probe"
          },
          "_meta": {
            "x.ai/tool": {
              "version": 1,
              "name": "run_terminal_command",
              "kind": "execute",
              "namespace": "grok_build",
              "label": "Run Command",
              "read_only": false
            }
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "CALL",
          "kind": "execute",
          "title": "Execute `sleep 15; echo done`",
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": "probe"
              }
            }
          ],
          "locations": [],
          "rawInput": {
            "variant": "Bash",
            "command": "sleep 15; echo done",
            "description": "probe",
            "is_background": false
          },
          "_meta": {
            "x.ai/tool": {
              "version": 1,
              "name": "run_terminal_command",
              "kind": "execute",
              "namespace": "grok_build",
              "label": "Run Command",
              "read_only": false,
              "input": {
                "command": "sleep 15; echo done",
                "description": "probe"
              }
            }
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "CALL",
          "status": "in_progress",
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": ""
              }
            }
          ],
          "rawOutput": {
            "type": "Bash",
            "output": [],
            "output_for_prompt": "",
            "exit_code": 0,
            "command": "sleep 15; echo done",
            "truncated": false,
            "signal": null,
            "timed_out": false,
            "description": null,
            "current_dir": "/work",
            "output_file": "",
            "total_bytes": 0
          }
        }
      }
    }
  ],
  "moved": [
    {
      "method": "_x.ai/task_backgrounded",
      "params": {
        "update": {
          "sessionUpdate": "task_backgrounded",
          "tool_call_id": "CALL",
          "task_id": "CALL",
          "command": "sleep 15; echo done",
          "cwd": "/work",
          "output_file": "/home/person/.grok/sessions/%2Fwork/SESSION/terminal/CALL.log",
          "description": "probe",
          "background_reason": "user_request"
        }
      }
    },
    {
      "method": "_x.ai/session_notification",
      "params": {
        "update": {
          "sessionUpdate": "background_tasks",
          "tasks": [
            {
              "task_id": "CALL",
              "command": "sleep 15; echo done",
              "description": "probe",
              "cwd": "/work",
              "kind": "bash",
              "status": "running",
              "started_at": "2026-12-22T02:16:56.345822219+00:00",
              "output_file": "/home/person/.grok/sessions/%2Fwork/SESSION/terminal/CALL.log"
            }
          ]
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "CALL",
          "status": "completed",
          "title": "[bg] sleep 15; echo done (call_pro)",
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": "User moved command \"sleep 15; echo done\" to background. Process is still running."
              }
            }
          ],
          "rawOutput": {
            "type": "BackgroundTaskStarted",
            "task_id": "CALL",
            "task_type": "bash",
            "output_file": "/home/person/.grok/sessions/%2Fwork/SESSION/terminal/CALL.log",
            "status": "running",
            "command": "sleep 15; echo done",
            "summary": "User moved command \"sleep 15; echo done\" to background. Process is still running.",
            "retrieval_hint": "Use get_command_or_subagent_output with task_ids=[\"CALL\"] when you need the output. To stop it, use kill_command_or_subagent with task_id=\"CALL\".",
            "pid": 0
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "agent_message_chunk",
          "content": {
            "type": "text",
            "text": "WENT-ON"
          }
        }
      }
    },
    {
      "method": "_x.ai/session_notification",
      "params": {
        "update": {
          "sessionUpdate": "turn_completed",
          "prompt_id": "PROMPT",
          "stop_reason": "end_turn",
          "usage": {
            "inputTokens": 20,
            "outputTokens": 10,
            "totalTokens": 30,
            "cachedReadTokens": 0,
            "cacheCreationTokens": 0,
            "reasoningTokens": 0,
            "modelCalls": 2,
            "apiDurationMs": 4,
            "modelUsage": {
              "fake": {
                "inputTokens": 20,
                "outputTokens": 10,
                "totalTokens": 30,
                "cachedReadTokens": 0,
                "cacheCreationTokens": 0,
                "reasoningTokens": 0,
                "modelCalls": 2,
                "apiDurationMs": 4
              }
            },
            "numTurns": 2
          },
          "elapsed_ms": 2732
        }
      }
    }
  ]
};
