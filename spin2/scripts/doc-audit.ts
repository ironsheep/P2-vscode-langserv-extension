// scripts/doc-audit.ts
//
// Documentation-drift audit. Advisory: it reports findings and still exits 0.
//
//   ORPHAN     a spinExtension.* or spin2.* name quoted in a user document that the shipped manifest, package.json,
//              does not contribute: it must be a contributes.configuration property key, a contributes.commands
//              id or a contributes.colors id. A quoted "Spin2: ..." command title must be a contributes.commands title. A name ending in "."
//              is a prefix and is satisfied by any configuration key or command id that starts with it.
//   DUPLICATE  a configuration key whose description differs, or that is missing, between package.json,
//              scripts/LIVE-package.json and scripts/TEST-package.json.
//   COMMANDS   a contributes.commands id that is missing from one of the three copies, or whose title differs.
//   COUNT      a line in README.md, ../README.md or ../Spin2-ToolChain.md that lists compilers (a line naming two
//              or more compilers next to each other and the word "compiler", or the rows of a table of "Compiler
//              provided by" entries) is compared with validCompilerIDs from client/src/spin.toolChain.rules.ts.
//              Names map to ids: PNut-TS or pnut_ts is pnut-ts, PNut is pnut, PNut-Fusion, PNut Fusion,
//              pnut_fusion or pnuts is pnuts, FlexSpin is flexspin. Ids in EXCLUDED_FROM_COMPILER_LIST are not
//              compilers (pnut-term-ts is a downloader and debug terminal) and are not expected in a compiler list.
//   UNMAINTAINABLE  a test count asserted in a user document. The runner reports a count only by running the
//              suite, which this script does not do, so each one is listed with file:line. CHANGELOG.md
//              records history and its counts are listed as HISTORICAL, not as findings.
//
// Document set: every git-tracked *.md listed from the git root, minus the excluded folders. spin2/DOCs/plans
// and spin2/DOCs/analysis are anchored to the repository root, where they live; .claude, .todo-mcp and
// node_modules are excluded at any depth. The examined scope is printed first with its reconciliation
// (tracked = examined + excluded by rule), and untracked, not-ignored .md files are listed and counted
// separately as not examined, so a document still being written is visible. CHANGELOG.md is examined, but is
// not scanned for ORPHAN because it quotes keys that no longer exist.
//
// Run from spin2/:   npx ts-node scripts/doc-audit.ts
// Exit status 0 whenever it ran over a non-empty scope; 1 when it cannot run: git fails, a document list line is
// not a .md path, a package.json copy or a compiler document is unreadable, the examined set is empty, no
// compiler id remains after the exclusions, a required compiler document yields no compiler list, or a
// package.json copy yields no configuration keys or no commands.
//
// Alternate inputs, for checking the audit itself against scratch copies:
//   DOC_AUDIT_REPO       repository root (default: git root above this script)
//   DOC_AUDIT_DOCLIST    file of repo-relative paths, one per line, used instead of git ls-files
//   DOC_AUDIT_UNTRACKED  file of repo-relative paths used instead of git ls-files --others --exclude-standard
//   DOC_AUDIT_EXT        extension folder holding package.json and scripts/ (default: <repo>/spin2)
//
// Not examined (known limits):
//   compiler lists split across lines, bullet lists, links, or separated by anything but comma, "and" or "or"
//   names other than spinExtension.* and spin2.* keys
//   command titles that are not quoted
//   test-count phrasings other than "<number> [qualifier] tests"
//   a compiler name the script does not map, such as FlexProp
//   DUPLICATE compares description and markdownDescription only
//
// Output goes through process.stdout.write, as in scripts/formatter-corpus-check.ts.

import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { validCompilerIDs } from '../client/src/spin.toolChain.rules';

const EXCLUDED_ROOT_DIRS: string[][] = [
  ['spin2', 'DOCs', 'plans'],
  ['spin2', 'DOCs', 'analysis']
];
const EXCLUDED_ANY_DEPTH: string[] = ['.claude', '.todo-mcp', 'node_modules'];
const EXCLUDED_FROM_COMPILER_LIST: string[] = ['pnut-term-ts'];
const HISTORY_DOC = 'CHANGELOG.md';
const COMPILER_DOCS: string[] = ['spin2/README.md', 'README.md', 'Spin2-ToolChain.md'];
const PACKAGE_COPIES: string[] = ['package.json', 'scripts/LIVE-package.json', 'scripts/TEST-package.json'];

// document names for each compiler id; the pnut pattern does not match PNut-TS, PNut-Term-TS or pnut_shell
const COMPILER_NAMES: Record<string, RegExp> = {
  'pnut-ts': /\bpnut[-_]ts\b/i,
  pnut: /\bpnut\b(?![-_\w])(?![ ]fusion\b)/i,
  pnuts: /\b(?:pnut[-_ ]fusion|pnuts)\b/i,
  flexspin: /\bflexspin\b/i
};

