'use strict';
// client/src/test/toolChain.rules.test.ts
//
// Unit tests for the toolchain rules module.
// Runs standalone via mocha + ts-node, no VSCode host

import * as assert from 'assert';
import { PATH_FLEXSPIN, PATH_PNUT, PATH_PNUT_TERM_TS, PATH_PNUT_TS, PATH_PNUTS, validCompilerIDs } from '../spin.toolChain.rules';

describe('Toolchain rules module', function () {
  it('should load without the VSCode host', function () {
    assert.ok(Array.isArray(validCompilerIDs));
  });

  it('should name the PNut-Fusion compiler pnuts', function () {
    assert.strictEqual(PATH_PNUTS, 'pnuts');
  });

  it('should list pnuts as a valid compiler', function () {
    assert.ok(validCompilerIDs.includes('pnuts'));
  });

  it('should still list the other compilers', function () {
    for (const id of [PATH_PNUT_TS, PATH_PNUT_TERM_TS, PATH_PNUT, PATH_FLEXSPIN]) {
      assert.ok(validCompilerIDs.includes(id), `missing ${id}`);
    }
  });
});
