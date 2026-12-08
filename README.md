# Fission Binary Analysis for VS Code

[Fission](https://github.com/fission-systems/Fission) is a binary analysis toolkit for ELF, PE and Mach-O binaries, built as a command-line tool for agents and scripts: disassembly, cross-references, call graphs, type recovery, a decompiler to C, an emulator and `verify`. This extension brings it into VS Code in two ways:

- **Agent tools.** The extension offers `fission_cli mcp`, Fission's Model Context Protocol server, to Copilot agent mode and any other MCP client in VS Code. An agent can then list functions, decompile, follow cross-references and check decompiled code with `verify`, all against binaries on your machine.
- **Decompile Function…** Pick a binary and a function, and the C opens in an editor.

The extension does not reimplement anything: every answer is what `fission_cli --contract v1 … --json` prints.

## Getting started

1. Install the extension.
2. Run **Fission: Install or Update fission_cli** from the command palette. It downloads the Fission release for your OS from GitHub and checks it against the SHA-256 the release publishes. If `fission_cli` is already on your `PATH` (Homebrew, Scoop, `install.sh`…), the extension uses that one and you can skip this step.
3. Right-click a binary in the explorer and choose **Decompile Function…**, or run it from the command palette.

### Use it from Copilot agent mode

Open Chat, switch to **Agent**, and open the tools picker: the **Fission** server and its tools are listed there. Ask, for example, *"List the functions in ./build/app and decompile the one that parses the config file."*

## Settings

| Setting | Default | |
|---|---|---|
| `fission.path` | empty | Path to `fission_cli`. Empty: look on `PATH`, then use the copy this extension downloaded. |
| `fission.version` | `latest` | Release that **Install or Update** downloads, for example `v0.8.0`. |
| `fission.mcp.enabled` | `true` | Offer the MCP server to VS Code's agents. |

## Supported platforms

Linux x64 and ARM64, macOS ARM64 and x64, Windows x64: the platforms Fission publishes release builds for. On any other platform, set `fission.path` to a `fission_cli` you built yourself.

## Privacy

- The extension downloads only from `github.com/fission-systems/Fission` releases (and asks the GitHub API which release is latest).
- Binaries are analysed locally by `fission_cli`; nothing is uploaded.
- Neither the extension nor the released `fission_cli` sends telemetry ([TELEMETRY.md](https://github.com/fission-systems/Fission/blob/main/docs/TELEMETRY.md)).

## Limits

Decompiled C is a reading aid, not a guarantee. Fission's `verify` command checks a function against its machine code by running both in an emulator, and the [known limitations](https://github.com/fission-systems/Fission#readme) are published with each release. Large binaries take a while: each call loads and analyses the whole file.

## License

Apache-2.0.
