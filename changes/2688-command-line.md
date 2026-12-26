### Removed

- **Choosing a provider or model in `teamrun send` and `teamrun chat`:** `--kind`, `--provider`, `--model` and `--effort` stop with a message, since the chat's teammate answers with its own (#2688).
  Name another teammate with `@`, which also adds it to the chat, or one who is already there with `--teammate`; `new-chat --teammate` chooses who answers in a new chat.
