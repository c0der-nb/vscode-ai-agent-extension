const path = require('path');
const vscode = require('vscode');

class PathSandboxError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PathSandboxError';
  }
}

function getWorkspaceRoot() {
  const folders = vscode.workspace.workspaceFolders;
  return folders && folders.length > 0 ? folders[0].uri.fsPath : null;
}

/**
 * Resolve a path and ensure it stays inside the workspace root.
 * Absolute paths are allowed only when they resolve under the workspace.
 */
function resolvePath(filePath) {
  const root = getWorkspaceRoot();
  if (!root) {
    throw new PathSandboxError('No workspace folder is open.');
  }
  if (!filePath || typeof filePath !== 'string') {
    throw new PathSandboxError('Path is required.');
  }

  const rootResolved = path.resolve(root);
  const absolute = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : path.resolve(rootResolved, filePath);

  const rootPrefix = rootResolved.endsWith(path.sep)
    ? rootResolved
    : rootResolved + path.sep;

  if (absolute !== rootResolved && !absolute.startsWith(rootPrefix)) {
    throw new PathSandboxError(
      `Path escapes workspace: "${filePath}". Only paths inside the workspace are allowed.`
    );
  }

  return absolute;
}

function relativePath(absPath) {
  const root = getWorkspaceRoot();
  if (!root) return absPath;

  const rootResolved = path.resolve(root);
  const absolute = path.resolve(absPath);
  const rootPrefix = rootResolved.endsWith(path.sep)
    ? rootResolved
    : rootResolved + path.sep;

  if (absolute === rootResolved || absolute.startsWith(rootPrefix)) {
    return path.relative(rootResolved, absolute);
  }
  return absPath;
}

function debounce(fn, ms) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), ms);
  };
}

function truncate(text, maxLen, suffix = '\n[truncated]') {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - suffix.length) + suffix;
}

function getNonce() {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}

module.exports = {
  PathSandboxError,
  getWorkspaceRoot,
  resolvePath,
  relativePath,
  debounce,
  truncate,
  getNonce,
};
