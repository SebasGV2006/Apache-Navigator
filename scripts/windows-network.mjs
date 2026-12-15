import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { isIPv4 } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);

const excludedAdapterPattern =
  /vEthernet|WSL|Hyper[- ]?V|VirtualBox|VMware|Docker|VPN|Radmin|Teredo|Loopback|TAP|TUN|WireGuard|Tailscale|ZeroTier|AnyConnect|OpenVPN|NordLynx|Mullvad|ProtonVPN/i;
const wifiAdapterPattern = /wi[\s-]?fi|wlan|wireless|inal[aá]mbrica/i;
const ethernetAdapterPattern =
  /ethernet|^eth\d|^en\d|local area connection|conexi[oó]n de [áa]rea local/i;

function isLocalRange(address) {
  const [first, second] = address.split('.').map(Number);
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 100 && second >= 64 && second <= 127)
  );
}

function addressExclusion(address, internal) {
  if (internal || address.startsWith('127.')) {
    return 'loopback';
  }
  if (address.startsWith('169.254.')) {
    return 'link-local';
  }

  const firstOctet = Number(address.split('.')[0]);
  if (firstOctet === 0 || firstOctet >= 224) {
    return 'reservada';
  }
  if (!isLocalRange(address)) {
    return 'no pertenece a un rango local';
  }

  return null;
}

export function getAdapterInventory() {
  return Object.entries(networkInterfaces()).map(([name, records]) => {
    const excludedAdapter = excludedAdapterPattern.test(name);
    const kind = wifiAdapterPattern.test(name)
      ? 'wifi'
      : ethernetAdapterPattern.test(name)
        ? 'ethernet'
        : 'other';
    const ipv4 = (records ?? [])
      .filter((record) => record.family === 'IPv4' || record.family === 4)
      .map((record) => ({
        address: record.address,
        reason: excludedAdapter
          ? 'adaptador virtual o VPN'
          : addressExclusion(record.address, record.internal),
      }));

    return { name, kind, excludedAdapter, ipv4 };
  });
}

export function formatAdapterInventory(inventory = getAdapterInventory()) {
  if (inventory.length === 0) {
    return '  No se encontraron adaptadores.';
  }

  return inventory
    .map((adapter) => {
      const addresses =
        adapter.ipv4.length === 0
          ? 'sin IPv4'
          : adapter.ipv4
              .map(({ address, reason }) =>
                reason ? `${address} (descartada: ${reason})` : address,
              )
              .join(', ');
      return `  ${adapter.name} [${adapter.kind}]: ${addresses}`;
    })
    .join('\n');
}

export function selectLanIPv4(override = process.env.DEV_HOST) {
  const requestedHost = override?.trim();
  if (requestedHost) {
    if (!isIPv4(requestedHost)) {
      throw new Error('DEV_HOST debe ser una dirección IPv4 válida.');
    }

    const reason = addressExclusion(requestedHost, false);
    if (reason) {
      throw new Error(`DEV_HOST no es una IPv4 local utilizable: ${reason}.`);
    }
    return requestedHost;
  }

  const inventory = getAdapterInventory();
  const candidates = inventory.filter(
    (adapter) => !adapter.excludedAdapter && adapter.kind !== 'other',
  );
  const wifi = candidates
    .filter((adapter) => adapter.kind === 'wifi')
    .flatMap((adapter) =>
      adapter.ipv4
        .filter(({ reason }) => reason === null)
        .map(({ address }) => ({ adapter: adapter.name, address })),
    );
  const ethernet = candidates
    .filter((adapter) => adapter.kind === 'ethernet')
    .flatMap((adapter) =>
      adapter.ipv4
        .filter(({ reason }) => reason === null)
        .map(({ address }) => ({ adapter: adapter.name, address })),
    );
  const preferred = wifi.length > 0 ? wifi : ethernet;

  if (preferred.length === 1) {
    return preferred[0].address;
  }

  throw new Error(
    `No hay una IPv4 Wi-Fi/Ethernet candidata clara.${preferred.length > 1 ? ' Hay varias candidatas.' : ''}\n${formatAdapterInventory(inventory)}`,
  );
}

