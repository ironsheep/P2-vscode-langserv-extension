'use strict';
// client/src/test/docgen.document.test.ts
//
// Output tests for the interface document generator (InterfaceDocumentBuilder).
// Expected constant values and structure sizes are the compiler's (pnut-ts symbol table and
// sizeof() label offsets) for the same source.
// Runs standalone: mocha --require ts-node/register client/src/test/docgen.document.test.ts

import * as assert from 'assert';
import { InterfaceDocumentBuilder, ConstantExpressionEvaluator, splitCodeAndComment } from '../providers/spin.document.core';
import { replaceSpinExtension, isSameFileSpec } from '../spin.code.utils';

function buildDoc(source: string[]): string {
  return new InterfaceDocumentBuilder().build(source, 'test', '\n');
}

// the value column of a constant in Constant Details: undefined when not listed, '' when listed without a value
function constantValue(doc: string, name: string): string | undefined {
  const detailsStart = doc.indexOf('Constant Details');
  if (detailsStart === -1) {
    return undefined;
  }
  for (const line of doc.substring(detailsStart).split('\n')) {
    const match = line.match(new RegExp(`^  ${name}(\\s+=\\s+(.*))?\\s*$`));
    if (match) {
      return match[2] === undefined ? '' : match[2].trimStart().split(/\s{4}/)[0];
    }
  }
  return undefined;
}

function trailingCommentOf(doc: string, name: string): string {
  const detailsStart = doc.indexOf('Constant Details');
  for (const line of doc.substring(detailsStart).split('\n')) {
    if (new RegExp(`^  ${name}\\s`).test(line)) {
      const parts = line.split(/\s{4}/);
      return parts.length > 1 ? parts[parts.length - 1].trim() : '';
    }
  }
  return '';
}

function methodSummary(doc: string): string[] {
  const summaryStart = doc.indexOf('Public Methods');
  if (summaryStart === -1) {
    return [];
  }
  const summary = doc.substring(summaryStart).split('\n').slice(2);
  const signatures: string[] = [];
  for (const line of summary) {
    if (!line.startsWith('PUB ')) {
      break;
    }
    signatures.push(line);
  }
  return signatures;
}

function structHeader(doc: string, name: string): string | undefined {
  return doc.split('\n').find((line) => line.startsWith(`STRUCT ${name} (`));
}

// ---------------------------------------------------------------------------
//  Enumerations
// ---------------------------------------------------------------------------
describe('Interface document: enumerations', function () {
  const enumProbe = [
    "'' Enumeration forms probe",
    '',
    'CON',
    '  {Spin2_Doc_CON}',
    '  BASE = 8',
    '  #%100, B_A, B_B',
    '  #BASE, C_A, C_B',
    '  #BASE+2[$10], D_A, D_B',
    '  #10[-1], E_A, E_B',
    '  #0, F_A, F_B, #20, F_C',
    '  #0, G_A[3], G_B',
    '  H_SET = 50',
    '  H_NEXT',
    '',
    'PUB go()',
    "'' a method"
  ];

  it('lists enumerations in a documented CON block, with the compiler values', function () {
    const doc = buildDoc(enumProbe);
    const expected: [string, string][] = [
      ['B_A', '4'],
      ['B_B', '5'],
      ['C_A', '8'],
      ['C_B', '9'],
      ['D_A', '10'],
      ['D_B', '26'],
      ['E_A', '10'],
      ['E_B', '9'],
      ['F_A', '0'],
      ['F_B', '1'],
      ['F_C', '20'],
      ['G_A', '0'],
      ['G_B', '3'],
      ['H_NEXT', '4']
    ];
    for (const [name, value] of expected) {
      assert.strictEqual(constantValue(doc, name), value, `${name}`);
    }
    assert.strictEqual(constantValue(doc, 'BASE'), '8');
    assert.strictEqual(constantValue(doc, 'H_SET'), '50');
  });

  it('does not list a step or a count as a name', function () {
    const doc = buildDoc(enumProbe);
    assert.ok(!doc.includes('[-1]'), 'step listed as a name');
    assert.ok(!doc.includes('G_A[3]'), 'count kept in the name');
  });

  it('counts bare names from 0, restarts each CON block, and moves on by step times count', function () {
    const doc = buildDoc([
      'CON {Spin2_Doc_CON}',
      '  X_A, X_B',
      '  #5, Y_A',
      'PUB go()',
      'CON {Spin2_Doc_CON}',
      '  Y_B',
      '  #0[2], Z_A[2], Z_B',
      '  ZZ = 7, #ZZ*2+1, Z_C, Z_D',
      '  NEGV = -3',
      '  #NEGV<<2, W_A',
      '  #100/7, V_A',
      '  #-2*(2+3), U_A',
      '  #%%13[$2], T_A, T_B',
      '  #1<<2*3, S_A'
    ]);
    const expected: [string, string][] = [
      ['X_A', '0'],
      ['X_B', '1'],
      ['Y_A', '5'],
      ['Y_B', '0'],
      ['Z_A', '0'],
      ['Z_B', '4'],
      ['Z_C', '15'],
      ['Z_D', '16'],
      ['W_A', '-12'],
      ['V_A', '14'],
      ['U_A', '-10'],
      ['T_A', '7'],
      ['T_B', '9'],
      ['S_A', '12']
    ];
    for (const [name, value] of expected) {
      assert.strictEqual(constantValue(doc, name), value, `${name}`);
    }
  });

  it('lists a name without a value when the start cannot be worked out here', function () {
    const doc = buildDoc(['CON {Spin2_Doc_CON}', '  #child.FIRST, P_A, P_B', '  #3, P_C', 'PUB go()']);
    assert.strictEqual(constantValue(doc, 'P_A'), '');
    assert.strictEqual(constantValue(doc, 'P_B'), '');
    assert.strictEqual(constantValue(doc, 'P_C'), '3');
  });
});

