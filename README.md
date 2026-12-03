# NotChat Open Client (Android)

Open-source community Android client for **NotChat** (`v0.1.0 Public Beta`), designed for independent security verification and reproducible FOSS builds.

## What This Repository Contains

- **End-to-End Encryption (`sealed v2`, TOFU):** Automatic ECDH P-256 + AES-256-GCM device-key encryption in direct chats with MITM key-change blocking and manual fingerprint verification — [`src/main/assets/web/4.7.1/secrets.js`](src/main/assets/web/4.7.1/secrets.js)
- **Hardware-Backed Session Binding (DPoP):** Non-exportable ECDSA P-256 keys stored in Android KeyStore (StrongBox / TEE) — [`src/main/java/app/notchatx/com/HardwareKeyAuth.java`](src/main/java/app/notchatx/com/HardwareKeyAuth.java)
- **Anonymous & Offline-First Messaging:** Username + secret key signup (no phone required), IndexedDB local cache + queued outbox sync — [`src/main/assets/web/4.7.1/network.js`](src/main/assets/web/4.7.1/network.js), [`src/main/assets/web/4.7.1/offline.js`](src/main/assets/web/4.7.1/offline.js)
- **WebRTC Audio/Video Calls:** Relay-first TURN calls (`DTLS-SRTP`) with native incoming call screen (`IncomingCallActivity`, `IncomingCallService`)
- **History Recovery & Encrypted Backups:** PBKDF2-HMAC-SHA256 (600,000 iterations) + AES-256-GCM `.ntbackup` archives — [`src/main/assets/web/4.7.1/backup.js`](src/main/assets/web/4.7.1/backup.js), [`src/main/assets/web/4.7.1/recovery-network.js`](src/main/assets/web/4.7.1/recovery-network.js)
- **Minimalist Flat UI:** Clean flat dark & light theme (`minimal-theme.css`) without glassmorphism or decorative effects.

## Excluded Proprietary Components

For operational security and FOSS compliance (no proprietary Google SDKs or anti-tamper secrets), the following modules present in official site APKs are intentionally excluded from this public repository:

- Proprietary anti-tamper build hardening and closed-distribution integrity modules
- Third-party push notification SDKs (FCM)
- Optional closed-distribution network/updater plugins and release signing keystores

All client cryptography (`secrets.js`, `backup.js`, `HardwareKeyAuth.java`) and network protocols (`network.js`) remain completely intact for inspection and verification.

## Building From Source

### Requirements
- JDK 17+ (`JAVA_HOME` configured)
- Android SDK (compileSdk `36`, minSdk `24`, targetSdk `35`)
- Gradle 8.x

### Build Debug APK

```bash
gradle assembleDebug
```

Output: `build/outputs/apk/debug/NotChatOpenClient-debug.apk` (or app module output in `build/outputs/apk/debug/`).

### Pointing to a Self-Hosted Server

```bash
gradle assembleDebug -PnotchatServer=https://your-domain.example
```

## License

Licensed under the [Apache License 2.0](LICENSE). Support: `support@notchatx.com`.
