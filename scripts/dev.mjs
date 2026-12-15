import { spawn, spawnSync } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertPortsAvailable,
  getErrorText,
  getListeningPorts,
  getMobileEnvApiUrl,
  projectRoot,
  selectLanIPv4,
} from './windows-network.mjs';

const apiRoot = path.join(projectRoot, 'api');
const mobileRoot = path.join(projectRoot, 'mobile');
const children = new Set();
let shutdownPromise;
let shuttingDown = false;
let shutdownCode = 0;
let managedPorts = [];

function parseModeAndExpoArgs(args) {
  const modes = args.filter((arg) => arg === '--api-only' || arg === '--mobile-only');
  if (modes.length > 1) {
    throw new Error('No combines --api-only y --mobile-only.');
  }

  return {
    mode: modes[0] ?? 'all',
    expoArgs: args.filter((arg) => arg !== '--api-only' && arg !== '--mobile-only'),
  };
}

function resolvePackageScript(packageRoot, scriptName) {
  const packageFile = path.join(packageRoot, 'package.json');
  const manifest = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
  const definition = manifest.scripts?.[scriptName];
  if (!definition) {
    throw new Error(`No existe el script "${scriptName}" en ${packageFile}.`);
  }

  const [binaryName, ...scriptArgs] = definition.trim().split(/\s+/);
  const declared =
    manifest.dependencies?.[binaryName] ?? manifest.devDependencies?.[binaryName];
  if (!declared) {
    throw new Error(
      `El binario "${binaryName}" no está declarado en ${packageFile}.`,
    );
  }

  const dependencyRoot = path.join(packageRoot, 'node_modules', binaryName);
  const dependencyManifestPath = path.join(dependencyRoot, 'package.json');
  if (!fs.existsSync(dependencyManifestPath)) {
    throw new Error(
      `Falta ${binaryName}; instala las dependencias de ${path.basename(packageRoot)}.`,
    );
  }

  const dependencyManifest = JSON.parse(
    fs.readFileSync(dependencyManifestPath, 'utf8'),
  );
  const bin =
    typeof dependencyManifest.bin === 'string'
      ? dependencyManifest.bin
      : dependencyManifest.bin?.[binaryName];
  if (!bin) {
    throw new Error(`No se encontró el binario "${binaryName}" en su package.json.`);
  }

  const executable = path.resolve(dependencyRoot, bin);
  if (!executable.startsWith(`${dependencyRoot}${path.sep}`) || !fs.existsSync(executable)) {
    throw new Error(`El binario configurado para ${binaryName} no es válido.`);
  }

  return { executable, args: scriptArgs };
}

function prefixOutput(stream, destination) {
  const decoder = new StringDecoder('utf8');
  let pending = '';

  stream.on('data', (chunk) => {
    pending += decoder.write(chunk);
    const lines = pending.split(/\r\n|\n|\r/);
    pending = lines.pop() ?? '';
    for (const line of lines) {
      destination.write(`[api] ${line}\n`);
    }
  });

  stream.on('end', () => {
    pending += decoder.end();
    if (pending) {
      destination.write(`[api] ${pending}\n`);
    }
  });
}

function trackChild(child, label) {
  const entry = { child, label };
  children.add(entry);

  if (label === 'API') {
    prefixOutput(child.stdout, process.stdout);
    prefixOutput(child.stderr, process.stderr);
  }

  child.once('error', (error) => {
    console.error(`[${label.toLowerCase()}] ${getErrorText(error)}`);
    void shutdown(1);
  });
  child.once('exit', (code, signal) => {
    children.delete(entry);
    if (shuttingDown) {
      return;
    }

    const normalExpoExit = label === 'Expo' && code === 0;
    if (!normalExpoExit) {
      console.error(
        `[${label.toLowerCase()}] terminó inesperadamente (código ${code ?? 'n/a'}, señal ${signal ?? 'n/a'}).`,
      );
    }
    void shutdown(normalExpoExit ? 0 : 1);
  });

  return entry;
}