// ---------------------------------------------------------------------------
//  Constant lines
// ---------------------------------------------------------------------------
describe('Interface document: constant lines', function () {
  it('documents content on the CON line itself, and several assignments on one line', function () {
    const doc = buildDoc(['CON {Spin2_Doc_CON} #5, J_A, J_B', "CON {Spin2_Doc_CON} K_ONE = 1, K_TWO = 2 ' pair", 'PUB go()']);
    assert.strictEqual(constantValue(doc, 'J_A'), '5');
    assert.strictEqual(constantValue(doc, 'J_B'), '6');
    assert.strictEqual(constantValue(doc, 'K_ONE'), '1');
    assert.strictEqual(constantValue(doc, 'K_TWO'), '2');
  });

  it('keeps a quote inside a string in the value, and drops a brace comment', function () {
    const doc = buildDoc(['CON', '  {Spin2_Doc_CON}', `  QUOTE_CHAR = "'"              ' the quote character`, '  WIDTH = 4 { pixels }', 'PUB go()']);
    assert.strictEqual(constantValue(doc, 'QUOTE_CHAR'), `"'"`);
    assert.strictEqual(trailingCommentOf(doc, 'QUOTE_CHAR'), 'the quote character');
    assert.strictEqual(constantValue(doc, 'WIDTH'), '4');
    assert.ok(!doc.includes('pixels'), 'brace comment kept in the value');
  });

  it('gives the trailing comment to the last name on the line and the comment above to the first', function () {
    const doc = buildDoc(['CON {Spin2_Doc_CON}', "  ' the states", "  #0, IDLE, RUN, STOP  ' last one", 'PUB go()']);
    assert.strictEqual(trailingCommentOf(doc, 'STOP'), 'last one');
    assert.strictEqual(trailingCommentOf(doc, 'IDLE'), '');
    const lines = doc.split('\n');
    assert.strictEqual(lines[lines.findIndex((line) => /^ {2}IDLE\s/.test(line)) - 1], '  the states');
  });

  it('finishes a very wide constant line, writing it whole', function () {
    const doc = buildDoc([
      'CON',
      '  {Spin2_Doc_CON}',
      '  DISPLAY_WIDTH_PIXELS        = 320',
      '  DISPLAY_HEIGHT_PIXELS       = 240',
      '  DISPLAY_BYTES_PER_PIXEL     = 2',
      "  DISPLAY_FRAME_BUFFER_BYTES  = DISPLAY_WIDTH_PIXELS * DISPLAY_HEIGHT_PIXELS * DISPLAY_BYTES_PER_PIXEL ' the frame buffer lives in hub RAM, so check it fits beside the rest of the application",
      '',
      'PUB go()'
    ]);
    const wideLine = doc.split('\n').find((line) => line.startsWith('  DISPLAY_FRAME_BUFFER_BYTES'));
    assert.ok(wideLine !== undefined && wideLine.endsWith('so check it fits beside the rest of the application'));
  });
});

