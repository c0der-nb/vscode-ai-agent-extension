const { exec } = require('child_process');
const { resolvePath, getWorkspaceRoot, PathSandboxError } = require('../utils/helpers');
const { compactToolResult } = require('../context/compactor');
const { confirmDestructive } = require('../ui/approval');
const logger = require('../utils/logger');

const TIMEOUT_MS = 30000;
const MAX_OUTPUT = 4000;

function runCommand({ command, cwd }) {
  return new Promise(async (resolve) => {
    if (!command || typeof command !== 'string') {
      resolve({ success: false, error: 'command is required' });
      return;
    }

    let workDir;
    try {
      workDir = cwd ? resolvePath(cwd) : getWorkspaceRoot();
      if (!workDir) {
        resolve({ success: false, error: 'No workspace folder is open.' });
        return;
      }
    } catch (err) {
      const message = err instanceof PathSandboxError ? err.message : err.message;
      resolve({ success: false, error: message });
      return;
    }

    const allowed = await confirmDestructive(
      'Allow terminal command?',
      command.length > 500 ? command.slice(0, 500) + '…' : command,
    );
    if (!allowed) {
      resolve({ success: false, error: 'User denied the terminal command.', command });
      return;
    }

    logger.info(`runCommand: ${command} (cwd: ${workDir})`);

    exec(command, {
      cwd: workDir,
      timeout: TIMEOUT_MS,
      maxBuffer: 1024 * 1024,
      env: { ...process.env, FORCE_COLOR: '0' },
    }, (error, stdout, stderr) => {
      const output = [];
      if (stdout) output.push(stdout);
      if (stderr) output.push(`[stderr]\n${stderr}`);
      if (error && error.killed) {
        output.push(`[timeout after ${TIMEOUT_MS}ms]`);
      } else if (error && !stderr) {
        output.push(`[error] ${error.message}`);
      }

      const raw = output.join('\n') || '(no output)';
      const compacted = compactToolResult(raw, MAX_OUTPUT);

      resolve({
        success: !error || error.code === 0,
        exitCode: error ? error.code || 1 : 0,
        output: compacted,
      });
    });
  });
}

module.exports = { runCommand };
