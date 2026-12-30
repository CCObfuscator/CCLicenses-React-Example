'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

const config = require('./config');
const { CCLicensesClient, LicenseError, UntrustedServerError, NetworkError } = require('./cclicenses');
const { LicenseGuard } = require('./guard');
const { hardwareId } = require('./hardware');
const { programHash } = require('./program-file');

const keyFile = () => path.join(app.getPath('userData'), 'license.key');

let guard = null;

/** Signs in and returns what the window has to show. onLost is called if the license stops later. */
async function signIn(key, onLost) {
  try {
    const next = new LicenseGuard({
      client: new CCLicensesClient(config),
      key, hwid: hardwareId(config.appName), version: config.version, programHash: programHash(),
      onLost: (reason) => {
        guard = null;
        onLost(`License stopped: ${reason}`);
      },
    });
    await next.start(config.checkEvery);
    guard = next;
    fs.writeFileSync(keyFile(), key); // remember it only after it worked
    return { ok: true };
  } catch (error) {
    if (error instanceof LicenseError) return { ok: false, message: `Access denied: ${error.message}` };
    if (error instanceof UntrustedServerError) return { ok: false, message: `The license server cannot be trusted: ${error.message}` };
    if (error instanceof NetworkError) return { ok: false, message: `Could not reach the license server: ${error.message}` };
    return { ok: false, message: error.message };
  }
}

/** The key that worked last time, or an empty text. */
function savedKey() {
  try { return fs.readFileSync(keyFile(), 'utf8').trim(); } catch { return ''; }
}

/** Use it in every feature: throws if there is no valid license now. */
function requireLicense() {
  if (!guard) throw new Error('A valid license is required.');
  return guard;
}

async function signOut() {
  const last = guard;
  guard = null;
  if (!last) return;
  last.stop();
  await last.client.logout().catch(() => {}); // without an answer, the session ends by itself
}

module.exports = { signIn, signOut, savedKey, requireLicense };
