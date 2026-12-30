# CCLicenses example for React (Electron)

A desktop program made with React, Vite and Electron that only works with a valid CCLicenses license.

Requires Node.js 22.12 or newer. The license code only uses modules included in Node.js.

## Set it up

1. In the CCLicenses console, create an application and generate a license key to test with.
2. Open **Applications > Integration** and copy the values into [`electron/license/config.js`](electron/license/config.js): API address, application name, Owner ID and public key.
3. Run it and enter the test key:

```sh
npm install
npm start
```

While you write your program, `npm run dev` updates the window when you save a file.

These values are not secret, but they must be **inside** the program. In a file that the customer
can edit, they could be replaced to point the program to a fake server.

> **Never put the seller key in this program.** It can create and delete licenses. It belongs only on your own server.

## What it does

- Signs every request with a key created for that session, and checks the signature of every answer with the public key of your application. A fake server cannot approve a license.
- Links the license to the computer with CC-HWID, explained below.
- Checks the license again every minute. A ban, a pause or the end of the license stops the program while it is running.
- Keeps working through short connection problems, but does not start without checking the license.
- Sends the hash of the program, so you can reject modified copies.

## CC-HWID: the hardware ID

A single identifier, such as the Windows machine GUID, changes when the system is reinstalled and is easy to edit.
[`electron/license/hardware.js`](electron/license/hardware.js) reads several independent parts instead: system board, motherboard, disks, memory, processor,
graphics card, network card and operating system.

- Each part is hashed together with the name of your application. Serial numbers never leave the computer.
- The server compares the parts. While at least 60% of their weight matches, it is the same computer: a new disk, more memory or a reinstalled system do not need a reset. Each accepted change is remembered and shown in the history of the license.
- Nothing is stored on the computer, so there is nothing to delete to look like a new one.
- It does not need administrator rights.

If you replace almost everything at once, reset the device from the console.

## Where the license is checked

In the **main process**, not in React. The page can be read and changed by anyone, so hiding a button there protects nothing.
Put what is worth paying for in [`electron/main.js`](electron/main.js) and start each function with `requireLicense()`, as `app:status` does.

A website made with React is different: there, everything the visitor receives is public, and a browser has no hardware ID.
Check the license on your server and send the content only to those who have one.

## Before you give it to customers

1. The files of the program can be read by whoever receives them. Protect the ones in `electron/` with [CCObfuscator](https://ccobfuscator.com/).
2. Pack the program. `--asar` puts all your code in one file, `resources/app.asar`:

```sh
npm run build
npx @electron/packager . LicensedApp --asar --overwrite --ignore="^.src"
```

## Program hash

1. Build the final file, the one you give to customers. If you protect or sign it, do that first.
2. In **App settings > Program hash**, choose the file `LicensedApp-win32-x64/resources/app.asar`. Its hash is calculated in your browser.
3. Turn the check on.

The hash covers `app.asar`, or only `electron/main.js` before packing the program. Keep the hash of the previous version in the list until your customers have updated.
A modified program can lie about its own hash, so use this together with code protection.

## Certificate pinning (optional)

The answers are already signed, so a fake certificate is not enough to approve a license. Pinning adds
a second barrier: nobody can read the traffic by installing their own certificate. To get the value of a server:

```sh
openssl s_client -connect YOUR-LICENSES-HOST:443 -servername YOUR-LICENSES-HOST </dev/null \
  | openssl x509 -pubkey -noout | openssl pkey -pubin -outform der \
  | openssl dgst -sha256 -binary | base64
```

Add it to `tlsPins` together with a **backup pin**. Certificates are renewed often and their key can
change: with a single pin, every copy of your program would stop working that day.

## Files

| File | What it is |
|---|---|
| [`electron/license/config.js`](electron/license/config.js) | The values of your application |
| [`electron/license/cclicenses.js`](electron/license/cclicenses.js) | Client for the CCLicenses API |
| [`electron/license/guard.js`](electron/license/guard.js) | Signs in and checks again every minute |
| [`electron/license/hardware.js`](electron/license/hardware.js) | CC-HWID hardware ID |
| [`electron/license/program-file.js`](electron/license/program-file.js) | Program hash |
| [`electron/license/index.js`](electron/license/index.js) | Signs in, remembers the key and `requireLicense()` |
| [`electron/main.js`](electron/main.js) | Main process: the window and the features of your program |
| [`electron/preload.js`](electron/preload.js) | The functions that the page can use |
| [`src/SignIn.jsx`](src/SignIn.jsx) | Screen that asks for the key |
| [`src/Home.jsx`](src/Home.jsx) | The example program |

## Other examples

[C#](https://github.com/CCObfuscator/CCLicenses-CSharp-Example) · [WPF](https://github.com/CCObfuscator/CCLicenses-WPF-Example) · [VB.NET](https://github.com/CCObfuscator/CCLicenses-VBNet-Example) · [C++](https://github.com/CCObfuscator/CCLicenses-Cpp-Example) · [Rust](https://github.com/CCObfuscator/CCLicenses-Rust-Example) · [Go](https://github.com/CCObfuscator/CCLicenses-Go-Example) · [Java and Minecraft plugins](https://github.com/CCObfuscator/CCLicenses-Java-Example) · [Python](https://github.com/CCObfuscator/CCLicenses-Python-Example) · [JavaScript (Node.js)](https://github.com/CCObfuscator/CCLicenses-JavaScript-Example) · [TypeScript](https://github.com/CCObfuscator/CCLicenses-TypeScript-Example) · [Vue (Electron)](https://github.com/CCObfuscator/CCLicenses-Vue-Example) · [Unity](https://github.com/CCObfuscator/CCLicenses-Unity-Example) · [PHP](https://github.com/CCObfuscator/CCLicenses-PHP-Example) · [Ruby](https://github.com/CCObfuscator/CCLicenses-Ruby-Example) · [Perl](https://github.com/CCObfuscator/CCLicenses-Perl-Example) · [Lua](https://github.com/CCObfuscator/CCLicenses-Lua-Example) · [Discord bot that needs a license](https://github.com/CCObfuscator/CCLicenses-DiscordBot-Example) · [Discord bot to sell and manage licenses](https://github.com/CCObfuscator/CCLicenses-SellerBot-Example)

## About

CCLicenses is part of **CCStudios**. To make your program harder to modify, protect it before you publish it with our own tool, [CCObfuscator](https://ccobfuscator.com/), which protects JavaScript files.

License: [MIT](LICENSE). You can use this code in your own commercial programs.