class CannotRun extends Error {}

function say(text: string): void {
  process.stdout.write(`${text}\n`);
}

function isExcluded(relPath: string): boolean {
  const segs = relPath.split('/');
  const dirs = segs.slice(0, -1);
  return EXCLUDED_ROOT_DIRS.some((dir) => dir.every((d, k) => dirs[k] === d)) || dirs.some((d) => EXCLUDED_ANY_DEPTH.includes(d));
}

function readText(fspec: string): string {
  try {
    return fs.readFileSync(fspec, 'utf8');
  } catch (e) {
    throw new CannotRun(`cannot read ${fspec}: ${(e as Error).message}`);
  }
}

function docPaths(text: string, source: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const bad = lines.find((l) => !l.endsWith('.md'));
  if (bad !== undefined) {
    throw new CannotRun(`${source} has a line that is not a .md path: ${bad}`);
  }
  return lines;
}

function trackedDocs(repo: string): string[] {
  const listFile = process.env.DOC_AUDIT_DOCLIST;
  return listFile ? docPaths(readText(listFile), listFile) : docPaths(gitList(repo, ['ls-files', '*.md']), 'git ls-files');
}

function untrackedDocs(repo: string): string[] {
  const listFile = process.env.DOC_AUDIT_UNTRACKED;
  if (listFile) {
    return docPaths(readText(listFile), listFile);
  }
  if (process.env.DOC_AUDIT_DOCLIST) {
    return [];
  }
  return docPaths(gitList(repo, ['ls-files', '--others', '--exclude-standard', '*.md']), 'git ls-files --others');
}

function gitList(repo: string, args: string[]): string {
  try {
    return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  } catch (e) {
    throw new CannotRun(`git ${args.join(' ')} failed in ${repo}: ${(e as Error).message}`);
  }
}