function startApi() {
  const { executable, args } = resolvePackageScript(apiRoot, 'dev');
  const child = spawn(process.execPath, [executable, ...args], {
    cwd: apiRoot,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  return trackChild(child, 'API');
}

function startExpo(host, extraArgs) {
  const { executable, args } = resolvePackageScript(mobileRoot, 'start');
  const child = spawn(process.execPath, [executable, ...args, ...extraArgs], {
    cwd: mobileRoot,
    detached: process.platform !== 'win32',
    env: {
      ...process.env,
      REACT_NATIVE_PACKAGER_HOSTNAME: host,
      EXPO_PUBLIC_API_URL: `http://${host}:3000`,
    },
    stdio: 'inherit',
    windowsHide: false,
  });
  return trackChild(child, 'Expo');
}

async function waitForApiHealth(apiEntry) {
  const endpoint = 'http://localhost:3000/api/health';
  const deadline = Date.now() + 60_000;
  let lastError = 'la API todavía no respondió';

  while (Date.now() < deadline) {
    if (
      shuttingDown ||
      apiEntry.child.exitCode !== null ||
      apiEntry.child.signalCode !== null
    ) {
      throw new Error('La API terminó antes de responder /api/health.');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1_500);
    try {
      const response = await fetch(endpoint, { signal: controller.signal });
      if (response.ok) {
        const payload = await response.json();
        if (payload?.status === 'ok' && typeof payload.serverTime === 'string') {
          console.log('[api] /api/health respondió correctamente.');
          return;
        }
        lastError = 'la API devolvió una respuesta de salud no válida';
      } else {
        lastError = `HTTP ${response.status}`;
      }
    } catch (error) {
      lastError = getErrorText(error);
    } finally {
      clearTimeout(timeout);
    }

    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  throw new Error(`La API no respondió a ${endpoint}: ${lastError}.`);
}

function showNetworkAddresses(host) {
  console.log(`IPv4 seleccionada: ${host}`);
  console.log(`Prueba API: http://${host}:3000/api/health`);
  console.log(`Prueba Expo: http://${host}:8081/status`);

  const envUrl = getMobileEnvApiUrl();
  if (!envUrl) {
    return;
  }

  try {
    const envHost = new URL(envUrl).hostname;
    if (envHost !== host) {
      console.warn(
        `Aviso: mobile/.env define EXPO_PUBLIC_API_URL para "${envHost}", pero este arranque la fijará a http://${host}:3000.`,
      );
    }
  } catch {
    console.warn(
      'Aviso: mobile/.env define EXPO_PUBLIC_API_URL con una URL no válida; este arranque la fijará a la IP seleccionada.',
    );
  }
}

function showIPhoneSafariInstructions(host) {
  console.log('En el iPhone, abre primero estas dos direcciones en Safari y luego escanea el QR en Expo Go:');
  console.log(`  API: http://${host}:3000/api/health`);
  console.log(`  Expo: http://${host}:8081/status`);
}

async function waitForAnyChildExit() {
  const active = [...children];
  if (active.length === 0) {
    return;
  }

  await Promise.race(
    active.map(
      ({ child }) =>
        new Promise((resolve) => {
          if (child.exitCode !== null || child.signalCode !== null) {
            resolve();
          } else {
            child.once('exit', resolve);
          }
        }),
    ),
  );
  await shutdownPromise;
}

function waitForChildExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.removeListener('exit', onExit);
      resolve(false);
    }, timeoutMs);
    const onExit = () => {
      clearTimeout(timer);
      resolve(true);
    };
    child.once('exit', onExit);
  });
}

