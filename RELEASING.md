# Testing and releasing

[`ci.yml`](.github/workflows/ci.yml) runs the unit tests, builds the VSIX, runs
the extension in VS Code on Linux, macOS and Windows, and on five runners
installs a Fission release with the extension's own installer and makes every
`fission_cli` call the extension makes (`--version`, `list`, `decomp`, and the
`mcp` server's `initialize` and `tools/list`; [`test/compat.js`](test/compat.js)).
Fission's *Release downstream* workflow runs it for each new Fission release, so
a release that breaks the extension shows up there.

A new version is released only when the extension itself changes:

1. Bump `version` in `package.json`, add a `CHANGELOG.md` entry, and merge.
2. Push the tag `v<version>` on that commit. [`publish.yml`](.github/workflows/publish.yml)
   runs `ci.yml` for it and publishes the VSIX from that run to Open VSX.
3. Publish the same VSIX to the VS Code Marketplace by hand. Download it from
   the run's `vsix` artifact.

Open VSX uses
[trusted publishing](https://github.com/eclipse-openvsx/openvsx/wiki/Trusted-Publishing),
so the repository stores no token. It needs a trusted publisher registered once
at <https://open-vsx.org/user-settings/trusted-publishers>: namespace
`fission-systems`, GitHub repository `fission-systems/vscode-fission`, workflow
`publish.yml`, environment `open-vsx`.

Automating the Marketplace needs `VSCE_PAT` as a repository secret (an Azure
DevOps personal access token with the Marketplace *Manage* scope for the
`fission-systems` publisher); it is not set up.
