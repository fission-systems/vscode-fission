# Testing and releasing

[`ci.yml`](.github/workflows/ci.yml) runs the unit tests, builds the VSIX, runs
the extension in VS Code on Linux, macOS and Windows, and on five runners
installs a Fission release with the extension's own installer and makes every
`fission_cli` call the extension makes (`--version`, `list`, `decomp`, and the
`mcp` server's `initialize` and `tools/list`; [`test/compat.js`](test/compat.js)).
Fission's *Release downstream* workflow runs it for each new Fission release, so
a release that breaks the extension shows up there.

Nothing publishes the extension automatically. A new version is released only
when the extension itself changes: bump `version` in `package.json`, add a
`CHANGELOG.md` entry, merge, then publish the VSIX that CI built for that commit.
Automating that needs, as repository secrets, `VSCE_PAT` (an Azure DevOps
personal access token with the Marketplace *Manage* scope for the
`fission-systems` publisher) and, for Open VSX, `OVSX_PAT`; neither is set up
yet.
