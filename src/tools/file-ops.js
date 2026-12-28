const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { resolvePath, relativePath, PathSandboxError } = require('../utils/helpers');
const { compactFileContent } = require('../context/compactor');
const { approveFileChange, confirmDestructive } = require('../ui/approval');
const logger = require('../utils/logger');

function sandboxError(err) {
  if (err instanceof PathSandboxError) {
    return { success: false, error: err.message };
  }
  return null;
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let idx = 0;
  while ((idx = haystack.indexOf(needle, idx)) !== -1) {
    count++;
    idx += needle.length;
  }
  return count;
}

async function writeToDisk(absPath, content) {
  const dir = path.dirname(absPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(absPath, content, 'utf-8');

  const doc = await vscode.workspace.openTextDocument(absPath);
  await vscode.window.showTextDocument(doc, { preview: true });
}

async function readFile({ path: filePath, startLine, endLine }) {
  try {
    const absPath = resolvePath(filePath);
    const content = fs.readFileSync(absPath, 'utf-8');
    const lines = content.split('\n');

    let result;
    if (startLine || endLine) {
      const start = Math.max(1, startLine || 1) - 1;
      const end = Math.min(lines.length, endLine || lines.length);
      const slice = lines.slice(start, end);
      result = slice.map((line, i) => `${start + i + 1}|${line}`).join('\n');
    } else {
      result = compactFileContent(content);
    }

    return { success: true, content: result, path: relativePath(absPath) };
  } catch (err) {
    return sandboxError(err) || { success: false, error: err.message };
  }
}

async function writeFile({ path: filePath, content }) {
  try {
    const absPath = resolvePath(filePath);
    const existed = fs.existsSync(absPath);
    const oldContent = existed ? fs.readFileSync(absPath, 'utf-8') : '';

    const approved = await approveFileChange(
      absPath,
      oldContent,
      content,
      existed ? 'Overwrite file' : 'Create file',
    );
    if (!approved) {
      return { success: false, error: 'User rejected the file change.', path: relativePath(absPath) };
    }

    await writeToDisk(absPath, content);

    logger.info(`writeFile: ${relativePath(absPath)} (${existed ? 'overwritten' : 'created'})`);
    return {
      success: true,
      path: relativePath(absPath),
      action: existed ? 'overwritten' : 'created',
    };
  } catch (err) {
    return sandboxError(err) || { success: false, error: err.message };
  }
}

async function editFile({ path: filePath, oldText, newText, replaceAll = false }) {
  try {
    if (typeof oldText !== 'string' || oldText.length === 0) {
      return { success: false, error: 'oldText is required and must be non-empty.' };
    }
    if (typeof newText !== 'string') {
      return { success: false, error: 'newText is required.' };
    }

    const absPath = resolvePath(filePath);
    const content = fs.readFileSync(absPath, 'utf-8');
    const occurrences = countOccurrences(content, oldText);

    if (occurrences === 0) {
      return {
        success: false,
        error: 'oldText not found in file. Make sure it matches exactly (including whitespace).',
      };
    }

    if (occurrences > 1 && !replaceAll) {
      return {
        success: false,
        error: `oldText matched ${occurrences} times. Provide a more unique oldText, or set replaceAll=true to replace every occurrence.`,
        occurrences,
      };
    }

    const newContent = replaceAll
      ? content.split(oldText).join(newText)
      : content.replace(oldText, newText);

    const approved = await approveFileChange(absPath, content, newContent, 'Edit file');
    if (!approved) {
      return { success: false, error: 'User rejected the file change.', path: relativePath(absPath) };
    }

    await writeToDisk(absPath, newContent);

    logger.info(`editFile: ${relativePath(absPath)} (replacements=${replaceAll ? occurrences : 1})`);
    return {
      success: true,
      path: relativePath(absPath),
      replacements: replaceAll ? occurrences : 1,
    };
  } catch (err) {
    return sandboxError(err) || { success: false, error: err.message };
  }
}

async function createFile({ path: filePath, content }) {
  try {
    const absPath = resolvePath(filePath);
    if (fs.existsSync(absPath)) {
      return {
        success: false,
        error: 'File already exists. Use writeFile to overwrite or editFile to modify.',
      };
    }

    const approved = await approveFileChange(absPath, '', content ?? '', 'Create file');
    if (!approved) {
      return { success: false, error: 'User rejected the file change.', path: relativePath(absPath) };
    }

    await writeToDisk(absPath, content ?? '');

    logger.info(`createFile: ${relativePath(absPath)}`);
    return { success: true, path: relativePath(absPath) };
  } catch (err) {
    return sandboxError(err) || { success: false, error: err.message };
  }
}

async function deleteFile({ path: filePath }) {
  try {
    const absPath = resolvePath(filePath);
    if (!fs.existsSync(absPath)) {
      return { success: false, error: 'File does not exist.' };
    }

    const allowed = await confirmDestructive(
      `Delete file: ${relativePath(absPath)}?`,
      'This cannot be undone from the chat. The file will be permanently removed.',
    );
    if (!allowed) {
      return { success: false, error: 'User denied file deletion.', path: relativePath(absPath) };
    }

    fs.unlinkSync(absPath);
    logger.info(`deleteFile: ${relativePath(absPath)}`);
    return { success: true, path: relativePath(absPath) };
  } catch (err) {
    return sandboxError(err) || { success: false, error: err.message };
  }
}

module.exports = { readFile, writeFile, editFile, createFile, deleteFile };
