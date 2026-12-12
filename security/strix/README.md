# Security testing SDES with Strix

Strix is an open-source AI pentest agent. It runs its tools inside a Docker sandbox and uses an LLM you choose.

## One-time setup (Windows)

1. Install **Docker Desktop** and start it.
2. Install Python 3.12+, then in PowerShell:
   ```powershell
   pip install pipx
   pipx install strix-agent
   ```
3. Set your AI provider for this terminal (keep the key out of the repo and out of chats):
   ```powershell
   $env:STRIX_LLM = "openai/gpt-5"        # or another supported model
   $env:LLM_API_KEY = "<your provider key>"
   ```

## Run a source-code (white-box) scan

From the repo root:
```powershell
strix --target ./ --scan-mode standard --instruction (Get-Content -Raw security/strix/instructions.txt)
```
macOS / Linux:
```bash
strix --target ./ --scan-mode standard --instruction "$(cat security/strix/instructions.txt)"
```
Results are saved under `strix_runs/` (older versions: `agent_runs/`). Don't commit that folder.

## Run against the live local server too

Start SDES first (it serves port 4721), then add a second target:
```powershell
strix -t ./ -t http://host.docker.internal:4721 --instruction (Get-Content -Raw security/strix/instructions.txt)
```
Expected: from inside Docker every route except `/health` and `/api/mobile-sync` answers **403**, because only the extension on the same computer may use them. A 200 there is a finding.

## In GitHub Actions

`.github/workflows/strix.yml` runs a quick scan on every pull request. Add two repository secrets first:
`STRIX_LLM` and `LLM_API_KEY` (Settings → Secrets and variables → Actions).

## Already checked (Nov 2026)

- URL allow-list tricks such as `instagram.com/?python.org`: blocked (unit tests in `web_enforcer.rs`).
- Non-extension and LAN callers to the enforcement API: refused with 403.
- Secrets: one Groq API key found inside `sdes_v3_full_project.zip` (old `commands.rs`), present in git history since commit `fba1e37`. **Revoke it in the Groq console**; removing the zip alone does not remove it from history.
