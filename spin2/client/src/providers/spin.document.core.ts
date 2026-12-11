'use strict';
// client/src/providers/spin.document.core.ts
//
// Builds the text of an object's interface document ("Generate Documentation") from its
// source lines. Has no VS Code dependency, so the unit tests can run it directly; the
// DocGenerator command reads the editor, calls this, and writes the result.

import { SpinCodeUtils, eParseState } from '../spin.code.utils';

// --- Interfaces for documented CON block content ---

interface IDocConstant {
  name: string;
  value: string; // the value as text: the expression as written, or an enumeration's computed value ('' when unknown)
  trailingComment: string; // from ' comment on same line
  docComment: string[]; // from preceding ' lines
}

interface IDocStructMember {
  type: string; // "BYTE", "WORD", "LONG", or struct name
  name: string;
  countText: string; // the array count as written, '' when not an array
}

interface IDocStructure {
  name: string;
  signature: string; // full STRUCT declaration text
  members: IDocStructMember[]; // empty for an alias
  aliasOf: string; // name of the structure this one renames ('' when not an alias)
  docComment: string[]; // from preceding ' lines
}

interface IDocConSection {
  heading: string; // from CON line comment
  constants: IDocConstant[];
  structures: IDocStructure[];
}

/**
 * Tracks the Spin2 preprocessor (#define, #undef, #ifdef, #ifndef, #elseifdef, #elseifndef,
 * #else, #endif) so lines in inactive branches can be skipped.
 */
class PreprocessorState {
  private static readonly directiveRegEx = /^#(define|undef|ifdef|ifndef|elseifdef|elseifndef|else|endif|include|error|warn|pragma)\b/i;

  public linesDisabled: boolean = false;
  public readonly definedSymbols: Set<string> = new Set();
  public readonly referencedSymbols: Set<string> = new Set();
  private frames: { parentDisabled: boolean; branchTaken: boolean }[] = [];

  public static isDirective(trimmedLine: string): boolean {
    return PreprocessorState.directiveRegEx.test(trimmedLine);
  }

  /**
   * Apply one directive line.
   * @param trimmedLine the directive line, trimmed
   * @param trackReferences true to record the symbols tested by conditionals
   */
  public apply(trimmedLine: string, trackReferences: boolean): void {
    const directiveMatch = trimmedLine.match(PreprocessorState.directiveRegEx);
    if (!directiveMatch) {
      return;
    }
    const directive = directiveMatch[1].toLowerCase();
    const parts = trimmedLine.split(/[ \t]+/).filter(Boolean);
    const symbol = parts.length > 1 ? parts[1].toUpperCase() : '';
    const isConditional = directive === 'ifdef' || directive === 'ifndef' || directive === 'elseifdef' || directive === 'elseifndef';
    if (isConditional && symbol.length > 0 && trackReferences) {
      this.referencedSymbols.add(symbol);
    }
    switch (directive) {
      case 'define':
        if (!this.linesDisabled && symbol.length > 0) {
          this.definedSymbols.add(symbol);
        }
        break;
      case 'undef':
        if (!this.linesDisabled && symbol.length > 0) {
          this.definedSymbols.delete(symbol);
        }
        break;
      case 'ifdef':
      case 'ifndef':
        if (symbol.length > 0) {
          const frame = { parentDisabled: this.linesDisabled, branchTaken: false };
          this.frames.push(frame);
          if (!frame.parentDisabled) {
            const isDefined = this.definedSymbols.has(symbol);
            const condition = directive === 'ifdef' ? isDefined : !isDefined;
            this.linesDisabled = !condition;
            frame.branchTaken = condition;
          }
        }
        break;
      case 'elseifdef':
      case 'elseifndef':
        if (symbol.length > 0 && this.frames.length > 0) {
          const frame = this.frames[this.frames.length - 1];
          if (!frame.parentDisabled) {
            if (frame.branchTaken) {
              this.linesDisabled = true;
            } else {
              const isDefined = this.definedSymbols.has(symbol);
              const condition = directive === 'elseifdef' ? isDefined : !isDefined;
              this.linesDisabled = !condition;
              frame.branchTaken = condition;
            }
          }
        }
        break;
      case 'else':
        if (this.frames.length > 0) {
          const frame = this.frames[this.frames.length - 1];
          if (!frame.parentDisabled) {
            this.linesDisabled = frame.branchTaken;
            frame.branchTaken = true;
          }
        }
        break;
      case 'endif':
        if (this.frames.length > 0) {
          this.linesDisabled = this.frames.pop()!.parentDisabled;
        }
        break;
      default:
        // #include, #error, #warn, #pragma: no effect on which lines are active
        break;
    }
  }
}

/**
 * Evaluates the constant expressions the document needs (enumeration starts and steps,
 * structure array counts): integer literals, constants already known, + - * / // << >>,
 * unary minus and parentheses, with Spin2's precedence (shifts bind tighter than * / //,
 * which bind tighter than + -) and 32-bit results. Anything else is not evaluated.
 */
export class ConstantExpressionEvaluator {
  private tokens: string[] = [];
  private position: number = 0;

  constructor(private readonly knownValues: Map<string, number>) {}

