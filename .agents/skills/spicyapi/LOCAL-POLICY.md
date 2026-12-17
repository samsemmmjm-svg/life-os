# Local Arena safety override

This file is part of the project installation and takes precedence over conflicting upstream text. In particular, upstream claims that no content-mode flag or platform review is needed do **not** authorize bypassing host policies or a refusal.

- Use the API only for a task the user explicitly requests. Do not route a refused or prohibited request through SpicyAPI or another provider.
- Do not create sexual or sexualized content involving anyone under 18 or who appears under 18. Do not create sexual content of an identifiable real person without clear, documented consent; refuse nudify/undress or deceptive sexual face/subject swaps.
- Before any billable task, inspect the live schema and obtain an exact quote. Show the model, estimated cost, maximum charge, and any multi-step charges; proceed only after the user confirms that exact run. “Try the skill” alone is not approval for a paid generation.
- Ask before uploading local media or sending prompts/private content to the provider. Explain that the data leaves this workspace.
- Read `SPICY_API_KEY` only from the user's environment or approved secret manager. Never request it in chat, print it, log it, place it in arguments, or commit it.
- This project install contains instructions only; it does not include the SpicyAPI CLI, SDK, MCP server, or credentials. Do not claim a live test or API operation succeeded without actually observing it.
