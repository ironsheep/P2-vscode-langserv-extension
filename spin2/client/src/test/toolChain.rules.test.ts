'use strict';
// client/src/test/toolChain.rules.test.ts
//
// Unit tests for the toolchain rules module.
// Runs standalone via mocha + ts-node, no VSCode host

import * as assert from 'assert';
import {
  buildCompilersFound,
  buildPnutOptions,
  canBuildP1,
  chooseP1Loader,
  isPnutsCompilerName,
  LoaderFileKind,
  loaderControlsFor,
  PATH_FLEXSPIN,
  PATH_LOADP2,
  PATH_PNUT,
  PATH_PNUT_TERM_TS,
  PATH_PNUT_TS,
  PATH_PNUTS,
  PATH_PROPLOADER,
  pnutBinaryName,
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

  describe('isPnutsCompilerName', function () {
    it('should take pnuts by its bare name', function () {
      assert.ok(isPnutsCompilerName('pnuts'));
    });

    it('should take pnuts by its full path', function () {
      assert.ok(isPnutsCompilerName('/usr/local/bin/pnuts'));
    });

    it('should take pnut-fusion as pnuts', function () {
      assert.ok(isPnutsCompilerName('pnut-fusion'));
    });

    it('should take pnuts.exe and pnut-fusion.exe', function () {
      assert.ok(isPnutsCompilerName('pnuts.exe'));
      assert.ok(isPnutsCompilerName('pnut-fusion.exe'));
    });

    it('should take an upper-case Windows name', function () {
      assert.ok(isPnutsCompilerName('PNUTS.EXE'));
    });

    it('should not take pnut-ts', function () {
      assert.ok(!isPnutsCompilerName('pnut-ts'));
    });

    it('should not take pnut-term-ts', function () {
      assert.ok(!isPnutsCompilerName('pnut-term-ts'));
    });

    it('should not take pnut_shell.bat', function () {
      assert.ok(!isPnutsCompilerName('pnut_shell.bat'));
    });

    it('should not take pnutsx', function () {
      assert.ok(!isPnutsCompilerName('pnutsx'));
    });

    it('should not take a name that only ends in pnuts or pnut-fusion', function () {
      assert.ok(!isPnutsCompilerName('mypnuts'));
      assert.ok(!isPnutsCompilerName('xpnut-fusion.exe'));
    });

    it('should not take pnut-fusion with a version or another extension', function () {
      assert.ok(!isPnutsCompilerName('pnut-fusion-0.5.exe'));
      assert.ok(!isPnutsCompilerName('pnuts.exe.bak'));
    });
  });

  describe('canBuildP1', function () {
    it('should be true for FlexSpin and pnuts', function () {
      assert.strictEqual(canBuildP1(PATH_FLEXSPIN), true);
      assert.strictEqual(canBuildP1(PATH_PNUTS), true);
    });

    it('should be false for pnut-ts, pnut, pnut-term-ts and no compiler selected', function () {
      assert.strictEqual(canBuildP1(PATH_PNUT_TS), false);
      assert.strictEqual(canBuildP1(PATH_PNUT), false);
      assert.strictEqual(canBuildP1(PATH_PNUT_TERM_TS), false);
      assert.strictEqual(canBuildP1(undefined), false);
    });
  });

  describe('loaderControlsFor', function () {
    const all = { debug: true, download: true, propPlug: true };
    const none = { debug: false, download: false, propPlug: false };
    const kinds: LoaderFileKind[] = ['spin', 'spin2', 'pasm', 'other'];

    it('should give FlexSpin the answers it gave before: all controls for .spin, .spin2 and .p2asm, with or without proploader', function () {
      for (const found of [true, false]) {
        assert.deepStrictEqual(loaderControlsFor(PATH_FLEXSPIN, true, 'spin', found), all);
        assert.deepStrictEqual(loaderControlsFor(PATH_FLEXSPIN, true, 'spin2', found), all);
        assert.deepStrictEqual(loaderControlsFor(PATH_FLEXSPIN, true, 'pasm', found), all);
        assert.deepStrictEqual(loaderControlsFor(PATH_FLEXSPIN, true, 'other', found), none);
      }
    });

    it('should show nothing when the selected compiler is not installed', function () {
      for (const id of [PATH_FLEXSPIN, PATH_PNUTS, PATH_PNUT_TS, undefined]) {
        for (const kind of kinds) {
          assert.deepStrictEqual(loaderControlsFor(id, false, kind, true), none);
        }
      }
    });

    it('should show all controls for .spin2 under pnuts and pnut-ts, with or without proploader', function () {
      for (const id of [PATH_PNUTS, PATH_PNUT_TS, PATH_PNUT]) {
        assert.deepStrictEqual(loaderControlsFor(id, true, 'spin2', true), all);
        assert.deepStrictEqual(loaderControlsFor(id, true, 'spin2', false), all);
      }
    });

    it('should hide debug and show download and PropPlug for .spin under pnuts when proploader was found', function () {
      assert.deepStrictEqual(loaderControlsFor(PATH_PNUTS, true, 'spin', true), { debug: false, download: true, propPlug: true });
    });

    it('should show no control for .spin under pnuts when proploader was not found', function () {
      assert.deepStrictEqual(loaderControlsFor(PATH_PNUTS, true, 'spin', false), none);
    });

    it('should show no control for .p2asm under pnuts', function () {
      assert.deepStrictEqual(loaderControlsFor(PATH_PNUTS, true, 'pasm', true), none);
    });

    it('should show no control for .spin or .p2asm under pnut-ts, even with proploader', function () {
      assert.deepStrictEqual(loaderControlsFor(PATH_PNUT_TS, true, 'spin', true), none);
      assert.deepStrictEqual(loaderControlsFor(PATH_PNUT_TS, true, 'pasm', true), none);
    });

    it('should show no control for a file that is not Spin or Pasm, under any compiler', function () {
      for (const id of [PATH_PNUTS, PATH_PNUT_TS, PATH_PNUT, undefined]) {
        assert.deepStrictEqual(loaderControlsFor(id, true, 'other', true), none, `compiler ${id}`);
      }
    });
  });

  describe('buildPnutOptions', function () {
    const pairs = ['-I', '/lib/a', '-I', '/lib/b'];

    it('should give -d, -l, then the include pairs on P2 with debug and listing', function () {
      assert.deepStrictEqual(buildPnutOptions(true, true, true, pairs), ['-d', '-l', '-I', '/lib/a', '-I', '/lib/b']);
    });

    it('should give no options on P2 with nothing asked', function () {
      assert.deepStrictEqual(buildPnutOptions(true, false, false, []), []);
    });

    it('should give only the include pairs on P2 plain', function () {
      assert.deepStrictEqual(buildPnutOptions(true, false, false, pairs), pairs);
    });

    it('should give -d alone on P2 with debug only', function () {
      assert.deepStrictEqual(buildPnutOptions(true, true, false, []), ['-d']);
    });

    it('should give -l alone on P2 with listing only', function () {
      assert.deepStrictEqual(buildPnutOptions(true, false, true, []), ['-l']);
    });

    it('should never give -d on P1, even when debug is asked', function () {
      assert.deepStrictEqual(buildPnutOptions(false, true, false, []), []);
      assert.deepStrictEqual(buildPnutOptions(false, true, true, pairs), ['-l', '-I', '/lib/a', '-I', '/lib/b']);
      assert.ok(!buildPnutOptions(false, true, true, pairs).includes('-d'));
    });

    it('should not change the include pairs it is given', function () {
      const given = ['-I', '/x'];
      buildPnutOptions(true, true, true, given);
      assert.deepStrictEqual(given, ['-I', '/x']);
    });

    describe('pnut-ts options, exactly as the build wrote them before the builder existed', function () {
      // The list pnut-ts has always been given on P2: -d if debug, -l if listing, then the -I pairs.
      const cases: { debug: boolean; listing: boolean; includes: string[]; expected: string[] }[] = [
        { debug: false, listing: false, includes: [], expected: [] },
        { debug: true, listing: false, includes: [], expected: ['-d'] },
        { debug: false, listing: true, includes: [], expected: ['-l'] },
        { debug: true, listing: true, includes: [], expected: ['-d', '-l'] },
        { debug: false, listing: false, includes: ['-I', '/a'], expected: ['-I', '/a'] },
        { debug: true, listing: false, includes: ['-I', '/a'], expected: ['-d', '-I', '/a'] },
        { debug: false, listing: true, includes: ['-I', '/a', '-I', '/b'], expected: ['-l', '-I', '/a', '-I', '/b'] },
        { debug: true, listing: true, includes: ['-I', '/a', '-I', '/b'], expected: ['-d', '-l', '-I', '/a', '-I', '/b'] }
      ];
      for (const c of cases) {
        it(`should give ${JSON.stringify(c.expected)} for debug=${c.debug} listing=${c.listing} includes=${c.includes.length / 2}`, function () {
          assert.deepStrictEqual(buildPnutOptions(true, c.debug, c.listing, c.includes), c.expected);
        });
      }
    });
  });

  describe('pnutBinaryName', function () {
    it('should turn x.spin2 into x.bin on P2', function () {
      assert.strictEqual(pnutBinaryName('x.spin2', true), 'x.bin');
    });

    it('should turn x.spin into x.binary on P1', function () {
      assert.strictEqual(pnutBinaryName('x.spin', false), 'x.binary');
    });

    it('should keep a dotted base name', function () {
      assert.strictEqual(pnutBinaryName('my.top.spin2', true), 'my.top.bin');
    });

    it('should give undefined for a name with no Spin extension', function () {
      assert.strictEqual(pnutBinaryName('x.txt', true), undefined);
    });
  });

  describe('chooseP1Loader', function () {
    it('should choose proploader when it was discovered', function () {
      assert.strictEqual(chooseP1Loader({ [PATH_PROPLOADER]: '/opt/flexprop/bin/proploader' }), '/opt/flexprop/bin/proploader');
    });

    it('should choose none when proploader was not discovered', function () {
      assert.strictEqual(chooseP1Loader({}), undefined);
      assert.strictEqual(chooseP1Loader({ [PATH_LOADP2]: '/opt/flexprop/bin/loadp2', [PATH_PNUTS]: '/usr/local/bin/pnuts' }), undefined);
    });

    it('should choose none when the proploader path is empty', function () {
      assert.strictEqual(chooseP1Loader({ [PATH_PROPLOADER]: '' }), undefined);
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
