'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
// Electron shows app.asar as a folder. This version of fs reads it as the single file it is.
const fs = require('original-fs');
const { app } = require('electron');

/** SHA-256 of app.asar, the file with all your code. Before packing the program, of its main file. */
function programHash() {
  const file = app.isPackaged ? path.join(process.resourcesPath, 'app.asar') : path.join(__dirname, '..', 'main.js');
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

module.exports = { programHash };
