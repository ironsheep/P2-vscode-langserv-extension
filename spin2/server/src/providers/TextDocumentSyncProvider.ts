import * as lsp from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';
//import Parser from "web-tree-sitter";

import { Provider } from '.';
import { Context, ServerBehaviorConfiguration, EditorConfiguration, LocalIncludesByFolder } from '../context';
//import DiagnosticProcessor from "../diagnostics";
import DocumentProcessor, { ProcessedDocument } from '../DocumentProcessor';
import { positionToPoint, Point } from '../geometry';
import { fileSpecFromURI } from '../parser/lang.utils';
import { IncludeDiscovery } from '../includeDiscovery';

export interface Edit {
  startIndex: number;
  oldEndIndex: number;
  newEndIndex: number;
  startPosition: Point;
  oldEndPosition: Point;
  newEndPosition: Point;
}

export default class TextDocumentSyncProvider implements Provider {
  private processor: DocumentProcessor;
  //private diagnostics: DiagnosticProcessor;
  private connection: lsp.Connection;
  private includeDiscovery: IncludeDiscovery;

  // Debounce state: per-document timers so editing one file doesn't delay another.
  // The document text is updated immediately on each keystroke, but the expensive
  // parse → diagnostics → dependency chain waits until typing pauses.
  private parseTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();
  private static readonly PARSE_DEBOUNCE_MS = 350;

  constructor(protected readonly ctx: Context) {
    this.processor = new DocumentProcessor(ctx);
    //this.diagnostics = new DiagnosticProcessor(ctx);
    this.connection = ctx.connection;
    this.includeDiscovery = new IncludeDiscovery(ctx);
  }

  async handleOpenTextDocument({ textDocument: { uri, languageId, text, version } }: lsp.DidOpenTextDocumentParams) {
    this.ctx.logger.log(`TRC: DOC-OPEN: parse: [v${version}:${uri}] `);
    const docFSpec: string = fileSpecFromURI(uri);
    this.ctx.topDocsByFSpec.set(docFSpec, uri);
    this._showStats(); // dump storage stats

    // ensure we have the client settings before proceeding
    if (this.ctx.parserConfig.maxNumberOfReportedIssues == -1) {
      this.ctx.logger.log(`TRC: LOAD client configuration`);
      await this.getLatestClientConfig();
      // run initial auto-discovery of include directories (only when toolchain advanced is enabled)
      if (this.ctx.parserConfig.includeDirectoryDiscoveryEnabled) {
        await this.includeDiscovery.runDiscovery();
      } else {
        this.ctx.logger.log(`TRC: IncludeDiscovery SKIPPED (toolchain advanced not enabled)`);
      }
    } else if (this.ctx.parserConfig.includeDirectoryDiscoveryEnabled && !this.includeDiscovery.hasScannedFolderOf(docFSpec)) {
      // A folder added after discovery last ran, e.g. a project copied into the workspace,
      // whose files the file watcher did not report: scan now, before resolving its objects.
      this.ctx.logger.log(`TRC: IncludeDiscovery re-run, folder of [${docFSpec}] not yet scanned`);
      if (await this.includeDiscovery.runDiscovery()) {
        await this.reparseOpenDocsAndReport();
      }
    }

    const document = TextDocument.create(uri, languageId, version, text);
    await this.processor.process(document).then(() => {
      this.fileDiagnostics(uri);
      this.sendDependenciesChangedNotification(uri);
    });
  }

  async handleTextDocumentChanged({ textDocument: { uri, version }, contentChanges }: lsp.DidChangeTextDocumentParams) {
    // Update the in-memory document text IMMEDIATELY so that other providers
    // (hover, completion, semantic tokens) always see the latest content.
    // The expensive parse → diagnostics → dependency chain is debounced below.
    this.ctx.logger.log(`TRC: DOC-CHANGED: update: [v${version}:${uri}] and those including URI`);
    const docFSpec: string = fileSpecFromURI(uri);
    const existingInclude = this.ctx.docsByFSpec.get(docFSpec);
    if (existingInclude) {
      TextDocument.update(existingInclude.document, contentChanges, version);
    }

    // Cancel any pending parse for this document and restart the timer.
    const existingTimer = this.parseTimers.get(uri);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    this.parseTimers.set(
      uri,
      setTimeout(() => {
        this.parseTimers.delete(uri);
        this.debouncedParse(uri).catch((err) => {
          this.ctx.logger.log(`TRC: DOC-CHANGED debounced parse error: ${err}`);
        });
      }, TextDocumentSyncProvider.PARSE_DEBOUNCE_MS)
    );
  }

