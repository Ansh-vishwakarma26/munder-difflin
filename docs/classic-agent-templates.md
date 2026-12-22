# Classic public agent templates

The Add Agent template picker bundles all 20 roles and the 60 Claude, Codex and Antigravity variants from the public Agent Gallery's MIT-licensed data at `docs/hires/manifests-data.js` (Agent Gallery / Chaitanya Giri; see repository LICENSE and `docs/hires/README.md`).

- Search by name, description or role; choose an engine variant, click Load template, and edit the normal Add Agent configuration. Nothing starts until Spawn.
- The current import validator is used, including the command and integration allowlists. A user can switch to another supported engine (including OpenCode) and select that engine's model before spawning.
- The bundled source data is preserved as data, not executable scripts. No integration, skill, account connection, or external action is automatically installed or invoked. Capability labels are routing hints, not tool grants.
- Optional gallery legacy token caps and max-turns flags are omitted on template selection, not provider usage limits or permissions. Existing imported-file behavior is unchanged.
- This is the public gallery, not the commercial application's 36-template library. Models and integrations depend on the selected engine/account.