function runPowerShellJson(command) {
  const output = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', command],
    {
      encoding: 'utf8',
      timeout: 15_000,
      windowsHide: true,
    },
  ).trim();

  if (!output) {
    throw new Error('PowerShell no devolvió datos.');
  }
  return JSON.parse(output);
}

export function getWindowsNetworkProfiles() {
  const command = [
    '$ErrorActionPreference = "Stop"',
    '$profiles = @(Get-NetConnectionProfile -ErrorAction Stop | ForEach-Object {',
    '  [PSCustomObject]@{ Name = $_.Name; InterfaceAlias = $_.InterfaceAlias; NetworkCategory = $_.NetworkCategory.ToString(); IPv4Connectivity = $_.IPv4Connectivity.ToString() }',
    '})',
    '[PSCustomObject]@{ profiles = $profiles } | ConvertTo-Json -Compress -Depth 4',
  ].join('\n');
  return runPowerShellJson(command).profiles;
}

export function getWindowsFirewallProfileDefaults() {
  const command = [
    '$ErrorActionPreference = "Stop"',
    '$profiles = @(Get-NetFirewallProfile -PolicyStore ActiveStore -ErrorAction Stop | ForEach-Object {',
    '  [PSCustomObject]@{ Name = $_.Name; Enabled = $_.Enabled; DefaultInboundAction = $_.DefaultInboundAction.ToString() }',
    '})',
    '[PSCustomObject]@{ profiles = $profiles } | ConvertTo-Json -Compress -Depth 4',
  ].join('\n');
  return runPowerShellJson(command).profiles;
}

