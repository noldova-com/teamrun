/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export const AntigravitySubAgentRecording: { readonly source: string; readonly ended: readonly JsonObject[]; readonly endedStopReason: string } = {
  "source": "Google's Antigravity CLI 1.5.28 (agy acp) over ACP on macOS x64, signed in, recorded 2026-12-11: one turn whose invoke_subagent started a research sub-agent that listed the working folder with a command it asked for in the parent session, as steps <sub-agent id>:call_<n>, while the parent waited with schedule and then reported, ending with end_turn; usage updates left out, the home folder and user renamed",
  "ended": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "agent_thought_chunk",
          "content": {
            "type": "text",
            "text": "Target directory inspection required to map existing file structures. Deploying a background exploration routine to gather file paths within the workspace.\n\n"
          },
          "messageId": "step-11"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "agent_thought_chunk",
          "content": {
            "type": "text",
            "text": "Workspace listing delegated to a subagent to map out the target directory contents. Halting tool execution to await the background response.\n\n"
          },
          "messageId": "step-11"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_5130878434616294013",
          "name": "invoke_subagent",
          "args": {
            "Prompt": "List all files and directories in the current folder (/tmp/agy-full-0PXlKA), including hidden files if any, and report the exact output back to me.",
            "Role": "Directory Lister",
            "TypeName": "research"
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run invoke_subagent",
          "rawInput": {
            "Prompt": "List all files and directories in the current folder (/tmp/agy-full-0PXlKA), including hidden files if any, and report the exact output back to me.",
            "Role": "Directory Lister",
            "TypeName": "research"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_5130878434616294013",
          "name": "invoke_subagent",
          "args": {
            "Prompt": "List all files and directories in the current folder (/tmp/agy-full-0PXlKA), including hidden files if any, and report the exact output back to me.",
            "Role": "Directory Lister",
            "TypeName": "research"
          },
          "status": "completed",
          "kind": "other",
          "title": "Run invoke_subagent",
          "rawInput": {
            "Prompt": "List all files and directories in the current folder (/tmp/agy-full-0PXlKA), including hidden files if any, and report the exact output back to me.",
            "Role": "Directory Lister",
            "TypeName": "research"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "e70299ec-d1e6-4a05-b9f1-fb372129f357:call_15727954147890523247",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la /tmp/agy-full-0PXlKA",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          },
          "status": "pending",
          "kind": "execute",
          "title": "ls -la /tmp/agy-full-0PXlKA",
          "rawInput": {
            "CommandLine": "ls -la /tmp/agy-full-0PXlKA",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          }
        }
      }
    },
    {
      "id": "permission-0",
      "method": "session/request_permission",
      "params": {
        "toolCall": {
          "sessionUpdate": "tool_call",
          "toolCallId": "e70299ec-d1e6-4a05-b9f1-fb372129f357:call_15727954147890523247",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la /tmp/agy-full-0PXlKA",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          },
          "status": "pending",
          "kind": "execute",
          "title": "ls -la /tmp/agy-full-0PXlKA",
          "rawInput": {
            "CommandLine": "ls -la /tmp/agy-full-0PXlKA",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          }
        },
        "options": [
          {
            "optionId": "allow",
            "name": "Allow",
            "kind": "allow_once"
          },
          {
            "optionId": "deny",
            "name": "Deny",
            "kind": "reject_once"
          }
        ]
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "e70299ec-d1e6-4a05-b9f1-fb372129f357:call_15727954147890523247",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la /tmp/agy-full-0PXlKA",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "ls -la /tmp/agy-full-0PXlKA",
          "rawInput": {
            "CommandLine": "ls -la /tmp/agy-full-0PXlKA",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "e70299ec-d1e6-4a05-b9f1-fb372129f357:call_15727954147890523247",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la /tmp/agy-full-0PXlKA",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          },
          "status": "completed",
          "kind": "execute",
          "title": "ls -la /tmp/agy-full-0PXlKA",
          "rawInput": {
            "CommandLine": "ls -la /tmp/agy-full-0PXlKA",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          },
          "rawOutput": {
            "output": "Command exited with code 0.\n\nCommand output:\ntotal 0\r\ndrwx------    2 person  wheel     64 Dec 10 17:36 .\r\ndrwxrwxrwt  366 root     wheel  11712 Dec 10 17:37 ..\r\n",
            "exit_code": 0
          },
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": "Command exited with code 0.\n\nCommand output:\ntotal 0\r\ndrwx------    2 person  wheel     64 Dec 10 17:36 .\r\ndrwxrwxrwt  366 root     wheel  11712 Dec 10 17:37 ..\r\n"
              }
            }
          ]
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "agent_thought_chunk",
          "content": {
            "type": "text",
            "text": "Evaluating execution resumption triggers regarding timeout scheduling versus terminating the turn directly. Pausing to reconsider whether a safety timer is actually necessary since ending the turn inherently yields control upon receiving the subagent message.\n\n"
          },
          "messageId": "step-13"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_4784538804339346066",
          "name": "schedule",
          "args": {
            "DurationSeconds": 60,
            "Prompt": "Timeout waiting for subagent e70299ec-d1e6-4a05-b9f1-fb372129f357",
            "TimerCondition": "e70299ec-d1e6-4a05-b9f1-fb372129f357"
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run schedule",
          "rawInput": {
            "DurationSeconds": 60,
            "Prompt": "Timeout waiting for subagent e70299ec-d1e6-4a05-b9f1-fb372129f357",
            "TimerCondition": "e70299ec-d1e6-4a05-b9f1-fb372129f357"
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
            "text": "I started a `research` subagent (`e70"
          },
          "messageId": "step-15"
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
            "text": "299ec-d1e6-4a05-b9f1-fb372"
          },
          "messageId": "step-15"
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
            "text": "129f357`) to list the files in `/tmp/agy-full-0PXlKA"
          },
          "messageId": "step-15"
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
            "text": "` and am waiting for its report."
          },
          "messageId": "step-15"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_4784538804339346066",
          "name": "schedule",
          "args": {
            "DurationSeconds": 60,
            "Prompt": "Timeout waiting for subagent e70299ec-d1e6-4a05-b9f1-fb372129f357",
            "TimerCondition": "e70299ec-d1e6-4a05-b9f1-fb372129f357"
          },
          "status": "completed",
          "kind": "other",
          "title": "Run schedule",
          "rawInput": {
            "DurationSeconds": 60,
            "Prompt": "Timeout waiting for subagent e70299ec-d1e6-4a05-b9f1-fb372129f357",
            "TimerCondition": "e70299ec-d1e6-4a05-b9f1-fb372129f357"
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
            "text": "\n\nThe subagent checked `/tmp/agy-full-0PXlKA` with"
          },
          "messageId": "step-17"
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
            "text": " `ls -la` and reported that the directory is empty (no files or subdirectories, hidden or otherwise):\n\n```\ntotal "
          },
          "messageId": "step-17"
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
            "text": "0\ndrwx------    2 person  wheel     64 Dec 10 17:3"
          },
          "messageId": "step-17"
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
            "text": "6 .\ndrwxrwxrwt  366 root     wheel  11712 Dec 10 "
          },
          "messageId": "step-17"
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
            "text": "17:37 ..\n```"
          },
          "messageId": "step-17"
        }
      }
    }
  ],
  "endedStopReason": "end_turn"
};
