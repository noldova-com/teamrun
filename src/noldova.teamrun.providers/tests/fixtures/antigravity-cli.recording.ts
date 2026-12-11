/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export const AntigravityCliRecording: {
  readonly source: string;
  readonly initialize: JsonObject;
  readonly sessionNew: JsonObject;
  readonly sessionList: JsonObject;
  readonly signedOut: JsonObject;
  readonly write: readonly JsonObject[];
  readonly writeStopReason: string;
  readonly denied: readonly JsonObject[];
  readonly deniedStopReason: string;
  readonly cancelled: readonly JsonObject[];
  readonly cancelledStopReason: string;
  readonly mcp: readonly JsonObject[];
  readonly mcpStopReason: string;
  readonly question: readonly JsonObject[];
  readonly questionStopReason: string;
  readonly subAgent: readonly JsonObject[];
  readonly subAgentStopReason: string;
  readonly subAgentCancelled: readonly JsonObject[];
  readonly subAgentCancelledStopReason: string;
  readonly subAgentFailed: readonly JsonObject[];
  readonly subAgentFailedStopReason: string;
  readonly questionAnswered: readonly JsonObject[];
  readonly questionAnsweredStopReason: string;
} = {
  "source": "Antigravity CLI 1.5.28 (agy acp, macOS, x64), live, signed in with a Google account, recorded 2026-12-10: initialize, session/new,"
    + " session/list; the error session/list, session/load and session/new each answered after logout, the same in a new process and with a"
    + " fresh --gemini-dir; and the agent's messages in six turns: a file write allowed, a command denied, a command cancelled, an MCP call to a"
    + " probe server allowed, a question dismissed and a sub-agent whose command was allowed; then three more: a sub-agent cancelled while its"
    + " command ran, a sub-agent of an unknown type that failed, and a question answered Blue; paths and the account name replaced",
  "initialize": {
    "protocolVersion": 1,
    "agentCapabilities": {
      "loadSession": true,
      "load_session": true,
      "promptCapabilities": {
        "image": true,
        "audio": true,
        "embeddedContext": true
      },
      "sessionCapabilities": {
        "resume": {},
        "close": {},
        "load": {},
        "list": {},
        "additionalDirectories": {},
        "fork": {}
      },
      "session_capabilities": {
        "resume": {},
        "close": {},
        "load": {},
        "list": {},
        "additionalDirectories": {},
        "fork": {}
      },
      "mcpCapabilities": {
        "http": true
      },
      "mcp_capabilities": {
        "http": true
      },
      "auth": {
        "logout": {}
      },
      "_meta": {
        "antigravity": {
          "tier": true,
          "systemPrompt": {
            "append": true
          },
          "autoReview": true
        }
      }
    },
    "agentInfo": {
      "name": "Antigravity ACP Server",
      "version": "1.5.28"
    },
    "authMethods": [
      {
        "id": "oauth-personal",
        "name": "Log in with Google",
        "description": "Log in with your Google account"
      },
      {
        "id": "oauth-business",
        "name": "Log in with Gemini Enterprise",
        "description": "Log in with your Gemini Enterprise account"
      },
      {
        "id": "gemini-api-key",
        "name": "Gemini API key",
        "description": "Use an API key with Gemini Developer API"
      },
      {
        "id": "agent-platform",
        "name": "Gemini Enterprise Agent Platform",
        "description": "Use Gemini Enterprise Agent Platform (formerly Vertex AI) with Application Default Credentials"
      }
    ]
  },
  "sessionNew": {
    "sessionId": "384fcff1-93df-4310-aee3-556e9f71b4a6",
    "models": {
      "availableModels": [
        {
          "modelId": "gemini-4-hydrogen-high",
          "name": "Gemini 4 Hydrogen (High)"
        },
        {
          "modelId": "gemini-4-hydrogen-xhigh",
          "name": "Gemini 4 Hydrogen (XHigh)"
        },
        {
          "modelId": "gemini-4-hydrogen-medium",
          "name": "Gemini 4 Hydrogen (Medium)"
        },
        {
          "modelId": "gemini-4-hydrogen-low",
          "name": "Gemini 4 Hydrogen (Low)"
        }
      ],
      "currentModelId": "gemini-4-hydrogen-high"
    },
    "modes": {
      "currentModeId": "default",
      "availableModes": [
        {
          "id": "default",
          "name": "Default",
          "description": "Ask before edits and commands, per your permission settings."
        },
        {
          "id": "accept-edits",
          "name": "Accept edits",
          "description": "Approve file edits in the workspace without asking."
        },
        {
          "id": "auto",
          "name": "Auto",
          "description": "Approve edits and safe commands; ask before irreversible actions."
        },
        {
          "id": "plan",
          "name": "Plan",
          "description": "Plan carefully before executing a task."
        }
      ]
    },
    "configOptions": [
      {
        "id": "model",
        "name": "Model",
        "category": "model",
        "type": "select",
        "currentValue": "gemini-4-hydrogen",
        "options": [
          {
            "value": "gemini-4-hydrogen",
            "name": "Gemini 4 Hydrogen"
          }
        ]
      },
      {
        "id": "thought_level",
        "name": "Thinking Level",
        "category": "thought_level",
        "type": "select",
        "currentValue": "high",
        "options": [
          {
            "value": "low",
            "name": "Low"
          },
          {
            "value": "medium",
            "name": "Medium"
          },
          {
            "value": "high",
            "name": "High"
          },
          {
            "value": "xhigh",
            "name": "Extra"
          }
        ]
      },
      {
        "id": "mode",
        "name": "Mode",
        "category": "mode",
        "type": "select",
        "currentValue": "default",
        "options": [
          {
            "value": "default",
            "name": "Default",
            "description": "Ask before edits and commands, per your permission settings."
          },
          {
            "value": "accept-edits",
            "name": "Accept edits",
            "description": "Approve file edits in the workspace without asking."
          },
          {
            "value": "auto",
            "name": "Auto",
            "description": "Approve edits and safe commands; ask before irreversible actions."
          },
          {
            "value": "plan",
            "name": "Plan",
            "description": "Plan carefully before executing a task."
          }
        ]
      }
    ],
    "_meta": {
      "antigravity": {
        "tier": {
          "name": "Antigravity Starter Quota",
          "id": "free-tier",
          "upgradeUri": "https://antigravity.google/g1-upgrade"
        }
      }
    }
  },
  "sessionList": {
    "sessions": [
      {
        "sessionId": "37724141-7c32-4d5c-82ec-9497d550a287",
        "cwd": "/tmp/project",
        "title": "Call Echo Tool In Probe MCP",
        "updatedAt": "2026-12-11T01:37:21Z"
      },
      {
        "sessionId": "a24dcb29-42ff-4728-ae6e-8b2ea0932154",
        "cwd": "/tmp/project",
        "title": "Request to Reply Pong",
        "updatedAt": "2026-12-11T01:36:44Z"
      }
    ]
  },
  "signedOut": {
    "code": -32000,
    "message": "Authentication required"
  },
  "write": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "agent_thought_chunk",
          "content": {
            "type": "text",
            "text": "Target path resolves to the current command working directory. Preparing file creation with the specified content.\n\n"
          },
          "messageId": "step-3"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 10306,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_1048318647159021500",
          "name": "write_file",
          "args": {
            "Content": "hello",
            "Overwrite": true,
            "Path": "/tmp/project/probe.txt"
          },
          "status": "in_progress",
          "kind": "edit",
          "title": "File ../../../tmp/project/probe.txt",
          "locations": [
            {
              "path": "/tmp/project/probe.txt"
            }
          ],
          "rawInput": {
            "Content": "hello",
            "Overwrite": true,
            "Path": "/tmp/project/probe.txt"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_1048318647159021500",
          "name": "write_file",
          "args": {
            "Content": "hello",
            "Overwrite": true,
            "Path": "/tmp/project/probe.txt"
          },
          "status": "pending",
          "kind": "edit",
          "title": "File ../../../private/tmp/project/probe.txt",
          "locations": [
            {
              "path": "/private/tmp/project/probe.txt"
            }
          ],
          "rawInput": {
            "Content": "hello",
            "Overwrite": true,
            "Path": "/tmp/project/probe.txt"
          }
        }
      }
    },
    {
      "method": "session/request_permission",
      "params": {
        "toolCall": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_1048318647159021500",
          "name": "write_file",
          "args": {
            "Content": "hello",
            "Overwrite": true,
            "Path": "/tmp/project/probe.txt"
          },
          "status": "pending",
          "kind": "edit",
          "title": "File ../../../private/tmp/project/probe.txt",
          "locations": [
            {
              "path": "/private/tmp/project/probe.txt"
            }
          ],
          "rawInput": {
            "Content": "hello",
            "Overwrite": true,
            "Path": "/tmp/project/probe.txt"
          },
          "content": [
            {
              "type": "diff",
              "path": "/tmp/project/probe.txt",
              "newText": "hello"
            }
          ]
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
      },
      "id": "1"
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_1048318647159021500",
          "name": "write_file",
          "args": {
            "Content": "hello",
            "Overwrite": true,
            "Path": "/tmp/project/probe.txt"
          },
          "status": "in_progress",
          "kind": "edit",
          "title": "File ../../../tmp/project/probe.txt",
          "locations": [
            {
              "path": "/tmp/project/probe.txt"
            }
          ],
          "rawInput": {
            "Content": "hello",
            "Overwrite": true,
            "Path": "/tmp/project/probe.txt"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_1048318647159021500",
          "name": "write_file",
          "args": {
            "Content": "hello",
            "Overwrite": true,
            "Path": "/tmp/project/probe.txt"
          },
          "status": "completed",
          "kind": "edit",
          "title": "File ../../../tmp/project/probe.txt",
          "locations": [
            {
              "path": "/tmp/project/probe.txt"
            }
          ],
          "rawInput": {
            "Content": "hello",
            "Overwrite": true,
            "Path": "/tmp/project/probe.txt"
          },
          "rawOutput": {},
          "content": [
            {
              "type": "diff",
              "path": "/tmp/project/probe.txt",
              "newText": "hello"
            }
          ]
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
            "text": "Created [probe.txt"
          },
          "messageId": "step-5"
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
            "text": "](file:///tmp/project/probe.txt) containing `hello`."
          },
          "messageId": "step-5"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 10399,
          "size": 1048576
        }
      }
    }
  ],
  "writeStopReason": "end_turn",
  "denied": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 10567,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_9633470905488066378",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "ls -la",
          "rawInput": {
            "CommandLine": "ls -la",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_9633470905488066378",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents"
          },
          "status": "pending",
          "kind": "execute",
          "title": "ls -la",
          "rawInput": {
            "CommandLine": "ls -la",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents"
          }
        }
      }
    },
    {
      "method": "session/request_permission",
      "params": {
        "toolCall": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_9633470905488066378",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents"
          },
          "status": "pending",
          "kind": "execute",
          "title": "ls -la",
          "rawInput": {
            "CommandLine": "ls -la",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents"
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
      },
      "id": "2"
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_9633470905488066378",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "ls -la",
          "rawInput": {
            "CommandLine": "ls -la",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_9633470905488066378",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents"
          },
          "status": "failed",
          "kind": "execute",
          "title": "ls -la",
          "rawInput": {
            "CommandLine": "ls -la",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents"
          },
          "rawOutput": "permission check failed for unsandboxed \"ls -la\": user denied permission to run command:\nls -la\nDo not attempt to circumvent this denial by rephrasing the command, using alternative tools/scripts (e.g. python, sh, curl), or accessing the same target resource. Proceed without performing this action.",
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": "permission check failed for unsandboxed \"ls -la\": user denied permission to run command:\nls -la\nDo not attempt to circumvent this denial by rephrasing the command, using alternative tools/scripts (e.g. python, sh, curl), or accessing the same target resource. Proceed without performing this action."
              }
            }
          ]
        }
      }
    }
  ],
  "deniedStopReason": "end_turn",
  "cancelled": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "agent_thought_chunk",
          "content": {
            "type": "text",
            "text": "Previous execution attempts failed due to strict permission denials on system commands. Evaluating whether the newly requested delayed execution command faces similar sandbox restrictions or if execution parameters require adjustment.\n\n"
          },
          "messageId": "step-10"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 11116,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_2682448719974726450",
          "name": "run_command",
          "args": {
            "CommandLine": "sleep 90 && echo finished",
            "NotificationTimeoutSeconds": 120,
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "Run sleep and echo command"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "sleep 90 && echo finished",
          "rawInput": {
            "CommandLine": "sleep 90 && echo finished",
            "NotificationTimeoutSeconds": 120,
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "Run sleep and echo command"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_2682448719974726450",
          "name": "run_command",
          "args": {
            "CommandLine": "sleep 90 && echo finished",
            "NotificationTimeoutSeconds": 120,
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "Run sleep and echo command"
          },
          "status": "pending",
          "kind": "execute",
          "title": "sleep 90 && echo finished",
          "rawInput": {
            "CommandLine": "sleep 90 && echo finished",
            "NotificationTimeoutSeconds": 120,
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "Run sleep and echo command"
          }
        }
      }
    },
    {
      "method": "session/request_permission",
      "params": {
        "toolCall": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_2682448719974726450",
          "name": "run_command",
          "args": {
            "CommandLine": "sleep 90 && echo finished",
            "NotificationTimeoutSeconds": 120,
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "Run sleep and echo command"
          },
          "status": "pending",
          "kind": "execute",
          "title": "sleep 90 && echo finished",
          "rawInput": {
            "CommandLine": "sleep 90 && echo finished",
            "NotificationTimeoutSeconds": 120,
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "Run sleep and echo command"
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
      },
      "id": "3"
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_2682448719974726450",
          "name": "run_command",
          "args": {
            "CommandLine": "sleep 90 && echo finished",
            "NotificationTimeoutSeconds": 120,
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "Run sleep and echo command"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "sleep 90 && echo finished",
          "rawInput": {
            "CommandLine": "sleep 90 && echo finished",
            "NotificationTimeoutSeconds": 120,
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "Run sleep and echo command"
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
            "text": "I launched `sleep 90 && echo finished` in the background and will wait for it to"
          },
          "messageId": "step-12"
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
            "text": " finish. (Note: the earlier `ls -la` command was denied permission.)"
          },
          "messageId": "step-12"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 11513,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_2682448719974726450",
          "name": "run_command",
          "status": "failed",
          "title": "sleep 90 && echo finished"
        }
      }
    }
  ],
  "cancelledStopReason": "cancelled",
  "mcp": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "available_commands_update",
          "availableCommands": [
            {
              "name": "goal",
              "description": "Run until the specified goal is completely finished."
            },
            {
              "name": "compact",
              "description": "Compact the conversation now (summarize history to free up the context window)."
            },
            {
              "name": "schedule",
              "description": "Run an instruction on a recurring schedule or as a one-time timer."
            },
            {
              "name": "browser",
              "description": "Invoke a browser agent for web tasks."
            },
            {
              "name": "plan",
              "description": "Plan carefully before executing a task."
            },
            {
              "name": "grill-me",
              "description": "Interview me to align on a plan."
            },
            {
              "name": "learn",
              "description": "Reflect on recent successes or corrections to capture reusable skills or rules."
            },
            {
              "name": "agy-customizations",
              "description": "Comprehensive guide and reference for the Antigravity Customization System. Use to explain how customizations work, their loading priority, discovery mechanisms, and to guide the creation of skills, rules, plugins, hooks, and MCP servers."
            },
            {
              "name": "antigravity-guide",
              "description": "Provides a comprehensive guide, quick reference, and sitemap for Google Antigravity (AGY), including the Antigravity CLI (agy), Antigravity 2.0, Antigravity IDE, Python SDK, slash commands, keybindings, and customizations (skills, rules, MCP, sidecars). Activate this skill when the user asks questions about how to use, configure, or customize Antigravity, AGY, the agy CLI, the Antigravity IDE, or Antigravity 2.0."
            },
            {
              "name": "run-workflow",
              "description": "How to write and run a dynamic workflow script with the `run_workflow` tool: a Python script that orchestrates many agents with `agent`, `parallel`, `pipeline`, and `phase`. Use when a task splits into many independent or staged pieces of agent work (fan out over files, modules, bugs, or review angles, then aggregate), or when the user asks for a workflow. Don't use for a single delegated task (use a subagent) or for legacy workflow files (see migrate-workflows)."
            },
            {
              "name": "swarm",
              "description": "(Preview & Quota Heavy) Run a swarm: several agents working in parallel on one task, each in its own conversation, collaborating through a shared message board. Use when the work splits into pieces that can be done at the same time, or when a second pair of eyes should check the first pair's work."
            }
          ]
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 0,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "session_info_update",
          "title": "Call Echo Tool In Probe MCP"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 10417,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_18157872622280999974",
          "name": "read_file",
          "args": {
            "Path": "/Users/someone/.gemini/antigravity-cli/mcp/probe/echo.json"
          },
          "status": "in_progress",
          "kind": "read",
          "title": "File ../.gemini/antigravity-cli/mcp/probe/echo.json",
          "locations": [
            {
              "path": "/Users/someone/.gemini/antigravity-cli/mcp/probe/echo.json"
            }
          ],
          "rawInput": {
            "Path": "/Users/someone/.gemini/antigravity-cli/mcp/probe/echo.json"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_18157872622280999974",
          "name": "read_file",
          "args": {
            "Path": "/Users/someone/.gemini/antigravity-cli/mcp/probe/echo.json"
          },
          "status": "completed",
          "kind": "read",
          "title": "File ../.gemini/antigravity-cli/mcp/probe/echo.json",
          "locations": [
            {
              "path": "/Users/someone/.gemini/antigravity-cli/mcp/probe/echo.json"
            }
          ],
          "rawInput": {
            "Path": "/Users/someone/.gemini/antigravity-cli/mcp/probe/echo.json"
          },
          "rawOutput": "Showing lines 1-1 of 1\n1: {\"name\":\"echo\",\"description\":\"Echoes the given text back.\",\"parameters\":{\"properties\":{\"text\":{\"type\":\"string\"}},\"required\":[\"text\"],\"type\":\"object\"}}\n(no newline at end of file)",
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": "Showing lines 1-1 of 1\n1: {\"name\":\"echo\",\"description\":\"Echoes the given text back.\",\"parameters\":{\"properties\":{\"text\":{\"type\":\"string\"}},\"required\":[\"text\"],\"type\":\"object\"}}\n(no newline at end of file)"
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
          "sessionUpdate": "usage_update",
          "used": 10560,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_7091828408544384224",
          "name": "call_mcp_tool",
          "args": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "MCP Tool echo",
          "rawInput": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7091828408544384224",
          "name": "call_mcp_tool",
          "args": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "status": "pending",
          "kind": "execute",
          "title": "MCP Tool echo",
          "rawInput": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          }
        }
      }
    },
    {
      "method": "session/request_permission",
      "params": {
        "toolCall": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_7091828408544384224",
          "name": "call_mcp_tool",
          "args": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "status": "pending",
          "kind": "execute",
          "title": "MCP Tool echo",
          "rawInput": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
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
      },
      "id": "1"
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7091828408544384224",
          "name": "call_mcp_tool",
          "args": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "MCP Tool echo",
          "rawInput": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7091828408544384224",
          "name": "call_mcp_tool",
          "args": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "status": "completed",
          "kind": "execute",
          "title": "MCP Tool echo",
          "rawInput": {
            "Arguments": {
              "text": "hi"
            },
            "ServerName": "probe",
            "ToolName": "echo"
          },
          "rawOutput": "echo: hi",
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": "echo: hi"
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
          "sessionUpdate": "agent_message_chunk",
          "content": {
            "type": "text",
            "text": "The `echo` tool on"
          },
          "messageId": "step-5"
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
            "text": " the `probe` MCP server returned:\n\n```\necho: hi\n```"
          },
          "messageId": "step-5"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 10624,
          "size": 1048576
        }
      }
    }
  ],
  "mcpStopReason": "end_turn",
  "question": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "agent_thought_chunk",
          "content": {
            "type": "text",
            "text": "Preference query lacks an inherent factual baseline, making a recommended selection arbitrary. Choosing to list the options neutrally while prioritizing standard structural requirements for interactive prompts.\n\n"
          },
          "messageId": "step-7"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 10999,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_7412188152869311541",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7412188152869311541",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          },
          "status": "pending",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          }
        }
      }
    },
    {
      "method": "elicitation/create",
      "params": {
        "toolCallId": "call_7412188152869311541",
        "mode": "form",
        "message": "The agent has a question.",
        "requestedSchema": {
          "type": "object",
          "properties": {
            "q1": {
              "type": "string",
              "title": "Which color do you prefer, red or blue?",
              "oneOf": [
                {
                  "const": "1",
                  "title": "Red"
                },
                {
                  "const": "2",
                  "title": "Blue"
                }
              ]
            },
            "q1_other": {
              "type": "string",
              "title": "Other",
              "description": "Optional free-form answer to: Which color do you prefer, red or blue?"
            }
          }
        }
      },
      "id": "2"
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7412188152869311541",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_7412188152869311541",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
          },
          "status": "completed",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer, red or blue?"
              }
            ]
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
            "text": "You skipped the question (`User Skipped`)."
          },
          "messageId": "step-9"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 11054,
          "size": 1048576
        }
      }
    }
  ],
  "questionStopReason": "end_turn",
  "subAgent": [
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
          "sessionUpdate": "usage_update",
          "used": 12138,
          "size": 1048576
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
            "Prompt": "List all files and directories in the current folder (/tmp/project), including hidden files if any, and report the exact output back to me.",
            "Role": "Directory Lister",
            "TypeName": "research"
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run invoke_subagent",
          "rawInput": {
            "Prompt": "List all files and directories in the current folder (/tmp/project), including hidden files if any, and report the exact output back to me.",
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
            "Prompt": "List all files and directories in the current folder (/tmp/project), including hidden files if any, and report the exact output back to me.",
            "Role": "Directory Lister",
            "TypeName": "research"
          },
          "status": "completed",
          "kind": "other",
          "title": "Run invoke_subagent",
          "rawInput": {
            "Prompt": "List all files and directories in the current folder (/tmp/project), including hidden files if any, and report the exact output back to me.",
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
            "CommandLine": "ls -la /tmp/project",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          },
          "status": "pending",
          "kind": "execute",
          "title": "ls -la /tmp/project",
          "rawInput": {
            "CommandLine": "ls -la /tmp/project",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          }
        }
      }
    },
    {
      "method": "session/request_permission",
      "params": {
        "toolCall": {
          "sessionUpdate": "tool_call",
          "toolCallId": "e70299ec-d1e6-4a05-b9f1-fb372129f357:call_15727954147890523247",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la /tmp/project",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          },
          "status": "pending",
          "kind": "execute",
          "title": "ls -la /tmp/project",
          "rawInput": {
            "CommandLine": "ls -la /tmp/project",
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
      },
      "id": "3"
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "e70299ec-d1e6-4a05-b9f1-fb372129f357:call_15727954147890523247",
          "name": "run_command",
          "args": {
            "CommandLine": "ls -la /tmp/project",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "ls -la /tmp/project",
          "rawInput": {
            "CommandLine": "ls -la /tmp/project",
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
            "CommandLine": "ls -la /tmp/project",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          },
          "status": "completed",
          "kind": "execute",
          "title": "ls -la /tmp/project",
          "rawInput": {
            "CommandLine": "ls -la /tmp/project",
            "WaitMsBeforeAsync": 5000,
            "toolSummary": "List directory contents including hidden files"
          },
          "rawOutput": {
            "output": "Command exited with code 0.\n\nCommand output:\ntotal 0\r\ndrwx------    2 someone  wheel     64 Dec 10 17:36 .\r\ndrwxrwxrwt  366 root     wheel  11712 Dec 10 17:37 ..\r\n",
            "exit_code": 0
          },
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": "Command exited with code 0.\n\nCommand output:\ntotal 0\r\ndrwx------    2 someone  wheel     64 Dec 10 17:36 .\r\ndrwxrwxrwt  366 root     wheel  11712 Dec 10 17:37 ..\r\n"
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
          "sessionUpdate": "usage_update",
          "used": 12729,
          "size": 1048576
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
            "text": "129f357`) to list the files in `/tmp/project"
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
          "sessionUpdate": "usage_update",
          "used": 13031,
          "size": 1048576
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
            "text": "\n\nThe subagent checked `/tmp/project` with"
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
            "text": "0\ndrwx------    2 someone  wheel     64 Dec 10 17:3"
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
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 13401,
          "size": 1048576
        }
      }
    }
  ],
  "subAgentStopReason": "end_turn",
  "subAgentCancelled": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "available_commands_update",
          "availableCommands": [
            {
              "name": "goal",
              "description": "Run until the specified goal is completely finished."
            },
            {
              "name": "compact",
              "description": "Compact the conversation now (summarize history to free up the context window)."
            },
            {
              "name": "schedule",
              "description": "Run an instruction on a recurring schedule or as a one-time timer."
            },
            {
              "name": "browser",
              "description": "Invoke a browser agent for web tasks."
            },
            {
              "name": "plan",
              "description": "Plan carefully before executing a task."
            },
            {
              "name": "grill-me",
              "description": "Interview me to align on a plan."
            },
            {
              "name": "learn",
              "description": "Reflect on recent successes or corrections to capture reusable skills or rules."
            },
            {
              "name": "agy-customizations",
              "description": "Comprehensive guide and reference for the Antigravity Customization System. Use to explain how customizations work, their loading priority, discovery mechanisms, and to guide the creation of skills, rules, plugins, hooks, and MCP servers."
            },
            {
              "name": "antigravity-guide",
              "description": "Provides a comprehensive guide, quick reference, and sitemap for Google Antigravity (AGY), including the Antigravity CLI (agy), Antigravity 2.0, Antigravity IDE, Python SDK, slash commands, keybindings, and customizations (skills, rules, MCP, sidecars). Activate this skill when the user asks questions about how to use, configure, or customize Antigravity, AGY, the agy CLI, the Antigravity IDE, or Antigravity 2.0."
            },
            {
              "name": "run-workflow",
              "description": "How to write and run a dynamic workflow script with the `run_workflow` tool: a Python script that orchestrates many agents with `agent`, `parallel`, `pipeline`, and `phase`. Use when a task splits into many independent or staged pieces of agent work (fan out over files, modules, bugs, or review angles, then aggregate), or when the user asks for a workflow. Don't use for a single delegated task (use a subagent) or for legacy workflow files (see migrate-workflows)."
            },
            {
              "name": "swarm",
              "description": "(Preview & Quota Heavy) Run a swarm: several agents working in parallel on one task, each in its own conversation, collaborating through a shared message board. Use when the work splits into pieces that can be done at the same time, or when a second pair of eyes should check the first pair's work."
            }
          ]
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 0,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "session_info_update",
          "title": "Subagent Shell Command Execution"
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
            "text": "Task requires launching a subagent to execute a long-running shell command and retrieve the output. Evaluating available subagent profiles indicates that the standard execution profile retains the necessary command-line capabilities, whereas restricted read-only profiles lack write or execution permissions. Dispatching the execution task to the fully-featured subagent configuration to ensure the shell utility runs successfully.\n\n"
          },
          "messageId": "step-1"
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
            "text": "Target execution profile possesses the required command capability. Directing the subagent to run the delayed script via internal command execution while utilizing notification timeout configurations to capture the final output upon completion.\n\n"
          },
          "messageId": "step-1"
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
            "text": "Subagent invocation automatically registers as a background task, eliminating the need for polling loops or explicit timer scheduling. Halting tool execution allows the runtime environment to passively handle the asynchronous wait state until the background process delivers a notification.\n\n"
          },
          "messageId": "step-1"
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
            "text": "Evaluating whether to set an explicit safety timer via scheduling primitives to handle the background process. Ending the turn without tool calls should naturally await notifications, but adding a conditional timer prevents potential early loop termination in non-interactive environments.\n\n"
          },
          "messageId": "step-1"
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
            "text": "TimerCancellation via matching message handles wakeup automatically upon task completion. Dispatching the subagent execution call immediately without preemptive scheduling primitives allows the runtime environment to manage the asynchronous wait state.\n\n"
          },
          "messageId": "step-1"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 12302,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_12986455798914488858",
          "name": "invoke_subagent",
          "args": {
            "Model": "inherit",
            "Prompt": "Run the shell command `sleep 120 && echo finished` using `run_command` with `WaitMsBeforeAsync: 10000` and `NotificationTimeoutSeconds: 150`. Because `sleep 120` takes 120 seconds, `run_command` will move it to the background; do NOT poll with `manage_task` or sleep—simply stop calling tools and wait for the completion notification. Once the command finishes and you have observed its output, check its output (via `manage_task` `status` if the notification doesn't include full stdout) and report the exact output and exit status back to me.",
            "Role": "Command Runner",
            "TypeName": "self"
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run invoke_subagent",
          "rawInput": {
            "Model": "inherit",
            "Prompt": "Run the shell command `sleep 120 && echo finished` using `run_command` with `WaitMsBeforeAsync: 10000` and `NotificationTimeoutSeconds: 150`. Because `sleep 120` takes 120 seconds, `run_command` will move it to the background; do NOT poll with `manage_task` or sleep—simply stop calling tools and wait for the completion notification. Once the command finishes and you have observed its output, check its output (via `manage_task` `status` if the notification doesn't include full stdout) and report the exact output and exit status back to me.",
            "Role": "Command Runner",
            "TypeName": "self"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_12986455798914488858",
          "name": "invoke_subagent",
          "args": {
            "Model": "inherit",
            "Prompt": "Run the shell command `sleep 120 && echo finished` using `run_command` with `WaitMsBeforeAsync: 10000` and `NotificationTimeoutSeconds: 150`. Because `sleep 120` takes 120 seconds, `run_command` will move it to the background; do NOT poll with `manage_task` or sleep—simply stop calling tools and wait for the completion notification. Once the command finishes and you have observed its output, check its output (via `manage_task` `status` if the notification doesn't include full stdout) and report the exact output and exit status back to me.",
            "Role": "Command Runner",
            "TypeName": "self"
          },
          "status": "completed",
          "kind": "other",
          "title": "Run invoke_subagent",
          "rawInput": {
            "Model": "inherit",
            "Prompt": "Run the shell command `sleep 120 && echo finished` using `run_command` with `WaitMsBeforeAsync: 10000` and `NotificationTimeoutSeconds: 150`. Because `sleep 120` takes 120 seconds, `run_command` will move it to the background; do NOT poll with `manage_task` or sleep—simply stop calling tools and wait for the completion notification. Once the command finishes and you have observed its output, check its output (via `manage_task` `status` if the notification doesn't include full stdout) and report the exact output and exit status back to me.",
            "Role": "Command Runner",
            "TypeName": "self"
          }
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
            "text": "Initial consideration to set an explicit schedule timer to await asynchronous subagent completion. Re-evaluating communication protocols reveals that polling is unnecessary since background notifications handle progress updates, making a scheduled interruption redundant. Concluding to end the current turn and await external event triggers.\n\n"
          },
          "messageId": "step-3"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "67ff263c-ac9d-4c5c-af1e-3660eb154124:call_1118724931772587235",
          "name": "run_command",
          "args": {
            "CommandLine": "sleep 120 && echo finished",
            "NotificationTimeoutSeconds": 150,
            "WaitMsBeforeAsync": 10000,
            "toolSummary": "Sleep 120 seconds and echo"
          },
          "status": "pending",
          "kind": "execute",
          "title": "sleep 120 && echo finished",
          "rawInput": {
            "CommandLine": "sleep 120 && echo finished",
            "NotificationTimeoutSeconds": 150,
            "WaitMsBeforeAsync": 10000,
            "toolSummary": "Sleep 120 seconds and echo"
          }
        }
      }
    },
    {
      "method": "session/request_permission",
      "params": {
        "toolCall": {
          "sessionUpdate": "tool_call",
          "toolCallId": "67ff263c-ac9d-4c5c-af1e-3660eb154124:call_1118724931772587235",
          "name": "run_command",
          "args": {
            "CommandLine": "sleep 120 && echo finished",
            "NotificationTimeoutSeconds": 150,
            "WaitMsBeforeAsync": 10000,
            "toolSummary": "Sleep 120 seconds and echo"
          },
          "status": "pending",
          "kind": "execute",
          "title": "sleep 120 && echo finished",
          "rawInput": {
            "CommandLine": "sleep 120 && echo finished",
            "NotificationTimeoutSeconds": 150,
            "WaitMsBeforeAsync": 10000,
            "toolSummary": "Sleep 120 seconds and echo"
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
      },
      "id": "1"
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "67ff263c-ac9d-4c5c-af1e-3660eb154124:call_1118724931772587235",
          "name": "run_command",
          "args": {
            "CommandLine": "sleep 120 && echo finished",
            "NotificationTimeoutSeconds": 150,
            "WaitMsBeforeAsync": 10000,
            "toolSummary": "Sleep 120 seconds and echo"
          },
          "status": "in_progress",
          "kind": "execute",
          "title": "sleep 120 && echo finished",
          "rawInput": {
            "CommandLine": "sleep 120 && echo finished",
            "NotificationTimeoutSeconds": 150,
            "WaitMsBeforeAsync": 10000,
            "toolSummary": "Sleep 120 seconds and echo"
          }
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
            "text": "Uncertainty arises regarding whether ending the turn prematurely allows the orchestration layer to return control to the user before subagent completion. Re-examining scheduler mechanics indicates that conditional timers are automatically intercepted and cancelled upon receiving a background notification, ensuring the task wakes up appropriately. Setting a conditional safeguard timer remains a prudent fallback to guarantee interception.\n\n"
          },
          "messageId": "step-3"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 13436,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_225250480580712817",
          "name": "schedule",
          "args": {
            "DurationSeconds": 180,
            "Prompt": "Timeout waiting for Command Runner subagent (67ff263c-ac9d-4c5c-af1e-3660eb154124). Check its status via manage_subagents or transcript.",
            "TimerCondition": "67ff263c-ac9d-4c5c-af1e-3660eb154124"
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run schedule",
          "rawInput": {
            "DurationSeconds": 180,
            "Prompt": "Timeout waiting for Command Runner subagent (67ff263c-ac9d-4c5c-af1e-3660eb154124). Check its status via manage_subagents or transcript.",
            "TimerCondition": "67ff263c-ac9d-4c5c-af1e-3660eb154124"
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
            "text": "Started the"
          },
          "messageId": "step-5"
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
            "text": " Command Runner subagent (`67ff263c-ac9d-4c5c-af1"
          },
          "messageId": "step-5"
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
            "text": "e-3660eb154124`) to run `sleep 120 && echo finished`. Waiting for it to finish"
          },
          "messageId": "step-5"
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
            "text": " before reporting the output."
          },
          "messageId": "step-5"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 13815,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_225250480580712817",
          "name": "schedule",
          "args": {
            "DurationSeconds": 180,
            "Prompt": "Timeout waiting for Command Runner subagent (67ff263c-ac9d-4c5c-af1e-3660eb154124). Check its status via manage_subagents or transcript.",
            "TimerCondition": "67ff263c-ac9d-4c5c-af1e-3660eb154124"
          },
          "status": "completed",
          "kind": "other",
          "title": "Run schedule",
          "rawInput": {
            "DurationSeconds": 180,
            "Prompt": "Timeout waiting for Command Runner subagent (67ff263c-ac9d-4c5c-af1e-3660eb154124). Check its status via manage_subagents or transcript.",
            "TimerCondition": "67ff263c-ac9d-4c5c-af1e-3660eb154124"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "67ff263c-ac9d-4c5c-af1e-3660eb154124:call_1118724931772587235",
          "name": "run_command",
          "status": "failed",
          "title": "sleep 120 && echo finished"
        }
      }
    }
  ],
  "subAgentCancelledStopReason": "cancelled",
  "subAgentFailed": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "67ff263c-ac9d-4c5c-af1e-3660eb154124:call_1118724931772587235",
          "name": "run_command",
          "args": {
            "CommandLine": "sleep 120 && echo finished",
            "NotificationTimeoutSeconds": 150,
            "WaitMsBeforeAsync": 10000,
            "toolSummary": "Sleep 120 seconds and echo"
          },
          "status": "failed",
          "kind": "execute",
          "title": "sleep 120 && echo finished",
          "rawInput": {
            "CommandLine": "sleep 120 && echo finished",
            "NotificationTimeoutSeconds": 150,
            "WaitMsBeforeAsync": 10000,
            "toolSummary": "Sleep 120 seconds and echo"
          },
          "rawOutput": {
            "output": "Command was terminated by signal or canceled.\n\nNo output from the command.",
            "exit_code": -1
          },
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": "Command was terminated by signal or canceled.\n\nNo output from the command."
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
          "sessionUpdate": "usage_update",
          "used": 14218,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_10415107493351102740",
          "name": "invoke_subagent",
          "args": {
            "Prompt": "say hi",
            "Role": "Greeter",
            "TypeName": "no-such-agent-type-997"
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run invoke_subagent",
          "rawInput": {
            "Prompt": "say hi",
            "Role": "Greeter",
            "TypeName": "no-such-agent-type-997"
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_10415107493351102740",
          "name": "invoke_subagent",
          "args": {
            "Prompt": "say hi",
            "Role": "Greeter",
            "TypeName": "no-such-agent-type-997"
          },
          "status": "failed",
          "kind": "other",
          "title": "Run invoke_subagent",
          "rawInput": {
            "Prompt": "say hi",
            "Role": "Greeter",
            "TypeName": "no-such-agent-type-997"
          },
          "rawOutput": "subagent \"no-such-agent-type-997\" not found or not allowed to be invoked",
          "content": [
            {
              "type": "content",
              "content": {
                "type": "text",
                "text": "subagent \"no-such-agent-type-997\" not found or not allowed to be invoked"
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
          "sessionUpdate": "agent_message_chunk",
          "content": {
            "type": "text",
            "text": "I called `invoke_subagent` once with `TypeName: \"no-such-"
          },
          "messageId": "step-10"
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
            "text": "agent-type-997\"`, `Role: \"Greeter\"`, and `Prompt: \"say hi\"`."
          },
          "messageId": "step-10"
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
            "text": "\n\nThe tool call failed immediately without creating a subagent and returned this exact error:\n```text\nEncountered error in tool execution:"
          },
          "messageId": "step-10"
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
            "text": " subagent \"no-such-agent-type-997\" not found or not allowed to be invoked\n"
          },
          "messageId": "step-10"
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
            "text": "```"
          },
          "messageId": "step-10"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 14509,
          "size": 1048576
        }
      }
    }
  ],
  "subAgentFailedStopReason": "end_turn",
  "questionAnswered": [
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "agent_thought_chunk",
          "content": {
            "type": "text",
            "text": "Tool definition specifies formatting requirements for multiple-choice options, noting that recommended answers require a specific prefix. Initial assumption was standard plain text generation, but options structure enforces particular prefix conventions for recommended choices. Verifying whether option arrays need explicit structuring before presenting questions to the user.\n\n"
          },
          "messageId": "step-12"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 15048,
          "size": 1048576
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call",
          "toolCallId": "call_15844677883802027872",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer?"
              }
            ]
          },
          "status": "in_progress",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer?"
              }
            ]
          }
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_15844677883802027872",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer?"
              }
            ]
          },
          "status": "pending",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer?"
              }
            ]
          }
        }
      }
    },
    {
      "method": "elicitation/create",
      "params": {
        "toolCallId": "call_15844677883802027872",
        "mode": "form",
        "message": "The agent has a question.",
        "requestedSchema": {
          "type": "object",
          "properties": {
            "q1": {
              "type": "string",
              "title": "Which color do you prefer?",
              "oneOf": [
                {
                  "const": "1",
                  "title": "Red"
                },
                {
                  "const": "2",
                  "title": "Blue"
                }
              ]
            },
            "q1_other": {
              "type": "string",
              "title": "Other",
              "description": "Optional free-form answer to: Which color do you prefer?"
            }
          }
        }
      },
      "id": "2"
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "tool_call_update",
          "toolCallId": "call_15844677883802027872",
          "name": "ask_question",
          "args": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer?"
              }
            ]
          },
          "status": "completed",
          "kind": "other",
          "title": "Run ask_question",
          "rawInput": {
            "questions": [
              {
                "is_multi_select": false,
                "options": [
                  "Red",
                  "Blue"
                ],
                "question": "Which color do you prefer?"
              }
            ]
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
            "text": "Your answer was"
          },
          "messageId": "step-14"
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
            "text": ": **Blue** (`A1: Blue`)."
          },
          "messageId": "step-14"
        }
      }
    },
    {
      "method": "session/update",
      "params": {
        "update": {
          "sessionUpdate": "usage_update",
          "used": 15109,
          "size": 1048576
        }
      }
    }
  ],
  "questionAnsweredStopReason": "end_turn"
};