  /**
   * @param text the expression
   * @returns its value, or undefined when it cannot be evaluated here
   */
  public evaluate(text: string): number | undefined {
    const tokens = this._tokenize(text);
    if (tokens === undefined || tokens.length === 0) {
      return undefined;
    }
    this.tokens = tokens;
    this.position = 0;
    try {
      const value = this._parseAdditive();
      if (this.position !== this.tokens.length) {
        return undefined;
      }
      return value;
    } catch {
      return undefined;
    }
  }

  private _tokenize(text: string): string[] | undefined {
    const tokens: string[] = [];
    const tokenRegEx = /\s*(\$[0-9a-fA-F_]+|%%[0-3_]+|%[01_]+|\d[\d_]*(?![\d_.eE])|[a-zA-Z_]\w*|"[^"]"|\/\/|<<|>>|[-+*/()])/y;
    let offset = 0;
    const trimmed = text.trim();
    while (offset < trimmed.length) {
      tokenRegEx.lastIndex = offset;
      const match = tokenRegEx.exec(trimmed);
      if (match === null) {
        return undefined;
      }
      tokens.push(match[1]);
      offset = tokenRegEx.lastIndex;
    }
    return tokens;
  }

  private _peek(): string | undefined {
    return this.position < this.tokens.length ? this.tokens[this.position] : undefined;
  }

  private _parseAdditive(): number {
    let value = this._parseMultiplicative();
    for (let op = this._peek(); op === '+' || op === '-'; op = this._peek()) {
      this.position++;
      const rhs = this._parseMultiplicative();
      value = op === '+' ? (value + rhs) | 0 : (value - rhs) | 0;
    }
    return value;
  }

  private _parseMultiplicative(): number {
    let value = this._parseShift();
    for (let op = this._peek(); op === '*' || op === '/' || op === '//'; op = this._peek()) {
      this.position++;
      const rhs = this._parseShift();
      if (op === '*') {
        value = Math.imul(value, rhs);
      } else {
        if (rhs === 0) {
          throw new Error('division by zero');
        }
        value = op === '/' ? Math.trunc(value / rhs) | 0 : (value % rhs) | 0;
      }
    }
    return value;
  }

  private _parseShift(): number {
    let value = this._parseUnary();
    for (let op = this._peek(); op === '<<' || op === '>>'; op = this._peek()) {
      this.position++;
      const rhs = this._parseUnary();
      value = op === '<<' ? value << (rhs & 31) : (value >>> (rhs & 31)) | 0;
    }
    return value;
  }

  private _parseUnary(): number {
    if (this._peek() === '-') {
      this.position++;
      return -this._parseUnary() | 0;
    }
    return this._parsePrimary();
  }

  private _parsePrimary(): number {
    const token = this._peek();
    if (token === undefined) {
      throw new Error('expression ends early');
    }
    this.position++;
    if (token === '(') {
      const value = this._parseAdditive();
      if (this._peek() !== ')') {
        throw new Error('missing )');
      }
      this.position++;
      return value;
    }
    if (token.startsWith('"')) {
      return token.charCodeAt(1);
    }
    const digits = token.replace(/_/g, '');
    let value: number;
    if (digits.startsWith('$')) {
      value = parseInt(digits.substring(1), 16);
    } else if (digits.startsWith('%%')) {
      value = parseInt(digits.substring(2), 4);
    } else if (digits.startsWith('%')) {
      value = parseInt(digits.substring(1), 2);
    } else if (/^\d/.test(digits)) {
      value = parseInt(digits, 10);
    } else {
      const known = this.knownValues.get(token.toUpperCase());
      if (known === undefined) {
        throw new Error(`unknown name ${token}`);
      }
      return known;
    }
    if (isNaN(value)) {
      throw new Error(`bad number ${token}`);
    }
    return value | 0;
  }
}

/**
 * Split one line of Spin code into its code and its trailing ' comment. Strings are kept
 * whole; { } and {{ }} comments are removed from the code.
 * @returns the code, trimmed, and the text after the first ' outside strings and braces
 */
export function splitCodeAndComment(text: string): { code: string; comment: string } {
  let code = '';
  let inString = false;
  let offset = 0;
  while (offset < text.length) {
    const ch = text.charAt(offset);
    if (inString) {
      code += ch;
      if (ch === '"') {
        inString = false;
      }
      offset++;
    } else if (ch === '"') {
      inString = true;
      code += ch;
      offset++;
    } else if (ch === '{') {
      let depth = 0;
      let closeOffset = offset;
      for (; closeOffset < text.length; closeOffset++) {
        const braceCh = text.charAt(closeOffset);
        if (braceCh === '{') {
          depth++;
        } else if (braceCh === '}') {
          depth--;
          if (depth === 0) {
            break;
          }
        }
      }
      if (closeOffset >= text.length) {
        // comment runs past the end of the line
        return { code: code.trim(), comment: '' };
      }
      code += ' ';
      offset = closeOffset + 1;
    } else if (ch === "'") {
      return { code: code.trim(), comment: text.substring(offset + 1).trim() };
    } else {
      code += ch;
      offset++;
    }
  }
  return { code: code.trim(), comment: '' };
}

/**
 * Split text at a separator that is outside strings, ( ) and [ ].
 */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inString = false;
  let partStart = 0;
  for (let offset = 0; offset < text.length; offset++) {
    const ch = text.charAt(offset);
    if (inString) {
      if (ch === '"') {
        inString = false;
      }
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '(' || ch === '[') {
      depth++;
    } else if (ch === ')' || ch === ']') {
      depth--;
    } else if (ch === separator && depth === 0) {
      parts.push(text.substring(partStart, offset));
      partStart = offset + 1;
    }
  }
  parts.push(text.substring(partStart));
  return parts;
}

