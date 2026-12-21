'use strict';

import * as path from 'path';

// Compiler and tool identifiers. Each ID is the program's name. This module loads without the VS Code host.

export const PATH_FLEXSPIN: string = 'flexspin';
export const PATH_LOADP2: string = 'loadp2';
export const PATH_PROPLOADER: string = 'proploader';
export const PATH_PNUT: string = 'pnut';
export const PATH_PNUT_TS: string = 'pnut-ts';
export const PATH_PNUT_TERM_TS: string = 'pnut-term-ts';
export const PATH_PNUTS: string = 'pnuts';
export const PATH_LOADER_BIN: string = 'flashloader';

export const validCompilerIDs: string[] = [PATH_PNUT_TS, PATH_PNUT_TERM_TS, PATH_PNUT, PATH_PNUTS, PATH_FLEXSPIN];

export interface DiscoveredCompiler {
  compilerID: string;
  compilerFSpec: string;
}

// Build the list of compilers found, keyed by each compiler's program path so that two compilers
// installed in one folder stay separate. Entries with an unknown compiler ID are left out.
// Entries already in existingList are kept.
export function buildCompilersFound(discovered: DiscoveredCompiler[], existingList: Record<string, string> = {}): Record<string, string> {
  const compilersFound: Record<string, string> = { ...existingList };
  for (const compiler of discovered) {
    if (validCompilerIDs.includes(compiler.compilerID)) {
      compilersFound[compiler.compilerFSpec] = compiler.compilerID;
    }
  }
  return compilersFound;
}

// True when the file's base name, without a .exe extension, is exactly pnuts or pnut-fusion.
// Case is ignored, so PNUTS.EXE is taken too.
export function isPnutsCompilerName(filePath: string): boolean {
  let name = path.basename(filePath).toLowerCase();
  if (name.endsWith('.exe')) {
    name = name.slice(0, -4);
  }
  return name === PATH_PNUTS || name === 'pnut-fusion';
}