function defaultRepo(): string {
  try {
    return execFileSync('git', ['-C', __dirname, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  } catch (e) {
    throw new CannotRun(`git rev-parse failed: ${(e as Error).message}`);
  }
}

interface PackageCopy {
  name: string;
  commands: Map<string, string>; // contributes.commands id -> title
  described: Map<string, string>; // contributes.configuration property key -> description fields
  colors: Set<string>; // contributes.colors ids, quoted in the guides as theme color names
}

function loadPackage(ext: string, rel: string): PackageCopy {
  let json: unknown;
  try {
    json = JSON.parse(readText(path.join(ext, rel)));
  } catch (e) {
    if (e instanceof CannotRun) {
      throw e;
    }
    throw new CannotRun(`cannot parse ${rel}: ${(e as Error).message}`);
  }
  const contributes = (json as { contributes?: { configuration?: unknown; commands?: { command?: string; title?: string }[]; colors?: { id?: string }[] } })
    .contributes;
  const colors = new Set<string>();
  for (const c of contributes?.colors ?? []) {
    if (c.id) {
      colors.add(c.id);
    }
  }
  const commands = new Map<string, string>();
  for (const c of contributes?.commands ?? []) {
    if (c.command) {
      commands.set(c.command, c.title ?? '');
    }
  }
  const described = new Map<string, string>();
  const cfg = contributes?.configuration;
  const blocks = Array.isArray(cfg) ? cfg : cfg ? [cfg] : [];
  for (const block of blocks as { properties?: Record<string, { description?: string; markdownDescription?: string }> }[]) {
    for (const [key, def] of Object.entries(block.properties ?? {})) {
      described.set(key, `description=${def.description ?? ''}\nmarkdownDescription=${def.markdownDescription ?? ''}`);
    }
  }
  if (described.size === 0 || commands.size === 0) {
    throw new CannotRun(`${rel} yields ${described.size} configuration keys and ${commands.size} commands; both must be non-zero`);
  }
  return { name: rel, commands, described, colors };
}

function checkOrphans(docs: Map<string, string[]>, shipped: PackageCopy, out: string[]): void {
  const ids = [...shipped.described.keys(), ...shipped.commands.keys(), ...shipped.colors];
  const titles = new Set(shipped.commands.values());
  const isContributed = (name: string): boolean => (name.endsWith('.') ? ids.some((s) => s.startsWith(name)) : ids.includes(name));
  const keyRe = /(?<![\w./-])(?:spinExtension|spin2)\.[A-Za-z][\w]*(?:\.[A-Za-z][\w]*)*\.?/g;
  const titleRe = /(?:["\u201c`]|\*\*)Spin2: ([^"\u201d`*\n]+?)(?:["\u201d`]|\*\*)/g;
  for (const [rel, lines] of docs) {
    if (path.basename(rel) === HISTORY_DOC) {
      continue;
    }
    lines.forEach((line, i) => {
      for (const m of line.matchAll(keyRe)) {
        // a source file name such as spin2.formatter.base.ts is not a setting key
        if (!/\.(?:ts|js|json|md)$/.test(m[0]) && !isContributed(m[0])) {
          out.push(`ORPHAN ${rel}:${i + 1} key "${m[0]}" is not a configuration key or command id in ${shipped.name}`);
        }
      }
      for (const m of line.matchAll(titleRe)) {
        const title = `Spin2: ${m[1].trim()}`;
        if (!titles.has(title)) {
          out.push(`ORPHAN ${rel}:${i + 1} title "${title}" is not a command title in ${shipped.name}`);
        }
      }
    });
  }
}

function checkCommands(copies: PackageCopy[], out: string[]): void {
  const ids = new Set<string>();
  copies.forEach((c) => c.commands.forEach((_t, id) => ids.add(id)));
  for (const id of [...ids].sort()) {
    const absent = copies.filter((c) => !c.commands.has(id)).map((c) => c.name);
    if (absent.length > 0) {
      out.push(`COMMANDS ${id} is absent from ${absent.join(', ')}`);
      continue;
    }
    if (new Set(copies.map((c) => c.commands.get(id))).size > 1) {
      out.push(`COMMANDS ${id} title differs: ${copies.map((c) => `${c.name}: ${JSON.stringify(c.commands.get(id))}`).join(' | ')}`);
    }
  }
}

function checkDuplicates(copies: PackageCopy[], out: string[]): void {
  const keys = new Set<string>();
  copies.forEach((c) => c.described.forEach((_v, k) => keys.add(k)));
  for (const key of [...keys].sort()) {
    const present = copies.filter((c) => c.described.has(key));
    if (present.length < copies.length) {
      const missing = copies.filter((c) => !c.described.has(key)).map((c) => c.name);
      out.push(`DUPLICATE ${key} is absent from ${missing.join(', ')}`);
      continue;
    }
    const distinct = new Set(copies.map((c) => c.described.get(key)));
    if (distinct.size > 1) {
      const detail = copies.map((c) => `${c.name}: ${JSON.stringify((c.described.get(key) ?? '').split('\n')[0].replace('description=', ''))}`);
      out.push(`DUPLICATE ${key} description differs: ${detail.join(' | ')}`);
    }
  }
}

function namedCompilers(text: string): string[] {
  return Object.keys(COMPILER_NAMES).filter((id) => COMPILER_NAMES[id].test(text));
}

// True when two compiler names sit next to each other, separated only by a comma, "and" or "or" (and markup),
// which is how a prose list reads. A slash or a clause between them is a mention, not a list.
function hasNameSequence(text: string): boolean {
  const spans: { start: number; end: number }[] = [];
  for (const re of Object.values(COMPILER_NAMES)) {
    const g = new RegExp(re.source, 'gi');
    for (const m of text.matchAll(g)) {
      spans.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
    }
  }
  spans.sort((a, b) => a.start - b.start);
  for (let i = 0; i + 1 < spans.length; i++) {
    const gap = text.slice(spans[i].end, spans[i + 1].start);
    if (/^[\s,*_`]*(?:(?:and|or)[\s*_`]+)?$/i.test(gap) && /[\s,]/.test(gap)) {
      return true;
    }
  }
  return false;
}

function compareCompilerList(rel: string, line: number, named: string[], expected: string[], out: string[]): void {
  const missing = expected.filter((id) => !named.includes(id));
  if (missing.length > 0) {
    out.push(`COUNT ${rel}:${line} names ${named.length} of ${expected.length} compilers (${named.join(', ')}); missing: ${missing.join(', ')}`);
  }
}

function checkCompilerLists(docs: Map<string, string[]>, out: string[], say2: (s: string) => void): void {
  const expected = validCompilerIDs.filter((id) => !EXCLUDED_FROM_COMPILER_LIST.includes(id));
  if (expected.length === 0) {
    throw new CannotRun('validCompilerIDs minus the exclusions is empty; there is nothing to compare compiler lists with');
  }
  say2(`compiler ids from validCompilerIDs: ${validCompilerIDs.join(', ')}; expected in a compiler list: ${expected.join(', ')}`);
  for (const rel of COMPILER_DOCS) {
    const lines = docs.get(rel);
    if (!lines) {
      throw new CannotRun(`compiler document ${rel} is not in the examined set`);
    }
    let lists = 0;
    let tableRows: { line: number; named: string[] }[] = [];
    const flushTable = (): void => {
      if (tableRows.length > 0) {
        lists++;
        const named = [...new Set(tableRows.flatMap((r) => r.named))];
        compareCompilerList(rel, tableRows[0].line, named, expected, out);
        tableRows = [];
      }
    };
    lines.forEach((text, i) => {
      if (/^\|.*\bCompiler provided\b/.test(text)) {
        tableRows.push({ line: i + 1, named: namedCompilers(text.split('|')[1] ?? '') });
        return;
      }
      flushTable();
      const named = namedCompilers(text);
      if (named.length >= 2 && /compilers?\b/i.test(text) && hasNameSequence(text)) {
        lists++;
        compareCompilerList(rel, i + 1, named, expected, out);
      }
    });
    flushTable();
    if (lists === 0) {
      throw new CannotRun(`${rel} yields no compiler list; the compiler check would pass without looking`);
    }
    say2(`  ${rel}: ${lists} compiler list(s) examined`);
  }
}

function checkTestCounts(docs: Map<string, string[]>, out: string[]): number {
  const countRe = /(?<![\w.,-])\d[\d,]*\+?\s+(?:(?:new|unit|automated|grammar|formatter|e2e|parser|regression|binary|safety|doc generation)\s+){0,2}tests\b/i;
  let found = 0;
  for (const [rel, lines] of docs) {
    lines.forEach((text, i) => {
      const m = countRe.exec(text);
      if (m) {
        found++;
        const kind = path.basename(rel) === HISTORY_DOC ? 'HISTORICAL' : 'UNMAINTAINABLE';
        out.push(`COUNT ${kind} ${rel}:${i + 1} asserts "${m[0]}"; no runner output without a full-suite run`);
      }
    });
  }
  return found;
}

function main(): number {
  const repo = path.resolve(process.env.DOC_AUDIT_REPO || defaultRepo());
  const ext = path.resolve(process.env.DOC_AUDIT_EXT || path.join(repo, 'spin2'));
  const tracked = trackedDocs(repo);
  const untracked = untrackedDocs(repo);
  const excluded = tracked.filter(isExcluded);
  const examined = tracked.filter((p) => !isExcluded(p));
  say('doc-audit scope');
  say(`  repository: ${repo}`);
  say(`  extension folder: ${ext}`);
  say(`  document set: ${process.env.DOC_AUDIT_DOCLIST ? `list file ${process.env.DOC_AUDIT_DOCLIST}` : 'git ls-files "*.md" from the repository root'}`);
  say(`  tracked .md files: ${tracked.length}; examined: ${examined.length}; excluded by rule: ${excluded.length}; ${examined.length + excluded.length === tracked.length ? 'reconciled' : 'NOT RECONCILED'}`);
  say(`  not examined (untracked, not ignored): ${untracked.length}`);
  say(`  exclusion rule: under ${EXCLUDED_ROOT_DIRS.map((d) => d.join('/')).join(', ')} from the repository root; any depth: ${EXCLUDED_ANY_DEPTH.join(', ')}`);
  excluded.forEach((p) => say(`  excluded: ${p}`));
  untracked.forEach((p) => say(`  not examined (untracked): ${p}`));
  examined.forEach((p) => say(`  examined: ${p}`));
  if (examined.length === 0) {
    say('examined set is empty; nothing to audit');
    return 1;
  }
  const docs = new Map<string, string[]>();
  for (const rel of examined) {
    docs.set(rel, readText(path.join(repo, rel)).split(/\r?\n/));
  }
  const copies = PACKAGE_COPIES.map((rel) => loadPackage(ext, rel));
  say(`  package.json copies: ${copies.map((c) => `${c.name} (${c.described.size} configuration keys, ${c.commands.size} commands)`).join(', ')}`);
  say(`  shipped manifest for ORPHAN: ${copies[0].name}`);
  say(`  compiler ids: validCompilerIDs imported from ${require.resolve('../client/src/spin.toolChain.rules')}`);

  const orphans: string[] = [];
  const duplicates: string[] = [];
  const counts: string[] = [];
  checkOrphans(docs, copies[0], orphans);
  checkDuplicates(copies, duplicates);
  checkCommands(copies, duplicates);
  checkCompilerLists(docs, counts, say);
  const testCounts = checkTestCounts(docs, counts);
  say(`  test counts found: ${testCounts}`);

  say('findings');
  for (const group of [orphans, duplicates, counts]) {
    group.forEach(say);
  }
  say(`summary: ${orphans.length} ORPHAN, ${duplicates.length} DUPLICATE/COMMANDS, ${counts.length} COUNT lines`);
  return 0;
}

try {
  process.exitCode = main();
} catch (e) {
  if (e instanceof CannotRun) {
    say(`doc-audit cannot run: ${e.message}`);
    process.exitCode = 1;
  } else {
    throw e;
  }
}
