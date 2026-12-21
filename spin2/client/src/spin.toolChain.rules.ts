'use strict';

import * as path from 'path';
import { replaceSpinExtension } from './spin.code.utils';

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

// True when the selected compiler can build a P1 (.spin) file. FlexSpin and pnuts can; pnut, pnut-ts and none selected cannot.
export function canBuildP1(selectedCompilerId: string | undefined): boolean {
  return selectedCompilerId === PATH_FLEXSPIN || selectedCompilerId === PATH_PNUTS;
}

export type LoaderFileKind = 'spin' | 'spin2' | 'pasm' | 'other';

export interface LoaderControls {
  debug: boolean;
  download: boolean;
  propPlug: boolean;
}

// Which of the debug, download and PropPlug status bar controls to show for the active document.
// Every compiler shows all three for a .spin2 file. A compiler that builds P1 also shows all three for .spin and .p2asm files,
// except pnuts: it refuses -d for P1, so it shows no debug control for .spin, and it downloads P1 only through
// proploader, so download and PropPlug show only when proploader was discovered. pnuts shows nothing for .p2asm.
export function loaderControlsFor(
  selectedCompilerId: string | undefined,
  compilerInstalled: boolean,
  fileKind: LoaderFileKind,
  proploaderFound: boolean
): LoaderControls {
  const all: LoaderControls = { debug: true, download: true, propPlug: true };
  const none: LoaderControls = { debug: false, download: false, propPlug: false };
  if (!compilerInstalled) {
    return none;
  }
  if (fileKind === 'spin2') {
    return all;
  }
  if (!canBuildP1(selectedCompilerId)) {
    return none;
  }
  if (selectedCompilerId === PATH_PNUTS) {
    return fileKind === 'spin' ? { debug: false, download: proploaderFound, propPlug: proploaderFound } : none;
  }
  return fileKind === 'other' ? none : all;
}

// Compiler options shared by pnut-ts and pnuts: -d if debug, -l if listing, then the include pairs as given.
// P1 has no DEBUG, so a P1 build never gets -d (pnuts refuses it).
export function buildPnutOptions(isP2: boolean, debug: boolean, listing: boolean, includePairs: string[]): string[] {
  const options: string[] = [];
  if (debug && isP2) {
    options.push('-d');
  }
  if (listing) {
    options.push('-l');
  }
  options.push(...includePairs);
  return options;
}

// The binary a pnut-ts or pnuts build writes: .bin for a P2 source, .binary for a P1 source.
// Undefined when the file name has no Spin extension.
export function pnutBinaryName(sourceFileName: string, isP2: boolean): string | undefined {
  return replaceSpinExtension(sourceFileName, isP2 ? '.bin' : '.binary');
}

// The program that downloads a P1 binary built by pnuts: proploader when discovery found it, else none.
// This is the one place that choice is made.
export function chooseP1Loader(toolPaths: Record<string, string>): string | undefined {
  const proploaderFSpec: string | undefined = toolPaths[PATH_PROPLOADER];
  return proploaderFSpec !== undefined && proploaderFSpec.length > 0 ? proploaderFSpec : undefined;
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
