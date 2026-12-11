'use strict';
// server/src/test/language-version-spec.test.ts
//
// The {Spin2_vNN} reader the semantic parser uses to pick the language version.

import * as assert from 'assert';
import { versionFromSpinLanguageSpec } from '../parser/spin.common';

describe('Language version spec', function () {
  it('reads two- and three-digit versions', function () {
    assert.strictEqual(versionFromSpinLanguageSpec('{Spin2_v46}'), 46);
    assert.strictEqual(versionFromSpinLanguageSpec("'' {spin2_V100}"), 100);
  });

  it('treats versions below 43 as no version', function () {
    assert.strictEqual(versionFromSpinLanguageSpec('{Spin2_v41}'), 0);
  });

  it('reads the digits from the tag even after characters that change length when lower-cased', function () {
    assert.strictEqual(versionFromSpinLanguageSpec("'' İİİ{Spin2_v45}678"), 45);
    assert.strictEqual(versionFromSpinLanguageSpec("'' İ {Spin2_v46}"), 46);
  });

  it('reads the first well-formed tag', function () {
    assert.strictEqual(versionFromSpinLanguageSpec('{Spin2_v46} {Spin2_v100}'), 46);
    assert.strictEqual(versionFromSpinLanguageSpec('{Spin2_vX} {Spin2_v45}'), 45);
    assert.strictEqual(versionFromSpinLanguageSpec('{Spin2_v4}'), 0);
  });
});
