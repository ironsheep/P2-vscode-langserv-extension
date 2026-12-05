'use strict';
// server/src/test/includeDiscovery.test.ts
//
// Include-directory discovery when the workspace changes under a running server.
// Shape: a library at a project's top folder, and programs in a subfolder that use it
// (a regression-test folder using its parent's driver). Each test drives the real
// TextDocumentSyncProvider and DocumentProcessor over a temporary workspace.

import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import * as lsp from 'vscode-languageserver';
import { createTestContext } from './testContext';
import { Context, LocalIncludesByFolder } from '../context';
import { IncludeDiscovery } from '../includeDiscovery';
import TextDocumentSyncProvider from '../providers/TextDocumentSyncProvider';

const LIBRARY = 'CON\n  LIB_SIZE = 4\n\nPUB start() : ok\n  ok := LIB_SIZE\n';
const PROGRAM = 'OBJ\n  lib : "lib_driver"\n\nPUB main() | n\n  n := lib.start() + lib.LIB_SIZE\n';

interface Harness {
  ctx: Context;
  provider: TextDocumentSyncProvider;
  diagnostics: Map<string, lsp.Diagnostic[]>;
  /** what the client holds as the spin2.localIncludes setting */
  savedLocalIncludes: { value: LocalIncludesByFolder };
}

function makeHarness(workspaceRoot: string, savedLocalIncludes: LocalIncludesByFolder): Harness {
  const diagnostics: Map<string, lsp.Diagnostic[]> = new Map();
  const saved = { value: savedLocalIncludes };
  const ctx = createTestContext({ workspaceFolders: [{ uri: pathToFileURL(workspaceRoot).href, name: 'ws' }] });
  const connection = ctx.connection as unknown as Record<string, unknown>;
  connection.sendDiagnostics = (params: lsp.PublishDiagnosticsParams) => diagnostics.set(params.uri, params.diagnostics);
  connection.sendRequest = () => Promise.resolve();
  connection.sendNotification = (method: string, params: { localIncludes: LocalIncludesByFolder }) => {
    // the client saves discovery's result as the spin2.localIncludes setting
    if (method === 'spin/discoveredIncludesChanged') {
      saved.value = params.localIncludes;
    }
  };
  connection.workspace = {
    getConfiguration: (section: string) => {
      switch (section) {
        case 'spinExtension.ServerBehavior':
          return Promise.resolve({ maxNumberOfReportedIssues: 100 });
        case 'spinExtension.toolchain.advanced':
          return Promise.resolve({ enable: true });
        case 'spin2':
          return Promise.resolve({ localIncludes: saved.value, excludeIncludeDirectories: [] });
        default:
          return Promise.resolve({});
      }
    }
  };
  return { ctx, provider: new TextDocumentSyncProvider(ctx), diagnostics, savedLocalIncludes: saved };
}

async function open(h: Harness, fileSpec: string): Promise<string> {
  const uri = pathToFileURL(fileSpec).href;
  await h.provider.handleOpenTextDocument({
    textDocument: { uri, languageId: 'spin2', version: 1, text: fs.readFileSync(fileSpec, 'utf8') }
  });
  return uri;
}

function messages(h: Harness, uri: string): string[] {
  return (h.diagnostics.get(uri) || []).map((d) => d.message);
}

