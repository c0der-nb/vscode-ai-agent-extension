const vscode = require('vscode');
const path = require('path');
const logger = require('../utils/logger');

const SCHEME_ORIGINAL = 'ai-agent-original';
const SCHEME_MODIFIED = 'ai-agent-modified';

let sharedProvider = null;
let registration = null;

function ensureProvider() {
  if (sharedProvider) return sharedProvider;

  sharedProvider = new DiffContentProvider();
  registration = vscode.Disposable.from(
    vscode.workspace.registerTextDocumentContentProvider(SCHEME_ORIGINAL, sharedProvider),
    vscode.workspace.registerTextDocumentContentProvider(SCHEME_MODIFIED, sharedProvider),
  );

  return sharedProvider;
}

/**
 * Show a diff between the original content and proposed new content.
 * Uses VS Code's built-in diff editor.
 */
async function showDiff(filePath, originalContent, newContent) {
  try {
    const provider = ensureProvider();
    const fileName = path.basename(filePath);
    const encoded = encodeURIComponent(filePath);

    const originalUri = vscode.Uri.parse(`${SCHEME_ORIGINAL}:${encoded}`);
    const modifiedUri = vscode.Uri.parse(`${SCHEME_MODIFIED}:${encoded}`);

    provider.set(originalUri.toString(), originalContent ?? '');
    provider.set(modifiedUri.toString(), newContent ?? '');

    await vscode.commands.executeCommand(
      'vscode.diff',
      originalUri,
      modifiedUri,
      `${fileName} (Proposed Changes)`,
      { preview: true },
    );
  } catch (err) {
    logger.error('Failed to show diff', err);
    throw err;
  }
}

class DiffContentProvider {
  constructor() {
    this._contents = new Map();
    this._onDidChange = new vscode.EventEmitter();
    this.onDidChange = this._onDidChange.event;
  }

  set(uri, content) {
    this._contents.set(uri, content);
    this._onDidChange.fire(vscode.Uri.parse(uri));
  }

  provideTextDocumentContent(uri) {
    return this._contents.get(uri.toString()) || '';
  }
}

function dispose() {
  if (registration) {
    registration.dispose();
    registration = null;
  }
  sharedProvider = null;
}

module.exports = { showDiff, dispose };
