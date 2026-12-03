package app.notchatx.com;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.util.Arrays;

/**
 * Hardware-backed ECDSA P-256 signing identity in Android Keystore (StrongBox / TEE)
 * for non-exportable DPoP proof-of-possession binding of APK sessions.
 */
final class HardwareKeyAuth {
    private static final String KEY_ALIAS = "notchat_open_dpop_p256";
    private final Context appContext;
    private final SecureRandom rng = new SecureRandom();
    private KeyPair cachedPair;

    HardwareKeyAuth(Context context) {
        this.appContext = context.getApplicationContext();
    }

    private synchronized KeyPair ensureKeyPair() throws Exception {
        if (cachedPair != null) return cachedPair;
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) {
            KeyStore.Entry entry = ks.getEntry(KEY_ALIAS, null);
            if (entry instanceof KeyStore.PrivateKeyEntry) {
                PrivateKey priv = ((KeyStore.PrivateKeyEntry) entry).getPrivateKey();
                PublicKey pub = ((KeyStore.PrivateKeyEntry) entry).getCertificate().getPublicKey();
                if (priv != null && pub instanceof ECPublicKey) {
                    cachedPair = new KeyPair(pub, priv);
                    return cachedPair;
                }
            }
            ks.deleteEntry(KEY_ALIAS);
        }

        boolean hasStrongBox = Build.VERSION.SDK_INT >= 28 &&
            appContext.getPackageManager().hasSystemFeature(PackageManager.FEATURE_STRONGBOX_KEYSTORE);
        if (hasStrongBox) {
            try {
                cachedPair = generateKeyPair(true);
                return cachedPair;
            } catch (Throwable ignored) {
                // Fall back cleanly to hardware TEE KeyStore when StrongBox cannot service P-256.
            }
        }
        cachedPair = generateKeyPair(false);
        return cachedPair;
    }

    private static KeyPair generateKeyPair(boolean strongBox) throws Exception {
        KeyPairGenerator kpg = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
        KeyGenParameterSpec.Builder builder = new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_SIGN)
            .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
            .setDigests(KeyProperties.DIGEST_SHA256);
        if (Build.VERSION.SDK_INT >= 28 && strongBox) {
            builder.setIsStrongBoxBacked(true);
        }
        kpg.initialize(builder.build());
        return kpg.generateKeyPair();
    }

    String publicJwkJson() {
        try {
            ECPublicKey pub = (ECPublicKey) ensureKeyPair().getPublic();
            byte[] x = toFixed32(pub.getW().getAffineX());
            byte[] y = toFixed32(pub.getW().getAffineY());
            JSONObject obj = new JSONObject();
            obj.put("crv", "P-256");
            obj.put("kty", "EC");
            obj.put("x", b64Url(x));
            obj.put("y", b64Url(y));
            return obj.toString();
        } catch (Throwable error) {
            return "";
        }
    }

    String thumbprint() {
        try {
            ECPublicKey pub = (ECPublicKey) ensureKeyPair().getPublic();
            String canonical = "{\"crv\":\"P-256\",\"kty\":\"EC\",\"x\":\"" + b64Url(toFixed32(pub.getW().getAffineX()))
                + "\",\"y\":\"" + b64Url(toFixed32(pub.getW().getAffineY())) + "\"}";
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(canonical.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(32);
            for (int i = 0; i < 16; i++) {
                hex.append(Character.forDigit((hash[i] >>> 4) & 0xf, 16));
                hex.append(Character.forDigit(hash[i] & 0xf, 16));
            }
            return hex.toString();
        } catch (Throwable error) {
            return "";
        }
    }

    String signProofForBody(String method, String pathWithQuery, String rawBody) {
        try {
            byte[] raw = (rawBody != null ? rawBody : "").getBytes(StandardCharsets.UTF_8);
            byte[] bh = MessageDigest.getInstance("SHA-256").digest(raw);
            return signProof(method, pathWithQuery, b64Url(bh));
        } catch (Throwable error) {
            return "";
        }
    }

    String signProof(String method, String pathWithQuery, String bodySha256B64Url) {
        if (method == null || pathWithQuery == null || bodySha256B64Url == null) return "";
        try {
            KeyPair kp = ensureKeyPair();
            byte[] jtiBytes = new byte[18];
            rng.nextBytes(jtiBytes);
            JSONObject payload = new JSONObject();
            payload.put("ts", System.currentTimeMillis());
            payload.put("jti", b64Url(jtiBytes));
            payload.put("m", method.toUpperCase(java.util.Locale.ROOT));
            payload.put("p", pathWithQuery);
            payload.put("bh", bodySha256B64Url);

            String payloadB64 = b64Url(payload.toString().getBytes(StandardCharsets.UTF_8));
            Signature signer = Signature.getInstance("SHA256withECDSA");
            signer.initSign(kp.getPrivate());
            signer.update(payloadB64.getBytes(StandardCharsets.UTF_8));
            byte[] derSig = signer.sign();
            byte[] p1363 = derToP1363(derSig);
            return payloadB64 + "." + b64Url(p1363);
        } catch (Throwable error) {
            return "";
        }
    }

    synchronized void wipeKey() {
        cachedPair = null;
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias(KEY_ALIAS)) ks.deleteEntry(KEY_ALIAS);
        } catch (Throwable ignored) {}
    }

    private static byte[] toFixed32(BigInteger value) {
        byte[] raw = value.toByteArray();
        byte[] out = new byte[32];
        if (raw.length == 32) return raw;
        if (raw.length > 32) {
            System.arraycopy(raw, raw.length - 32, out, 0, 32);
        } else {
            System.arraycopy(raw, 0, out, 32 - raw.length, raw.length);
        }
        return out;
    }

    private static byte[] derToP1363(byte[] der) {
        if (der == null || der.length < 8 || der[0] != 0x30) {
            throw new IllegalArgumentException("Invalid ECDSA DER signature");
        }
        int offset = (der[1] & 0x80) != 0 ? (2 + (der[1] & 0x7f)) : 2;
        if (offset >= der.length || der[offset] != 0x02) throw new IllegalArgumentException("Invalid R tag");
        int rLen = der[offset + 1] & 0xff;
        int rOff = offset + 2;
        int sTag = rOff + rLen;
        if (sTag + 2 >= der.length || der[sTag] != 0x02) throw new IllegalArgumentException("Invalid S tag");
        int sLen = der[sTag + 1] & 0xff;
        int sOff = sTag + 2;
        if (sOff + sLen > der.length) throw new IllegalArgumentException("Truncated DER signature");

        byte[] out = new byte[64];
        copyUnsignedCoord(der, rOff, rLen, out, 0);
        copyUnsignedCoord(der, sOff, sLen, out, 32);
        return out;
    }

    private static void copyUnsignedCoord(byte[] src, int off, int len, byte[] dst, int dstOff) {
        while (len > 0 && src[off] == 0) {
            off++;
            len--;
        }
        if (len > 32) throw new IllegalArgumentException("Coordinate too large");
        Arrays.fill(dst, dstOff, dstOff + 32, (byte) 0);
        System.arraycopy(src, off, dst, dstOff + (32 - len), len);
    }

    private static String b64Url(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    }
}