/**
 * Split a trailing [count] from text such as "NAME[3]" or "#BASE+2[$10]".
 * @returns the text before the brackets and the count text ('' when there is none)
 */
function splitTrailingCount(text: string): { head: string; countText: string } {
  const trimmed = text.trim();
  if (!trimmed.endsWith(']')) {
    return { head: trimmed, countText: '' };
  }
  let depth = 0;
  for (let offset = trimmed.length - 1; offset >= 0; offset--) {
    const ch = trimmed.charAt(offset);
    if (ch === ']') {
      depth++;
    } else if (ch === '[') {
      depth--;
      if (depth === 0) {
        return { head: trimmed.substring(0, offset).trim(), countText: trimmed.substring(offset + 1, trimmed.length - 1).trim() };
      }
    }
  }
  return { head: trimmed, countText: '' };
}

export class InterfaceDocumentBuilder {
  private spinCodeUtils: SpinCodeUtils = new SpinCodeUtils();
  private endOfLineStr: string = '\r\n';
  private outText: string[] = [];
  private logFn: ((message: string) => void) | undefined;

  // every constant whose value is known, by upper-case name (all CON blocks)
  private constantValues: Map<string, number> = new Map();
  // every STRUCT declared in the file, by upper-case name (all CON blocks)
  private structDeclarations: Map<string, IDocStructure> = new Map();
  // enumeration state of the current CON block
  private enumValue: number | undefined = 0;
  private enumStep: number | undefined = 1;

  constructor(logFn?: (message: string) => void) {
    this.logFn = logFn;
  }

  private logMessage(message: string): void {
    if (this.logFn) {
      this.logFn(message);
    }
  }

  private emit(text: string): void {
    this.outText.push(text + this.endOfLineStr);
  }

