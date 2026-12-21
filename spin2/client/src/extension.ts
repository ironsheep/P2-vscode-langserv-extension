/* --------------------------------------------------------------------------------------------
 * Copyright (c) Microsoft Corporation. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 * ------------------------------------------------------------------------------------------ */
'use strict';
// src/extensions.ts
/* eslint-disable no-console */ // allow console writes from this file
import * as path from 'path';
import * as vscode from 'vscode';

import { LanguageClient, LanguageClientOptions, ServerOptions, TransportKind } from 'vscode-languageclient/node';

import { Formatter } from './providers/spin.tabFormatter';
import { DocGenerator } from './providers/spin.document.generate';
import { replaceSpinExtension } from './spin.code.utils';
import { ObjectTreeProvider, Dependency } from './spin.object.dependencies';
import { IncludeDirectoriesProvider } from './providers/spin.includeDirectories.treeView';
import { RegionColorizer } from './providers/spin.color.regions';
import { ScopeGuidesProvider } from './providers/spin.scopeGuides';
import { overtypeBeforePaste, overtypeBeforeType } from './providers/spin.editMode.behavior';
import { editModeConfiguration, reloadEditModeConfiguration } from './providers/spin.editMode.configuration';
import { tabConfiguration } from './providers/spin.tabFormatter.configuration';
import { getMode, resetModes, toggleMode, toggleMode2State, eEditMode, modeName } from './providers/spin.editMode.mode';
import { createStatusBarInsertModeItem, updateStatusBarInsertModeItem } from './providers/spin.editMode.statusBarItem';
import {
  activeSpin1or2Filespec,
  findDebugBaud,
  spinFileExists,
  isSpin2Document,
  isSpin1File,
  isSpin2File,
  isSpin1or2File,
  isSpinOrPasmDocument,
  isSpinOrPasmFile
} from './spin.vscode.utils';
import { USBDocGenerator } from './providers/usb.document.generate';
import { isMac, isWindows, locateExe, locateFileByPattern, locateNonExe, platform } from './fileUtils';
import { IUsbSerialDevice, UsbSerial } from './usb.serial';
import { createStatusBarFlashDownloadItem, updateStatusBarFlashDownloadItem } from './providers/spin.downloadFlashMode.statusBarItem';
import { createStatusBarCompileDebugItem, updateStatusBarCompileDebugItem } from './providers/spin.compileDebugMode.statusBarItem';
import { createStatusBarPropPlugItem, updateStatusBarPropPlugItem } from './providers/spin.propPlug.statusBarItem';
import { createStatusBarTabIndentItem, updateStatusBarTabIndentItem, profileDisplayName } from './providers/spin.tabIndent.statusBarItem';
import {
  buildCompilersFound,
  buildPnutOptions,
  canBuildP1,
  chooseP1Loader,
  DiscoveredCompiler,
  LoaderControls,
  loaderControlsFor,
  LoaderFileKind,
  PATH_FLEXSPIN,
  PATH_LOADER_BIN,
  PATH_LOADP2,
  PATH_PROPLOADER,
  PATH_PNUT,
  PATH_PNUT_TS,
  PATH_PNUT_TERM_TS,
  PATH_PNUTS,
  isPnutsCompilerName,
  pnutBinaryName,
  resolveTopLevelInFolder,
  TopLevelResolution,
  validCompilerIDs
} from './spin.toolChain.rules';
import { eResetType, reloadToolchainConfiguration, toolchainConfiguration } from './providers/spin.toolChain.configuration';

let client: LanguageClient;

enum eConfigSection {
  CS_USER,
  CS_WORKSPACE
}

const isDebugLogEnabled: boolean = false; // WARNING (REMOVE BEFORE FLIGHT)- change to 'false' - disable before commit
let debugOutputChannel: vscode.OutputChannel | undefined = undefined;

const objTreeProvider: ObjectTreeProvider = new ObjectTreeProvider();
const includeDirsProvider: IncludeDirectoriesProvider = new IncludeDirectoriesProvider();
const tabFormatter: Formatter = new Formatter();
const docGenerator: DocGenerator = new DocGenerator(objTreeProvider);
const codeBlockColorizer: RegionColorizer = new RegionColorizer();
const scopeGuidesProvider: ScopeGuidesProvider = new ScopeGuidesProvider();
const usbDocGenerator: USBDocGenerator = new USBDocGenerator();
// eslint-disable-next-line @typescript-eslint/no-unused-vars
//const forceToolChainConfLoad = toolchainConfiguration; // reference to force load on startup
const logExtensionMessage = (message: string): void => {
  // simple utility to write to TABBING  output window.
  if (isDebugLogEnabled && debugOutputChannel !== undefined) {
    //Write to output window.
    debugOutputChannel.appendLine(message);
  }
};

let runtimeSettingChangeInProgress: boolean = false;
let typeOverrideAvailable: boolean = true;

function getSetupExtensionClient(context: vscode.ExtensionContext): LanguageClient {
  // The server is implemented in node
  const serverModule = context.asAbsolutePath(path.join('server', 'out', 'server.js'));

  // If the extension is launched in debug mode then the debug server options are used
  // Otherwise the run options are used
  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.ipc },
    debug: {
      module: serverModule,
      transport: TransportKind.ipc
    }
  };

  // Options to control the language client
  const clientOptions: LanguageClientOptions = {
    // Register the server for plain text documents
    documentSelector: [
      { scheme: 'file', language: 'spin' },
      { scheme: 'file', language: 'spin2' },
      { scheme: 'file', language: 'p2asm' } // is here so we can semantic highlight this files
    ],
    synchronize: {
      // Notify the server about file changes to Spin/Spin2/P2asm files in the workspace
      fileEvents: vscode.workspace.createFileSystemWatcher('**/*.{spin,spin2,p2asm}')
    }
  };

  // Create the language client and start the client.
  const client = new LanguageClient('spinExtension', 'Spin2 Language Server', serverOptions, clientOptions);
  return client;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function registerProviders(context: vscode.ExtensionContext): void {
  // register client-side providers: tabbing and document generation
}

