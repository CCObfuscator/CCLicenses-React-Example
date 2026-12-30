'use strict';

const crypto = require('node:crypto');
const http = require('node:http');
const https = require('node:https');
const tls = require('node:tls');

/** The server answered, and the answer is no: wrong key, expired, banned, other computer... */
class LicenseError extends Error {}
/** The answer cannot be trusted. Treat it as an attack, never as a network problem. */
class UntrustedServerError extends Error {}
/** The server could not be reached. */
class NetworkError extends Error {}

// Fixed header that turns a raw 32-byte Ed25519 key into the format Node.js reads.
const KEY_HEADER = '302a300506032b6570032100';

/**
 * Client for the CCLicenses API v1. Each session creates its own Ed25519 key pair and signs every
 * request; every answer must be signed with the key of your application.
 */
class CCLicensesClient {
  constructor({ apiUrl, appName, ownerId, publicKey, tlsPins = [] }) {
    this.url = new URL(apiUrl);
    const local = ['127.0.0.1', 'localhost'].includes(this.url.hostname);
    if (this.url.protocol !== 'https:' && !local) throw new Error('The API address must use https.');
    if (!/^[0-9a-f]{64}$/.test(publicKey)) throw new Error('Set the 64-character public key of your application.');
    this.appName = appName;
    this.ownerId = ownerId;
    this.tlsPins = tlsPins;
    this.serverKey = crypto.createPublicKey({ key: Buffer.from(KEY_HEADER + publicKey, 'hex'), format: 'der', type: 'spki' });
    this.queue = Promise.resolve();
  }

  /** Opens a session. It does not grant access by itself: sign in afterwards. */
  hello(version, programHash = '') {
    return this.#oneAtATime(async () => {
      const pair = crypto.generateKeyPairSync('ed25519');
      this.sessionKey = pair.privateKey;
      this.sessionPublicKey = pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex');
      this.counter = 0;
      this.sessionId = (await this.#post({ type: 'hello', cver: version, chash: programHash })).sid;
    });
  }

  /** Signs in with a license key. The first time, the key is activated for this computer. */
  license(key, hwid) { return this.#call('license', { key, hwid }); }
  /** Creates a user with a password, using a key nobody has used. */
  register(username, password, key, hwid) { return this.#call('register', { username, pass: password, key, hwid }); }
  login(username, password, hwid, twoFactorCode = '') { return this.#call('login', { username, pass: password, hwid, code: twoFactorCode }); }
  /** Asks again if the license is still valid. */
  check() { return this.#call('check'); }
  /** Counts this computer against "Devices per user". */
  registerDevice() { return this.#call('device'); }
  /** Reads a value you created in console > Variables. */
  async variable(id) { return (await this.#call('var', { varid: id })).message; }
  /** Link to a file you added in console > Files. It works once and lasts 60 seconds. */
  async fileUrl(id) { return (await this.#call('file', { fileid: id })).url; }
  log(message) { return this.#call('log', { message }); }
  logout() { return this.#call('logout'); }

  /** Each request uses the nonce of the previous answer, so they cannot overlap. */
  #oneAtATime(task) {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    return result;
  }

  #call(type, fields = {}) {
    return this.#oneAtATime(() => {
      if (!this.sessionId) throw new Error('Call hello() first.');
      const body = new URLSearchParams(fields).toString();
      const counter = String(++this.counter);
      // These six lines, in this order, are what the server verifies.
      const digest = crypto.createHash('sha256').update(body).digest('hex');
      const message = ['CCL1', type, this.sessionId, counter, this.nonce, digest].join('\n');
      const signature = crypto.sign(null, Buffer.from(message), this.sessionKey).toString('hex');
      return this.#post({ type, sid: this.sessionId, ctr: counter, n: this.nonce, sig: signature, p: body });
    });
  }

  async #post(form) {
    const { status, headers, raw } = await this.#send(new URLSearchParams({ ...form, app: this.appName, ownerid: this.ownerId, cpub: this.sessionPublicKey }).toString());
    const signature = headers['x-signature-ed25519'] ?? '';
    // An unsigned 5xx comes from a proxy or a server that is down: a connection problem, not an answer.
    if (status >= 500 && !signature) throw new NetworkError(`The license server is not available (${status}).`);
    if (raw.toString() === 'CC_INVALID_APP') throw new LicenseError('Application not found. Check appName and ownerId.');

    // Verify the exact bytes received, before reading anything from them.
    this.#verify(headers['x-signature-timestamp'] ?? '', signature, raw);
    const data = JSON.parse(raw.toString('utf8'));
    if (data.ownerid !== this.ownerId) throw new UntrustedServerError('The answer belongs to another application.');
    if (data.n) this.nonce = data.n;
    if (data.success !== true) throw new LicenseError(data.message || 'Request rejected.');
    return data;
  }

  #verify(timestamp, signature, body) {
    if (!/^\d{10}$/.test(timestamp) || !/^[0-9a-f]{128}$/.test(signature)) throw new UntrustedServerError('The answer is not signed.');
    // An old answer could have been recorded while the license was still valid.
    if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 60) throw new UntrustedServerError('The answer is too old. Check the date and time of this computer.');
    if (!crypto.verify(null, Buffer.concat([Buffer.from(timestamp), body]), this.serverKey, Buffer.from(signature, 'hex'))) {
      throw new UntrustedServerError('The signature of the answer is not valid.');
    }
  }

  #send(body) {
    return new Promise((resolve, reject) => {
      // node:https does not follow redirects, which is what we want here.
      const request = (this.url.protocol === 'https:' ? https : http).request(this.url, {
        method: 'POST',
        timeout: 15000,
        agent: false,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body), 'User-Agent': 'CCLicenses-Node/1.0' },
        ...(this.tlsPins.length ? { checkServerIdentity: (host, certificate) => tls.checkServerIdentity(host, certificate) ?? this.#checkPins(certificate) } : {}),
      }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('error', (error) => reject(new NetworkError(error.message)));
        response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, raw: Buffer.concat(chunks) }));
      });
      request.on('timeout', () => request.destroy(new NetworkError('The license server took too long to answer.')));
      request.on('error', (error) => reject(error instanceof UntrustedServerError || error instanceof NetworkError ? error : new NetworkError(error.message)));
      request.end(body);
    });
  }

  #checkPins(certificate) {
    // The root certificate points to itself: that is where the chain ends.
    for (let item = certificate, previous; item && item !== previous; previous = item, item = item.issuerCertificate) {
      if (this.tlsPins.includes(pinOf(item.raw))) return undefined;
    }
    return new UntrustedServerError('The certificate of the server does not match the pinned keys.');
  }
}

/** Same value as: openssl x509 -pubkey | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64 */
function pinOf(certificate) {
  const key = new crypto.X509Certificate(certificate).publicKey.export({ type: 'spki', format: 'der' });
  return crypto.createHash('sha256').update(key).digest('base64');
}

module.exports = { CCLicensesClient, LicenseError, UntrustedServerError, NetworkError, pinOf };