async function stopChildTree({ child, label }) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) {
    return;
  }

  if (process.platform === 'win32') {
    const result = spawnSync(
      'taskkill.exe',
      ['/PID', String(child.pid), '/T', '/F'],
      { stdio: 'ignore', windowsHide: true },
    );
    if (result.error || result.status !== 0) {
      if (await waitForChildExit(child, 250)) {
        return;
      }
      console.error(
        `[${label.toLowerCase()}] taskkill no pudo cerrar el árbol del PID ${child.pid}; se intentará terminar el proceso principal.`,
      );
      child.kill('SIGTERM');
    }
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
  }

  if (await waitForChildExit(child, 5_000)) {
    return;
  }

  if (process.platform === 'win32') {
    spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
  } else {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      child.kill('SIGKILL');
    }
  }

  if (!(await waitForChildExit(child, 5_000))) {
    console.error(
      `[${label.toLowerCase()}] no se pudo confirmar el cierre del PID ${child.pid}.`,
    );
    shutdownCode = 1;
  }
}

async function waitForManagedPortsToClose() {
  if (managedPorts.length === 0) {
    return;
  }

  const deadline = Date.now() + 5_000;
  let listeners = [];
  while (Date.now() < deadline) {
    listeners = getListeningPorts(managedPorts);
    if (listeners.length === 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  for (const { port, pid, processName } of listeners) {
    console.error(
      `El puerto ${port} sigue ocupado por ${processName} (PID ${pid}) después del cierre.`,
    );
  }
  shutdownCode = 1;
}

function shutdown(code) {
  if (code !== 0 && shutdownCode === 0) {
    shutdownCode = code;
  }
  if (shutdownPromise) {
    return shutdownPromise;
  }

  shuttingDown = true;
  shutdownPromise = (async () => {
    await Promise.all([...children].map(stopChildTree));
    try {
      await waitForManagedPortsToClose();
    } catch (error) {
      console.error(`No se pudo verificar el cierre de puertos: ${getErrorText(error)}`);
      shutdownCode = 1;
    }
    process.exitCode = shutdownCode;
  })();
  return shutdownPromise;
}

function registerShutdownSignals() {
  const signals = process.platform === 'win32'
    ? ['SIGINT', 'SIGTERM', 'SIGBREAK']
    : ['SIGINT', 'SIGTERM', 'SIGHUP'];

  for (const signal of signals) {
    process.on(signal, () => {
      console.log('\nCerrando servicios y sus procesos secundarios...');
      void shutdown(signal === 'SIGINT' ? 130 : 143);
    });
  }
}

async function main() {
  if (Number(process.versions.node.split('.')[0]) !== 24) {
    throw new Error(
      `Apache Navigator requiere Node.js 24. Este proceso usa ${process.version} (${process.execPath}); ajusta PATH para priorizar Node 24 y vuelve a ejecutar npm run dev.`,
    );
  }

  const { mode, expoArgs } = parseModeAndExpoArgs(process.argv.slice(2));
  if (mode === '--api-only' && expoArgs.length > 0) {
    throw new Error('Los argumentos extra se aplican a Expo; no uses argumentos con dev:api.');
  }

  registerShutdownSignals();

  if (mode === '--api-only') {
    assertPortsAvailable([3000]);
    managedPorts = [3000];
    console.log('Prueba API: http://localhost:3000/api/health');
    const api = startApi();
    await waitForApiHealth(api);
    await waitForAnyChildExit();
    return;
  }

  const host = selectLanIPv4();
  const ports = mode === '--mobile-only' ? [8081] : [3000, 8081];
  assertPortsAvailable(ports);
  managedPorts = ports;
  showNetworkAddresses(host);

  if (mode !== '--mobile-only') {
    const api = startApi();
    await waitForApiHealth(api);
    if (shuttingDown) {
      await shutdownPromise;
      return;
    }
  }

  showIPhoneSafariInstructions(host);
  startExpo(host, expoArgs);
  await waitForAnyChildExit();
}

try {
  await main();
} catch (error) {
  console.error(getErrorText(error));
  await shutdown(1);
}
