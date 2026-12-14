// Windows DPAPI through PowerShell (data goes over stdin, never on a command line).
import { spawnSync } from 'node:child_process';

export function dpapi(mode, input) {
  const method = mode === 'protect' ? 'Protect' : 'Unprotect';
  const script = '$ErrorActionPreference="Stop";Add-Type -AssemblyName System.Security;'
    + '$b=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim());'
    + `$r=[Security.Cryptography.ProtectedData]::${method}($b,$null,'CurrentUser');`
    + '[Console]::Out.Write([Convert]::ToBase64String($r))';
  let r;
  for (let attempt = 0; attempt < 2; attempt++) {   // PowerShell start-up can fail once on a busy machine
    r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { input, encoding: 'utf8', windowsHide: true, timeout: 30000 });
    if (r.status === 0 && !r.error) break;
  }
  if (r.status !== 0 || r.error) {
    const why = r.error ? r.error.code || r.error.message : String(r.stderr || '').trim().split('\n')[0];
    throw new Error('DPAPI ishlamadi' + (why ? ': ' + String(why).slice(0, 160) : ''));
  }
  return r.stdout.trim();
}