  private async debouncedParse(uri: string): Promise<void> {
    const docFSpec: string = fileSpecFromURI(uri);
    const existingTopLevel = this.ctx.topDocsByFSpec.get(docFSpec);
    const existingInclude = this.ctx.docsByFSpec.get(docFSpec);
    if (existingTopLevel && existingInclude) {
      //
      // have a top-level file
      //
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      await this.processor.process(existingInclude.document).then(({ parseResult }) => {
        this.fileDiagnostics(uri);
        this.sendDependenciesChangedNotification(uri);
      });
    } else if (existingInclude && !existingTopLevel) {
      //
      // have an include file
      //
      await this.processor.process(existingInclude.document);
      await this.processor.updateFindings(uri);
      this.sendDependenciesChangedNotification(uri);
    }
    await this.processor.processEnclosing(uri).then((x) => {
      for (let index = 0; index < x.length; index++) {
        const uri = x[index];
        this.fileDiagnostics(uri);
      }
    });
  }

  async getLatestClientConfig(): Promise<boolean> {
    let configChanged: boolean = false;
    await this.ctx.connection.workspace.getConfiguration('spinExtension.ServerBehavior').then((serverConfiguration: ServerBehaviorConfiguration) => {
      if (serverConfiguration == null) {
        this.ctx.logger.log(`TRC: DP.process() ERROR! get settings received no info: config left at defaults`);
      } else {
        configChanged =
          serverConfiguration['maxNumberOfReportedIssues'] != this.ctx.parserConfig.maxNumberOfReportedIssues ||
          serverConfiguration['highlightFlexspinDirectives'] != this.ctx.parserConfig.highlightFlexspinDirectives ||
          serverConfiguration['reportUnusedVariables'] != this.ctx.parserConfig.reportUnusedVariables;
        if (configChanged) {
          this.ctx.parserConfig.maxNumberOfReportedIssues = serverConfiguration['maxNumberOfReportedIssues'];
          if (this.ctx.parserConfig.maxNumberOfReportedIssues < 0) {
            this.ctx.parserConfig.maxNumberOfReportedIssues = 0; // don't confuse our initial startup!
          }
          this.ctx.parserConfig.highlightFlexspinDirectives = serverConfiguration['highlightFlexspinDirectives'];
          this.ctx.parserConfig.reportUnusedVariables = serverConfiguration['reportUnusedVariables'] !== false;
        }
        // authorFilePrefix is read independently (no reparse needed on change)
        const newAuthorPrefix: string = serverConfiguration['authorFilePrefix'] || '';
        if (newAuthorPrefix !== this.ctx.parserConfig.authorFilePrefix) {
          this.ctx.parserConfig.authorFilePrefix = newAuthorPrefix;
        }
      }
      //this.ctx.logger.log(`TRC: process() received settings RAW=[${serverConfiguration}], JSON=[${JSON.stringify(serverConfiguration)}]`);
      this.ctx.logger.log(
        `  DBG --  ctx.parserConfig.maxNumberOfReportedIssues=(${this.ctx.parserConfig.maxNumberOfReportedIssues}), highlightFlexspinDirectives=[${this.ctx.parserConfig.highlightFlexspinDirectives}], authorFilePrefix=[${this.ctx.parserConfig.authorFilePrefix}], changes=(${configChanged})`
      );
    });
    await this.ctx.connection.workspace.getConfiguration('editor').then((editorConfiguration: EditorConfiguration) => {
      if (editorConfiguration == null) {
        this.ctx.logger.log(`TRC: DP.process() ERROR! get editor settings received no info: config left at defaults`);
      } else {
        configChanged =
          editorConfiguration['tabSize'] != this.ctx.editorConfig.tabSize ||
          editorConfiguration['insertSpaces'] != this.ctx.editorConfig.insertSpaces;
        if (configChanged) {
          this.ctx.editorConfig.tabSize = editorConfiguration['tabSize'];
          this.ctx.editorConfig.insertSpaces = editorConfiguration['insertSpaces'];
        }
      }
      //this.ctx.logger.log(`TRC: process() received settings RAW=[${serverConfiguration}], JSON=[${JSON.stringify(serverConfiguration)}]`);
      this.ctx.logger.log(
        `  DBG --  ctx.editorConfiguration.tabSize=(${this.ctx.editorConfig.tabSize}), insertSpaces=[${this.ctx.editorConfig.insertSpaces}], changes=(${configChanged})`
      );
    });
    // fetch central library include paths
    await this.ctx.connection.workspace.getConfiguration('spinExtension.library').then((libraryConfig: { includePaths?: string[] }) => {
      if (libraryConfig != null) {
        const newPaths: string[] = libraryConfig['includePaths'] || [];
        const oldPathsJson = JSON.stringify(this.ctx.parserConfig.centralLibraryPaths);
        const newPathsJson = JSON.stringify(newPaths);
        if (oldPathsJson !== newPathsJson) {
          this.ctx.parserConfig.centralLibraryPaths = newPaths;
          configChanged = true;
        }
        this.ctx.logger.log(`  DBG --  ctx.parserConfig.centralLibraryPaths=(${JSON.stringify(this.ctx.parserConfig.centralLibraryPaths)})`);
      }
    });
    // fetch toolchain advanced enable setting (controls include directory discovery)
    await this.ctx.connection.workspace.getConfiguration('spinExtension.toolchain.advanced').then((advancedConfig: { enable?: boolean }) => {
      if (advancedConfig != null) {
        const newEnabled: boolean = advancedConfig['enable'] === true;
        if (newEnabled !== this.ctx.parserConfig.includeDirectoryDiscoveryEnabled) {
          this.ctx.parserConfig.includeDirectoryDiscoveryEnabled = newEnabled;
          configChanged = true;
        }
        this.ctx.logger.log(
          `  DBG --  ctx.parserConfig.includeDirectoryDiscoveryEnabled=(${this.ctx.parserConfig.includeDirectoryDiscoveryEnabled})`
        );
      }
    });
    // fetch per-folder local include settings
    await this.ctx.connection.workspace
      .getConfiguration('spin2')
      .then((spin2Config: { localIncludes?: LocalIncludesByFolder; excludeIncludeDirectories?: string[] }) => {
        if (spin2Config != null) {
          const newLocalIncludes: LocalIncludesByFolder = spin2Config['localIncludes'] || {};
          const oldJson = JSON.stringify(this.ctx.parserConfig.localIncludes);
          const newJson = JSON.stringify(newLocalIncludes);
          if (oldJson !== newJson) {
            this.ctx.parserConfig.localIncludes = newLocalIncludes;
            configChanged = true;
          }
          this.ctx.logger.log(`  DBG --  ctx.parserConfig.localIncludes=(${JSON.stringify(this.ctx.parserConfig.localIncludes)})`);

          const newExcludes: string[] = spin2Config['excludeIncludeDirectories'] || [];
          const oldExcludesJson = JSON.stringify(this.ctx.parserConfig.excludeIncludeDirectories);
          const newExcludesJson = JSON.stringify(newExcludes);
          if (oldExcludesJson !== newExcludesJson) {
            this.ctx.parserConfig.excludeIncludeDirectories = newExcludes;
            configChanged = true;
          }
          this.ctx.logger.log(
            `  DBG --  ctx.parserConfig.excludeIncludeDirectories=(${JSON.stringify(this.ctx.parserConfig.excludeIncludeDirectories)})`
          );
        }
      });
    return configChanged;
  }