export function getNodeInboundAllowRules(executable = process.execPath) {
  const escapedExecutable = executable.replace(/'/g, "''");
  const command = [
    '$ErrorActionPreference = "Stop"',
    `$target = '${escapedExecutable}'`,
    '$rules = @(Get-NetFirewallRule -PolicyStore ActiveStore -DisplayName "node.exe" -ErrorAction Stop |',
    '  Where-Object { $_.Enabled -eq "True" -and $_.Direction -eq "Inbound" -and $_.Action -eq "Allow" } |',
    '  ForEach-Object {',
    '    $application = Get-NetFirewallApplicationFilter -AssociatedNetFirewallRule $_',
    '    if ($application.Program -and $application.Program -ieq $target) {',
    '      [PSCustomObject]@{ Name = $_.DisplayName; Profile = $_.Profile.ToString(); Program = $application.Program }',
    '    }',
    '  })',
    '[PSCustomObject]@{ rules = $rules } | ConvertTo-Json -Compress -Depth 4',
  ].join('\n');
  return runPowerShellJson(command).rules;
}

export function getNodeBlockingFirewallRules() {
  const output = execFileSync(
    'netsh.exe',
    ['advfirewall', 'firewall', 'show', 'rule', 'name=all', 'verbose'],
    {
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      timeout: 20_000,
      windowsHide: true,
    },
  );
  const blocks = [];
  let current = [];

  for (const line of output.split(/\r?\n/)) {
    if (/^\s*(?:Rule Name|Nombre de regla)\s*:/i.test(line)) {
      if (current.length > 0) {
        blocks.push(current);
      }
      current = [line];
    } else if (current.length > 0) {
      current.push(line);
    }
  }
  if (current.length > 0) {
    blocks.push(current);
  }

  return blocks
    .map(parseFirewallRule)
    .filter(
      (rule) =>
        rule.enabled &&
        rule.blocked &&
        (/(?:^|[\\/])node\.exe$/i.test(rule.program) ||
          /node/i.test(rule.name) ||
          rule.localPorts.some((port) => port === '3000' || port === '8081')),
    );
}

function parseFirewallRule(lines) {
  const fields = new Map();
  let previousLabel = '';
  const knownLabels = new Set([
    'rulename',
    'nombrederegla',
    'enabled',
    'habilitada',
    'habilitado',
    'action',
    'accion',
    'program',
    'programa',
    'localport',
    'puertolocal',
    'profiles',
    'perfiles',
    'direction',
    'direccion',
  ]);

  for (const line of lines) {
    const match = line.match(/^\s*([^:]+):\s*(.*?)\s*$/);
    if (match) {
      const label = match[1]
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .replace(/\s+/g, '');
      if (knownLabels.has(label)) {
        fields.set(label, match[2]);
        previousLabel = label;
      } else if (previousLabel === 'program' || previousLabel === 'programa') {
        const key = previousLabel;
        fields.set(key, `${fields.get(key)}${line.trim()}`);
      } else {
        previousLabel = '';
      }
    } else if (previousLabel === 'program' || previousLabel === 'programa') {
      const continuation = line.trim();
      if (continuation) {
        const key = previousLabel;
        fields.set(key, `${fields.get(key)}${continuation}`);
      }
    } else if (!line.trim() || /^\s*-{5,}\s*$/.test(line)) {
      previousLabel = '';
    }
  }

  const name = fields.get('rulename') ?? fields.get('nombrederegla') ?? '';
  const normalizeValue = (value) =>
    value.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  const enabled = /^(yes|si|true)$/.test(
    normalizeValue(
      fields.get('enabled') ?? fields.get('habilitada') ?? fields.get('habilitado') ?? '',
    ),
  );
  const blocked = /^(block|bloquear)$/.test(
    normalizeValue(fields.get('action') ?? fields.get('accion') ?? ''),
  );
  const program = fields.get('program') ?? fields.get('programa') ?? '';
  const localPorts = (fields.get('localport') ?? fields.get('puertolocal') ?? '')
    .split(/[,\s;]+/)
    .filter(Boolean);

  return {
    name,
    enabled,
    blocked,
    program,
    localPorts,
    direction: fields.get('direction') ?? fields.get('direccion') ?? '',
    profile: fields.get('profiles') ?? fields.get('perfiles') ?? '',
  };
}

export function getListeningPorts(ports) {
  const output = execFileSync('netstat.exe', ['-ano', '-p', 'tcp'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const wantedPorts = new Set(ports.map(String));
  const listeners = [];

  for (const line of output.split(/\r?\n/)) {
    const fields = line.trim().split(/\s+/);
    if (fields[0]?.toUpperCase() !== 'TCP' || fields.length < 5) {
      continue;
    }

    const localAddress = fields[1];
    const state = fields[3].toUpperCase();
    const pid = Number(fields[4]);
    const port = [...wantedPorts].find((candidate) =>
      localAddress.endsWith(`:${candidate}`),
    );
    if (
      !port ||
      !['LISTENING', 'ESCUCHANDO', 'LISTEN'].includes(state) ||
      !Number.isInteger(pid)
    ) {
      continue;
    }

    if (!listeners.some((listener) => listener.port === Number(port) && listener.pid === pid)) {
      listeners.push({ port: Number(port), pid, processName: getProcessName(pid) });
    }
  }

  return listeners;
}

function getProcessName(pid) {
  try {
    const output = execFileSync(
      'tasklist.exe',
      ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'],
      { encoding: 'utf8', timeout: 5_000, windowsHide: true },
    );
    return output.match(/^\s*"([^"]+)"/m)?.[1] ?? 'proceso desconocido';
  } catch {
    return 'nombre no disponible';
  }
}

export function assertPortsAvailable(ports) {
  const listeners = getListeningPorts(ports);
  if (listeners.length > 0) {
    const details = listeners
      .map(
        ({ port, pid, processName }) =>
          `  ${port}: ${processName} (PID ${pid})`,
      )
      .join('\n');
    throw new Error(`Hay puertos requeridos ocupados:\n${details}`);
  }
}

export function getMobileEnvApiUrl() {
  const envFile = path.join(projectRoot, 'mobile', '.env');
  if (!existsSync(envFile)) {
    return null;
  }

  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*EXPO_PUBLIC_API_URL\s*=\s*(.*?)\s*$/);
    if (!match || match[1].startsWith('#')) {
      continue;
    }

    let value = match[1];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      value = value.split('#', 1)[0].trim();
    }
    return value || null;
  }

  return null;
}

export function getErrorText(error) {
  if (error && typeof error === 'object' && 'stderr' in error && error.stderr) {
    return String(error.stderr).trim();
  }
  return error instanceof Error ? error.message : String(error);
}
