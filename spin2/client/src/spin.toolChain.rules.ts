'use strict';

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