  async handleConfigurationChanged({ settings }: lsp.DidChangeConfigurationParams): Promise<void> {
    this.ctx.logger.log('TRC: DOC have settings reparse all docs');
    this.ctx.logger.log(`TRC: onDidChangeConfiguration() change.settings=[${settings}]`);
    if (settings != null) {
      this.ctx.logger.log(`TRC: onDidChangeConfiguration() new settings [${JSON.stringify(settings)}]`);
    } else {
      // client notified us that it changed the settings... we should get an update!
      this.ctx.logger.log(`TRC: onDidChangeConfiguration() Client says settings were updated`);

      // Snapshot discovery-relevant inputs BEFORE reading new config
      const oldExcludes = JSON.stringify(this.ctx.parserConfig.excludeIncludeDirectories);
      const oldDiscoveryEnabled = this.ctx.parserConfig.includeDirectoryDiscoveryEnabled;

      // do depth-first refresh
      const configChanged: boolean = await this.getLatestClientConfig();
      if (configChanged) {
        // Only re-run discovery if discovery-INPUT settings changed
        // (excludeIncludeDirectories or includeDirectoryDiscoveryEnabled).
        // localIncludes is an OUTPUT of discovery and should NOT trigger re-discovery.
        const newExcludes = JSON.stringify(this.ctx.parserConfig.excludeIncludeDirectories);
        const discoveryInputChanged = oldExcludes !== newExcludes || oldDiscoveryEnabled !== this.ctx.parserConfig.includeDirectoryDiscoveryEnabled;
        if (discoveryInputChanged && this.ctx.parserConfig.includeDirectoryDiscoveryEnabled) {
          this.ctx.logger.log(`TRC: onDidChangeConfiguration() discovery-relevant config changed, re-running discovery`);
          await this.includeDiscovery.runDiscovery();
        } else {
          this.ctx.logger.log(`TRC: onDidChangeConfiguration() only non-discovery config changed, skipping discovery`);
        }
        await this.processor.reparseAllDocs();
      } else {
        this.ctx.logger.log(`TRC: --- but nothing changed, skipping`);
      }
    }
  }

