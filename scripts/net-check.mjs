import {
  formatAdapterInventory,
  getAdapterInventory,
  getErrorText,
  getListeningPorts,
  getMobileEnvApiUrl,
  getNodeBlockingFirewallRules,
  getNodeInboundAllowRules,
  getWindowsFirewallProfileDefaults,
  getWindowsNetworkProfiles,
  selectLanIPv4,
} from './windows-network.mjs';

function asArray(value) {
  if (value === null || value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function reportReadFailure(label, error) {
  const detail = getErrorText(error);
  if (/access is denied|acceso denegado|unauthorized|no autorizado/i.test(detail)) {
    console.log(`${label}: no se pudo consultar; se requieren permisos de administrador.`);
  } else if (/timed out|etimedout|tiempo de espera/i.test(detail)) {
    console.log(`${label}: la consulta agotó el tiempo de espera; no se pudo completar.`);
  } else {
    console.log(
      `${label}: no se pudo consultar (${detail}). Puede requerir permisos de administrador.`,
    );
  }
}

async function checkEndpoint(label, url, expectedResponse) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4_000);

  try {
    const response = await fetch(url, { signal: controller.signal });
    const body = await response.text();
    const valid = response.ok && expectedResponse(body);
    console.log(
      `${label}: HTTP ${response.status} ${valid ? 'OK' : 'respuesta inesperada'} — ${body.slice(0, 500)}`,
    );
    return valid;
  } catch (error) {
    console.log(`${label}: sin respuesta — ${getErrorText(error)}`);
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  console.log(`Node.js en uso: ${process.version} (${process.execPath})`);
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (nodeMajor !== 24) {
    console.warn(
      'Aviso: el proyecto requiere Node.js 24; el Firewall puede tener permiso para otra instalación de node.exe.',
    );
  }

  console.log('Adaptadores IPv4:');
  const inventory = getAdapterInventory();
  console.log(formatAdapterInventory(inventory));

  let host = null;
  try {
    host = selectLanIPv4();
    console.log(`IPv4 seleccionada: ${host}`);
  } catch (error) {
    console.log(`IPv4 seleccionada: no disponible — ${getErrorText(error)}`);
  }

  let networkProfiles = [];
  try {
    networkProfiles = asArray(getWindowsNetworkProfiles());
    if (networkProfiles.length === 0) {
      console.log('Perfiles de red de Windows: no se encontraron perfiles activos.');
    } else {
      console.log('Perfiles de red de Windows:');
      for (const profile of networkProfiles) {
        console.log(
          `  ${profile.InterfaceAlias}: ${profile.Name} (${profile.NetworkCategory}; IPv4 ${profile.IPv4Connectivity})`,
        );
      }
    }
  } catch (error) {
    reportReadFailure('Perfiles de red de Windows', error);
  }

  let firewallProfiles = [];
  try {
    firewallProfiles = asArray(getWindowsFirewallProfileDefaults());
    const activeCategories = new Set(
      networkProfiles
        .filter((profile) => profile.IPv4Connectivity !== 'NoTraffic')
        .map((profile) => profile.NetworkCategory),
    );
    const activeFirewallProfiles = firewallProfiles.filter((profile) =>
      activeCategories.has(profile.Name),
    );
    if (activeFirewallProfiles.length === 0) {
      console.log('Firewall: no se pudo asociar la política a un perfil de red activo.');
    } else {
      for (const profile of activeFirewallProfiles) {
        console.log(
          `Firewall (${profile.Name}): ${profile.Enabled ? 'activo' : 'inactivo'}, entrada predeterminada ${profile.DefaultInboundAction}.`,
        );
      }
    }
  } catch (error) {
    reportReadFailure('Política de Firewall', error);
  }

  let nodeAllowRules = [];
  try {
    nodeAllowRules = asArray(getNodeInboundAllowRules());
    const hasBlockingActiveProfile = firewallProfiles.some(
      (profile) =>
        profile.Enabled &&
        profile.DefaultInboundAction === 'Block' &&
        networkProfiles.some(
          (networkProfile) =>
            networkProfile.NetworkCategory === profile.Name &&
            networkProfile.IPv4Connectivity !== 'NoTraffic',
        ),
    );
    if (nodeAllowRules.length > 0) {
      console.log(
        `Firewall: Node tiene una regla de entrada para el ejecutable actual (${process.execPath}).`,
      );
    } else if (hasBlockingActiveProfile) {
      console.warn(
        `Aviso: no hay una regla de entrada activa para ${process.execPath}; el perfil de red bloquea conexiones entrantes por defecto.`,
      );
    }
  } catch (error) {
    reportReadFailure('Permiso entrante de Node en Firewall', error);
  }

  try {
    const rules = asArray(getNodeBlockingFirewallRules());
    if (rules.length === 0) {
      console.log(
        'Firewall: no se encontraron reglas activas de bloqueo específicas para Node o los puertos 3000/8081.',
      );
    } else {
      console.log('Reglas activas de Firewall que pueden bloquear Node o estos puertos:');
      for (const rule of rules) {
        console.log(
          `  ${rule.name} (${rule.direction}; programa ${rule.program || 'cualquiera'}; puerto ${rule.localPorts.join(',') || 'cualquiera'}; perfil ${rule.profile})`,
        );
      }
    }
  } catch (error) {
    reportReadFailure('Reglas de Firewall', error);
  }

  try {
    const listeners = getListeningPorts([3000, 8081]);
    for (const port of [3000, 8081]) {
      const onPort = listeners.filter((listener) => listener.port === port);
      if (onPort.length === 0) {
        console.log(`Puerto ${port}: libre.`);
      } else {
        for (const listener of onPort) {
          console.log(
            `Puerto ${port}: ocupado por ${listener.processName} (PID ${listener.pid}).`,
          );
        }
      }
    }
    if (listeners.length === 0) {
      console.log(
        'Ningún servicio está escuchando; npm run net:check solo diagnostica. Inicia API y Expo con npm run dev.',
      );
    }
  } catch (error) {
    reportReadFailure('Puertos TCP', error);
  }

  const envUrl = getMobileEnvApiUrl();
  if (envUrl) {
    console.log(`mobile/.env EXPO_PUBLIC_API_URL: ${envUrl}`);
    if (host) {
      try {
        const envHost = new URL(envUrl).hostname;
        if (envHost !== host) {
          console.warn(
            `Aviso: la URL de mobile/.env usa ${envHost}, distinto de la IPv4 seleccionada ${host}.`,
          );
        }
      } catch {
        console.warn('Aviso: EXPO_PUBLIC_API_URL en mobile/.env no es una URL válida.');
      }
    }
  }

  if (!host) {
    console.log('No se comprobaron las URL de red porque no hay una IPv4 clara.');
    process.exitCode = 1;
  } else {
    const expoUrl = `http://${host}:8081/status`;
    const apiUrl = `http://${host}:3000/api/health`;
    const expoOk = await checkEndpoint(
      expoUrl,
      expoUrl,
      (body) => body.trim() === 'packager-status:running',
    );
    const apiOk = await checkEndpoint(
      apiUrl,
      apiUrl,
      (body) => {
        try {
          const payload = JSON.parse(body);
          return (
            payload.status === 'ok' &&
            typeof payload.serverTime === 'string' &&
            Number.isFinite(Date.parse(payload.serverTime))
          );
        } catch {
          return false;
        }
      },
    );

    if (!expoOk || !apiOk) {
      process.exitCode = 1;
    }

    console.log('Estas pruebas HTTP se ejecutan desde este PC y no demuestran que el iPhone pueda conectarse.');
    console.log('Abre primero estas direcciones en Safari del iPhone y luego escanea el QR en Expo Go:');
    console.log(`  API: ${apiUrl}`);
    console.log(`  Expo: ${expoUrl}`);
  }
}

try {
  await main();
} catch (error) {
  console.error(`net:check falló: ${getErrorText(error)}`);
  process.exitCode = 1;
}