  /**
   * Build the interface document for one object.
   * @param lines the source lines, without line endings
   * @param objectName the object name for the heading (the filename without its extension)
   * @param endOfLineStr the line ending to write ('\r\n' or '\n')
   * @returns the whole document text
   */
  public build(lines: string[], objectName: string, endOfLineStr: string): string {
    this.endOfLineStr = endOfLineStr;
    this.outText = [];
    this.constantValues = new Map();
    this.structDeclarations = new Map();
    this.enumValue = 0;
    this.enumStep = 1;
    let bHuntingForVersion: boolean = true; // initially we re hunting for a {Spin2_v##} spec in file-top comments

    let shouldEmitTopDocComments: boolean = true;

    let currState: eParseState = eParseState.inCon; // compiler defaults to CON at start!
    let priorState: eParseState = currState;

    let pubsFound: number = 0;
    const pubSignatures: string[] = [];

    let requiredLanguageVersion: number = 0;

    // --- CON documentation collection state ---
    const docConSections: IDocConSection[] = [];
    // the file starts in an implicit CON block
    let currentDocConSection: IDocConSection | undefined = { heading: '', constants: [], structures: [] };
    let inConBlock: boolean = true; // compiler defaults to CON at start
    let conBlockIsDocumented: boolean = false;
    let currentConHeading: string = '';
    let pendingDocComment: string[] = [];

    // --- Preprocessor state tracking ---
    let preProcessor = new PreprocessorState();

    // the last line holding code: doc comments after it are file-bottom comments
    let lastCodeLineIdx: number = -1;

    //
    // 1st pass: collect top doc comments, PUB signatures, and documented CON block content
    //
    const topDocLines: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      const lineNbr = i + 1;
      const trimmedLine = lineText.trim();

      if (bHuntingForVersion && this.spinCodeUtils.containsSpinLanguageSpec(trimmedLine)) {
        bHuntingForVersion = false; // done we found it
        requiredLanguageVersion = this.spinCodeUtils.versionFromSpinLanguageSpec(trimmedLine);
        this.logMessage(`+ (DBG) generateDocument() requiredLanguageVersion=(${requiredLanguageVersion}) at Ln#${lineNbr} [${trimmedLine}]`);
      }

      // --- Handle multi-line comment states ---
      if (currState == eParseState.inMultiLineDocComment) {
        const closingOffset = lineText.indexOf('}}');
        if (closingOffset != -1) {
          currState = priorState;
          if (trimmedLine.length > 2 && shouldEmitTopDocComments) {
            topDocLines.push(trimmedLine);
          }
        } else {
          if (shouldEmitTopDocComments) {
            topDocLines.push(trimmedLine);
          }
        }
        continue;
      } else if (currState == eParseState.inMultiLineComment) {
        const openingOffset = lineText.indexOf('{');
        const closingOffset = lineText.indexOf('}');
        if (openingOffset != -1 && closingOffset != -1 && openingOffset < closingOffset) {
          // nested {cmt} line — do nothing
        } else if (closingOffset != -1) {
          currState = priorState;
        }
        continue;
      }

      // --- Preprocessor directive handling ---
      // (a '#' line that is not a directive is code: an enumeration in a CON block)
      if (PreprocessorState.isDirective(trimmedLine)) {
        preProcessor.apply(trimmedLine, true);
        continue; // preprocessor lines are not content
      }

      // skip lines disabled by preprocessor
      if (preProcessor.linesDisabled) {
        continue;
      }

      // --- Section start detection ---
      const sectionStatus = this.spinCodeUtils.isSectionStartLine(lineText);
      if (sectionStatus.isSectionStart) {
        // finalize any current documented CON section
        if (currentDocConSection && conBlockIsDocumented) {
          const hasContent = currentDocConSection.constants.length > 0 || currentDocConSection.structures.length > 0;
          if (hasContent) {
            docConSections.push(currentDocConSection);
          }
        }
        currentDocConSection = undefined;
        conBlockIsDocumented = false;

        currState = sectionStatus.inProgressStatus;
        if (currState === eParseState.inCon) {
          inConBlock = true;
          pendingDocComment = [];
          // each CON block starts its enumeration at 0, step 1
          this.enumValue = 0;
          this.enumStep = 1;
          currentConHeading = this._extractSectionComment(lineText);
          currentDocConSection = {
            heading: currentConHeading,
            constants: [],
            structures: []
          };
          // detect {Spin2_Doc_CON} on the CON keyword line itself
          if (this.spinCodeUtils.containsDocConDirective(lineText)) {
            conBlockIsDocumented = true;
            this.logMessage(`+ (DBG) generateDocument() ` + `Found {Spin2_Doc_CON} on CON line at Ln#${lineNbr}`);
          }
        } else {
          inConBlock = false;
        }
      }

      // --- Handle comment lines ---
      if (trimmedLine.startsWith('{{')) {
        const openingOffset = lineText.indexOf('{{');
        const closingOffset = lineText.indexOf('}}', openingOffset + 2);
        if (closingOffset != -1) {
          // single-line block doc comment — skip
        } else {
          priorState = currState;
          currState = eParseState.inMultiLineDocComment;
          if (trimmedLine.length > 2 && shouldEmitTopDocComments) {
            topDocLines.push(trimmedLine);
          }
        }
        continue;
      } else if (trimmedLine.startsWith('{')) {
        // check for {Spin2_Doc_CON} directive anywhere in CON block
        // (blank lines or comments may precede it)
        if (inConBlock && this.spinCodeUtils.containsDocConDirective(trimmedLine)) {
          conBlockIsDocumented = true;
          this.logMessage(`+ (DBG) generateDocument() ` + `Found {Spin2_Doc_CON} at Ln#${lineNbr}`);
          continue;
        }
        const openingOffset = lineText.indexOf('{');
        const closingOffset = lineText.indexOf('}', openingOffset + 1);
        if (closingOffset == -1) {
          priorState = currState;
          currState = eParseState.inMultiLineComment;
        }
        continue;
      } else if (trimmedLine.startsWith("''")) {
        if (shouldEmitTopDocComments && trimmedLine.length > 2) {
          topDocLines.push(trimmedLine.substring(2));
        }
        continue;
      } else if (trimmedLine.startsWith("'")) {
        // collect non-doc comments within documented CON blocks
        // (convention: constants/enums/structs use ' not '')
        if (inConBlock && conBlockIsDocumented) {
          const cmtText = trimmedLine.substring(1).trim();
          if (cmtText.length > 0) {
            pendingDocComment.push(cmtText);
          }
        }
        continue;
      }

      if (trimmedLine.length === 0) {
        // blank line resets pending doc comment
        pendingDocComment = [];
        continue;
      }

      // --- Non-comment, non-directive line = code ---
      lastCodeLineIdx = i;
      if (sectionStatus.isSectionStart && bHuntingForVersion) {
        this.logMessage(`+ (DBG) generateDocument() STOP HUNT at Ln#${lineNbr} [${trimmedLine}]`);
        bHuntingForVersion = false;
      }

      // --- Collect PUB method signatures ---
      if (sectionStatus.isSectionStart && currState == eParseState.inPub) {
        pubsFound++;
        shouldEmitTopDocComments = false;
        const trimmedNonCommentLine = this.getNonCommentLineRemainder(0, trimmedLine);
        pubSignatures.push(trimmedNonCommentLine);
      }

      // --- Read CON block content (every block: values and structure sizes; list documented ones) ---
      if (inConBlock) {
        // on the CON line itself, content follows the keyword and the comment is the block heading
        const isConLine: boolean = sectionStatus.isSectionStart;
        const lineParts = splitCodeAndComment(isConLine ? lineText.substring(3) : lineText);
        if (lineParts.code.length > 0) {
          const docSection = conBlockIsDocumented ? currentDocConSection : undefined;
          const trailingComment = isConLine ? '' : this._stripDocConDirective(lineParts.comment);
          this._readConLine(lineParts.code, trailingComment, pendingDocComment, docSection, lineNbr);
          pendingDocComment = [];
        }
      }
    }

    // finalize last documented CON section if any
    if (currentDocConSection && conBlockIsDocumented) {
      const hasContent = currentDocConSection.constants.length > 0 || currentDocConSection.structures.length > 0;
      if (hasContent) {
        docConSections.push(currentDocConSection);
      }
    }

    // Separate structures from constant sections for summary output
    const allDocStructures: IDocStructure[] = [];
    for (const section of docConSections) {
      for (const struct of section.structures) {
        allDocStructures.push(struct);
      }
    }