  async handleSaveTextDocument({ textDocument: { uri } }: lsp.DidSaveTextDocumentParams) {
    this.ctx.logger.log('TRC: DOC-SAVE: update symbols for: [' + uri + '] and those including URI');
    await this.fileDiagnostics(uri);
    this._showStats(); // dump storage stats
  }

  async handleCloseTextDocument({ textDocument: { uri } }: lsp.DidCloseTextDocumentParams) {
    this.ctx.logger.log('TRC: DOC-CLOSE: remove symbols for: [' + uri + '] and included files if no longer needed');
    const docFSpec: string = fileSpecFromURI(uri);
    const processedDocument = this.ctx.docsByFSpec.get(docFSpec);
    // if we have symbols for this file...
    if (processedDocument) {
      this.ctx.docsByFSpec.delete(docFSpec);
    }

    const topDoc = this.ctx.topDocsByFSpec.get(docFSpec);
    if (topDoc) {
      this.ctx.topDocsByFSpec.delete(docFSpec);
      const openCount: number = Array.from(this.ctx.topDocsByFSpec.keys()).length;
      if (openCount == 0) {
        this.ctx.docsByFSpec.clear();
        this.ctx.findingsByFSpec.clear();
        this.ctx.logger.log('TRC: close: ALL documents Closed');
      }
      this._showStats(); // dump storage stats
    }
  }

  async handleWatchedFilesChange(params: lsp.DidChangeWatchedFilesParams) {
    // Monitored files have change in VSCode
    this.ctx.logger.log(`TRC: onDidChangeWatchedFiles() We received an file change event _change=[${JSON.stringify(params)}]`);
    let needTopDocsUpdated: boolean = false;
    for (let index = 0; index < params.changes.length; index++) {
      const change = params.changes[index];
      switch (change.type) {
        case lsp.FileChangeType.Changed:
          // dont care (doc change will handle this need to reparse)
          break;
        case lsp.FileChangeType.Created:
          // cause reparse open files
          needTopDocsUpdated = true;
          break;
        case lsp.FileChangeType.Deleted:
          // cause reparse open files
          needTopDocsUpdated = true;
          break;
      }
    }
    if (needTopDocsUpdated) {
      // re-run auto-discovery when files are created/deleted (only when toolchain advanced is enabled)
      if (this.ctx.parserConfig.includeDirectoryDiscoveryEnabled) {
        await this.includeDiscovery.runDiscovery();
      }
      await this.reparseOpenDocsAndReport();
    }
  }

  /**
   * Re-parse every open document, resolving its objects again against the current include
   * directories, and send each its diagnostics and a dependency-changed notification.
   */
  private async reparseOpenDocsAndReport(): Promise<void> {
    await this.processor.reparseTopDocs();
    const listOfTopDocFSpecs: string[] = this.processor.docFileSpecs;
    for (let index = 0; index < listOfTopDocFSpecs.length; index++) {
      const docFSpec = listOfTopDocFSpecs[index];
      const processedDocument: ProcessedDocument | undefined = this.ctx.docsByFSpec.get(docFSpec);
      if (processedDocument) {
        this.ctx.logger.log(`TRC: CHK CFG maxNumberOfReportedIssues=(${this.ctx.parserConfig.maxNumberOfReportedIssues})`);
        const captureDiagnostics: lsp.Diagnostic[] = processedDocument.parseResult.allDiagnosticMessages(
          this.ctx.parserConfig.maxNumberOfReportedIssues
        );
        const uri = processedDocument.document.uri;
        this.connection.sendDiagnostics({
          uri,
          diagnostics: [...captureDiagnostics]
        });
        this.sendDependenciesChangedNotification(uri);
      }
    }
  }

  private sendDependenciesChangedNotification(docUri: string): void {
    try {
      this.connection.sendNotification('spin/objectDependenciesChanged', { uri: docUri });
    } catch {
      // Client may not be listening yet; ignore
    }
  }

  private _showStats(): void {
    const openCount: number = Array.from(this.ctx.topDocsByFSpec.keys()).length;
    const openProcessedCount: number = Array.from(this.ctx.docsByFSpec.keys()).length;
    const openFindingsCount: number = Array.from(this.ctx.findingsByFSpec.keys()).length;
    this.ctx.logger.log(`TRC: STATS ${openCount} doc(s) open, ${openProcessedCount} processed doc(s), ${openFindingsCount} finding(s)`);
  }

