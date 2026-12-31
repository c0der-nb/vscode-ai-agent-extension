const vscode = require('vscode');
const config = require('../utils/config');
const { relativePath } = require('../utils/helpers');
const { showDiff } = require('./diff-viewer');
const logger = require('../utils/logger');

/**
 * Ask the user to accept or reject a proposed file change after showing a diff.
 * @returns {Promise<boolean>} true if accepted
 */
async function approveFileChange(filePath, originalContent, newContent, actionLabel) {
  if (!config.getRequireApproval()) return true;

  const rel = relativePath(filePath);
  try {
    await showDiff(filePath, originalContent ?? '', newContent ?? '');
  } catch (err) {
    logger.warn(`Failed to show diff for approval: ${err.message || err}`);
  }

  const choice = await vscode.window.showInformationMessage(
    `${actionLabel}: ${rel}`,
    { modal: true, detail: 'Review the diff, then Accept to apply or Reject to cancel.' },
    'Accept',
    'Reject',
  );

  return choice !== 'Reject';
}

/**
 * Confirm a destructive action (delete, shell command).
 * @returns {Promise<boolean>}
 */
async function confirmDestructive(title, detail) {
  if (!config.getRequireApproval()) return true;

  const choice = await vscode.window.showWarningMessage(
    title,
    { modal: true, detail },
    'Allow',
    'Deny',
  );

  return choice === 'Allow';
}

module.exports = { approveFileChange, confirmDestructive };
