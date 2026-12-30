'use strict';

const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/** code => how many values are kept. The codes and these limits are fixed by the server. */
const LIMITS = { sm: 1, bb: 1, dk: 3, rm: 4, cp: 1, gp: 2, mc: 3, os: 1 };

/** Many boards leave texts such as "Default string": they would be equal on thousands of computers. */
const PLACEHOLDERS = /^(TOBEFILLED.*|DEFAULTSTRING|SYSTEMSERIALNUMBER|(BASE|MOTHER)?BOARDSERIAL.*|SERIALNUMBER|NONE|NOTSPECIFIED|NOTAPPLICABLE|NOTAVAILABLE|NOTPROVIDED|UNKNOWN|INVALID|EMPTY|OEM|0?123456789.*|03000200040005000006000700080009)$/;
const VIRTUAL_MAKERS = ['005056', '000C29', '000569', '080027', '00155D', '001C42'];

/**
 * CC-HWID: identifies this computer by several independent parts instead of a single value.
 *
 * Each part is hashed together with the application name, so serial numbers never leave the
 * computer. The server recognises the computer while most of its parts are the same: a new disk,
 * more memory or a reinstalled system do not need a reset. Nothing is stored on the computer, so
 * there is nothing to delete to look like a new one. It does not need administrator rights.
 */
function hardwareId(appName) {
  const read = { win32: readWindows, darwin: readMac }[process.platform] ?? readLinux;
  const parts = new Map();
  for (const [code, value] of [...read(), ...readNetworkCards()]) {
    const clean = String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
    if (!(code in LIMITS) || !isReal(clean)) continue;
    const hash = crypto.createHash('sha256').update(`cchwid1\n${appName}\n${code}\n${clean}`).digest('hex').slice(0, 20);
    parts.set(code, (parts.get(code) ?? new Set()).add(hash));
  }
  return ['cch1', ...[...parts.keys()].sort().flatMap((code) => [...parts.get(code)].sort().slice(0, LIMITS[code]).map((hash) => code + hash))].join('.');
}

function isReal(value) {
  const serial = value.slice(value.lastIndexOf('|') + 1).replace(/[^A-Z0-9]/g, '');
  return serial.length >= 4 && new Set(serial).size > 1 && !PLACEHOLDERS.test(serial);
}

/** Random addresses (second bit of the first byte) and virtual machine adapters change too often. */
function readNetworkCards() {
  return Object.values(os.networkInterfaces()).flat()
    .map((card) => card.mac.replaceAll(':', '').toUpperCase())
    .filter((mac) => (Number.parseInt(mac.slice(0, 2), 16) & 3) === 0 && !VIRTUAL_MAKERS.includes(mac.slice(0, 6)))
    .map((mac) => ['mc', mac]);
}

function readWindows() {
  // Node.js cannot ask the firmware directly, so Windows answers through CIM. Full path: the first
  // "powershell.exe" found in PATH could belong to someone else.
  const script = `
    $ErrorActionPreference = 'SilentlyContinue'
    Get-CimInstance Win32_ComputerSystemProduct | % { 'sm=' + $_.UUID.Replace('-', '') }
    Get-CimInstance Win32_BaseBoard | % { 'bb=' + $_.Product + '|' + $_.SerialNumber }
    Get-CimInstance Win32_Processor | select -First 1 | % { 'cp=' + $_.ProcessorId + '|' + $_.Name }
    Get-CimInstance Win32_PhysicalMemory | % { 'rm=' + $_.PartNumber + '|' + $_.SerialNumber }
    Get-CimInstance Win32_DiskDrive | ? { $_.InterfaceType -ne 'USB' -and $_.PNPDeviceID -notlike 'USB*' } | % { 'dk=' + $_.SerialNumber }
    Get-CimInstance Win32_VideoController | ? PNPDeviceID -like 'PCI*' | % { 'gp=' + $_.PNPDeviceID.Split('\\')[1] }
    'os=' + (Get-ItemProperty HKLM:\\SOFTWARE\\Microsoft\\Cryptography).MachineGuid`;
  const powershell = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const output = execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', timeout: 30000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  return output.split(/\r?\n/).filter((line) => line.includes('=')).map((line) => [line.slice(0, 2), line.slice(3)]);
}

function readLinux() {
  const read = (file) => { try { return fs.readFileSync(file, 'utf8').trim(); } catch { return ''; } };
  const list = (folder) => { try { return fs.readdirSync(folder); } catch { return []; } };
  const pci = '/sys/bus/pci/devices';
  return [
    // These two can only be read by root; without them the other parts are enough.
    ['sm', read('/sys/class/dmi/id/product_uuid').replaceAll('-', '')],
    ['bb', `${read('/sys/class/dmi/id/board_name')}|${read('/sys/class/dmi/id/board_serial')}`],
    ...list('/dev/disk/by-id').filter((name) => /^(nvme|ata|scsi|virtio)-(?!eui|nvme|.*-part[0-9]+$)/.test(name)).map((name) => ['dk', name]),
    ['cp', read('/proc/cpuinfo').match(/^model name\s*:\s*(.+)$/m)?.[1]],
    ...list(pci).filter((id) => read(`${pci}/${id}/class`).startsWith('0x03'))
      .map((id) => ['gp', ['vendor', 'device', 'subsystem_device'].map((name) => read(`${pci}/${id}/${name}`)).join('')]),
    // In a container, share the file of the host: docker run -v /etc/machine-id:/etc/machine-id:ro
    ['os', read('/etc/machine-id') || os.hostname()],
  ];
}

function readMac() {
  const run = (file, args) => execFileSync(file, args, { encoding: 'utf8', timeout: 10000 });
  const board = run('/usr/sbin/ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice']);
  return [
    ['sm', board.match(/"IOPlatformUUID" = "([^"]+)"/)?.[1]],
    ['bb', board.match(/"IOPlatformSerialNumber" = "([^"]+)"/)?.[1]],
    ['cp', run('/usr/sbin/sysctl', ['-n', 'machdep.cpu.brand_string'])],
  ];
}

module.exports = { hardwareId };
