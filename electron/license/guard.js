'use strict';

const { LicenseError, NetworkError } = require('./cclicenses');

const ALLOWED_NETWORK_FAILURES = 5;

/**
 * Signs in and keeps checking while the program runs, so a ban, a pause or the end of the license takes
 * effect in about a minute and not at the next start.
 */
class LicenseGuard {
  constructor({ client, key, hwid, version, programHash, onLost }) {
    Object.assign(this, { client, key, hwid, version, programHash, onLost });
    this.failures = 0;
    this.expiresAt = null;
  }

  /** Throws if the license is not valid or the server cannot be reached. Do not start without it. */
  async start(checkEverySeconds) {
    await this.#signIn();
    this.timer = setInterval(() => this.#checkAgain(), checkEverySeconds * 1000);
  }

  stop() {
    clearInterval(this.timer);
  }

  async #signIn() {
    await this.client.hello(this.version, this.programHash);
    this.#readExpiry(await this.client.license(this.key, this.hwid));
    await this.client.registerDevice();
  }

  async #checkAgain() {
    try {
      try {
        this.#readExpiry(await this.client.check());
      } catch (error) {
        if (!(error instanceof LicenseError || error instanceof NetworkError)) throw error;
        // The session may just have ended. A new sign-in tells whether the license is still good.
        await this.#signIn();
      }
      this.failures = 0;
    } catch (error) {
      if (error instanceof NetworkError && ++this.failures < ALLOWED_NETWORK_FAILURES) return;
      this.stop();
      this.onLost(error.message);
    }
  }

  #readExpiry(data) {
    this.expiresAt = new Date(Math.max(...data.info.subscriptions.map((item) => Number(item.expiry))) * 1000);
  }
}

module.exports = { LicenseGuard };