describe('Include discovery: a workspace that changes under a running server', function () {
  this.timeout(20000);
  let workspaceRoot: string;
  let project: string;
  let program: string;

  beforeEach(function () {
    workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spin2-discovery-'));
    fs.writeFileSync(path.join(workspaceRoot, 'other.spin2'), 'PUB main()\n');
    project = path.join(workspaceRoot, 'PROJECT');
    program = path.join(project, 'tests', 'program.spin2');
  });

  afterEach(function () {
    fs.rmSync(workspaceRoot, { recursive: true, force: true });
  });

  /** The project is copied in after discovery last ran, and no watcher event reported it. */
  async function startThenCopyProjectIn(): Promise<Harness> {
    const h = makeHarness(workspaceRoot, {});
    // first open of the session: loads config and runs discovery, before the project exists
    await open(h, path.join(workspaceRoot, 'other.spin2'));
    assert.ok(!('PROJECT/tests' in h.ctx.parserConfig.localIncludes));
    fs.mkdirSync(path.join(project, 'tests'), { recursive: true });
    fs.writeFileSync(path.join(project, 'lib_driver.spin2'), LIBRARY);
    fs.writeFileSync(program, PROGRAM);
    return h;
  }

  it('finds a parent-folder object in a folder added after discovery ran, on first open', async function () {
    const h = await startThenCopyProjectIn();
    const uri = await open(h, program);
    assert.deepStrictEqual(h.ctx.parserConfig.localIncludes['PROJECT/tests']?.dirs, ['../']);
    assert.deepStrictEqual(messages(h, uri), []);
  });

  it('re-scan re-parses open documents, which then find their objects', async function () {
    const h = await startThenCopyProjectIn();
    // simulate the folder being known but stale: an entry with no include dirs
    h.ctx.parserConfig.localIncludes['PROJECT/tests'] = { auto: true, dirs: [] };
    const uri = await open(h, program);
    assert.ok(
      messages(h, uri).some((m) => m.includes('Missing P2 Object file')),
      `expected the object to be missing before the re-scan: ${messages(h, uri)}`
    );
    await h.provider.handleRescanIncludes();
    assert.deepStrictEqual(messages(h, uri), []);
  });

  it('adds only the nearest copy of a file found in several folders', async function () {
    // the driver in the project folder, and stale copies in build outputs and a reference folder
    fs.mkdirSync(path.join(project, 'tests'), { recursive: true });
    fs.writeFileSync(path.join(project, 'lib_driver.spin2'), LIBRARY);
    fs.writeFileSync(program, PROGRAM);
    for (const copyDir of ['tests/build/a', 'tests/build/b', 'REF', 'DOCs/inputs']) {
      fs.mkdirSync(path.join(project, copyDir), { recursive: true });
      fs.writeFileSync(path.join(project, copyDir, 'lib_driver.spin2'), LIBRARY);
    }
    const examples = path.join(project, 'examples');
    fs.mkdirSync(examples);
    fs.writeFileSync(path.join(examples, 'example.spin2'), PROGRAM);

    const h = makeHarness(workspaceRoot, {});
    h.ctx.parserConfig.includeDirectoryDiscoveryEnabled = true;
    await new IncludeDiscovery(h.ctx).runDiscovery();
    assert.deepStrictEqual(h.ctx.parserConfig.localIncludes['PROJECT/tests']?.dirs, ['../']);
    assert.deepStrictEqual(h.ctx.parserConfig.localIncludes['PROJECT/examples']?.dirs, ['../']);
  });

  it('prefers the ancestor copy when a subfolder copy is just as near', async function () {
    // program in PROJECT/tests: PROJECT/ is one step up, PROJECT/tests/sub/ one step down
    fs.mkdirSync(path.join(project, 'tests', 'sub'), { recursive: true });
    fs.writeFileSync(path.join(project, 'lib_driver.spin2'), LIBRARY);
    fs.writeFileSync(path.join(project, 'tests', 'sub', 'lib_driver.spin2'), LIBRARY);
    fs.writeFileSync(program, PROGRAM);

    const h = makeHarness(workspaceRoot, {});
    await new IncludeDiscovery(h.ctx).runDiscovery();
    assert.deepStrictEqual(h.ctx.parserConfig.localIncludes['PROJECT/tests']?.dirs, ['../']);
  });

  it('does not re-scan on opening a file in a folder discovery skips on purpose', async function () {
    const h = await startThenCopyProjectIn();
    const discovery = new IncludeDiscovery(h.ctx);
    assert.strictEqual(discovery.hasScannedFolderOf(path.join(workspaceRoot, '.hidden', 'x.spin2')), true);
    assert.strictEqual(discovery.hasScannedFolderOf(path.join(workspaceRoot, 'node_modules', 'x.spin2')), true);
    assert.strictEqual(discovery.hasScannedFolderOf(path.join(os.tmpdir(), 'outside.spin2')), true);
    assert.strictEqual(discovery.hasScannedFolderOf(program), false);
  });
});
