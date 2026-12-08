'use strict';
// Starts a real VS Code with this extension and runs test/vscode/suite.js inside it.
const path = require('path');
const { runTests } = require('@vscode/test-electron');

runTests({
  extensionDevelopmentPath: path.resolve(__dirname, '../..'),
  extensionTestsPath: path.resolve(__dirname, 'suite.js'),
  launchArgs: ['--disable-extensions'],
}).catch((e) => {
  console.error(e);
  process.exit(1);
});
