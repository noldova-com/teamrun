### Deprecated

- **Choosing a provider or model in `teamrun send` and `teamrun chat`:** `--kind`, `--provider`, `--model` and `--effort` still work, and a later version refuses them (#2688).
  Name a teammate with `@` or `--teammate` instead: it answers with its own provider, model and effort.
  Each of these options says so on the error output when you use it.
