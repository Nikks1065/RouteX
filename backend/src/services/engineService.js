const fs = require('node:fs');
const { spawn } = require('node:child_process');
const config = require('../config');

/**
 * Safely executes the compiled RouteX C++ binary via child_process.spawn
 * (never invoking a shell). Exchanges strictly validated JSON via stdin/stdout.
 */
class EngineService {
  constructor(binaryPath = config.enginePath, timeoutMs = config.engineTimeoutMs) {
    this.binaryPath = binaryPath;
    this.timeoutMs = timeoutMs;
  }

  isBinaryPresent() {
    return fs.existsSync(this.binaryPath);
  }

  execute(payload, overrideTimeoutMs) {
    const timeout = overrideTimeoutMs || this.timeoutMs;
    return new Promise((resolve, reject) => {
      if (!this.isBinaryPresent()) {
        const err = new Error(
          `C++ engine binary not found at ${this.binaryPath}. Compile it via engine/build.ps1 or CMake.`
        );
        err.status = 503;
        err.code = 'ENGINE_BINARY_MISSING';
        return reject(err);
      }

      let settled = false;
      let stdout = '';
      let stderr = '';
      const maxOutputBytes = 12 * 1024 * 1024; // 12 MB safety cap

      const child = spawn(this.binaryPath, [], {
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        const err = new Error(`C++ engine execution timed out after ${timeout}ms`);
        err.status = 504;
        err.code = 'ENGINE_TIMEOUT';
        reject(err);
      }, timeout);

      child.on('error', (procErr) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const err = new Error(`Failed to spawn C++ engine: ${procErr.message}`);
        err.status = 503;
        err.code = 'ENGINE_SPAWN_ERROR';
        reject(err);
      });

      child.stdout.on('data', (chunk) => {
        stdout += chunk.toString('utf8');
        if (stdout.length > maxOutputBytes && !settled) {
          settled = true;
          clearTimeout(timer);
          try { child.kill('SIGKILL'); } catch {}
          const err = new Error('C++ engine output exceeded safety limit');
          err.status = 502;
          err.code = 'ENGINE_OUTPUT_LIMIT';
          reject(err);
        }
      });

      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString('utf8');
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);

        const trimmed = stdout.trim();
        if (!trimmed) {
          const err = new Error(`C++ engine returned empty output (exit code ${code})${stderr ? `: ${stderr.trim()}` : ''}`);
          err.status = 502;
          err.code = 'ENGINE_EMPTY_OUTPUT';
          return reject(err);
        }

        let parsed;
        try {
          parsed = JSON.parse(trimmed);
        } catch (parseErr) {
          const err = new Error(`Malformed JSON from C++ engine: ${parseErr.message}`);
          err.status = 502;
          err.code = 'ENGINE_INVALID_JSON';
          return reject(err);
        }

        if (code !== 0 && !parsed.error) {
          const err = new Error(`C++ engine exited with code ${code}${stderr ? `: ${stderr.trim()}` : ''}`);
          err.status = 502;
          err.code = 'ENGINE_CRASH';
          return reject(err);
        }

        resolve(parsed);
      });

      try {
        const serialized = JSON.stringify(payload);
        child.stdin.write(serialized, 'utf8');
        child.stdin.end();
      } catch (writeErr) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try { child.kill('SIGKILL'); } catch {}
          const err = new Error(`Failed writing payload to C++ engine: ${writeErr.message}`);
          err.status = 500;
          err.code = 'ENGINE_STDIN_ERROR';
          reject(err);
        }
      }
    });
  }

  async ping() {
    try {
      const res = await this.execute({ command: 'ping' }, 3000);
      return {
        available: Boolean(res.ok),
        binaryPath: this.binaryPath,
        ...res,
      };
    } catch (err) {
      return {
        available: false,
        binaryPath: this.binaryPath,
        error: err.message,
        code: err.code || 'ENGINE_UNAVAILABLE',
      };
    }
  }
}

module.exports = EngineService;