function registerCommands(context: vscode.ExtensionContext): void {
  // register client-side commands: tabbing and document generation

  // ----------------------------------------------------------------------------
  //   Hook GENERATE Object Public Interface Document
  //
  const generateDocumentFileCommand: string = 'spinExtension.generate.documentation.file';

  context.subscriptions.push(
    vscode.commands.registerCommand(generateDocumentFileCommand, async () => {
      docGenerator.logMessage('CMD: generateDocumentFileCommand');
      try {
        // and test it!
        docGenerator.generateDocument();
        docGenerator.showDocument('.txt');
      } catch (error) {
        await vscode.window.showErrorMessage('Document Generation Problem');
        console.error(error);
      }
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook GENERATE Object Hierarchy Document
  //
  const generateHierarchyFileCommand: string = 'spinExtension.generate.hierarchy.file';

  context.subscriptions.push(
    vscode.commands.registerCommand(generateHierarchyFileCommand, async () => {
      docGenerator.logMessage('CMD: generateHierarchyFileCommand');
      try {
        // and test it!
        docGenerator.generateHierarchyDocument();
        docGenerator.showDocument('.readme.txt');
      } catch (error) {
        await vscode.window.showErrorMessage(`Hierarchy Generation Problem\n${error.stack}`);
        logExtensionMessage(`Exception: Hierarchy Generation Problem\n${error.stack}`);
        console.error(error);
      }
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook GENERATE Project Archive (ZIP)
  //
  const generateProjectArchiveCommand: string = 'spinExtension.generate.project.archive';

  context.subscriptions.push(
    vscode.commands.registerCommand(generateProjectArchiveCommand, async () => {
      docGenerator.logMessage('CMD: generateProjectArchiveCommand');
      try {
        docGenerator.generateProjectArchive();
      } catch (error) {
        await vscode.window.showErrorMessage(`Project Archive Problem\n${error.stack}`);
        logExtensionMessage(`Exception: Project Archive Problem\n${error.stack}`);
      }
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook GENERATE USB TEST Document
  //
  const generateUSBDocumentFileCommand: string = 'spinExtension.generate.usb.documentation.file';

  context.subscriptions.push(
    vscode.commands.registerCommand(generateUSBDocumentFileCommand, async () => {
      usbDocGenerator.logMessage('CMD: generateUSBDocumentFileCommand');
      try {
        // and test it!
        usbDocGenerator.generateUsbReportDocument();
        usbDocGenerator.showDocument('.usb.txt');
      } catch (error) {
        await vscode.window.showErrorMessage('USB Document Generation Problem');
        console.error(error);
      }
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook ... lot's o stuff
  //
  const statusInsertModeBarItem: vscode.StatusBarItem = createStatusBarInsertModeItem();
  const statusCompileDebugBarItem: vscode.StatusBarItem = createStatusBarCompileDebugItem();
  const statusDownloadFlashBarItem: vscode.StatusBarItem = createStatusBarFlashDownloadItem();
  const statusPropPlugBarItem: vscode.StatusBarItem = createStatusBarPropPlugItem();
  const statusTabIndentBarItem: vscode.StatusBarItem = createStatusBarTabIndentItem();
  handleActiveTextEditorChanged(); // now show or hide based upon current/active window

  context.subscriptions.push(
    vscode.commands.registerCommand('spinExtension.insertMode.rotate', toggleCommand),
    vscode.commands.registerCommand('spinExtension.insertMode.toggle', toggleCommand2State),
    vscode.commands.registerCommand('spinExtension.insertMode.deleteLeft', deleteLeftCommand),
    vscode.commands.registerCommand('spinExtension.insertMode.deleteRight', deleteRightCommand),
    vscode.commands.registerCommand('spinExtension.formatter.showTabSettings', showFormatterTabSettings)
  );

  // Register 'type' and 'paste' overrides separately — these can throw if another extension
  // (e.g. Vim) already registered them.  Isolate so a failure doesn't kill the rest of activation.
  try {
    context.subscriptions.push(vscode.commands.registerCommand('type', typeCommand), vscode.commands.registerCommand('paste', pasteCommand));
  } catch (err) {
    typeOverrideAvailable = false;
    logExtensionMessage(`WARN: Could not register type/paste overrides (another extension may own them): ${err}`);
    console.warn('Spin2 Extension: type/paste command registration failed:', err);
  }

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(handleActiveTextEditorChanged),
    vscode.window.onDidChangeVisibleTextEditors(handleVisibleTextEditorChanged),

    vscode.workspace.onDidChangeTextDocument(handleTextDocumentChanged),
    vscode.workspace.onDidCloseTextDocument(handleTextDocumentClosed),
    vscode.workspace.onDidOpenTextDocument(handleTextDocumentOpened),

    vscode.workspace.onDidChangeConfiguration(handleDidChangeConfiguration),

    // Scope guides: cursor and scroll tracking
    vscode.window.onDidChangeTextEditorSelection((e) => {
      scopeGuidesProvider.cursorChanged(e.textEditor, e.selections[0].active.line);
    }),
    vscode.window.onDidChangeTextEditorVisibleRanges((e) => {
      scopeGuidesProvider.visibleRangeChanged(e.textEditor);
    }),

    statusCompileDebugBarItem,
    statusDownloadFlashBarItem,
    statusPropPlugBarItem,
    statusInsertModeBarItem,
    statusTabIndentBarItem
  );

  // ----------------------------------------------------------------------------
  //   Hook Update region colors in editor
  //

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function handleTextDocumentChanged(changeEvent: vscode.TextDocumentChangeEvent) {
    vscode.window.visibleTextEditors.map((editor) => {
      recolorizeSpinDocumentIfChanged(editor, 'handleTextDocumentChanged', 'Ext-docDidChg');
      if (editor.document === changeEvent.document) {
        scopeGuidesProvider.documentChanged(editor);
      }
    });
    //locateAndConfigurePropPlugSelection(); // BAD!!
    updateStatusBarItems('handleTextDocumentChanged');
  }

  let startupComplete: boolean = false;
  const startupPaths: string[] = ['/settings/resourceLanguage', '/launch', '/token-styling', '/textmate-colors', '/workbench-colors'];

  function handleTextDocumentOpened(textDocument: vscode.TextDocument) {
    logExtensionMessage(`* handleTextDocumentOpened(${textDocument.fileName}) `);

    if (!startupComplete) {
      if (startupPaths.includes(textDocument.fileName)) {
        startupComplete = true;
        logExtensionMessage(`* handleTextDocumentOpened() Startup is complete!`);
      }
    }
    if (isSpinOrPasmDocument(textDocument)) {
      vscode.window.visibleTextEditors.map((editor) => {
        if (editor.document.uri == textDocument.uri) {
          recolorizeSpinDocumentIfChanged(editor, 'handleTextDocumentOpened', 'Ext-docDidOpen', true);
        }
      });
    }
  }

  // ----------------------------------------------------------------------------
  //   Hook GENERATE PUB/PRI Comment Block
  //
  const generateDocCommentCommand: string = 'spinExtension.generate.doc.comment';

  context.subscriptions.push(
    vscode.commands.registerCommand(generateDocCommentCommand, async () => {
      docGenerator.logMessage('CMD: generateDocumentCommentCommand');
      try {
        // and test it!
        const editor = vscode?.window.activeTextEditor;
        const document = editor.document!;
        const textEdits = await docGenerator.insertDocComment(document, editor.selections);
        applyTextEdits(document, textEdits!);
      } catch (error) {
        await vscode.window.showErrorMessage('Document Comment Generation Problem');
        console.error(error);
      }
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook GENERATE list of USB Serial (Proplug) Devices
  //
  const selectPropPlugFromListCommand: string = 'spinExtension.select.propplug';

  context.subscriptions.push(
    vscode.commands.registerCommand(selectPropPlugFromListCommand, async function () {
      logExtensionMessage('CMD: selectPropPlugFromList');
      runtimeSettingChangeInProgress = true;
      await scanForAndRecordPropPlugs(); // load current list into settings
      // get settings list
      const deviceNodesFound = toolchainConfiguration.deviceNodesFound;
      const devicesFound: string[] = [];
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      for (const deviceNode of Object.keys(deviceNodesFound)) {
        const deviceSerialStr: string = deviceNodesFound[deviceNode];
        const plugValueParts: string[] = deviceSerialStr.split(',');
        const deviceSerial: string = plugValueParts.length > 0 ? plugValueParts[0] : '';
        if (isWindows()) {
          // On windows show COMn:SerialNumber
          devicesFound.push(`${deviceNode}:${deviceSerial}`);
        } else {
          // On non-windows show Device Node name (in select list)
          devicesFound.push(deviceNode);
        }
      }

      switch (devicesFound.length) {
        case 1:
          {
            const selectedDevice = devicesFound[0];
            const selectedPort = comPortFromDevice(devicesFound[0]);
            vscode.window.showInformationMessage(`The only PropPlug ${selectedDevice} was selected for you automatically.`);
            await updateConfig('toolchain.propPlug.selected', selectedPort, eConfigSection.CS_USER);
            // Device type already determined and stored during discovery
          }
          break;
        case 0:
          vscode.window.showWarningMessage(`There are no available PropPlugs!`);
          await updateConfig('toolchain.propPlug.selected', undefined, eConfigSection.CS_USER);
          break;

        default:
          // Show the list of choices to the user.
          vscode.window.showInformationMessage('Select the PropPlug connecting to your P2', ...devicesFound).then(async (userSelectedDevice) => {
            // Save the user's choice in the workspace configuration.
            //logExtensionMessage(`USER: userSelectedDevice=[${userSelectedDevice}]`);
            // NOTE: if dialog is cancelled then userSelectedDevice is undefined!
            if (userSelectedDevice !== undefined) {
              const selectedPort = comPortFromDevice(userSelectedDevice);
              await updateConfig('toolchain.propPlug.selected', selectedPort, eConfigSection.CS_USER);
              // Device type already determined and stored during discovery
            }
          });
          break;
      }
      runtimeSettingChangeInProgress = false;
    })
  ); //*/

  function comPortFromDevice(deviceNode: string): string {
    // on windows the port is COMn:SerialNumber, if this is present we want just the COMn
    let selectedPort: string = deviceNode;
    if (selectedPort !== undefined && selectedPort.indexOf(':') != -1) {
      selectedPort = selectedPort.split(':')[0]; // windows serial port name is before the colon
    }
    return selectedPort;
  }

  // ----------------------------------------------------------------------------
  //   Hook SELECT Compiler from discovered tools
  //
  const selectCompilerCommand: string = 'spinExtension.selectCompiler';
  context.subscriptions.push(
    vscode.commands.registerCommand(selectCompilerCommand, async function () {
      logExtensionMessage('CMD: selectCompiler');
      runtimeSettingChangeInProgress = true;

      const compilersFound = toolchainConfiguration.compilersFound;
      const compilerChoices: vscode.QuickPickItem[] = [];

      for (const [compilerFSpec, compilerId] of Object.entries(compilersFound)) {
        compilerChoices.push({
          label: compilerId as string,
          description: compilerFSpec
        });
      }

      if (compilerChoices.length === 0) {
        vscode.window.showWarningMessage('No compilers have been discovered. Use "Spin2: Add Compiler" to add one manually.');
      } else if (compilerChoices.length === 1) {
        const onlyCompiler = compilerChoices[0];
        await updateConfig('toolchain.compiler.selected', onlyCompiler.label, eConfigSection.CS_USER);
        vscode.window.showInformationMessage(`Compiler ${onlyCompiler.label} selected automatically (only one available).`);
      } else {
        const selected = await vscode.window.showQuickPick(compilerChoices, {
          placeHolder: 'Select a compiler',
          title: 'Available Compilers'
        });
        if (selected !== undefined) {
          await updateConfig('toolchain.compiler.selected', selected.label, eConfigSection.CS_USER);
        }
      }

      runtimeSettingChangeInProgress = false;
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook ADD Compiler via file picker
  //
  const addCompilerCommand: string = 'spinExtension.addCompiler';
  context.subscriptions.push(
    vscode.commands.registerCommand(addCompilerCommand, async function () {
      logExtensionMessage('CMD: addCompiler');
      runtimeSettingChangeInProgress = true;

      const result = await vscode.window.showOpenDialog({
        canSelectFiles: true,
        canSelectFolders: false,
        canSelectMany: false,
        openLabel: 'Select Compiler Executable',
        filters: isWindows() ? { Executables: ['exe', 'bat'] } : { 'All Files': ['*'] }
      });

      if (result && result.length > 0) {
        const selectedPath = result[0].fsPath;
        const fileName = path.basename(selectedPath).toLowerCase();

        // auto-identify compiler type from filename
        let compilerID: string | undefined = undefined;
        let configPathKey: string | undefined = undefined;
        if (fileName.includes('pnut-term-ts') || fileName.includes('pnut_term_ts')) {
          compilerID = PATH_PNUT_TERM_TS;
          configPathKey = 'toolchain.paths.PNutTermTs';
        } else if (fileName.includes('pnut-ts') || fileName.includes('pnut_ts')) {
          compilerID = PATH_PNUT_TS;
          configPathKey = 'toolchain.paths.PNutTs';
        } else if (fileName.includes('flexspin')) {
          compilerID = PATH_FLEXSPIN;
          configPathKey = 'toolchain.paths.flexspin';
        } else if (isPnutsCompilerName(fileName)) {
          compilerID = PATH_PNUTS;
          configPathKey = 'toolchain.paths.PNutFusion';
        } else if (fileName.includes('pnut_shell') || fileName.startsWith('pnut')) {
          compilerID = PATH_PNUT;
          configPathKey = 'toolchain.paths.PNut';
        }

        if (compilerID === undefined) {
          vscode.window.showWarningMessage(
            `Could not identify compiler type from filename [${path.basename(selectedPath)}]. ` +
              `Expected: pnut-ts, pnut-term-ts, pnuts, flexspin, or pnut_shell.bat`
          );
        } else {
          // add to installationsFound
          const compilersFound = buildCompilersFound([{ compilerID, compilerFSpec: selectedPath }], toolchainConfiguration.compilersFound);
          await updateConfig('toolchain.compiler.installationsFound', compilersFound, eConfigSection.CS_USER);

          // update the specific tool path
          await updateConfig(configPathKey, selectedPath, eConfigSection.CS_USER);

          vscode.window.showInformationMessage(`Added ${compilerID} compiler from ${path.dirname(selectedPath)}`);
        }
      }

      runtimeSettingChangeInProgress = false;
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook to Return all compile arguments and filename for use in UserTasks
  //
  const getCompileArgsCommand: string = 'spinExtension.getCompilerArguments';
  context.subscriptions.push(
    vscode.commands.registerCommand(getCompileArgsCommand, () => {
      const optionsBuild = vscode.workspace.getConfiguration('spin2').get('optionsBuild');
      const optionsBuildAr: string[] = Array.isArray(optionsBuild) ? optionsBuild : [optionsBuild];
      const buildArgString: string = optionsBuildAr.join(' ');
      logExtensionMessage(`CMD: getCompilerArguments -> [${buildArgString}]`);
      return buildArgString;
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook to Return all loader arguments and filename for use in UserTasks
  //
  const getLoaderArgsCommand: string = 'spinExtension.getLoaderArguments';
  context.subscriptions.push(
    vscode.commands.registerCommand(getLoaderArgsCommand, () => {
      const optionsLoader = vscode.workspace.getConfiguration('spin2').get('optionsLoader');
      const optionsLoaderAr: string[] = Array.isArray(optionsLoader) ? optionsLoader : [optionsLoader];
      const loaderArgString: string = optionsLoaderAr.join(' ');
      logExtensionMessage(`CMD: getLoaderArguments -> [${loaderArgString}]`);
      return loaderArgString;
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook TOGGLE compile w/Debug and update display
  //
  const toggleCompileWithDebugCommand: string = 'spinExtension.toggle.debug';
  context.subscriptions.push(
    vscode.commands.registerCommand(toggleCompileWithDebugCommand, async () => {
      logExtensionMessage('CMD: toggleCompileWithDebug');
      try {
        runtimeSettingChangeInProgress = true;
        const isDebugEnabled: boolean = toolchainConfiguration.debugEnabled;
        const newEnableState = isDebugEnabled ? false : true;
        await updateConfig('toolchain.optionsCompile.enableDebug', newEnableState, eConfigSection.CS_WORKSPACE);
        logExtensionMessage(`* enableDebug (${isDebugEnabled}) -> (${newEnableState})`);
      } catch (error) {
        await vscode.window.showErrorMessage(`TOGGLE-Debug Problem: error=[${error}]`);
        console.error(error);
      } finally {
        runtimeSettingChangeInProgress = false;
      }
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook TOGGLE download to FLASH and update display
  //
  const toggleDownloadToFlashCommand: string = 'spinExtension.toggle.flash';

  context.subscriptions.push(
    vscode.commands.registerCommand(toggleDownloadToFlashCommand, async () => {
      logExtensionMessage('CMD: toggleDownloadToFlash');
      try {
        runtimeSettingChangeInProgress = true;
        const isFlashEnabled: boolean = toolchainConfiguration.writeFlashEnabled;
        const newEnableState = isFlashEnabled ? false : true;
        await updateConfig('toolchain.optionsDownload.enableFlash', newEnableState, eConfigSection.CS_WORKSPACE);
        logExtensionMessage(`* enableFlash (${isFlashEnabled}) -> (${newEnableState})`);
      } catch (error) {
        await vscode.window.showErrorMessage(`TOGGLE-FLASH Problem: error=[${error}]`);
        console.error(error);
      } finally {
        runtimeSettingChangeInProgress = false;
      }
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook Compile current .spin2 file
  //
  const compileCurrentSpin2FileCommand: string = 'spinExtension.compile.currfile';

  context.subscriptions.push(
    vscode.commands.registerCommand(compileCurrentSpin2FileCommand, async () => {
      logExtensionMessage('CMD: compileCurrentSpin2File');
      if (await ensureIsGoodCompilerSelection()) {
        const tasks = await vscode.tasks.fetchTasks();
        const taskToRun = tasks.find((task) => task.name === 'compileP2');

        if (taskToRun) {
          // TODO: should the following be await or not?
          vscode.tasks.executeTask(taskToRun);
        } else {
          const errorMessage: string = 'Task:compileP2 not found in User-Tasks';
          await vscode.window.showErrorMessage(errorMessage);
          console.error(errorMessage);
        }
      }
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook Compile TOP .spin2 file
  //
  const compileTopSpin2FileCommand: string = 'spinExtension.compile.topfile';

  context.subscriptions.push(
    vscode.commands.registerCommand(compileTopSpin2FileCommand, async () => {
      // this compile will fall-back to compile current when there is NO 'topLevel' defined!
      const topFilename = toolchainConfiguration.topFilename;
      const taskName = topFilename !== undefined ? 'compileTopP2' : 'compileP2';
      logExtensionMessage(`CMD: compileTopSpin2File - topFile=[${topFilename}] task=[${taskName}]`);
      if (await ensureIsGoodCompilerSelection()) {
        const tasks = await vscode.tasks.fetchTasks();
        const taskToRun = tasks.find((task) => task.name === taskName);

        if (taskToRun) {
          // TODO: should the following be await or not?
          vscode.tasks.executeTask(taskToRun);
        } else {
          const errorMessage: string = `Task:${taskName} not found in User-Tasks`;
          await vscode.window.showErrorMessage(errorMessage);
          console.error(errorMessage);
        }
      }
    })
  );

  // ----------------------------------------------------------------------------
  //   Hook Download TOP binary file
  //
  const downloadTopFileCommand: string = 'spinExtension.download.topfile';

  context.subscriptions.push(
    vscode.commands.registerCommand(downloadTopFileCommand, async () => {
      logExtensionMessage('CMD: downloadTopFile');
      if (await ensureIsGoodCompilerSelection()) {
        logExtensionMessage(`* Run download task!`);
        const tasks = await vscode.tasks.fetchTasks();
        const taskToRun = tasks.find((task) => task.name === 'downloadP2');

        if (taskToRun) {
          // We select between based on compiling with debug and/or terminal after download setting...
          const enterTerminalAfter: boolean = toolchainConfiguration.enterTerminalAfterDownload;
          logExtensionMessage(`* downloadP2 - enterTerminalAfter=(${enterTerminalAfter})`);
          if (enterTerminalAfter) {
            runTaskAndFocusTerminal(taskToRun);
          } else {
            // TODO: should the following be await or not? (seems to not be needed?)
            vscode.tasks.executeTask(taskToRun);
          }
        } else {
          const errorMessage: string = 'Task:downloadP2 not found in User-Tasks';
          await vscode.window.showErrorMessage(errorMessage);
          console.error(errorMessage);
        }
      }
    })
  );

  // try #1
  /*
  async function runTaskAndFocusTerminal(taskToRun: vscode.Task) {
    const taskExecution = await vscode.tasks.executeTask(taskToRun);

    const taskProcessStartListener = vscode.tasks.onDidStartTaskProcess((event) => {
      if (event.execution === taskExecution) {
        //const terminal = vscode.window.terminals.find((t) => t.creationOptions.name === event.terminalId); // BAD
        const terminal = event.execution.terminal;
        if (terminal) {
          terminal.show(true);
        }
        taskProcessStartListener.dispose();
      }
    });
  }
  */

  async function runTaskAndFocusTerminal(taskToRun: vscode.Task) {
    const taskExecution = await vscode.tasks.executeTask(taskToRun);

    // Wait a short time for the terminal to be created
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Find the terminal associated with the task
    const taskTerminal = vscode.window.terminals.find((terminal) => terminal.name.includes(taskExecution.task.name));

    if (taskTerminal) {
      taskTerminal.show();
    }
  }

  //*/
  /* -- VERSION 2 FAILED
  context.subscriptions.push(
    vscode.commands.registerCommand(compileSpin2File, async () => {
      logExtensionMessage('* compileSpin2File');
      const textEditor = vscode?.window.activeTextEditor;
      const compilerFSpec: string | undefined = getCompilerFSpec();
      const compilerID: string | undefined = getIDOfSelectedCompiler();
      if (textEditor !== undefined && compilerFSpec !== undefined && compilerID !== undefined) {
        try {
          // and test it!
          const srcFilename = path.basename(textEditor.document.fileName);
          // Create a new terminal
          const idString: string = getStringforCompilerID(compilerID);
          const terminal = vscode.window.createTerminal(`${idString} Compiler Output`);
          const srcFSpec = path.join('spin2', srcFilename);
          const args: string[] = ['-v', '-c', '-l', `${srcFSpec}`];
          const compiler: string = path.basename(compilerFSpec);

          terminal.sendText(`# ${compiler} ${args.join(' ')}`);
          terminal.sendText(`# spawn ${compilerFSpec} ${args.join(' ')}`);
          // Create a temporary file to hold the command's output and error status
          const outputFile = path.join(os.tmpdir(), 'command-output.txt');

          // Create a shell script that executes the command, captures its output and error status, and writes them to a file
          const script = `
${compilerFSpec} ${args.join(' ')} | tee ${outputFile}
echo $? >${outputFile}.status
`;
          terminal.sendText(script);
          terminal.show();

          // Wait for the command to finish (this is just an example, you'll need to implement this in your own way)
          setTimeout(() => {
            // Read the command's output and error status from the file
            const output = fs.readFileSync(outputFile, 'utf8');
            const status = parseInt(fs.readFileSync(`${outputFile}.status`, 'utf8'));

            // Check the error status
            if (status !== 0) {
              terminal.sendText(`# Command exited with error status ${status}`);
            } else {
              terminal.sendText(`# Command exited with SUCCESS`);
            }

            // Log the output
            //console.log(output);
          }, 5000); // 5 seconds
        } catch (error) {
          await vscode.window.showErrorMessage(`Spin2 file compile Problem - error: ${error}`);
          console.error(error);
        }
      }
    })
  );
  //*/

  /*/ -- VERSION 1 FAILED
  context.subscriptions.push(
    vscode.commands.registerCommand(compileSpin2File, async () => {
      logExtensionMessage('* compileSpin2File');
      const textEditor = vscode?.window.activeTextEditor;
      const compilerFSpec: string | undefined = getCompilerFSpec();
      const compilerID: string | undefined = getIDOfSelectedCompiler();
      if (textEditor !== undefined && compilerFSpec !== undefined && compilerID !== undefined) {
        try {
          // and test it!
          const srcFilename = path.basename(textEditor.document.fileName);
          // Create a new terminal
          const idString: string = getStringforCompilerID(compilerID);
          const terminal = vscode.window.createTerminal(`${idString} Compiler Output`);
          const args: string[] = ['-v', '--help', `${srcFilename}`];
          const compiler: string = path.basename(compilerFSpec);
          terminal.sendText(`# ${compiler} ${args.join(' ')}`);
          terminal.sendText(`# spawn ${compilerFSpec} ${args.join(' ')}`);
          const childProcess = spawn(compilerFSpec, [...args]);

          childProcess.stdout.on('data', (data) => {
            terminal.sendText(data.toString());
          });

          childProcess.stderr.on('data', (data) => {
            terminal.sendText(data.toString());
          });

          childProcess.on('close', (code) => {
            terminal.sendText(`child process exited with code ${code}`);
          });

          terminal.show();
        } catch (error) {
          await vscode.window.showErrorMessage(`Spin2 file compile Problem - error: ${error}`);
          console.error(error);
        }
      }
    })
  );
  //*/

  // ----------------------------------------------------------------------------
  //   Set Up our ToolChain enabled state
  //
  // post information to out-side world via our CONTEXT at startup
  vscode.commands.executeCommand('setContext', 'runtime.spin2.toolchain.enabled', toolchainConfiguration.advancedToolChainEnabled);

  // ----------------------------------------------------------------------------
  //   Set Up our TAB Formatting
  //
  // post information to out-side world via our CONTEXT at startup
  vscode.commands.executeCommand('setContext', 'runtime.spin2.elasticTabstops.enabled', tabFormatter.isEnabled());

  // ----------------------------------------------------------------------------
  //   Hook TAB Formatting
  //
  const insertTabStopsCommentCommand = 'spinExtension.elasticTabstops.generate.tabStops.comment';

  context.subscriptions.push(
    vscode.commands.registerCommand(insertTabStopsCommentCommand, async () => {
      logExtensionMessage('CMD: insertTabStopsCommentCommand');
      try {
        const editor = vscode?.window.activeTextEditor;
        const document = editor.document!;
        const textEdits = await tabFormatter.insertTabStopsComment(document, editor.selections);
        applyTextEdits(document, textEdits!);
      } catch (error) {
        await vscode.window.showErrorMessage(`Formatter Add Comment Problem: error=[${error}]`);
        console.error(error);
      }
    })
  );

  const indentTabStopCommand = 'spinExtension.elasticTabstops.indentTabStop';

  context.subscriptions.push(
    vscode.commands.registerCommand(indentTabStopCommand, async () => {
      logExtensionMessage('CMD: indentTabStopCommand');
      try {
        const editor = vscode?.window.activeTextEditor;
        const document = editor.document!;
        const textEdits = await tabFormatter.indentTabStop(document, editor);
        const [cursorSelect, bShouldSelect] = tabFormatter.indentEndingSelection();
        applyTextEdits(document, textEdits!);
        if (bShouldSelect) {
          const anchorPosition: string = `${cursorSelect.anchor.line}:${cursorSelect.anchor.character}`;
          const activePosition: string = `${cursorSelect.active.line}:${cursorSelect.active.character}`;
          tabFormatter.logMessage(`* SET CURSOR sel=[${anchorPosition}, ${activePosition}]`);
          editor.selection = cursorSelect;
        }
      } catch (error) {
        await vscode.window.showErrorMessage('Formatter TAB Problem');
        console.error(error);
      }
    })
  );
  const outdentTabStopCommand = 'spinExtension.elasticTabstops.outdentTabStop';

  context.subscriptions.push(
    vscode.commands.registerCommand(outdentTabStopCommand, async () => {
      logExtensionMessage('CMD: outdentTabStopCommand');
      try {
        const editor = vscode.window.activeTextEditor!;
        const document = editor.document!;
        const textEdits = await tabFormatter.outdentTabStop(document, editor);
        const [cursorSelect, bShouldSelect] = tabFormatter.outdentEndingSelection();
        applyTextEdits(document, textEdits!);
        if (bShouldSelect) {
          const anchorPosition: string = `${cursorSelect.anchor.line}:${cursorSelect.anchor.character}`;
          const activePosition: string = `${cursorSelect.active.line}:${cursorSelect.active.character}`;
          tabFormatter.logMessage(`* SET CURSOR sel=[${anchorPosition}, ${activePosition}]`);
          editor.selection = cursorSelect;
        }
        console.log();
      } catch (error) {
        await vscode.window.showErrorMessage('Formatter Shift+TAB Problem');
        console.error(error);
      }
    })
  );

  // ----------------------------------------------------------------------------
  //   Object Tree View Provider
  //
  //vscode.window.registerTreeDataProvider("spinExtension.objectDependencies", objTreeProvider);

  // WARNING this next statement actually DOES enable the tree view!!!  don't remove it
  const objDepTreeView: vscode.TreeView<Dependency> = vscode.window.createTreeView('spinExtension.objectDependencies', {
    canSelectMany: false,
    showCollapseAll: false, // now false so we don't have disfunctioning [-] button
    treeDataProvider: objTreeProvider
  });
  context.subscriptions.push(objDepTreeView);

  const objectTreeViewRefreshCommand = 'spinExtension.objectDependencies.refreshEntry';
  const objectTreeViewExpandAllCommand = 'spinExtension.objectDependencies.expandAll';
  const objectTreeViewCollapseAllCommand = 'spinExtension.objectDependencies.collapseAll';
  const objectTreeViewActivateFileCommand = 'spinExtension.objectDependencies.activateFile';
  // post information to out-side world via our CONTEXT - we default to showing top-level only (so, collapsed is true)

  context.subscriptions.push(
    vscode.commands.registerCommand(objectTreeViewRefreshCommand, async () => objTreeProvider.refresh()),
    vscode.commands.registerCommand(objectTreeViewExpandAllCommand, async () => objTreeProvider.expandAll()),
    vscode.commands.registerCommand(objectTreeViewCollapseAllCommand, async () => objTreeProvider.collapseAll()),
    vscode.commands.registerCommand(objectTreeViewActivateFileCommand, async (arg1) => objTreeProvider.onElementClick(arg1))
  );

  // ----------------------------------------------------------------------------
  //   Include Directories Tree View
  //
  logExtensionMessage('* registerCommands() registering include directory commands...');
  const includeDirTreeView = vscode.window.createTreeView('spinExtension.includeDirectories', {
    canSelectMany: false,
    showCollapseAll: true,
    treeDataProvider: includeDirsProvider
  });
  context.subscriptions.push(includeDirTreeView);

  // Enable the include directories view only when toolchain advanced is enabled
  vscode.commands.executeCommand('setContext', 'runtime.spin2.includeDirs.enabled', toolchainConfiguration.advancedToolChainEnabled);

  // NOTE: all include directory commands MUST be pushed to context.subscriptions for proper lifecycle
  context.subscriptions.push(
    vscode.commands.registerCommand('spinExtension.includeDirs.rescanAll', async () => {
      logExtensionMessage('TRC: rescanAll command fired');
      includeDirsProvider.refresh();
      // Tell the server to re-read config and re-run include discovery
      if (client) {
        logExtensionMessage('TRC: rescanAll sending spin/rescanIncludes to server');
        client.sendNotification('spin/rescanIncludes');
      }
    }),
    vscode.commands.registerCommand('spinExtension.includeDirs.addLocalDir', async (node) => {
      logExtensionMessage(`CMD: addLocalDir fired`);
      await includeDirsProvider.addLocalDir(node);
    }),
    vscode.commands.registerCommand('spinExtension.includeDirs.resetToAuto', async (node) => {
      logExtensionMessage(`CMD: resetToAuto fired`);
      await includeDirsProvider.resetToAuto(node);
    }),
    vscode.commands.registerCommand('spinExtension.includeDirs.addLibraryDir', async () => {
      logExtensionMessage(`CMD: addLibraryDir fired`);
      await includeDirsProvider.addLibraryDir();
    }),
    vscode.commands.registerCommand('spinExtension.includeDirs.removeEntry', async (node) => {
      logExtensionMessage(`CMD: removeEntry fired`);
      await includeDirsProvider.removeEntry(node);
    }),
    vscode.commands.registerCommand('spinExtension.includeDirs.editEntry', async (node) => {
      logExtensionMessage(`CMD: editEntry fired`);
      await includeDirsProvider.editEntry(node);
    }),
    vscode.commands.registerCommand('spinExtension.includeDirs.moveUp', async (node) => {
      logExtensionMessage(`CMD: moveUp fired`);
      await includeDirsProvider.moveUp(node);
    }),
    vscode.commands.registerCommand('spinExtension.includeDirs.moveDown', async (node) => {
      logExtensionMessage(`CMD: moveDown fired`);
      await includeDirsProvider.moveDown(node);
    }),
    vscode.commands.registerCommand('spinExtension.includeDirs.excludeFolder', async (node) => {
      try {
        logExtensionMessage(`CMD: excludeFolder fired, node type=${node?.constructor?.name}, contextValue=${node?.contextValue}`);
        await includeDirsProvider.excludeFolder(node);
        logExtensionMessage(`CMD: excludeFolder completed`);
      } catch (e) {
        logExtensionMessage(`CMD: excludeFolder ERROR: ${e}`);
      }
    }),
    vscode.commands.registerCommand('spinExtension.includeDirs.addExcludeDir', async () => {
      try {
        logExtensionMessage(`CMD: addExcludeDir fired`);
        await includeDirsProvider.addExcludeDir();
      } catch (e) {
        logExtensionMessage(`CMD: addExcludeDir ERROR: ${e}`);
      }
    }),
    vscode.commands.registerCommand('spinExtension.includeDirs.removeExcludeEntry', async (node) => {
      try {
        logExtensionMessage(`CMD: removeExcludeEntry fired`);
        await includeDirsProvider.removeExcludeEntry(node);
      } catch (e) {
        logExtensionMessage(`CMD: removeExcludeEntry ERROR: ${e}`);
      }
    })
  );
  logExtensionMessage('* registerCommands() all include directory commands registered OK');
}

function initializeProviders(): void {
  // in reference: VSCode-PowerPC-Syntax this preparsed files in workspace
  // TODO: might we need something like this? or is it done in the server?
  /*
        vscode.window.withProgress({
        location: ProgressLocation.Notification,
        title: 'ASM File Support',
        cancellable: false
    }, (progress: Progress<{increment?: number, message?: string}>, token: CancellationToken) => {
        progress.report({ message: 'Parsing Workspace...' });

        return new Promise((resolve, reject) => {
            if (token.isCancellationRequested) {
                reject();
            }

            getAsmFiles()
                .then(wsFolders => {
                    console.log("Resolving Definitions...");
                    asmDefinitionProvider.parseWorkspaceFolders(wsFolders);
                    console.log("Resolving References...");
                    asmReferenceProvider.parseWorkspaceFolders(wsFolders);
                    console.log("Project Scan Complete");

                    resolve(1);
                });
        });
    });

    */
}

// ----------------------------------------------------------------------------
//   Hook Startup scan for PropPlugs
//
async function locateAndConfigurePropPlugSelection(): Promise<void> {
  logExtensionMessage(`* ldcPLUGs() ENTRY`);
  try {
    await scanForAndRecordPropPlugs(); // load current list into settings
  } catch (error) {
    logExtensionMessage(`* ldcPLUGs() EXCEPTION scanForAndRecordPropPlugs() exit w/ERROR: ${error}`);
    throw error;
  }
  // get settings list
  const deviceNodesFound = toolchainConfiguration.deviceNodesFound;
  const numDeviceNodeKeys = Object.keys(deviceNodesFound).length;
  logExtensionMessage(`* ldcPLUGs deviceNodesFound=[${JSON.stringify(deviceNodesFound, null, 2)}](${numDeviceNodeKeys})`);
  const currDeviceNode = toolchainConfiguration.selectedPropPlug;
  logExtensionMessage(`* ldcPLUGs currDeviceNode=[${currDeviceNode}](${currDeviceNode?.length ?? 0})`);
  let selectionStillExists: boolean = false;
  const devicesNodes: string[] = [];
  //
  // entry is:
  //  Ex: "/dev/cu.usbserial-P9cektn7": "P9cektn7,0403,6015"
  //
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  for (const deviceNode of Object.keys(deviceNodesFound)) {
    const deviceSerialStr = deviceNodesFound[deviceNode];
    logExtensionMessage(`  -- ldcPLUGs check [${deviceSerialStr}](${deviceSerialStr.length})`);
    const plugValueParts: string[] = deviceSerialStr.split(',');
    if (plugValueParts.length > 0) {
      const deviceSerial: string = plugValueParts[0];
      devicesNodes.push(deviceSerial);
      if (currDeviceNode && currDeviceNode === deviceSerial) {
        selectionStillExists = true;
      }
    }
  }
  logExtensionMessage(`* ldcPLUGs selectionStillExists=${selectionStillExists}, [${devicesNodes}](${devicesNodes.length})`);

  logExtensionMessage(`* ldcPLUGs FOUND current=[${currDeviceNode}]  PLUGs [${devicesNodes}](${devicesNodes.length})`);

  if (numDeviceNodeKeys == 1) {
    // if only 1 device, select it. Notify
    logExtensionMessage(`* ldcPLUGs only 1 device active`);
    const onlyDeviceSerial = devicesNodes[0];
    if (currDeviceNode === undefined) {
      // no prior selection, select the only device
      vscode.window.showWarningMessage(`Selecting only PropPlug ${onlyDeviceSerial}`);
      await updateConfig('toolchain.propPlug.selected', onlyDeviceSerial, eConfigSection.CS_USER);
    } else if (selectionStillExists == false) {
      // prior selection disappeared, switch to the only available device
      vscode.window.showWarningMessage(`Changing PropPlug to ${onlyDeviceSerial} from ${currDeviceNode}`);
      await updateConfig('toolchain.propPlug.selected', onlyDeviceSerial, eConfigSection.CS_USER);
    }
    // else: current selection still exists and matches — do nothing
  } else if (numDeviceNodeKeys == 0) {
    // if NO devices, select NONE
    logExtensionMessage(`* ldcPLUGs no devices active`);
    await updateConfig('toolchain.propPlug.selected', undefined, eConfigSection.CS_USER);
    if (currDeviceNode !== undefined) {
      // changing from prior selection, notify user
      vscode.window.showWarningMessage(`Removed PropPlug ${currDeviceNode} - No longer available`);
    }
  } else {
    // we have more than one!
    logExtensionMessage(`* ldcPLUGs more than 1 device active`);
    // if one is selected and it is still present then DO NOTHING
    // else if the selection doesn't exist then clear the selection forcing the user to select a new one
    if (selectionStillExists == false && currDeviceNode !== undefined) {
      // we have a selection but it is no longer present
      await updateConfig('toolchain.propPlug.selected', undefined, eConfigSection.CS_USER);
      vscode.window.showWarningMessage(
        `Removed PropPlug ${currDeviceNode} - No longer available, Have ${devicesNodes.length} other PropPlugs, press Ctrl+Alt+n to select one`
      );
    } else if (selectionStillExists == false) {
      // we don't have a selection and there are more than one so tell user to select
      vscode.window.showInformationMessage(
        `Found ${devicesNodes.length} PropPlugs, please use Ctrl+Alt+n to select one to be used for this workspace`
      );
    }
  }
  logExtensionMessage(`* ldcPLUGs() EXIT`);
}

async function scanForAndRecordPropPlugs(): Promise<void> {
  const deviceNodesDetail: IUsbSerialDevice[] = await UsbSerial.serialDeviceList();
  logExtensionMessage(`* PLUGs deviceNodesDetail=[${JSON.stringify(deviceNodesDetail, null, 2)}](${deviceNodesDetail.length})`);
  const devicesFound: string[] = [];
  const plugsFoundSetting = {};
  const plugsIsParallaxSetting = {};
  for (let index = 0; index < deviceNodesDetail.length; index++) {
    const deviceNodeInfo = deviceNodesDetail[index];
    const numKeys = Object.keys(deviceNodeInfo).length;
    logExtensionMessage(`* PLUGs deviceNodeDetail[${index}]=[${JSON.stringify(deviceNodeInfo, null, 2)}](${numKeys})`);
    const deviceSerial: string = deviceNodeInfo['serialNumber'];
    const deviceNode: string = deviceNodeInfo['deviceNode'];
    const vendorID: string = deviceNodeInfo['vendorId'];
    const productId: string = deviceNodeInfo['productId'];
    logExtensionMessage(`* PLUGs devicesFound[${index}] = [${deviceNode}](${deviceNode.length})`);
    devicesFound.push(deviceNode);
    const deviceIDStr: string = `${deviceSerial},${vendorID},${productId}`;
    logExtensionMessage(`* PLUGs plugsFoundSetting[${deviceNode}] = [${deviceIDStr}]`);
    plugsFoundSetting[deviceNode] = deviceIDStr;
    // Determine if this is a Parallax device (VID=0403, PID=6015) and store it
    const isParallaxDevice = vendorID === '0403' && productId === '6015';
    plugsIsParallaxSetting[deviceNode] = isParallaxDevice;
    logExtensionMessage(`* PLUGs isParallax[${deviceNode}] = ${isParallaxDevice}`);
  }

  logExtensionMessage(`* PLUGs deviceNodesFinal=[${devicesFound}](${devicesFound.length})`);
  const numKeys = Object.keys(plugsFoundSetting).length;
  logExtensionMessage(`* PLUGs plugsFoundSetting=[${JSON.stringify(plugsFoundSetting, null, 2)}](${numKeys})`);
  logExtensionMessage(`* PLUGs plugsIsParallaxSetting=[${JSON.stringify(plugsIsParallaxSetting, null, 2)}](${numKeys})`);
  // record all plug values found
  await updateConfig('toolchain.propPlug.devicesFound', plugsFoundSetting, eConfigSection.CS_USER);
  await updateConfig('toolchain.propPlug.devicesIsParallax', plugsIsParallaxSetting, eConfigSection.CS_USER);
}

// ----------------------------------------------------------------------------
//   Hook Startup scan for Toolchain parts
//
async function locateTools(): Promise<void> {
  // Build search paths: well-known install directories first, then PATH fallback
  const envPath = process.env.PATH;
  const userBin = path.join('~', 'bin');
  const userLocalBin = path.join(`${path.sep}usr`, 'local', 'bin');
  const optLocalBin = path.join(`${path.sep}opt`, 'local', 'bin');
  let wellKnownDirs: string[] = [];
  let envPathDirs: string[] = [];
  if (isWindows()) {
    envPathDirs = envPath.split(';').filter(Boolean);
    // well-known install locations for Windows
    const appFlexProp = path.join(`C:${path.sep}Programs`, 'TotalSpectrum', 'flexprop', 'bin');
    const appPNutTS = path.join(`C:${path.sep}Programs`, 'IronSheepProductions', 'pnut_ts');
    const appPNutFusion = path.join(`C:${path.sep}Programs`, 'IronSheepProductions', 'pnut_fusion');
    const appPNutTermTS = path.join(`C:${path.sep}Programs`, 'IronSheepProductions', 'pnut_term_ts');
    const appParallax = path.join(`C:${path.sep}Program Files (x86)`, 'Parallax Inc');
    const appPNut = path.join(`${appParallax}`, 'PNut');
    wellKnownDirs = [appParallax, appPNut, appPNutTS, appPNutFusion, appPNutTermTS, appFlexProp];
  } else if (isMac()) {
    envPathDirs = envPath.split(':').filter(Boolean);
    // well-known install locations for macOS
    const applicationsFlex = path.join(`${path.sep}Applications`, 'flexprop', 'bin');
    const applicationsUser = path.join('~', 'Applications');
    const applicationsPNutTS = path.join(`${path.sep}Applications`, 'pnut_ts');
    const applicationsPNutFusion = path.join(`${path.sep}Applications`, 'pnut_fusion');
    const applicationsPNutTermTS = path.join(`${path.sep}Applications`, 'PNut-Term-TS.app', 'Contents', 'Resources', 'bin');
    wellKnownDirs = [
      applicationsFlex,
      applicationsUser,
      applicationsPNutTS,
      applicationsPNutFusion,
      applicationsPNutTermTS,
      userBin,
      userLocalBin,
      optLocalBin
    ];
  } else {
    // assume linux, RPi
    envPathDirs = envPath.split(':').filter(Boolean);
    const optPNutTS = path.join(`${path.sep}opt`, 'pnut_ts');
    const optPNutFusion = path.join(`${path.sep}opt`, 'pnut_fusion');
    const optPNutTermTS = path.join(`${path.sep}opt`, 'pnut_term_ts', 'bin');
    const optFlexpropBin = path.join(`${path.sep}opt`, 'flexprop', 'bin');
    wellKnownDirs = [userBin, userLocalBin, optFlexpropBin, optPNutTS, optPNutFusion, optPNutTermTS];
  }
  // well-known dirs first, then PATH segments as fallback
  let platformPaths: string[] = [...wellKnownDirs, ...envPathDirs];

  // deduplicate (case-insensitive)
  const lowerCaseMap = new Map<string, string>();
  platformPaths.forEach((item) => {
    lowerCaseMap.set(item.toLowerCase(), item);
  });
  platformPaths = Array.from(lowerCaseMap.values());

  // read saved tool paths so we can skip prompts for already-configured tools
  const savedToolchain = vscode.workspace.getConfiguration('spinExtension.toolchain');
  const savedPaths: Record<string, string | undefined> = {
    'pnut_shell.bat': savedToolchain.get<string>('paths.PNut') || undefined,
    'pnut-ts': savedToolchain.get<string>('paths.PNutTs') || undefined,
    pnuts: savedToolchain.get<string>('paths.PNutFusion') || undefined,
    'pnut-term-ts': savedToolchain.get<string>('paths.PNutTermTs') || undefined,
    flexspin: savedToolchain.get<string>('paths.flexspin') || undefined
  };

  let toolsFound: boolean = false;

  // ---------------
  //  PNut tools (Windows only)
  const pnutFSpec: string | undefined = await getSingleLocation('pnut_shell.bat', platformPaths, savedPaths['pnut_shell.bat']);
  if (pnutFSpec !== undefined) {
    toolsFound = true;
  } else if (isWindows()) {
    // pnut_shell.bat not found — check if PNut exe exists without the required bat file
    const pnutExeFound = locateFileByPattern(/^Pnut(_v.*)?\.exe$/i, platformPaths);
    if (pnutExeFound !== undefined) {
      logExtensionMessage(`* TOOL: Found PNut exe [${pnutExeFound}] but pnut_shell.bat is missing`);
      await vscode.window.showWarningMessage(
        `Found PNut executable [${path.basename(pnutExeFound)}] but pnut_shell.bat is required for the extension to function. ` +
          `Please ensure pnut_shell.bat is in the same directory as your PNut executable.`
      );
    }
  }
  await updateConfig('toolchain.paths.PNut', pnutFSpec, eConfigSection.CS_USER);

  // ---------------
  //  PNut-TS tools
  const pnutTsFSpec: string | undefined = await getSingleLocation('pnut-ts', platformPaths, savedPaths['pnut-ts']);
  if (pnutTsFSpec !== undefined) {
    toolsFound = true;
  }
  await updateConfig('toolchain.paths.PNutTs', pnutTsFSpec, eConfigSection.CS_USER);

  // ---------------
  //  PNut-Fusion tools
  const pnutsFSpec: string | undefined = await getSingleLocation('pnuts', platformPaths, savedPaths['pnuts']);
  if (pnutsFSpec !== undefined) {
    toolsFound = true;
  }
  await updateConfig('toolchain.paths.PNutFusion', pnutsFSpec, eConfigSection.CS_USER);

  const pnutTermTsFSpec: string | undefined = await getSingleLocation('pnut-term-ts', platformPaths, savedPaths['pnut-term-ts']);
  if (pnutTermTsFSpec !== undefined) {
    toolsFound = true;
  }
  await updateConfig('toolchain.paths.PNutTermTs', pnutTermTsFSpec, eConfigSection.CS_USER);

  // ---------------
  //  FlexProp tools
  const flexSpinFSpec = await getSingleLocation('flexspin', platformPaths, savedPaths['flexspin']);
  let loadP2FSpec: string | undefined = undefined;
  let proploaderFSpec: string | undefined = undefined;
  let flexFlasherBinFSpec: string | undefined = undefined;
  if (flexSpinFSpec !== undefined) {
    toolsFound = true;
    //
    // now look for other FlexProp related parts
    //
    const flexPropBin = path.dirname(flexSpinFSpec);
    const flexPropBoard = path.join(path.dirname(flexPropBin), 'board');

    loadP2FSpec = await getSingleLocation('loadp2', [flexPropBin]);
    if (loadP2FSpec !== undefined) {
      toolsFound = true;
    }

    proploaderFSpec = await getSingleLocation('proploader', [flexPropBin]);
    if (proploaderFSpec !== undefined) {
      toolsFound = true;
    }

    flexFlasherBinFSpec = locateNonExe('P2ES_flashloader.bin', [flexPropBoard]);
    if (flexFlasherBinFSpec !== undefined) {
      toolsFound = true;
    }
  }
  await updateConfig('toolchain.paths.flexspin', flexSpinFSpec, eConfigSection.CS_USER);
  await updateConfig('toolchain.paths.loadp2', loadP2FSpec, eConfigSection.CS_USER);
  await updateConfig('toolchain.paths.proploader', proploaderFSpec, eConfigSection.CS_USER);
  await updateConfig('toolchain.paths.flexspinFlashloader', flexFlasherBinFSpec, eConfigSection.CS_USER);

  // now build list of available compilers
  const discoveredCompilers: DiscoveredCompiler[] = [];
  if (flexSpinFSpec !== undefined) {
    discoveredCompilers.push({ compilerID: PATH_FLEXSPIN, compilerFSpec: flexSpinFSpec });
  }
  if (pnutFSpec !== undefined) {
    discoveredCompilers.push({ compilerID: PATH_PNUT, compilerFSpec: pnutFSpec });
  }
  if (pnutTsFSpec !== undefined) {
    discoveredCompilers.push({ compilerID: PATH_PNUT_TS, compilerFSpec: pnutTsFSpec });
  }
  if (pnutsFSpec !== undefined) {
    discoveredCompilers.push({ compilerID: PATH_PNUTS, compilerFSpec: pnutsFSpec });
  }
  const compilers = buildCompilersFound(discoveredCompilers);
  // record the set of discovered compilers
  await updateConfig('toolchain.compiler.installationsFound', compilers, eConfigSection.CS_USER);

  // do final status reports
  if (!toolsFound) {
    logExtensionMessage(`* TOOL: {No Tools Found}`);
  }
  logExtensionMessage(`* TOOL: platform=[${platform()}]`);
  logExtensionMessage(`* TOOL: platformPaths=[${platformPaths}]`);
}

async function getSingleLocation(exeName: string, platformPaths: string[], savedToolPath?: string): Promise<string | undefined> {
  let exeFSpec: string | undefined = undefined;
  let allFSpecs: string[] = [];
  [exeFSpec, allFSpecs] = await locateExe(exeName, platformPaths);
  if (allFSpecs.length > 1) {
    if (savedToolPath !== undefined && allFSpecs.includes(savedToolPath)) {
      // tool already configured in settings — use saved path silently
      exeFSpec = savedToolPath;
      logExtensionMessage(`* TOOL: ${exeName} using saved path: ${savedToolPath}`);
    } else {
      // first discovery with multiple options — let user choose
      logExtensionMessage(`* TOOL: ${exeName} found in multiple locations [${allFSpecs}]`);
      const selected = await vscode.window.showQuickPick(allFSpecs, {
        placeHolder: `Select which ${exeName} installation to use`,
        title: `Multiple ${exeName} installations found`
      });
      if (selected !== undefined) {
        exeFSpec = selected;
      }
      // if user cancelled, exeFSpec remains as first-found
    }
  } else if (exeFSpec !== undefined) {
    logExtensionMessage(`* TOOL: ${exeFSpec}`);
  } else {
    logExtensionMessage(`* WARNING, failed to locate [${exeName}] in [${platformPaths}](${platformPaths.length})`);
  }
  return exeFSpec;
}

async function updateConfig(path: string, value: string | string[] | boolean | object, section: eConfigSection): Promise<void> {
  // Get the workspace configuration.
  logExtensionMessage(`+ (DBG) updCfg(${path}) value=(${value}) - ENTRY`);
  const startingConfig = vscode.workspace.getConfiguration('spinExtension');
  const existingValue = startingConfig.get(path);
  if (existingValue === value) {
    logExtensionMessage(`+ (DBG) updCfg([${path}]) Value already set, aborting`);
  } else {
    const startJsonConfig: string = JSON.stringify(startingConfig, null, 4);
    //logExtensionMessage(`+ (DBG) BEFORE config=(${startJsonConfig})`);
    const desiredSection: vscode.ConfigurationTarget =
      section == eConfigSection.CS_USER ? vscode.ConfigurationTarget.Global : vscode.ConfigurationTarget.Workspace;
    await startingConfig.update(path, value, desiredSection);

    const updatedConfig = vscode.workspace.getConfiguration('spinExtension');
    const updatedJsonConfig: string = JSON.stringify(updatedConfig, null, 4);
    //logExtensionMessage(`+ (DBG) AFTER config=(${updatedJsonConfig})`);

    if (startJsonConfig === updatedJsonConfig) {
      logExtensionMessage(`+ (DBG) updCfg() NO config value changed!`);
    } else {
      const startLines = startJsonConfig.split(/\r?\n/);
      const updatedLines = updatedJsonConfig.split(/\r?\n/);
      logExtensionMessage(`+ (DBG) updCfg() checking start (${startLines.length}) lines, updated (${updatedLines.length})`);
      for (let index = 0; index < startLines.length; index++) {
        const startLine = startLines[index];
        const updatedLine = updatedLines[index];
        if (startLine != updatedLine) {
          logExtensionMessage(`+ (DBG) updCfg ln#${index + 1} [${startLine}] -> [${updatedLine}]`);
        }
      }
    }
  }
  logExtensionMessage(`+ (DBG) updCfg(${path}) value=(${value}) - EXIT`);
}

function getRuntimeConfigValue(path: string): string | undefined {
  // return a workspace configuration value or undefined if not present
  const startingSpin2Config = vscode.workspace.getConfiguration('spin2');
  const existingValue = startingSpin2Config.get<string>(path);
  logExtensionMessage(`+ (DBG) getRuntimeCfgValue([${path}]) -> [${existingValue}]`);
  return existingValue;
}

async function updateRuntimeConfig(path: string, value: string | string[] | boolean | object): Promise<void> {
  // Get the workspace configuration.
  const subsetConfig = path.startsWith('spin2.') ? 'spin2' : undefined;
  const useSubset = subsetConfig !== undefined;
  const subsetPath = useSubset ? path.substring(6) : path;
  logExtensionMessage(`+ (DBG) updRCfg([${path}]) value=[${value}]- ENTRY`);
  const startingConfig = vscode.workspace.getConfiguration(subsetConfig);
  const existingValue = startingConfig.get(subsetPath);
  if (existingValue === value) {
    logExtensionMessage(`+ (DBG) updRCfg([${path}]) Value (${existingValue}) === (${value}), aborting`);
  } else {
    const startJsonConfig: string = JSON.stringify(startingConfig, null, 4);
    //logExtensionMessage(`+ (DBG) BEFORE config=(${startJsonConfig})`);
    try {
      await startingConfig.update(subsetPath, value, vscode.ConfigurationTarget.Workspace);
    } catch (error) {
      logExtensionMessage(`ERROR: updRCfg([${path}]) <= Value=[${value}] FAILED!`);
      console.error('Failed to update configuration:', error);
    }
    const updatedConfig = vscode.workspace.getConfiguration(subsetConfig);
    const updatedJsonConfig: string = JSON.stringify(updatedConfig, null, 4);
    //logExtensionMessage(`+ (DBG) AFTER config=(${updatedJsonConfig})`);

    if (startJsonConfig === updatedJsonConfig) {
      logExtensionMessage(`+ (DBG) updRCfg() NO config value changed!`);
    } else {
      const startLines = startJsonConfig.split(/\r?\n/);
      const changedStartLines = startLines.filter((line) => line.includes(subsetPath));
      const updatedLines = updatedJsonConfig.split(/\r?\n/);
      const changedUpdatedLines = updatedLines.filter((line) => line.includes(subsetPath));
      logExtensionMessage(`+ (DBG) updRCfg() checking start (${changedStartLines.length}) lines, updated (${changedUpdatedLines.length})`);
      for (let index = 0; index < startLines.length; index++) {
        const startLine = changedStartLines[index];
        const updatedLine = changedUpdatedLines[index];
        if (startLine != updatedLine) {
          const locationIndex: number = startLines.indexOf(startLine);
          logExtensionMessage(`+ (DBG) updRCfg() ln#${locationIndex + 1} was [${startLine}] -> is [${updatedLine}]`);
        }
      }
    }
  }
  logExtensionMessage(`+ (DBG) updRCfg([${path}]) value=[${value}]- EXIT`);
}

export function activate(context: vscode.ExtensionContext) {
  if (isDebugLogEnabled) {
    if (debugOutputChannel === undefined) {
      //Create output channel
      debugOutputChannel = vscode.window.createOutputChannel('Spin/Spin2 Extension DEBUG');
      logExtensionMessage('Spin/Spin2 Extension log started.');
    } else {
      logExtensionMessage('\n\n------------------   NEW FILE ----------------\n\n');
    }
  }

  try {
    // Let's get the client, later we'll start it
    client = getSetupExtensionClient(context);

    registerProviders(context);
    registerCommands(context);
    initializeProviders();
    // NOPE! handleDidChangeConfiguration();
    // NOTE: async calls must have .catch() to prevent unhandled rejections
    // which cause VS Code to mark the extension as malfunctioning
    locateTools().catch((err) => {
      logExtensionMessage(`* locateTools() error (non-fatal): ${err}`);
      console.warn('Spin2: locateTools error:', err);
    });
    if (toolchainConfiguration.advancedToolChainEnabled) {
      locateAndConfigurePropPlugSelection().catch((err) => {
        logExtensionMessage(`* locateAndConfigurePropPlugSelection() error (non-fatal): ${err}`);
        console.warn('Spin2: locateAndConfigurePropPlugSelection error:', err);
      });
      isCompilerInstalled(toolchainConfiguration.selectedCompilerID);
    }

    if (firstEditorChangeEvent) {
      firstEditorChangeEvent = false;
      writeToolchainBuildVariables('STARTUP').catch((err) => {
        logExtensionMessage(`* writeToolchainBuildVariables() error (non-fatal): ${err}`);
        console.warn('Spin2: writeToolchainBuildVariables error:', err);
      });
    }

    // Format-on-save handler: sends formatting request directly through our language
    // client, bypassing VSCode's editor.formatOnSave dispatch entirely.  This avoids
    // conflicts with Prettier or other formatters that might claim .spin2 files.
    context.subscriptions.push(
      vscode.workspace.onWillSaveTextDocument((event) => {
        if (event.document.languageId !== 'spin2') {
          return;
        }
        const formatterConfig = vscode.workspace.getConfiguration('spinExtension.formatter', event.document.uri);
        if (!formatterConfig.get<boolean>('enable') || !formatterConfig.get<boolean>('formatOnSave')) {
          return;
        }
        event.waitUntil(formatSpin2OnSave(event.document));
      })
    );

    // Re-evaluate active editor state now that all listeners are registered.
    // This catches the case where a Spin2 file was opened (triggering activation)
    // but the onDidChangeActiveTextEditor event fired before our listener was set up.
    objTreeProvider.checkActiveEditor();

    // Start the client. This will also launch the server
    logExtensionMessage(`* Starting extension client/server`);
    client
      .start()
      .then(() => {
        logExtensionMessage(`* Client started, connecting ObjectTreeProvider to language client`);
        objTreeProvider.setLanguageClient(client);
        // Listen for include directory discovery results from server
        client.onNotification(
          'spin/discoveredIncludesChanged',
          async (params: { localIncludes: Record<string, { auto: boolean; dirs: string[] }> }) => {
            logExtensionMessage(`* spin/discoveredIncludesChanged received, has localIncludes=${!!params.localIncludes}`);
            if (params.localIncludes) {
              const keys = Object.keys(params.localIncludes);
              logExtensionMessage(`* REPLACING localIncludes with ${keys.length} folder entries: [${keys.join(', ')}]`);
              for (const key of keys) {
                logExtensionMessage(`*   folder=[${key}] auto=${params.localIncludes[key].auto} dirs=[${params.localIncludes[key].dirs.join(', ')}]`);
              }
              // Suppress config-change-driven refreshes while we save programmatically
              includeDirsProvider.suppressConfigRefresh(true);
              try {
                await vscode.workspace.getConfiguration('spin2').update('localIncludes', params.localIncludes, vscode.ConfigurationTarget.Workspace);
                logExtensionMessage(`* localIncludes saved to workspace settings, refreshing tree`);
              } finally {
                includeDirsProvider.suppressConfigRefresh(false);
              }
              includeDirsProvider.refresh();
              logExtensionMessage(`* tree refresh triggered`);
            }
          }
        );
      })
      .catch((err) => {
        logExtensionMessage(`* client.start() FAILED: ${err}`);
      });

    logExtensionMessage(`* activate() completed successfully`);
  } catch (err) {
    const msg = `Spin2 Extension activate() FAILED: ${err}`;
    logExtensionMessage(msg);
    // Show the error to the user so it's visible
    vscode.window.showErrorMessage(msg);
  }
}

export function deactivate(): Thenable<void> | undefined {
  if (!client) {
    return undefined;
  }
  return client.stop();
}

// ----------------------------------------------------------------------------
//   Format-on-save helper   //////////////////////////////////////////////////
// ----------------------------------------------------------------------------

async function formatSpin2OnSave(document: vscode.TextDocument): Promise<vscode.TextEdit[]> {
  if (!client || !client.isRunning()) {
    return [];
  }
  try {
    // Tab width is fixed at 8 — the server reads indentSize from our extension
    // settings directly, so the LSP options here are just protocol defaults.
    const params = {
      textDocument: { uri: document.uri.toString() },
      options: {
        tabSize: 8,
        insertSpaces: true
      }
    };
    const result = await client.sendRequest<
      { range: { start: { line: number; character: number }; end: { line: number; character: number } }; newText: string }[] | null
    >('textDocument/formatting', params);
    if (!result) {
      return [];
    }
    return result.map((edit) => {
      const range = new vscode.Range(
        new vscode.Position(edit.range.start.line, edit.range.start.character),
        new vscode.Position(edit.range.end.line, edit.range.end.character)
      );
      return new vscode.TextEdit(range, edit.newText);
    });
  } catch (err) {
    logExtensionMessage(`* formatSpin2OnSave() error: ${err}`);
    return [];
  }
}

// ----------------------------------------------------------------------------
//   InsertMode command handlers   ////////////////////////////////////////////
// ----------------------------------------------------------------------------

function handleTextDocumentClosed(textDocument: vscode.TextDocument) {
  logExtensionMessage(`* handleTextDocumentClosed(${textDocument.fileName}) `);
  if (isSpinOrPasmDocument(textDocument)) {
    // if we close a file, remove cache entry
    if (versionCacheByDocument.has(textDocument.fileName)) {
      versionCacheByDocument.delete(textDocument.fileName);
    }
    codeBlockColorizer.closedFilespec(textDocument.fileName);
    scopeGuidesProvider.closedFile(textDocument.fileName);
  }
}

function handleVisibleTextEditorChanged(textEditors: vscode.TextEditor[]) {
  logExtensionMessage(`* handleVisibleTextEditorChanged() given ${textEditors.length}) editors`);
  let spinFilesInActiveEditors: number = 0;
  if (textEditors.length > 0) {
    for (let index = 0; index < textEditors.length; index++) {
      const editor = textEditors[index];
      const editorNbr: number = index + 1;
      logExtensionMessage(`  -- doc #${editorNbr} is ${editor.document.fileName}) editors`);
      if (isSpinOrPasmDocument(editor.document)) {
        spinFilesInActiveEditors++;
        // visibility changed, don't recolor
      }
    }
    if (spinFilesInActiveEditors == 0) {
      codeBlockColorizer.closedAllFiles();
      scopeGuidesProvider.closedAllFiles();
      /*  NOTE this double-pumps the SB change!
    } else {
      const editor = vscode.window.activeTextEditor!;
      if (editor !== undefined) {
        handleActiveTextEditorChanged(editor, 'INTERNAL');
      }
      */
    }
  }
}

// we use undefined as startup case for all of these
let priorDocumentUri: vscode.Uri | undefined = undefined;
let priorHaveSpin1or2Document: boolean | undefined = undefined;
let priorHaveCompilerAndDocument: boolean | undefined = undefined;

async function updateStatusBarItems(callerId: string): Promise<void> {
  let argumentInterp: string = 'undefined';
  let haveSpin1or2Document: boolean = false;
  let haveSpin2Document: boolean = false;
  let haveCompilerAndDocument: boolean = false; // any of the debug, download or PropPlug controls shows for this document and compiler
  const showInsertModeIndicator: boolean = tabConfiguration.enable == true;
  let docVersion: number = -1;
  const textEditor: vscode.TextEditor | undefined = vscode.window.activeTextEditor;
  const selectedCompilerId: string | undefined = toolchainConfiguration.selectedCompilerID;
  const textDocument: vscode.TextDocument | undefined = textEditor !== undefined ? textEditor.document : undefined;
  const currDocumentUri: vscode.Uri = textDocument !== undefined ? textDocument.uri : vscode.Uri.file('');
  if (textDocument !== undefined) {
    haveSpin2Document = isSpin2Document(textDocument);
    haveSpin1or2Document = isSpinOrPasmDocument(textDocument);

    if (haveSpin1or2Document) {
      docVersion = textDocument.version;
      argumentInterp = `${path.basename(textDocument.fileName)} v${docVersion}`;
    } else {
      argumentInterp = '-- NOT-SPIN-WINDOW --';
    }

    // we show debug/download/propplug controls only if we can compile and/or download
    const controls: LoaderControls = loaderControlsForDocument(textDocument, selectedCompilerId);
    haveCompilerAndDocument = controls.debug || controls.download || controls.propPlug;
  }
  const updateModeSBItem = haveSpin1or2Document != priorHaveSpin1or2Document;
  if (updateModeSBItem) {
    priorHaveSpin1or2Document = haveSpin1or2Document;
  }
  const updateLoaderSBItems = haveCompilerAndDocument != priorHaveCompilerAndDocument;
  if (updateLoaderSBItems) {
    priorHaveCompilerAndDocument = haveCompilerAndDocument;
  }

  const isDifferentFile: boolean = priorDocumentUri === undefined || currDocumentUri.toString() !== priorDocumentUri.toString();
  if (isDifferentFile) {
    priorDocumentUri = currDocumentUri;
  }

  if (textDocument !== undefined && isDifferentFile && haveSpin1or2Document) {
    // this needs to updated every time we have a new editor with spin2/spin file
    //await writeToolchainBinaryFnameVariable('ACTV-EDITOR-CHG', false, textDocument.fileName); //this didn't update the -2 value when flexspin
    await writeToolchainBuildVariables('ACTV-EDITOR-CHG', false, textDocument.fileName);
  }

  if (isDifferentFile || updateLoaderSBItems || updateModeSBItem) {
    logExtensionMessage(`* updateStatusBarItems([${callerId}]) (${argumentInterp})`);

    showHideLoaderSBControls(textDocument);

    if (updateModeSBItem) {
      if (!haveSpin1or2Document || !showInsertModeIndicator) {
        hideSpin1or2StatusBarItems();
      } else {
        if (textEditor !== undefined) {
          // have updated mode value?
          const currMode: eEditMode = getMode(textEditor);
          if (haveSpin1or2Document && showInsertModeIndicator) {
            updateStatusBarInsertModeItem(currMode); // show status bar content
            logExtensionMessage(`* SHOW SB-ITEM mode=[${modeName(currMode)}]`);
          }
          // post information to out-side world via our CONTEXT
          vscode.commands.executeCommand('setContext', 'runtime.spin2.insertMode', modeName(currMode));
        }
      }
    }

    // Show/hide tab indent indicator for Spin2 documents with formatter enabled
    if (haveSpin2Document) {
      updateStatusBarTabIndentItem(true);
    } else {
      updateStatusBarTabIndentItem(null);
    }
  }
}

function loaderControlsForDocument(textDocument: vscode.TextDocument, selectedCompilerId: string | undefined): LoaderControls {
  let fileKind: LoaderFileKind = 'other';
  if (isSpin2Document(textDocument)) {
    fileKind = 'spin2';
  } else if (isSpin1File(textDocument.fileName)) {
    fileKind = 'spin';
  } else if (isSpinOrPasmDocument(textDocument)) {
    fileKind = 'pasm';
  }
  const proploaderFound: boolean = chooseP1Loader(toolchainConfiguration.toolPaths) !== undefined;
  return loaderControlsFor(selectedCompilerId, cachedIsCompilerInstalled, fileKind, proploaderFound);
}

function showHideLoaderSBControls(textDocument: vscode.TextDocument) {
  const selectedCompilerId: string | undefined = toolchainConfiguration.selectedCompilerID;
  // we show debug/download/propplug controls only if we can compile and/or download
  const controls: LoaderControls = loaderControlsForDocument(textDocument, selectedCompilerId);
  const haveCompilerAndDocument: boolean = controls.debug || controls.download || controls.propPlug;

  // advanced toolchain support must be enabled
  if (haveCompilerAndDocument && toolchainConfiguration.advancedToolChainEnabled) {
    updateStatusBarCompileDebugItem(controls.debug);
    updateStatusBarFlashDownloadItem(controls.download);
    logExtensionMessage(`* SHOW SB-ITEM prop PLUG (${controls.propPlug})`);
    updateStatusBarPropPlugItem(controls.propPlug);
  } else {
    hideSpin2StatusBarItems();
    logExtensionMessage(`* HIDE SB-ITEM prop PLUG`);
  }
}

function hideSpin1or2StatusBarItems() {
  updateStatusBarInsertModeItem(null); // hide status bar content
  logExtensionMessage(`* HIDE SB-ITEM spin mode`);
}

function hideSpin2StatusBarItems() {
  updateStatusBarCompileDebugItem(null);
  updateStatusBarFlashDownloadItem(null);
  updateStatusBarPropPlugItem(null);
  logExtensionMessage(`* HIDE 3 SB-ITEM spin2 items`);
}

let firstEditorChangeEvent: boolean = true;

function handleActiveTextEditorChanged(textEditor?: vscode.TextEditor, source: string = undefined) {
  let argumentInterp: string = '-- NO Editor --';
  let haveSpin1or2Document: boolean = false;
  let docVersion: number = -1;
  if (textEditor == null && textEditor === undefined) {
    // do nothing
  } else {
    if (isSpinOrPasmDocument(textEditor.document)) {
      haveSpin1or2Document = true;
      docVersion = textEditor.document.version;
      argumentInterp = `${path.basename(textEditor.document.fileName)} v${docVersion}`;
    } else {
      argumentInterp = '-- NOT-SPIN-WINDOW --';
    }
  }
  const sourceID: string = source !== undefined ? source : 'EVENT';
  const editorGivenStr: string = textEditor !== undefined ? 'w/Editor' : 'w/o Editor';
  logExtensionMessage(`* handleActiveTextEditorChanged(${editorGivenStr}, ${sourceID}) - [${argumentInterp}] - ENTRY`);

  if (firstEditorChangeEvent) {
    firstEditorChangeEvent = false;
    // just don't do this!!   writeToolchainBuildVariables('EARLY-INIT').then(() => {}); // wait for complete;
  }

  if (haveSpin1or2Document) {
    recolorizeSpinDocumentIfChanged(textEditor, 'handleActiveTextEditorChanged', 'Ext-actvEditorChg', true); // true=force the recolor
    scopeGuidesProvider.activeEditorChanged(textEditor);

    // if in overtype mode, set the cursor to secondary style; otherwise, reset to default
    let cursorStyle;
    const mode = getMode(textEditor);
    switch (mode) {
      default:
        cursorStyle = editModeConfiguration.defaultCursorStyle;
        break;
      case eEditMode.OVERTYPE:
        cursorStyle = editModeConfiguration.secondaryCursorStyle;
        break;
      case eEditMode.ALIGN:
        cursorStyle = editModeConfiguration.ternaryCursorStyle;
        break;
    }
    textEditor.options.cursorStyle = cursorStyle;
  }

  updateStatusBarItems('handleActiveTextEditorChanged');

  logExtensionMessage(`* handleActiveTextEditorChanged(${editorGivenStr}, ${sourceID}) - [${argumentInterp}] - EXIT`);
}

const versionCacheByDocument = new Map<string, number>();

/*
function spinDocumentChanged(editor: vscode.TextEditor): boolean {
  let documentChangedStatus: boolean = false;
  if (isSpinOrPasmDocument(editor.document)) {
    const newVersion: number = editor.document.version;
    let priorVersion: number = -1;
    const docBaseName: string = path.basename(editor.document.fileName);
    if (versionCacheByDocument.has(editor.document.fileName)) {
      priorVersion = versionCacheByDocument.get(editor.document.fileName);
    } else {
      versionCacheByDocument.set(editor.document.fileName, newVersion);
    }
    documentChangedStatus = newVersion != priorVersion;
    if (documentChangedStatus) {
      logExtensionMessage(`* spinDocChanged([${docBaseName}]) v${priorVersion} -> v${newVersion}`);
      //} else {
      //  logExtensionMessage(`* spinDocChanged([${docBaseName}]) - NO`);
    }
  }
  return documentChangedStatus;
}
  */

function recolorizeSpinDocumentIfChanged(editor: vscode.TextEditor, callerId: string, reason: string, forceUpdate: boolean = false) {
  if (isSpinOrPasmDocument(editor.document)) {
    const newVersion: number = editor.document.version;
    let priorVersion: number = -1;
    const docBaseName: string = path.basename(editor.document.fileName);
    if (versionCacheByDocument.has(editor.document.fileName)) {
      priorVersion = versionCacheByDocument.get(editor.document.fileName);
    } else {
      versionCacheByDocument.set(editor.document.fileName, newVersion);
    }
    if (newVersion != priorVersion || forceUpdate) {
      logExtensionMessage(`* recolorize ${callerId}(${editor.document.fileName})`);
      logExtensionMessage(`  -- recolorize [${docBaseName}] v${priorVersion} -> v${newVersion}  forced=(${forceUpdate})`);
      codeBlockColorizer.updateRegionColors(editor, reason, forceUpdate);
      versionCacheByDocument.set(editor.document.fileName, newVersion);
    }
  }
}

const handleDidChangeConfiguration = async () => {
  const previousPerEditor = editModeConfiguration.perEditor;
  const previousShowInStatusBar = getShowInsertModeInStatusBar();
  const previousInsertModeEnable = tabConfiguration.enable;
  logExtensionMessage('* handleDidChangeConfiguration - ENTRY');

  // tell tabFormatter that is might have changed, too
  tabFormatter.updateTabConfiguration();
  // Always re-assert the keybinding context so it recovers if it got out of sync
  // (e.g., extension host restart, devcontainer reconnect, programmatic settings write)
  vscode.commands.executeCommand('setContext', 'runtime.spin2.elasticTabstops.enabled', tabFormatter.isEnabled());

  codeBlockColorizer.updateColorizerConfiguration();
  scopeGuidesProvider.reloadConfiguration();
  let editModeUpdated: boolean = reloadEditModeConfiguration();
  if (previousInsertModeEnable != tabConfiguration.enable) {
    editModeUpdated = true;
  }

  const toolchainUpdated: boolean = reloadToolchainConfiguration();
  if (toolchainUpdated) {
    // ensure cached compiler is still valid
    isCompilerInstalled(toolchainConfiguration.selectedCompilerID);
    // rewrite build variables
    await writeToolchainBuildVariables('CFG-CHG'); // wait for complete, write compile/download values
  }

  const showInsertModeInStatusBar = getShowInsertModeInStatusBar();
  //logExtensionMessage(`* (DBG) showInStatusBar=(${showInStatusBar}), previousInsertModeEnable=(${previousInsertModeEnable})`);

  // post create / destroy when changed
  const textEditor = vscode.window.activeTextEditor;
  if (editModeUpdated && showInsertModeInStatusBar !== previousShowInStatusBar) {
    if (showInsertModeInStatusBar && textEditor !== undefined) {
      const mode = getMode(textEditor);
      updateStatusBarInsertModeItem(mode); // hide status bar content
    } else {
      updateStatusBarInsertModeItem(null); // hide status bar content
    }
  }
  if (textEditor !== undefined) {
    logExtensionMessage(`* (DBG) handleDidChangeConfiguration edit.doc=[${textEditor.document}]`);
    showHideLoaderSBControls(textEditor.document);
    // Refresh tab indent status bar on config change
    if (isSpin2Document(textEditor.document)) {
      updateStatusBarTabIndentItem(true);
    }
  }

  // update state if the per-editor/global configuration option changes
  if (editModeUpdated && editModeConfiguration.perEditor !== previousPerEditor) {
    const textEditor = vscode.window.activeTextEditor;
    const mode = textEditor !== undefined ? getMode(textEditor) : null;
    resetModes(mode, editModeConfiguration.perEditor);
    if (textEditor != null) {
      handleActiveTextEditorChanged(textEditor);
    }
  } else {
    handleActiveTextEditorChanged();
  }
  logExtensionMessage('* handleDidChangeConfiguration - EXIT');
};

async function ensureIsGoodCompilerSelection(): Promise<boolean> {
  let goodCompilerSelectionStatus: boolean = true;
  const selectedCompilerId: string | undefined = toolchainConfiguration.selectedCompilerID;
  let errorMessage: string = '';
  const isSelKnown: boolean = selectedCompilerId !== undefined && validCompilerIDs.includes(selectedCompilerId);
  const isInstalledCompiler: boolean = selectedCompilerId !== undefined ? isCompilerInstalled(selectedCompilerId) : false;

  logExtensionMessage(`* ensureIsGoodCompilerSelection() id[${selectedCompilerId}], installed=(${isInstalledCompiler}), known=(${isSelKnown})`);
  if (selectedCompilerId !== undefined && isInstalledCompiler == false) {
    goodCompilerSelectionStatus = false;
    errorMessage = `is not installed, please select an installed compiler`;
  } else if (selectedCompilerId !== undefined && isSelKnown == false) {
    goodCompilerSelectionStatus = false;
    errorMessage = `is invalid, please select a known compiler`;
  }
  if (goodCompilerSelectionStatus == false) {
    logExtensionMessage(`* ensureIsGoodCompilerSelection() - ERROR compiler [${selectedCompilerId}] ${errorMessage}`);
    await vscode.window.showErrorMessage(
      `Selected compiler [${selectedCompilerId}] ${errorMessage} [Select Compiler](command:spinExtension.selectCompiler)`
    );
    // just leave user to fix it
  } else {
    // good compiler, let's see if our source file will work for this compiler
    const spin1or2Filename: string | undefined = getActiveSourceFilename();
    const topResolution: TopLevelResolution | undefined = resolveTopFilename();
    let errorMsg: string = '';
    if (topResolution !== undefined && !topResolution.ok) {
      errorMsg = topResolution.reason;
    } else if (spin1or2Filename === undefined) {
      // this should never happen with our package.json guards in place on when statements
      errorMsg = `INTERNAL ERROR: source filename is not defined!`;
    } else {
      if (!isSpin1or2File(spin1or2Filename)) {
        errorMsg = `File [${spin1or2Filename}] ERROR: not a P1 or P2 source file!`;
      } else if (!canBuildP1(selectedCompilerId)) {
        // a .spin file is a P1 source file, which only FlexSpin and pnuts can build
        //   this is not legal for pnut or pnut-ts!
        if (spin1or2Filename.endsWith('.spin')) {
          errorMsg = `File [${spin1or2Filename}] ERROR: [${selectedCompilerId}] only supports .spin2 files`;
        }
      }
    }
    if (errorMsg.length > 0) {
      goodCompilerSelectionStatus = false;
      await vscode.window.showErrorMessage(errorMsg);
      logExtensionMessage(`* ensureIsGoodCompilerSelection() - ${errorMsg}`);
    }
  }
  return goodCompilerSelectionStatus;
}

function getActiveSourceDirectory(currFspec?: string): string | undefined {
  // Return the directory of the source file being compiled.
  // Prefer the explicitly-passed file spec, fall back to the active editor's file.
  let fspec: string | undefined = currFspec;
  if (fspec === undefined || !isSpinOrPasmFile(fspec)) {
    fspec = activeSpin1or2Filespec();
  }
  if (fspec !== undefined) {
    return path.dirname(fspec);
  }
  return undefined;
}

// Resolve the topLevel setting to a file name in the folder the build uses (the active file's folder, else the workspace root).
// Undefined when no top-level file is set; a refusal says why the name cannot be used.
function resolveTopFilename(): TopLevelResolution | undefined {
  const topName: string | undefined = toolchainConfiguration.topFilename;
  if (topName === undefined || topName.length == 0) {
    return undefined;
  }
  const workspaceRoot: string | undefined =
    vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0 ? vscode.workspace.workspaceFolders[0].uri.fsPath : undefined;
  const folder: string = getActiveSourceDirectory() ?? workspaceRoot ?? '';
  return resolveTopLevelInFolder(topName, folder, spinFileExists);
}

// The file name the build uses: the resolved top-level file, else the active file. Undefined when the top-level name is refused.
function getActiveSourceFilename(): string | undefined {
  const topResolution: TopLevelResolution | undefined = resolveTopFilename();
  if (topResolution !== undefined) {
    return topResolution.ok ? path.basename(topResolution.fileName) : undefined;
  }
  // if no top-level name, try to get it from the active file
  let fileBaseName: string | undefined = activeSpin1or2Filespec();
  if (fileBaseName !== undefined) {
    fileBaseName = path.basename(fileBaseName);
  }
  //logExtensionMessage(`* getActiveSourceFilename() --> [${fileBaseName}]`);
  return fileBaseName;
}

let cachedIsCompilerInstalled: boolean = false;

function isCompilerInstalled(compilerId: string | undefined): boolean {
  let installedStatus: boolean = false;
  if (compilerId !== undefined) {
    const toolPaths: object = toolchainConfiguration.toolPaths;
    for (const key in toolPaths) {
      // NOTE: (`Key: ${key}, Value: ${toolPaths[key]}`);
      logExtensionMessage(`* isCompilerInstalled(${compilerId}) checking=[${key}]`);
      if (key === compilerId) {
        installedStatus = true;
        break;
      }
    }
  }
  logExtensionMessage(`* isCompilerInstalled(${compilerId}) --> (${installedStatus})`);
  cachedIsCompilerInstalled = installedStatus;
  return installedStatus;
}

function isToolInstalled(toolId: string): boolean {
  let installedStatus: boolean = false;
  const toolPaths: object = toolchainConfiguration.toolPaths;
  for (const key in toolPaths) {
    if (key === toolId) {
      installedStatus = true;
      break;
    }
  }
  logExtensionMessage(`* isToolInstalled(${toolId}) --> (${installedStatus})`);
  return installedStatus;
}

async function writeToolchainBinaryFnameVariable(callerID: string, forceUpdate: boolean, currFspec?: string): Promise<void> {
  // NOTE: this runs on startup and when the active editor changes
  if (toolchainConfiguration.advancedToolChainEnabled) {
    const overrideFSpec: string = currFspec !== undefined ? `, [${currFspec}]` : '';
    logExtensionMessage(`* writeToolchainBinFnameVariable(${callerID}, force=(${forceUpdate}${overrideFSpec}) - ENTRY`);
    if (runtimeSettingChangeInProgress == false || forceUpdate == true) {
      // spin2.fNameTopLevel WAS topLevel
      const topResolution: TopLevelResolution | undefined = resolveTopFilename();
      if (topResolution !== undefined && !topResolution.ok) {
        // a refused top-level name writes no build settings
        logExtensionMessage(`* writeToolchainBinFnameVariable(${callerID}) top-level refused: ${topResolution.reason}`);
        return;
      }
      // the resolved top-level name, if present, is written as new else write undefined
      let fileBaseName: string | undefined = topResolution?.fileName;
      await updateRuntimeConfig('spin2.fNameTopLevel', fileBaseName);
      // if no fileBaseName, try to get it from the current file
      if (fileBaseName === undefined || fileBaseName.length == 0) {
        if (currFspec !== undefined && isSpin2File(currFspec)) {
          fileBaseName = path.basename(currFspec);
        } else if (currFspec !== undefined && currFspec.endsWith('.binary')) {
          // this can happen when running flexspin compiler
          fileBaseName = currFspec.replace('.binary', '.spin2');
        } else {
          fileBaseName = activeSpin1or2Filespec();
          if (fileBaseName !== undefined) {
            fileBaseName = path.basename(fileBaseName);
          }
        }
        logExtensionMessage(`+ (DBG) wtbf() ACTIVE fileBaseName=[${fileBaseName}]`);
      } else {
        logExtensionMessage(`+ (DBG) wtbf() TOP-LEVEL fileBaseName=[${fileBaseName}]`);
      }

      if (fileBaseName !== undefined) {
        // Determine and store the source directory so tasks can set cwd correctly.
        // This enables subfolder project layouts where VSCode is opened at the repo root
        // but .spin2 files live in a subdirectory.
        const sourceDirFSpec = getActiveSourceDirectory(currFspec);
        if (sourceDirFSpec !== undefined) {
          await updateRuntimeConfig('spin2.fDirSource', sourceDirFSpec);
          logExtensionMessage(`+ (DBG) wtbf() fDirSource=[${sourceDirFSpec}]`);
        }

        const selectedCompilerId: string | undefined = toolchainConfiguration.selectedCompilerID;
        const writeToFlash: boolean = toolchainConfiguration.writeFlashEnabled;
        // the chip comes from the same name the binary is named from
        const haveP2: boolean = isSpin2File(fileBaseName);
        logExtensionMessage(`* wtbf(${callerID}) fileBaseName=[${fileBaseName}] haveP2=(${haveP2})`);
        if (cachedIsCompilerInstalled && selectedCompilerId === PATH_FLEXSPIN) {
          // -----------------------------------------------------------
          // flexProp toolset has compiler, loadP2, and flashBinary
          //
          // build filename to be loaded (is complex name if writing to flash)
          let flexBinaryFile: string = replaceSpinExtension(fileBaseName, '.binary') ?? fileBaseName;
          const usePNutTermTS: boolean = toolchainConfiguration.usePNutTermTS;
          const pnutTermTsInstalled: boolean = isToolInstalled(PATH_PNUT_TERM_TS);
          if (writeToFlash && haveP2 && useLoaderInFilename && !(usePNutTermTS && pnutTermTsInstalled)) {
            // Only use multi-file format for loadP2, not for pnut-term-ts
            const loaderBinFSpec: string = toolchainConfiguration.toolPaths[PATH_LOADER_BIN];
            flexBinaryFile = `@0=${loaderBinFSpec},$8000+${flexBinaryFile}`;
          }
          // for FlexSpin we use the source name with a .binary suffix
          await updateRuntimeConfig('spin2.optionsBinaryFname', flexBinaryFile);
        } else if (cachedIsCompilerInstalled && selectedCompilerId === PATH_PNUT && haveP2) {
          // -----------------------------------------------------------
          // PNut toolset has compiler, and loader which are the same!
          //
          // for pnut we use the top-level source name .spin2 instead of a .bin or .binary name
          await updateRuntimeConfig('spin2.optionsBinaryFname', fileBaseName);
        } else if (cachedIsCompilerInstalled && selectedCompilerId === PATH_PNUT_TS && haveP2) {
          // -----------------------------------------------------------
          // pnut-ts only has the compiler (loader is built-into PNut-Term-TS)
          //
          // for pnut-ts we use the source name with a .bin suffix
          await updateRuntimeConfig('spin2.optionsBinaryFname', pnutBinaryName(fileBaseName, haveP2) ?? fileBaseName);
        } else if (cachedIsCompilerInstalled && selectedCompilerId === PATH_PNUTS) {
          // -----------------------------------------------------------
          // pnuts builds both chips: the source name with a .bin suffix on P2, a .binary suffix on P1
          //
          await updateRuntimeConfig('spin2.optionsBinaryFname', pnutBinaryName(fileBaseName, haveP2) ?? fileBaseName);
        } else {
          // no selected spin2 file, just clear the value
          await updateRuntimeConfig('spin2.optionsBinaryFname', undefined);
        }
      }
    }
    logExtensionMessage(`* writeToolchainBinFnameVariable(${callerID}), force=(${forceUpdate}${overrideFSpec}) - EXIT`);
  } else {
    logExtensionMessage(`* SKIP writeToolchainBinaryFnameVariable() NOT ENABLED - EXIT`);
  }
}

const useProploaderForP2: boolean = false; // WARNING (REMOVE BEFORE FLIGHT) Ensure is desired value
const useLoaderInFilename: boolean = false;

async function writeToolchainBuildVariables(callerID: string, forceUpdate?: boolean, currFspec?: string): Promise<void> {
  // NOTE: this runs on startup and when the configuration changes
  if (toolchainConfiguration.advancedToolChainEnabled) {
    const selectedCompilerId: string | undefined = toolchainConfiguration.selectedCompilerID;
    logExtensionMessage(`* wrToolchainBuildVariables(${callerID}) cmpId=[${selectedCompilerId}] - ENTRY`);

    const topResolution: TopLevelResolution | undefined = resolveTopFilename();
    if (topResolution !== undefined && !topResolution.ok) {
      // a refused top-level name writes no build settings
      logExtensionMessage(`* wrToolchainBuildVariables(${callerID}) top-level refused: ${topResolution.reason} - EXIT`);
      return;
    }

    let overrideFileName: string | undefined = currFspec;
    if (forceUpdate === undefined && currFspec === undefined) {
      // if we are NOT being overridden, then if FLEXSPIN and if downloading to flash, convert the download name to a base binary name
      forceUpdate = selectedCompilerId === PATH_FLEXSPIN ? true : false;
      overrideFileName = selectedCompilerId === PATH_FLEXSPIN ? getRuntimeConfigValue('optionsBinaryFname') : undefined;
      if (overrideFileName !== undefined && overrideFileName.startsWith('@0=')) {
        const filenameParts: string[] = overrideFileName.split('$8000+').filter(Boolean);
        overrideFileName = filenameParts.length > 1 ? filenameParts[1] : filenameParts[0];
      }
    }
    logExtensionMessage(`* wrToolchainBuildVariables(${callerID}) overrideFileName=[${overrideFileName}]`);
    await writeToolchainBinaryFnameVariable(callerID, forceUpdate, overrideFileName); // also set the download filename

    // record selected serial port... (or remove entry)
    const selectedDeviceNode = toolchainConfiguration.selectedPropPlug;
    await updateRuntimeConfig('spin2.serialPort', selectedDeviceNode);

    const compilingDebug: boolean = toolchainConfiguration.debugEnabled;
    const writeToFlash: boolean = toolchainConfiguration.writeFlashEnabled;
    const loadSerialPort: string = selectedDeviceNode;
    // are we generating a .lst file?
    const lstOutputEnabled: boolean = toolchainConfiguration.lstOutputEnabled;
    const useLoadP2ForP2: boolean = toolchainConfiguration.forceLoadP2Use;
    // what is our active file type
    const activeSpin1or2Filename: string | undefined = getActiveSourceFilename();
    logExtensionMessage(`* wrToolchainBuildVariables(${callerID}) ACTIVEfn=[${activeSpin1or2Filename}]`);
    const haveP2: boolean = activeSpin1or2Filename !== undefined && isSpin2File(activeSpin1or2Filename);
    //
    if (cachedIsCompilerInstalled && selectedCompilerId === PATH_FLEXSPIN) {
      // -----------------------------------------------------------
      // flexProp toolset has compiler, loadP2/proploader, and flashBinary
      //
      const compilerFSpec: string = toolchainConfiguration.toolPaths[PATH_FLEXSPIN];
      await updateRuntimeConfig('spin2.fSpecCompiler', compilerFSpec);

      // Check if user wants to use PNut-Term-TS as downloader
      const usePNutTermTS: boolean = toolchainConfiguration.usePNutTermTS;
      const pnutTermTsInstalled: boolean = isToolInstalled(PATH_PNUT_TERM_TS);

      if (usePNutTermTS && haveP2 && pnutTermTsInstalled) {
        // -----------------------------------------------------------
        // Use PNut-Term-TS as downloader (user override via switch)
        // Only if: switch is ON, P2 file, and pnut-term-ts is installed
        //
        logExtensionMessage(`* FlexBin using PNut-Term-TS as downloader (user preference)`);

        const loaderFSpec: string = toolchainConfiguration.toolPaths[PATH_PNUT_TERM_TS];
        await updateRuntimeConfig('spin2.fSpecLoader', loaderFSpec);

        // Flash binary not used with pnut-term-ts (handles flash internally)
        await updateRuntimeConfig('spin2.fSpecFlashBinary', undefined);

        // Build pnut-term-ts loader switches
        const loaderOptions: string[] = await buildPnutTermTsSwitches(writeToFlash, loadSerialPort);
        await updateRuntimeConfig('spin2.optionsLoader', loaderOptions);
      } else {
        // -----------------------------------------------------------
        // Use loadP2/proploader as downloader (default behavior)
        // Used when: switch is OFF, P1 file, or pnut-term-ts not installed
        //
        if (usePNutTermTS && haveP2 && !pnutTermTsInstalled) {
          logExtensionMessage(`* WARNING: PNut-Term-TS requested but not found, falling back to loadP2`);
        }

        let loaderBinFSpec: string | undefined = toolchainConfiguration.toolPaths[PATH_LOADER_BIN];
        if (!haveP2) {
          loaderBinFSpec = undefined; // we don't use this on P1 downloads
        }
        await updateRuntimeConfig('spin2.fSpecFlashBinary', loaderBinFSpec);

        const loaderFSpec: string = buildLoaderFSpec(haveP2, useProploaderForP2, useLoadP2ForP2);
        await updateRuntimeConfig('spin2.fSpecLoader', loaderFSpec);

        // Build loadP2/proploader loader switches
        const loaderOptions: string[] = await buildLoaderSwitches(haveP2, writeToFlash, loadSerialPort);
        await updateRuntimeConfig('spin2.optionsLoader', loaderOptions);
      }

      // build compiler switches
      // this is -gbrk -2 -Wabs-paths -Wmax-errors=99, etc.
      const flexDebugSwitch: string = toolchainConfiguration.flexspinDebugFlag;
      const flexDebugOption: string = compilingDebug ? `${flexDebugSwitch}` : '';
      const flexBuildOptions: string[] = [];
      //
      // it's one of the three following!
      let compileSglLtrOptions: string = ''; // verbose for time being....
      if (haveP2) {
        compileSglLtrOptions = compileSglLtrOptions.concat('2'); // compile for P2
      } else {
        compileSglLtrOptions = compileSglLtrOptions.concat('1bc'); // compiles to Spin bytecodes that are executed by the P1 ROM interpreter
      }
      flexBuildOptions.push(`-${compileSglLtrOptions}`);
      flexBuildOptions.push('-Wabs-paths');
      flexBuildOptions.push('-Wmax-errors=99');
      flexBuildOptions.push('--charset=parallax');
      flexBuildOptions.push('--sizes');
      if (flexDebugOption.length > 0) {
        flexBuildOptions.push(flexDebugOption);
      }
      if (lstOutputEnabled) {
        flexBuildOptions.push('-l');
      }
      flexBuildOptions.push('--compress');
      // Add include directory flags for the current file's folder
      const flexIncludeFlags = getIncludeDirFlags(activeSpin1or2Filespec());
      flexBuildOptions.push(...flexIncludeFlags);
      await updateRuntimeConfig('spin2.optionsBuild', flexBuildOptions);
      //
    } else if (cachedIsCompilerInstalled && selectedCompilerId === PATH_PNUT && haveP2) {
      // -----------------------------------------------------------
      // PNut toolset has compiler, and loader which are the same!
      //
      const compilerFSpec: string = toolchainConfiguration.toolPaths[PATH_PNUT];
      await updateRuntimeConfig('spin2.fSpecCompiler', compilerFSpec);
      const loaderFSpec: string = toolchainConfiguration.toolPaths[PATH_PNUT];
      await updateRuntimeConfig('spin2.fSpecLoader', loaderFSpec);
      // build compiler switches
      // this is -c -d, etc.
      const buildDebugOption: string = compilingDebug ? 'd' : '';
      const buildOptions: string[] = [`-c${buildDebugOption}`];
      await updateRuntimeConfig('spin2.optionsBuild', buildOptions);
      // build loader switches
      const loadOptions: string[] = writeToFlash ? [`-f${buildDebugOption}`] : [`-r${buildDebugOption}`];
      await updateRuntimeConfig('spin2.optionsLoader', loadOptions);
      // this is NOT used in this environment
      await updateRuntimeConfig('spin2.fSpecFlashBinary', undefined);
      //
    } else if (cachedIsCompilerInstalled && selectedCompilerId === PATH_PNUT_TS && haveP2) {
      // -----------------------------------------------------------
      // pnut-ts Compiler with PNut-Term-TS loader (or loadp2 if forced)
      //
      const compilerFSpec: string = toolchainConfiguration.toolPaths[PATH_PNUT_TS];
      await updateRuntimeConfig('spin2.fSpecCompiler', compilerFSpec);

      // build compiler switches
      // this is -d -l, etc.
      const buildOptions: string[] = buildPnutOptions(haveP2, compilingDebug, lstOutputEnabled, getIncludeDirFlags(activeSpin1or2Filespec()));
      await updateRuntimeConfig('spin2.optionsBuild', buildOptions);

      await writePnutP2LoaderSettings(writeToFlash, loadSerialPort);
      //
    } else if (cachedIsCompilerInstalled && selectedCompilerId === PATH_PNUTS) {
      // -----------------------------------------------------------
      // pnuts Compiler builds P2 and P1 files
      //
      const compilerFSpec: string = toolchainConfiguration.toolPaths[PATH_PNUTS];
      await updateRuntimeConfig('spin2.fSpecCompiler', compilerFSpec);

      // build compiler switches
      // this is -d -l, etc. (P1 never gets -d)
      const buildOptions: string[] = buildPnutOptions(haveP2, compilingDebug, lstOutputEnabled, getIncludeDirFlags(activeSpin1or2Filespec()));
      await updateRuntimeConfig('spin2.optionsBuild', buildOptions);

      if (haveP2) {
        // -----------------------------------------------------------
        // P2 download is the same as for pnut-ts
        //
        await writePnutP2LoaderSettings(writeToFlash, loadSerialPort);
      } else {
        const p1LoaderFSpec: string | undefined = chooseP1Loader(toolchainConfiguration.toolPaths);
        if (p1LoaderFSpec !== undefined) {
          // -----------------------------------------------------------
          // P1 download with proploader (no flash loader binary on P1)
          //
          await updateRuntimeConfig('spin2.fSpecFlashBinary', undefined);
          await updateRuntimeConfig('spin2.fSpecLoader', p1LoaderFSpec);
          const loaderOptions: string[] = await buildLoaderSwitches(false, writeToFlash, loadSerialPort);
          await updateRuntimeConfig('spin2.optionsLoader', loaderOptions);
        } else {
          logExtensionMessage(`* pnuts P1 build: proploader was not found, so there is no P1 downloader; loader settings cleared`);
          await updateRuntimeConfig('spin2.fSpecFlashBinary', undefined);
          await updateRuntimeConfig('spin2.fSpecLoader', undefined);
          await updateRuntimeConfig('spin2.optionsLoader', undefined);
        }
      }
      //
    } else {
      // -----------------------------------------------------------
      // no compiler selected, or selection is NOT recognized
      //
      await updateRuntimeConfig('spin2.fSpecCompiler', undefined);
      await updateRuntimeConfig('spin2.fSpecFlashBinary', undefined);
      await updateRuntimeConfig('spin2.fSpecLoader', undefined);
      await updateRuntimeConfig('spin2.optionsBuild', undefined);
      await updateRuntimeConfig('spin2.optionsLoader', undefined);
    }
    logExtensionMessage(`* wrToolchainBuildVariables(${callerID}) cmpId=[${selectedCompilerId}] - EXIT`);
  } else {
    logExtensionMessage(`* SKIP writeToolchainBuildVariables() NOT ENABLED - EXIT`);
  }
}

// P2 download settings shared by pnut-ts and pnuts: PNut-Term-TS by default, or loadp2 when forced
async function writePnutP2LoaderSettings(writeToFlash: boolean, loadSerialPort: string): Promise<void> {
  const useLoadP2ForP2: boolean = toolchainConfiguration.forceLoadP2Use;

  if (useLoadP2ForP2) {
    // -----------------------------------------------------------
    // use flexProp toolset loadP2, and flashBinary (user override)
    //
    const loaderBinFSpec: string | undefined = toolchainConfiguration.toolPaths[PATH_LOADER_BIN];
    await updateRuntimeConfig('spin2.fSpecFlashBinary', loaderBinFSpec);
    // build loader FileSpec
    const useOnlyP2: boolean = true;
    const loaderFSpec: string = buildLoaderFSpec(useOnlyP2, useProploaderForP2, useLoadP2ForP2);
    await updateRuntimeConfig('spin2.fSpecLoader', loaderFSpec);
    // build loader switches
    const loaderOptions: string[] = await buildLoaderSwitches(useOnlyP2, writeToFlash, loadSerialPort);
    await updateRuntimeConfig('spin2.optionsLoader', loaderOptions);
  } else {
    // -----------------------------------------------------------
    // use PNut-Term-TS as loader (default)
    //
    const loaderFSpec: string = toolchainConfiguration.toolPaths[PATH_PNUT_TERM_TS];
    await updateRuntimeConfig('spin2.fSpecLoader', loaderFSpec);
    // build loader switches for pnut-term-ts
    const loaderOptions: string[] = await buildPnutTermTsSwitches(writeToFlash, loadSerialPort);
    await updateRuntimeConfig('spin2.optionsLoader', loaderOptions);
    // flash loader binary not used (pnut-term-ts handles flash internally)
    await updateRuntimeConfig('spin2.fSpecFlashBinary', undefined);
  }
}

function getIncludeDirFlags(srcFileFSpec: string | undefined): string[] {
  // Build -I flags from the include directories configuration for the source file's folder
  const includeFlags: string[] = [];

  if (!srcFileFSpec) {
    return includeFlags;
  }

  const srcDir = path.dirname(srcFileFSpec);
  const workspaceRoot =
    vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0 ? vscode.workspace.workspaceFolders[0].uri.fsPath : undefined;

  if (!workspaceRoot) {
    return includeFlags;
  }

  // Get per-folder local includes (Tier 2)
  const localIncludes = vscode.workspace.getConfiguration('spin2').get<{ [key: string]: { auto: boolean; dirs: string[] } }>('localIncludes') || {};
  let relFolder = path.relative(workspaceRoot, srcDir).replace(/\\/g, '/');
  if (relFolder === '') {
    relFolder = '.';
  }

  const folderEntry = localIncludes[relFolder];
  if (folderEntry && folderEntry.dirs) {
    for (const dir of folderEntry.dirs) {
      const resolved = path.resolve(srcDir, dir);
      includeFlags.push('-I');
      includeFlags.push(resolved);
    }
  }

  // Get central library paths (Tier 1)
  const centralPaths: string[] = toolchainConfiguration.centralLibraryPaths || [];
  for (const libDir of centralPaths) {
    let expandedDir = libDir;
    if (expandedDir.startsWith('~/') || expandedDir === '~') {
      const home = process.env.HOME || process.env.USERPROFILE || '';
      expandedDir = path.join(home, expandedDir.slice(1));
    }
    includeFlags.push('-I');
    includeFlags.push(expandedDir);
  }

  return includeFlags;
}

function buildLoaderFSpec(haveP2, useProploaderForP2, useLoadP2ForP2): string {
  // build loader FileSpec
  const loadp2FSpec: string = toolchainConfiguration.toolPaths[PATH_LOADP2];
  const proploaderFSpec: string = toolchainConfiguration.toolPaths[PATH_PROPLOADER];
  let loaderFSpec: string = haveP2 ? loadp2FSpec : proploaderFSpec;
  if (useProploaderForP2 && haveP2) {
    loaderFSpec = proploaderFSpec;
  } else if (useLoadP2ForP2 && haveP2) {
    loaderFSpec = loadp2FSpec;
  }
  return loaderFSpec;
}

async function buildLoaderSwitches(haveP2: boolean, writeToFlash: boolean, serialPort: string): Promise<string[]> {
  // build loader switches
  const desiredPort = serialPort !== undefined ? `-p${serialPort}` : '';
  const enterTerminalAfter: boolean = toolchainConfiguration.enterTerminalAfterDownload;
  const usePSTComptibleTerm: boolean = toolchainConfiguration.termIsPstCompatible;
  const termType: string = usePSTComptibleTerm ? 'T' : 't';
  const loadP2userBaudrate: number = toolchainConfiguration.userBaudrate;
  //
  //  increase the buffer size to 8192 for P2 due to error message without it
  //  -k seems to have no effect on P2
  //  code is not running on P2 after download (--compress has no effect on not running)
  const loaderOptions: string[] = [];
  let loaderSglLtrOptions: string = ''; // '-v'; // verbose for time being....
  if (haveP2) {
    // setup loadp2/proploader arguments for P2 download
    if (useProploaderForP2 == false) {
      // Load P2 using: loadp2{.mac|.exe}
      if (enterTerminalAfter) {
        const termOption: string = `-${termType}`; // term or PST term
        loaderSglLtrOptions = loaderSglLtrOptions.concat(termOption);
      }
      //loaderSglLtrOptions = loaderSglLtrOptions.concat('k'); // wait for user input before exit
      //loaderSglLtrOptions = loaderSglLtrOptions.concat('n'); // no reset; skip any hardware reset
      if (loaderSglLtrOptions.length > 0) {
        loaderOptions.push(loaderSglLtrOptions);
      }
      //loaderOptions.push(`-v`); // TEST TEST TEST
      loaderOptions.push(`-b${loadP2userBaudrate}`);
      loaderOptions.push(`-SINGLE`); // set load mode for single file (use single file loader within loadp2)
      loaderOptions.push(`-FIFO`);
      loaderOptions.push(`8192`);
      if (writeToFlash) {
        loaderOptions.push(`-FLASH`);
      }
    } else {
      // Load P2 using: proploader{.mac|.exe}
      loaderOptions.push('-2');
      if (loaderSglLtrOptions.length > 0) {
        loaderOptions.push(loaderSglLtrOptions);
      }
      loaderOptions.push('-r'); // run after downloading
      //loaderOptions.push('-k'); // wait for user input before exit
      //loaderOptions.push('-n'); // no reset; skip any hardware reset
      loaderOptions.push(`-D`);
      loaderOptions.push(`baud-rate=${loadP2userBaudrate}`);
      if (writeToFlash) {
        loaderOptions.push('-e'); // write to eeprom
      }
      if (enterTerminalAfter) {
        loaderOptions.push(`-${termType}`); // term or PST term
      }
    }
  } else {
    // Load P1 using: proploader{.mac|.exe}
    // NOTE: proploader doesn't support merging single letter options!
    // setup proploader arguments for P1 download
    if (loaderSglLtrOptions.length > 0) {
      loaderOptions.push(loaderSglLtrOptions);
    }
    loaderOptions.push(`-r`); // run after download
    if (writeToFlash) {
      loaderOptions.push(`-e`); // write to eeprom
    }
    if (enterTerminalAfter) {
      loaderOptions.push(`-${termType}`); // term or PST term
    }
    loaderOptions.push(`-D`);
    loaderOptions.push(`baud-rate=${loadP2userBaudrate}`);
  }
  if (desiredPort.length > 0) {
    loaderOptions.push(desiredPort);
  }
  return loaderOptions;
}

async function buildPnutTermTsSwitches(writeToFlash: boolean, serialPort: string): Promise<string[]> {
  // build PNut-Term-TS loader switches
  // pnut-term-ts --ide [-r|-f] <fileSpec> -p <dvcNode> [-b <rate>] [--rts]
  //
  // PNut-Term-TS Command-line reference (from --help):
  //   -f, --flash <fileSpec>  Download to FLASH and run
  //   -r, --ram <fileSpec>    Download to RAM and run
  //   -b, --debugbaud <rate>  set debug baud rate (default 2000000)
  //   -p, --plug <dvcNode>    Receive serial data from Propeller attached to <dvcNode>
  //   --ide                   IDE mode - minimal UI for VSCode/IDE integration
  //   --rts                   Use RTS instead of DTR for device reset (requires --ide)
  //
  // Example: pnut-term-ts --ide -r myTopfile.bin -p P9cektn7 -b 2000000
  //
  // NOTE: -r/-f requires <fileSpec> immediately after. The filename is added by tasks.json
  //       as a separate argument. By placing -r/-f as the LAST option in the array,
  //       tasks.json naturally creates: pnut-term-ts --ide -p P9cektn7 -b 2000000 -r filename.bin
  //       tasks.json uses "quoting": "escape" to allow the shell to split space-separated arguments
  //
  const loaderOptions: string[] = [];
  const DEFAULT_DEBUG_BAUD = 2000000;

  // Always use --ide mode when running from VSCode
  loaderOptions.push('--ide');

  // Add serial port if specified
  // For pnut-term-ts, use serial number instead of full device path (simpler, more portable)
  if (serialPort !== undefined && serialPort.length > 0) {
    const deviceNodesFound = toolchainConfiguration.deviceNodesFound;
    if (deviceNodesFound[serialPort] !== undefined) {
      const deviceInfo = deviceNodesFound[serialPort]; // "P9cektn7,0403,6015"
      const serialNumber = deviceInfo.split(',')[0]; // "P9cektn7"
      loaderOptions.push('-p');
      loaderOptions.push(serialNumber);
    }
  }

  // Check for DEBUG_BAUD in source file
  const debugBaudFromSource = await findDebugBaud();
  const debugBaud = debugBaudFromSource !== null ? debugBaudFromSource : DEFAULT_DEBUG_BAUD;

  // Only add -b flag if baud rate differs from pnut-term-ts default
  if (debugBaud !== DEFAULT_DEBUG_BAUD) {
    loaderOptions.push('-b');
    loaderOptions.push(debugBaud.toString());
  }

  // Determine if we need --rts flag based on stored device type
  // Parallax PropPlug devices always use DTR (default)
  // Non-Parallax devices use the serialResetType setting
  const isParallaxDevice = toolchainConfiguration.selectedPropPlugIsParallax;

  if (!isParallaxDevice) {
    // For non-Parallax devices, check the user's reset control setting
    const serialResetType = toolchainConfiguration.serialResetType;
    if (serialResetType === eResetType.RT_RTS || serialResetType === eResetType.RT_DTR_N_RTS) {
      loaderOptions.push('--rts');
    }
  }
  // If Parallax device, don't add --rts (uses DTR by default)

  // Add -r (RAM) or -f (FLASH) flag as the LAST option
  // This ensures it comes right before the filename when tasks.json appends it
  loaderOptions.push(writeToFlash ? '-f' : '-r');

  return loaderOptions;
}

async function showFormatterTabSettings() {
  const formatterConfig = vscode.workspace.getConfiguration('spinExtension.formatter');
  const elasticConfig = vscode.workspace.getConfiguration('spinExtension.elasticTabstops');
  const elasticEnabled: boolean = elasticConfig.get<boolean>('enable', false);
  const currentProfile: string = elasticConfig.get<string>('choice', 'PropellerTool');

  // Build elastic profile items
  const elasticProfiles = ['PropellerTool', 'IronSheep', 'User1'];

  const items: vscode.QuickPickItem[] = [
    { label: 'Indent Using Spaces', description: !elasticEnabled ? '(current)' : '' },
    { label: '', kind: vscode.QuickPickItemKind.Separator },
    ...elasticProfiles.map((profile) => ({
      label: `Elastic: ${profileDisplayName(profile)}`,
      description: elasticEnabled && currentProfile === profile ? '(current)' : ''
    })),
    { label: '', kind: vscode.QuickPickItemKind.Separator },
    { label: 'Change Indent Size...', description: `Currently: ${formatterConfig.get<number>('indentSize', 2)}` }
  ];

  const picked = await vscode.window.showQuickPick(items, { placeHolder: 'Spin2 Formatter: Tab & Indent Settings' });
  if (!picked) return;

  let settingsChanged = false;

  if (picked.label === 'Indent Using Spaces') {
    await elasticConfig.update('enable', false, vscode.ConfigurationTarget.Workspace);
    settingsChanged = true;
  } else if (picked.label.startsWith('Elastic: ')) {
    const selectedProfile = elasticProfiles.find((p) => `Elastic: ${profileDisplayName(p)}` === picked.label);
    if (selectedProfile) {
      await elasticConfig.update('enable', true, vscode.ConfigurationTarget.Workspace);
      await elasticConfig.update('choice', selectedProfile, vscode.ConfigurationTarget.Workspace);
      settingsChanged = true;
    }
  } else if (picked.label === 'Change Indent Size...') {
    const sizes: vscode.QuickPickItem[] = Array.from({ length: 8 }, (_, i) => i + 1).map((n) => ({
      label: `${n}`,
      description: n === formatterConfig.get<number>('indentSize', 2) ? '(current)' : ''
    }));
    const sizePick = await vscode.window.showQuickPick(sizes, { placeHolder: 'Select indent size (spaces per level)' });
    if (sizePick) {
      await formatterConfig.update('indentSize', parseInt(sizePick.label), vscode.ConfigurationTarget.Workspace);
      settingsChanged = true;
    }
  }

  if (settingsChanged) {
    updateStatusBarTabIndentItem(true);
    // Explicitly reformat the active document so the new settings take effect
    // immediately, even if the document is clean (format-on-save only triggers
    // when the document is dirty).
    await reformatActiveDocument();
  }
}

async function reformatActiveDocument(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor || !isSpin2Document(editor.document)) {
    return;
  }
  const formatterConfig = vscode.workspace.getConfiguration('spinExtension.formatter', editor.document.uri);
  if (!formatterConfig.get<boolean>('enable')) {
    return;
  }
  const edits = await formatSpin2OnSave(editor.document);
  if (edits.length === 0) {
    return;
  }
  const wsEdit = new vscode.WorkspaceEdit();
  for (const edit of edits) {
    wsEdit.replace(editor.document.uri, edit.range, edit.newText);
  }
  await vscode.workspace.applyEdit(wsEdit);
}

function toggleCommand() {
  const textEditor = vscode.window.activeTextEditor;
  logExtensionMessage('CMD: toggle');
  if (textEditor === undefined) {
    return;
  }
  // If type override registration failed, only INSERT mode is functional
  if (!typeOverrideAvailable) {
    logExtensionMessage('CMD: toggle skipped — type command override not available');
    return;
  }

  toggleMode(textEditor);
  const currMode: eEditMode = getMode(textEditor);
  updateStatusBarInsertModeItem(currMode); // show status bar content
  handleActiveTextEditorChanged(textEditor);
}

function toggleCommand2State() {
  const textEditor = vscode.window.activeTextEditor;
  logExtensionMessage('CMD: toggle2State');
  if (textEditor === undefined) {
    return;
  }
  // If type override registration failed, only INSERT mode is functional
  if (!typeOverrideAvailable) {
    logExtensionMessage('CMD: toggle2State skipped — type command override not available');
    return;
  }

  toggleMode2State(textEditor); // change states
  const currMode: eEditMode = getMode(textEditor);
  updateStatusBarInsertModeItem(currMode); // show status bar content
  handleActiveTextEditorChanged(textEditor); // update the SB
}

function getShowInsertModeInStatusBar(): boolean {
  let showOrNot: boolean = tabConfiguration.enable;
  /*
  logExtensionMessage(
    `* (DBG) labelInsertMode=[${editModeConfiguration.labelInsertMode}], labelOvertypeMode=[${editModeConfiguration.labelOvertypeMode}], ` +
    `labelAlignMode=[${editModeConfiguration.labelAlignMode}]`
  );
  */
  if (editModeConfiguration.labelInsertMode === '' && editModeConfiguration.labelOvertypeMode === '' && editModeConfiguration.labelAlignMode === '') {
    showOrNot = false;
  }
  return showOrNot;
}

function typeCommand(args: { text: string }) {
  const editor = vscode.window.activeTextEditor;
  if (editor === undefined) {
    //logExtensionMessage("* VSCode type (early)");
    vscode.commands.executeCommand('default:type', args);
    return;
  }
  if (isDebugLogEnabled) {
    const firstChar: number = args.text.charCodeAt(0);
    if (args.text.length == 1 && firstChar < 0x20) {
      logExtensionMessage('* type [0x' + firstChar.toString(16) + '](' + args.text.length + ')');
    } else {
      logExtensionMessage('* type [' + args.text + '](' + args.text.length + ')');
    }
  }
  const editMode = getMode(editor);
  if (editMode == eEditMode.OVERTYPE) {
    logExtensionMessage('CMD: OVERTYPE type');
    overtypeBeforeType(editor, args.text, false);
  } else if (tabFormatter.isEnabled() && editMode == eEditMode.ALIGN) {
    tabFormatter.alignBeforeType(editor, args.text, false);
  } else {
    //logExtensionMessage("* VSCode type");
    vscode.commands.executeCommand('default:type', args);
  }
}

function deleteLeftCommand() {
  const editor = vscode.window.activeTextEditor;
  logExtensionMessage('CMD: deleteLeft');
  let bAlignEdit: boolean = editor !== undefined && tabFormatter.isEnabled();
  if (editor !== undefined) {
    const editMode = getMode(editor);
    if (editMode != eEditMode.ALIGN) {
      bAlignEdit = false;
    }
  }
  if (bAlignEdit && editor !== undefined) {
    tabFormatter.alignDelete(editor, false);
    return null;
  } else {
    //logExtensionMessage("* VSCode deleteLeft");
    return vscode.commands.executeCommand('deleteLeft');
  }
}

function deleteRightCommand() {
  const editor = vscode.window.activeTextEditor;
  logExtensionMessage('CMD: deleteRight');
  if (tabFormatter.isEnabled() && editor !== undefined && getMode(editor) == eEditMode.ALIGN) {
    tabFormatter.alignDelete(editor, true);
    return null;
  } else {
    //logExtensionMessage("* VSCode deleteRight");
    return vscode.commands.executeCommand('deleteRight');
  }
}

function pasteCommand(args: { text: string; pasteOnNewLine: boolean }) {
  const editor = vscode.window.activeTextEditor;
  if (editor !== undefined) {
    logExtensionMessage('CMD: paste');
    if (getMode(editor) == eEditMode.OVERTYPE && editModeConfiguration.overtypePaste) {
      // TODO: Make paste work with align
      logExtensionMessage('CMD: OVERTYPE paste');
      overtypeBeforePaste(editor, args.text, args.pasteOnNewLine);
      return vscode.commands.executeCommand('default:paste', args);
    } else if (tabFormatter.isEnabled() && getMode(editor) == eEditMode.ALIGN && !args.pasteOnNewLine) {
      tabFormatter.alignBeforeType(editor, args.text, true);
      return null;
    } else {
      //logExtensionMessage("* VSCode paste");
      return vscode.commands.executeCommand('default:paste', args);
    }
  }
  return null;
}

function applyTextEdits(document: vscode.TextDocument, textEdits: vscode.TextEdit[]) {
  if (!textEdits) {
    return;
  }
  const workEdits = new vscode.WorkspaceEdit();
  workEdits.set(document.uri, textEdits); // give the edits
  vscode.workspace.applyEdit(workEdits); // apply the edits
}
