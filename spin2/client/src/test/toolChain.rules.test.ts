'use strict';
// client/src/test/toolChain.rules.test.ts
//
// Unit tests for the toolchain rules module.
// Runs standalone via mocha + ts-node, no VSCode host

import * as assert from 'assert';
import {
  buildCompilersFound,
  PATH_FLEXSPIN,
  PATH_PNUT,
  PATH_PNUT_TERM_TS,
  PATH_PNUT_TS,
  PATH_PNUTS,
  validCompilerIDs
} from '../spin.toolChain.rules';
import { platformExeName } from '../fileUtils';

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

  describe('buildCompilersFound', function () {
    it('should list two compilers installed in one folder as two entries', function () {
      const list = buildCompilersFound([
        { compilerID: PATH_PNUT_TS, compilerFSpec: '/usr/local/bin/pnut-ts' },
        { compilerID: PATH_PNUTS, compilerFSpec: '/usr/local/bin/pnuts' }
      ]);
      assert.deepStrictEqual(list, {
        '/usr/local/bin/pnut-ts': PATH_PNUT_TS,
        '/usr/local/bin/pnuts': PATH_PNUTS
      });
    });

    it('should list one compiler as one entry', function () {
      const list = buildCompilersFound([{ compilerID: PATH_FLEXSPIN, compilerFSpec: '/opt/flexprop/bin/flexspin' }]);
      assert.deepStrictEqual(list, { '/opt/flexprop/bin/flexspin': PATH_FLEXSPIN });
    });

    it('should keep the entries already in the list', function () {
      const list = buildCompilersFound([{ compilerID: PATH_PNUTS, compilerFSpec: '/usr/local/bin/pnuts' }], {
        '/usr/local/bin/pnut-ts': PATH_PNUT_TS
      });
      assert.strictEqual(Object.keys(list).length, 2);
    });

    it('should reject an unknown compiler ID', function () {
      assert.ok(!validCompilerIDs.includes('notacompiler'));
      const list = buildCompilersFound([{ compilerID: 'notacompiler', compilerFSpec: '/usr/local/bin/notacompiler' }]);
      assert.deepStrictEqual(list, {});
    });
  });

  describe('platformExeName for pnuts', function () {
    const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform') as PropertyDescriptor;

    function nameOn(platformName: string): string {
      Object.defineProperty(process, 'platform', { value: platformName, configurable: true });
      try {
        return platformExeName('pnuts');
      } finally {
        Object.defineProperty(process, 'platform', realPlatform);
      }
    }

    it('should give pnuts on Linux', function () {
      assert.strictEqual(nameOn('linux'), 'pnuts');
    });

    it('should give pnuts on macOS', function () {
      assert.strictEqual(nameOn('darwin'), 'pnuts');
    });

    it('should give pnuts.exe on Windows', function () {
      assert.strictEqual(nameOn('win32'), 'pnuts.exe');
    });
  });
});