// ---------------------------------------------------------------------------
//  Structures
// ---------------------------------------------------------------------------
describe('Interface document: structures', function () {
  const structProbe = [
    "'' Structure sizing probe {Spin2_v51}",
    '',
    'CON',
    '  STRUCT wire_hdr(WORD kind, WORD len, LONG seq)',
    '  BUF_LEN = 6',
    '',
    'CON',
    '  {Spin2_Doc_CON}',
    '  STRUCT packet(wire_hdr hdr, BYTE data[38])',
    '  STRUCT ring(packet slot[4])',
    '  STRUCT named_buf(BYTE buf[BUF_LEN], WORD tail)',
    '',
    'PUB go()'
  ];

  it('sizes a member whose structure type is declared in an unmarked CON block', function () {
    const doc = buildDoc(structProbe);
    assert.strictEqual(structHeader(doc, 'packet'), 'STRUCT packet (46 bytes)');
    assert.strictEqual(structHeader(doc, 'ring'), 'STRUCT ring (184 bytes)');
    assert.ok(doc.includes('    wire_hdr hdr'), 'long type name runs into the member name');
  });

  it('sizes an array whose count is a named constant, and shows the count as written', function () {
    const doc = buildDoc(structProbe);
    assert.strictEqual(structHeader(doc, 'named_buf'), 'STRUCT named_buf (8 bytes)');
    assert.ok(doc.includes('    BYTE  buf[BUF_LEN]'));
  });

  it('lists only the documented structures', function () {
    const doc = buildDoc(structProbe);
    assert.strictEqual(structHeader(doc, 'wire_hdr'), undefined);
  });

  it('sizes an alias, and uses a constant declared after the structure', function () {
    const doc = buildDoc([
      'CON {Spin2_Doc_CON}',
      '  STRUCT inner(WORD w, x)',
      '  STRUCT outer(inner i, BYTE b[N*2])',
      '  N = 3',
      '  STRUCT alias = outer',
      'PUB go()'
    ]);
    assert.strictEqual(structHeader(doc, 'outer'), 'STRUCT outer (12 bytes)');
    assert.strictEqual(structHeader(doc, 'alias'), 'STRUCT alias (12 bytes)');
  });

  it('says the size is unknown rather than guess one', function () {
    const doc = buildDoc(['CON {Spin2_Doc_CON}', '  STRUCT remote(child.point p, BYTE flag)', 'PUB go()']);
    assert.strictEqual(structHeader(doc, 'remote'), 'STRUCT remote (size unknown)');
  });
});

// ---------------------------------------------------------------------------
//  Method doc comments
// ---------------------------------------------------------------------------
describe('Interface document: method doc comments', function () {
  it("ends a method's doc comments at the next section of any kind", function () {
    const doc = buildDoc([
      'PUB first()',
      "'' first doc",
      'DAT',
      "'' data note",
      'PUB last()',
      "'' last doc",
      '  x := 1',
      'PRI helper()',
      "'' helper doc",
      '  x := 2'
    ]);
    assert.ok(doc.includes(' first doc'));
    assert.ok(doc.includes(' last doc'));
    assert.ok(!doc.includes('data note'), 'DAT doc comment shown under a method');
    assert.ok(!doc.includes('helper doc'), 'PRI doc comment shown under the last PUB');
  });

  it('forwards the doc comments after the last line of code, such as a licence, to the end of the document', function () {
    const doc = buildDoc([
      'PUB last()',
      "'' last doc",
      '  x := 1',
      'PRI helper()',
      "'' helper doc",
      '  x := 2',
      '',
      'CON { license }',
      '{{',
      '  TERMS OF USE: MIT License',
      '}}'
    ]);
    assert.ok(!doc.includes('helper doc'));
    assert.ok(doc.trimEnd().endsWith('TERMS OF USE: MIT License'), 'licence not forwarded');
  });

  it('forwards a closing comment that follows the last PUB with no section between', function () {
    const doc = buildDoc(['PUB only()', "'' only doc", '  x := 1', "'' closing note"]);
    assert.ok(doc.includes(' only doc'));
    assert.ok(doc.trimEnd().endsWith('closing note'));
  });
});