    //
    // EMIT: Write the document
    //

    // --- Top doc comments (file header) ---
    for (const docLine of topDocLines) {
      this._emitWrapped(docLine, '  ');
    }

    // --- Object Interface header ---
    this.emit('');
    const introText: string = 'Object "' + objectName + '" Interface:';
    this.emit(introText);
    if (requiredLanguageVersion > 0) {
      const lanVersionText = `  (Requires Spin2 Language v${requiredLanguageVersion})`;
      this.emit(lanVersionText);
    }
    // show which external feature flags are active
    // external = referenced in #ifdef/#ifndef/#elseifdef/#elseifndef
    // active = also locally #define'd (e.g., cascaded)
    if (preProcessor.referencedSymbols.size > 0) {
      const activeFeatures = [...preProcessor.referencedSymbols].filter((s) => preProcessor.definedSymbols.has(s)).sort();
      if (activeFeatures.length > 0) {
        const defList = activeFeatures.join(', ');
        this._emitWrapped(`  (Active features: ${defList})`, '    ');
      } else {
        this.emit('  (No optional features active)');
      }
    }
    this.emit('');

    // --- Interface Summary: Public Constants ---
    const hasDocConstants = docConSections.some((s) => s.constants.length > 0);
    if (hasDocConstants) {
      this.emit(this._sectionHeader('Public Constants'));
      this.emit('');
      const allConstNames: string[] = [];
      for (const section of docConSections) {
        for (const c of section.constants) {
          allConstNames.push(c.name);
        }
      }
      this._emitWrapped(`  ${allConstNames.join(', ')}`, '  ');
      this.emit('');
    }

    // --- Interface Summary: Public Structures ---
    if (allDocStructures.length > 0) {
      this.emit(this._sectionHeader('Public Structures'));
      this.emit('');
      for (const struct of allDocStructures) {
        this.emit(`  ${struct.signature}`);
      }
      this.emit('');
    }

    // --- Interface Summary: Public Methods ---
    if (pubSignatures.length > 0) {
      this.emit(this._sectionHeader('Public Methods'));
      this.emit('');
      for (const sig of pubSignatures) {
        this.emit(sig);
      }
      this.emit('');
    }

    // --- Constant Details ---
    if (hasDocConstants) {
      this.emit('');
      this.emit('');
      this.emit(this._sectionHeader('Constant Details'));
      this.emit('');
      for (const section of docConSections) {
        if (section.constants.length > 0) {
          const heading = section.heading.length > 0 ? this._toTitleCase(section.heading) : 'Constants';
          const headingUnderline = '_'.repeat(heading.length);
          this.emit(heading);
          this.emit(headingUnderline);
          // compute column widths for alignment
          let maxNameLen = 0;
          let maxValueLen = 0;
          for (const c of section.constants) {
            if (c.name.length > maxNameLen) maxNameLen = c.name.length;
            if (c.value.length > maxValueLen) maxValueLen = c.value.length;
          }
          // compute indent for wrapped comment continuation
          const cmtIndent = ' '.repeat(2 + maxNameLen + 3 + maxValueLen + 4);
          for (const c of section.constants) {
            // emit any doc comments above this constant
            if (c.docComment.length > 0) {
              for (const dc of c.docComment) {
                this._emitWrapped(`  ${dc}`, '  ');
              }
            }
            const paddedName = c.name.padEnd(maxNameLen);
            let constLine: string;
            if (c.value.length > 0) {
              const paddedValue = c.value.padStart(maxValueLen);
              constLine = `  ${paddedName} = ${paddedValue}`;
            } else {
              // value not known here: name only, comment kept in its column
              constLine = c.trailingComment.length > 0 ? `  ${paddedName}${' '.repeat(3 + maxValueLen)}` : `  ${c.name}`;
            }
            if (c.trailingComment.length > 0) {
              constLine += `    ${c.trailingComment}`;
            }
            this._emitWrapped(constLine, cmtIndent);
          }
          this.emit('');
        }
      }
    }

    // --- Structure Details ---
    if (allDocStructures.length > 0) {
      this.emit('');
      this.emit('');
      this.emit(this._sectionHeader('Structure Details'));
      this.emit('');
      for (const struct of allDocStructures) {
        const sizeBytes = this._sizeOfStruct(struct.name, new Set());
        const sizeText = sizeBytes !== undefined ? `${struct.name} (${sizeBytes} bytes)` : `${struct.name} (size unknown)`;
        const headerLine = `STRUCT ${sizeText}`;
        const headingUnderline = '_'.repeat(headerLine.length);
        this.emit(headerLine);
        this.emit(headingUnderline);
        if (struct.docComment.length > 0) {
          for (const dc of struct.docComment) {
            this._emitWrapped(`  ${dc}`, '  ');
          }
          this.emit('');
        }
        const memberSource = this._resolveStructAlias(struct, new Set());
        this.emit(`  STRUCT ${struct.name} Members:`);
        if (memberSource) {
          for (const member of memberSource.members) {
            const typeStr = `${member.type} `.padEnd(6);
            const arrayStr = member.countText.length > 0 ? `[${member.countText}]` : '';
            this.emit(`    ${typeStr}${member.name}${arrayStr}`);
          }
        }
        this.emit('');
      }
    }