  /**
   * Send diagnostics from both local parser
   */
  async fileDiagnostics(uri: string) {
    const docFSpec: string = fileSpecFromURI(uri);
    const processedDocument = this.ctx.docsByFSpec.get(docFSpec);
    if (!processedDocument) {
      return;
    }
    this.ctx.logger.log(`TRC: CHK CFG maxNumberOfReportedIssues=(${this.ctx.parserConfig.maxNumberOfReportedIssues})`);
    let captureDiagnostics: lsp.Diagnostic[] = processedDocument.parseResult.allDiagnosticMessages(this.ctx.parserConfig.maxNumberOfReportedIssues);
    //this.ctx.logger.log(`CL-TRC: captureDiagnostics=[${JSON.stringify(captureDiagnostics)}]`);
    // crappy override for unit testing
    if (uri.endsWith('diagnostics.spin2')) {
      captureDiagnostics = this.validateTestDocument(processedDocument);
    }
    this.connection.sendDiagnostics({
      uri,
      diagnostics: [...captureDiagnostics]
    });
  }

  private validateTestDocument(documentInfo: ProcessedDocument): lsp.Diagnostic[] {
    const diagnostics: lsp.Diagnostic[] = [];
    // The validator creates diagnostics for all uppercase words length 2 and more
    const textDocument = documentInfo.document;
    const text = textDocument.getText();
    const pattern = /\b[A-Z]{2,}\b/g;
    let m: RegExpExecArray | null;

    //let problems = 0;
    while ((m = pattern.exec(text))) {
      //problems++;
      const diagnostic: lsp.Diagnostic = {
        severity: lsp.DiagnosticSeverity.Warning,
        range: {
          start: textDocument.positionAt(m.index),
          end: textDocument.positionAt(m.index + m[0].length)
        },
        message: `${m[0]} is all uppercase.`,
        source: 'ex'
      };
      diagnostic.relatedInformation = [
        {
          location: {
            uri: textDocument.uri,
            range: Object.assign({}, diagnostic.range)
          },
          message: 'Spelling matters'
        },
        {
          location: {
            uri: textDocument.uri,
            range: Object.assign({}, diagnostic.range)
          },
          message: 'Particularly for names'
        }
      ];
      diagnostics.push(diagnostic);
    }
    return diagnostics;
  }

  changeToEdit(document: TextDocument, change: lsp.TextDocumentContentChangeEvent): Edit {
    // convert a change to an edit object
    if (!lsp.TextDocumentContentChangeEvent.isIncremental(change)) {
      throw new Error('Not incremental');
    }
    const rangeOffset = document.offsetAt(change.range.start);
    const rangeLength = document.offsetAt(change.range.end) - rangeOffset;
    return {
      startPosition: positionToPoint(change.range.start),
      oldEndPosition: positionToPoint(change.range.end),
      newEndPosition: positionToPoint(document.positionAt(rangeOffset + change.text.length)),
      startIndex: rangeOffset,
      oldEndIndex: rangeOffset + rangeLength,
      newEndIndex: rangeOffset + change.text.length
    };
  }

  async handleRescanIncludes(): Promise<void> {
    this.ctx.logger.log('TRC: spin/rescanIncludes notification received');
    await this.getLatestClientConfig();
    if (this.ctx.parserConfig.includeDirectoryDiscoveryEnabled) {
      await this.includeDiscovery.runDiscovery();
    }
    // Discovery updates the include directories here before the client saves them, so the
    // configuration change that follows sees nothing new and re-parses nothing: open
    // documents must be re-parsed now, or they keep the objects they could not find.
    await this.reparseOpenDocsAndReport();
  }

  register(connection: lsp.Connection): lsp.ServerCapabilities {
    connection.onDidOpenTextDocument(this.handleOpenTextDocument.bind(this));
    connection.onDidChangeTextDocument(this.handleTextDocumentChanged.bind(this));
    connection.onDidSaveTextDocument(this.handleSaveTextDocument.bind(this));
    connection.onDidCloseTextDocument(this.handleCloseTextDocument.bind(this));
    connection.onDidChangeConfiguration(this.handleConfigurationChanged.bind(this));
    connection.onDidChangeWatchedFiles(this.handleWatchedFilesChange.bind(this));
    connection.onNotification('spin/rescanIncludes', this.handleRescanIncludes.bind(this));
    return {
      textDocumentSync: lsp.TextDocumentSyncKind.Incremental
    };
  }
}