// ---------------------------------------------------------------------------
//  Preprocessor
// ---------------------------------------------------------------------------
describe('Interface document: preprocessor', function () {
  it('follows #undef, #elseifdef and #elseifndef as the compiler does', function () {
    const doc = buildDoc([
      '#define A',
      '#ifdef B',
      'PUB b_only()',
      '#elseifdef A',
      'PUB a_branch()',
      '#else',
      'PUB else_branch()',
      '#endif',
      '#undef A',
      '#ifdef A',
      'PUB after_undef()',
      '#endif',
      '#ifndef A',
      'PUB not_a()',
      '#endif',
      '#ifdef B',
      'PUB b_again()',
      '#elseifndef C',
      'PUB elseifndef_c()',
      '#endif'
    ]);
    assert.deepStrictEqual(methodSummary(doc), ['PUB a_branch()', 'PUB not_a()', 'PUB elseifndef_c()']);
    assert.ok(doc.includes('(No optional features active)'));
  });

  it('counts a symbol tested by #elseifdef as a feature', function () {
    const doc = buildDoc(['#define FAST', '#ifdef SLOW', 'PUB slow()', '#elseifdef FAST', 'PUB fast()', '#endif']);
    assert.ok(doc.includes('(Active features: FAST)'));
  });
});

// ---------------------------------------------------------------------------
//  Helpers
// ---------------------------------------------------------------------------
describe('Interface document: helpers', function () {
  it('wraps nothing, and never loops, when the continuation indent fills the width', function () {
    const builder = new InterfaceDocumentBuilder();
    const text = 'word '.repeat(40).trim();
    assert.deepStrictEqual(builder.wrapLine(text, ' '.repeat(120)), [text]);
    assert.deepStrictEqual(builder.wrapLine(text, ' '.repeat(100)), [text]);
    const wrapped = builder.wrapLine(text, '  ');
    assert.ok(wrapped.length > 1 && wrapped.every((line) => line.length <= InterfaceDocumentBuilder.MAX_LINE_WIDTH));
  });

  it('evaluates constant expressions with Spin2 precedence and 32-bit results', function () {
    const evaluator = new ConstantExpressionEvaluator(new Map([['BASE', 8]]));
    assert.strictEqual(evaluator.evaluate('1<<2*3'), 12);
    assert.strictEqual(evaluator.evaluate('BASE+2'), 10);
    assert.strictEqual(evaluator.evaluate('base*2'), 16);
    assert.strictEqual(evaluator.evaluate('$FFFF_FFFF'), -1);
    assert.strictEqual(evaluator.evaluate('-7/2'), -3);
    assert.strictEqual(evaluator.evaluate('-7//2'), -1);
    assert.strictEqual(evaluator.evaluate('"A"'), 65);
    assert.strictEqual(evaluator.evaluate('1.5'), undefined);
    assert.strictEqual(evaluator.evaluate('UNKNOWN+1'), undefined);
    assert.strictEqual(evaluator.evaluate('4/0'), undefined);
    assert.strictEqual(evaluator.evaluate('2 & 3'), undefined);
  });

  it('splits code from comments, keeping strings whole', function () {
    assert.deepStrictEqual(splitCodeAndComment(`A = "'" ' note`), { code: `A = "'"`, comment: 'note' });
    assert.deepStrictEqual(splitCodeAndComment('B = 4 { pixels }'), { code: 'B = 4', comment: '' });
    assert.deepStrictEqual(splitCodeAndComment("C = 1 {a 'b} + 2 ' c"), { code: 'C = 1   + 2', comment: 'c' });
  });

  it('replaces a Spin extension in any letter case, at the end of the name only', function () {
    assert.strictEqual(replaceSpinExtension('Top.SPIN2', '.txt'), 'Top.txt');
    assert.strictEqual(replaceSpinExtension('Top.Spin', ''), 'Top');
    assert.strictEqual(replaceSpinExtension('my.spin2.demo.spin2', '.bin'), 'my.spin2.demo.bin');
    assert.strictEqual(replaceSpinExtension('notes.txt', '.txt'), undefined);
  });

  it('treats paths differing only in letter case as the same file', function () {
    assert.strictEqual(isSameFileSpec('/work/Top.SPIN2', '/work/top.spin2'), true);
    assert.strictEqual(isSameFileSpec('/work/Top.txt', '/work/Top.spin2'), false);
  });
});