    // --- Method Details ---
    if (pubSignatures.length > 0) {
      this.emit('');
      this.emit('');
      this.emit(this._sectionHeader('Method Details'));
    }

    //
    // 2nd pass: emit PUB methods with doc comments for each (if any)
    //
    currState = eParseState.inCon;
    priorState = currState;
    let emitPubDocComment: boolean = false;
    // doc comments after the last line of code (licence blocks and the like)
    const fileBottomDocLines: { text: string; indent: string }[] = [];
    const emitDocLine = (lineIdx: number, text: string, indent: string): void => {
      if (pubsFound > 0 && lineIdx > lastCodeLineIdx) {
        fileBottomDocLines.push({ text: text, indent: indent });
      } else if (emitPubDocComment) {
        this._emitWrapped(text, indent);
      }
    };
    // replay the preprocessor from the top for the 2nd pass
    preProcessor = new PreprocessorState();

    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      const trimmedLine = lineText.trim();

      // skip all {{ --- }} multi-line doc comments
      if (currState == eParseState.inMultiLineDocComment) {
        // in multi-line doc-comment, hunt for end '}}' to exit
        const closingOffset = lineText.indexOf('}}');
        if (closingOffset != -1) {
          // have close, comment ended
          currState = priorState;
          //  if last line has additional text write it!
          if (trimmedLine.length > 2) {
            emitDocLine(i, lineText.substring(2).trimEnd(), ' ');
          }
        } else {
          emitDocLine(i, lineText.trimEnd(), ' ');
        }
        continue;
      } else if (currState == eParseState.inMultiLineComment) {
        // in multi-line non-doc-comment, hunt for end '}' to exit
        const openingOffset = lineText.indexOf('{');
        const closingOffset = lineText.indexOf('}');
        if (openingOffset != -1 && closingOffset != -1 && openingOffset < closingOffset) {
          // do nothing with NESTED {cmt} lines
        } else if (closingOffset != -1) {
          // have close, comment ended
          currState = priorState;
        }
        //  DO NOTHING
        continue;
      }

      // --- Preprocessor directive handling (2nd pass) ---
      if (PreprocessorState.isDirective(trimmedLine)) {
        preProcessor.apply(trimmedLine, false);
        continue;
      }

      // skip lines disabled by preprocessor
      if (preProcessor.linesDisabled) {
        continue;
      }

