'use strict';

/**
 * Values of YOUR application: console > Applications > Integration.
 *
 * Keep them here and not in .env or a json file: whoever runs the program can edit it, and could replace the
 * address and the public key to point the program to a fake server.
 * None of them is secret. Never add your seller key here.
 */
module.exports = {
  apiUrl: 'https://YOUR-LICENSES-HOST/api/v1/',
  appName: 'YOUR_APP_NAME',
  ownerId: 'YOUR_OWNER_ID',
  publicKey: 'YOUR_PUBLIC_KEY', // 64 hex characters

  // Sent when connecting. "Minimum client build" in App settings can reject old versions.
  version: '1.0.0',

  // Optional TLS pins: base64 SHA-256 of a public key in the certificate chain. Leave it empty to
  // use normal certificate checks. If you use it, always add a second backup pin (see README).
  tlsPins: [],

  // How often the license is checked again, in seconds. Must stay below 120.
  checkEvery: 60,
};