      const sectionStatus = this.spinCodeUtils.isSectionStartLine(lineText);
      if (sectionStatus.isSectionStart) {
        currState = sectionStatus.inProgressStatus;
      }
      if (trimmedLine.startsWith('{{')) {
        // process multi-line doc comment
        const openingOffset = lineText.indexOf('{{');
        const closingOffset = lineText.indexOf('}}', openingOffset + 2);
        if (closingOffset != -1) {
          // is single line comment, just ignore it
        } else {
          // is open of multiline comment
          priorState = currState;
          currState = eParseState.inMultiLineDocComment;
          //  if first line has additional text write it!
          if (trimmedLine.length > 2) {
            emitDocLine(i, lineText.trimEnd(), ' ');
          }
        }
        continue;
      } else if (trimmedLine.startsWith('{')) {
        // process possible multi-line non-doc comment
        // do we have a close on this same line?
        const openingOffset = lineText.indexOf('{');
        const closingOffset = lineText.indexOf('}', openingOffset + 1);
        if (closingOffset == -1) {
          // is open of multiline comment
          priorState = currState;
          currState = eParseState.inMultiLineComment;
          //  DO NOTHING
          continue;
        }
      } else if (trimmedLine.startsWith("''")) {
        // process single-line doc comment
        if (trimmedLine.length > 2) {
          // emit comment without leading ''
          emitDocLine(i, trimmedLine.substring(2), ' ');
        }
      } else if (sectionStatus.isSectionStart && currState == eParseState.inPub) {
        emitPubDocComment = true;
        // emit new PUB prototype (w/o any trailing comment, and NO local variables)
        const trailingDocComment: string | undefined = this.getTrailingDocComment(trimmedLine);
        const trimmedNonCommentLine = this.getNonCommentLineRemainder(0, trimmedLine);
        const header: string = '_'.repeat(trimmedNonCommentLine.length);
        this.emit(''); // blank line
        this.emit(header); // underscore header line
        this.emit(trimmedNonCommentLine);
        this.emit(''); // blank line
        if (trailingDocComment) {
          this.emit(trailingDocComment); // underscore header line
        }
      } else if (sectionStatus.isSectionStart) {
        // a method's doc comments end at the next section of any kind
        emitPubDocComment = false;
      }
    }
    // file-bottom doc comments (licence blocks and the like) close the document
    for (const bottomLine of fileBottomDocLines) {
      this._emitWrapped(bottomLine.text, bottomLine.indent);
    }
    return this.outText.join('');
  }

  // --- Private helpers for CON documentation ---

  /**
   * Read the code of one CON line: constant assignments, enumeration names and restarts,
   * or a STRUCT declaration. Records every value and structure; lists them when docSection is given.
   */
  private _readConLine(
    code: string,
    trailingComment: string,
    pendingDocComment: string[],
    docSection: IDocConSection | undefined,
    lineNbr: number
  ): void {
    if (/^STRUCT\b/i.test(code)) {
      const structInfo = this._parseStructDeclaration(code);
      if (structInfo) {
        this.structDeclarations.set(structInfo.name.toUpperCase(), structInfo);
        if (docSection) {
          structInfo.docComment = pendingDocComment.length > 0 ? [...pendingDocComment] : [];
          docSection.structures.push(structInfo);
          this.logMessage(`+ (DBG) generateDocument() CON struct: ${structInfo.name} at Ln#${lineNbr}`);
        }
      }
      return;
    }

    const evaluator = new ConstantExpressionEvaluator(this.constantValues);
    const lineConstants: IDocConstant[] = [];
    for (const rawItem of splitTopLevel(code, ',')) {
      const item = rawItem.trim();
      if (item.length === 0) {
        continue;
      }
      if (item.startsWith('#')) {
        // enumeration (re)start: #start or #start[step]
        const startParts = splitTrailingCount(item.substring(1));
        this.enumValue = evaluator.evaluate(startParts.head);
        this.enumStep = startParts.countText.length > 0 ? evaluator.evaluate(startParts.countText) : 1;
        continue;
      }
      const assignMatch = item.match(/^([a-zA-Z_]\w*)\s*=\s*([\s\S]*)$/);
      if (assignMatch) {
        // constant assignment: does not end or change the enumeration
        const constName = assignMatch[1];
        const valueText = assignMatch[2].trim();
        const value = evaluator.evaluate(valueText);
        if (value !== undefined) {
          this.constantValues.set(constName.toUpperCase(), value);
        }
        lineConstants.push({ name: constName, value: valueText, trailingComment: '', docComment: [] });
        this.logMessage(`+ (DBG) generateDocument() CON const: ${constName} = ${valueText} at Ln#${lineNbr}`);
        continue;
      }
      const nameParts = splitTrailingCount(item);
      if (/^[a-zA-Z_]\w*$/.test(nameParts.head)) {
        // enumeration name: takes the current value, then moves on by step times its count
        const count = nameParts.countText.length > 0 ? evaluator.evaluate(nameParts.countText) : 1;
        const value = this.enumValue;
        if (value !== undefined) {
          this.constantValues.set(nameParts.head.toUpperCase(), value);
        }
        const canCount: boolean = value !== undefined && this.enumStep !== undefined && count !== undefined;
        this.enumValue = canCount ? (value! + Math.imul(this.enumStep!, count!)) | 0 : undefined;
        lineConstants.push({ name: nameParts.head, value: value !== undefined ? value.toString() : '', trailingComment: '', docComment: [] });
        continue;
      }
      this.logMessage(`+ (DBG) generateDocument() CON item not understood [${item}] at Ln#${lineNbr}`);
    }

    if (docSection && lineConstants.length > 0) {
      lineConstants[0].docComment = pendingDocComment.length > 0 ? [...pendingDocComment] : [];
      lineConstants[lineConstants.length - 1].trailingComment = trailingComment;
      docSection.constants.push(...lineConstants);
    }
  }

  private static readonly docConDirectiveInTextRegEx = /\{\s*Spin2_Doc_CON\s*\}/gi;

  private _stripDocConDirective(text: string): string {
    return text.replace(InterfaceDocumentBuilder.docConDirectiveInTextRegEx, '').trim();
  }

  private _extractSectionComment(line: string): string {
    // extract comment text from a section line like:
    //   "CON ' error codes" or "CON { Motor Constants }"
    const trimmed = line.trim();
    // try brace comment first: CON { text }
    const braceOpen = trimmed.indexOf('{');
    const braceClose = trimmed.indexOf('}', braceOpen + 1);
    if (braceOpen !== -1 && braceClose !== -1) {
      const inner = trimmed.substring(braceOpen + 1, braceClose).trim();
      // skip if it's a directive like {Spin2_Doc_CON} or {Spin2_v46}
      if (inner.toLowerCase().startsWith('spin2_')) {
        // fall through to try tic comment
      } else {
        return this._stripDocConDirective(inner);
      }
    }
    // try tic comment: CON ' text
    const ticPos = trimmed.indexOf("'");
    if (ticPos !== -1) {
      return this._stripDocConDirective(trimmed.substring(ticPos + 1).trim());
    }
    return '';
  }

  private _parseStructDeclaration(code: string): IDocStructure | undefined {
    // STRUCT name = othername
    const aliasMatch = code.match(/^STRUCT\s+([a-zA-Z_]\w*)\s*=\s*([a-zA-Z_][\w.]*)$/i);
    if (aliasMatch) {
      return { name: aliasMatch[1], signature: code, members: [], aliasOf: aliasMatch[2], docComment: [] };
    }
    // STRUCT name(members)
    const match = code.match(/^STRUCT\s+([a-zA-Z_]\w*)\s*\(([\s\S]*)\)$/i);
    if (!match) return undefined;

    const members: IDocStructMember[] = [];
    for (const part of splitTopLevel(match[2], ',')) {
      const member = this._parseStructMember(part);
      if (member) {
        members.push(member);
      }
    }
    return { name: match[1], signature: code, members: members, aliasOf: '', docComment: [] };
  }

  private _parseStructMember(memberText: string): IDocStructMember | undefined {
    // parse a single struct member like "BYTE x", "WORD y[4]", "point a", or "z" (default LONG)
    const nameParts = splitTrailingCount(memberText);
    if (nameParts.head.length === 0) return undefined;
    const tokens = nameParts.head.split(/\s+/);
    let typeName: string = 'LONG';
    let memberName: string = tokens[0];
    if (tokens.length >= 2) {
      const typeKeywords = ['BYTE', 'WORD', 'LONG'];
      typeName = typeKeywords.includes(tokens[0].toUpperCase()) ? tokens[0].toUpperCase() : tokens[0];
      memberName = tokens[1];
    }
    return { type: typeName, name: memberName, countText: nameParts.countText };
  }

  private _resolveStructAlias(struct: IDocStructure, visiting: Set<string>): IDocStructure | undefined {
    if (struct.aliasOf.length === 0) {
      return struct;
    }
    const key = struct.name.toUpperCase();
    if (visiting.has(key)) {
      return undefined;
    }
    visiting.add(key);
    const target = this.structDeclarations.get(struct.aliasOf.toUpperCase());
    return target ? this._resolveStructAlias(target, visiting) : undefined;
  }

  /**
   * Size of a structure declared in this file, packed as the compiler lays it out.
   * @returns the size in bytes, or undefined when a member's type or count is not known here
   */
  private _sizeOfStruct(name: string, visiting: Set<string>): number | undefined {
    const key = name.toUpperCase();
    const struct = this.structDeclarations.get(key);
    if (struct === undefined || visiting.has(key)) {
      return undefined;
    }
    visiting.add(key);
    let totalSize: number | undefined = 0;
    if (struct.aliasOf.length > 0) {
      totalSize = this._sizeOfStruct(struct.aliasOf, visiting);
    } else {
      const evaluator = new ConstantExpressionEvaluator(this.constantValues);
      for (const member of struct.members) {
        const upperType = member.type.toUpperCase();
        let baseSize: number | undefined;
        if (upperType === 'BYTE') {
          baseSize = 1;
        } else if (upperType === 'WORD') {
          baseSize = 2;
        } else if (upperType === 'LONG') {
          baseSize = 4;
        } else {
          baseSize = this._sizeOfStruct(member.type, visiting);
        }
        const count = member.countText.length > 0 ? evaluator.evaluate(member.countText) : 1;
        if (baseSize === undefined || count === undefined || count < 0) {
          totalSize = undefined;
          break;
        }
        totalSize += baseSize * count;
      }
    }
    visiting.delete(key);
    return totalSize;
  }

  private _toTitleCase(text: string): string {
    return text.replace(/\b\w/g, (c) => c.toUpperCase());
  }

  public static readonly MAX_LINE_WIDTH = 100;
  // wrap only when the continuation indent leaves at least this many columns for text
  public static readonly MIN_WRAP_COLUMNS = 20;

  private _sectionHeader(title: string): string {
    const rule = '─'.repeat(60 - title.length);
    return `── ${title} ${rule}`;
  }

  public wrapLine(text: string, indent: string, maxWidth: number = InterfaceDocumentBuilder.MAX_LINE_WIDTH): string[] {
    // wrap text at word boundaries to fit within maxWidth
    if (text.length <= maxWidth) {
      return [text];
    }
    // a continuation indent that leaves too little room is not worth wrapping into:
    // write the line whole
    if (maxWidth - indent.length < InterfaceDocumentBuilder.MIN_WRAP_COLUMNS) {
      return [text];
    }
    const lines: string[] = [];
    let remaining = text;
    while (remaining.length > maxWidth) {
      // find last space at or before maxWidth
      let breakAt = remaining.lastIndexOf(' ', maxWidth);
      if (breakAt <= indent.length) {
        // no good break point — find first space after maxWidth
        breakAt = remaining.indexOf(' ', maxWidth);
        if (breakAt === -1) {
          break; // no break possible, emit as-is
        }
      }
      const nextRemaining = indent + remaining.substring(breakAt + 1);
      if (nextRemaining.length >= remaining.length) {
        break; // the break would not shorten the text: emit the rest as-is
      }
      lines.push(remaining.substring(0, breakAt));
      remaining = nextRemaining;
    }
    lines.push(remaining);
    return lines;
  }

  private _emitWrapped(text: string, indent: string): void {
    const lines = this.wrapLine(text, indent);
    for (const line of lines) {
      this.emit(line);
    }
  }

  private getNonCommentLineRemainder(offset: number, line: string): string {
    // remove comment and then local variables
    let trimmedNonCommentLine = this.spinCodeUtils.getNonCommentLineRemainder(offset, line);
    const localSepPosn: number = trimmedNonCommentLine.indexOf('|');
    if (localSepPosn != -1) {
      trimmedNonCommentLine = trimmedNonCommentLine.substring(0, localSepPosn - 1).replace(/\s+$/, '');
    }
    return trimmedNonCommentLine;
  }

  private getTrailingDocComment(line: string): string | undefined {
    // return any trailing doc comment from PUB line
    let docComment: string | undefined = undefined;
    const startDocTicCmt: number = line.indexOf("''");
    const startDocBraceCmt: number = line.indexOf('{{');
    const endDocBraceCmt: number = line.indexOf('}}');
    if (startDocTicCmt != -1) {
      docComment = line.substring(startDocTicCmt + 2).trim();
    } else if (startDocBraceCmt != -1 && endDocBraceCmt != -1) {
      docComment = line.substring(startDocBraceCmt + 2, endDocBraceCmt - 1).trim();
    }
    return docComment;
  }
}
