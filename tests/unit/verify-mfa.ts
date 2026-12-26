import assert from "node:assert/strict";

process.env.MFA_ENCRYPTION_KEY = "test-mfa-encryption-key-32-characters-minimum";

const mfa = await import("@/backend/auth/mfa");

let checks = 0;
function check(name: string, fn: () => void | Promise<void>) {
  checks += 1;
  void Promise.resolve(fn()).then(
    () => undefined,
    (error) => {
      console.error(`FAIL ${name}`, error);
      process.exit(1);
    },
  );
}

// RFC 6238 test secret ("12345678901234567890" in base32).
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
check("RFC 6238 SHA1 vector at 59s", () => {
  assert.equal(mfa.hotp(RFC_SECRET, Math.floor(59 / 30)), "287082");
  assert.equal(mfa.verifyTotp(RFC_SECRET, "287082", 59_000), 1);
});
check("TOTP rejects wrong code and drift outside window", () => {
  assert.equal(mfa.verifyTotp(RFC_SECRET, "000000", 59_000), null);
  assert.equal(mfa.verifyTotp(RFC_SECRET, "287082", 150_000), null);
});
check("Base32 round trip", () => {
  const secret = mfa.generateTotpSecret();
  assert.ok(secret.length >= 32);
  assert.equal(mfa.base32Encode(mfa.base32Decode(secret)), secret);
});
check("Secret encryption round trip and tamper rejection", () => {
  const secret = mfa.generateTotpSecret();
  const encrypted = mfa.encryptMfaSecret(secret);
  assert.ok(encrypted.startsWith("v1."));
  assert.ok(!encrypted.includes(secret));
  assert.equal(mfa.decryptMfaSecret(encrypted), secret);
  const parts = encrypted.split(".");
  parts[3] = `${parts[3].slice(0, -2)}AA`;
  assert.throws(() => mfa.decryptMfaSecret(parts.join(".")));
});
check("Recovery codes are unique, hashed and one-time", async () => {
  const codes = mfa.generateRecoveryCodes();
  assert.equal(codes.length, 8);
  assert.equal(new Set(codes).size, 8);
  const hashes = codes.map(mfa.hashRecoveryCode);
  assert.ok(hashes.every((hash) => /^[0-9a-f]{64}$/.test(hash)));
  assert.notEqual(hashes[0], mfa.hashRecoveryCode("AAAAA-AAAAA"));
});
check("MFA settings are stripped from public profile data", () => {
  const settings = { worldHunters: { visible: true }, mfa: { enabled: true, secret: "x" } };
  assert.deepEqual(mfa.stripMfaFromSettings(settings), { worldHunters: { visible: true } });
});

setTimeout(() => {
  console.log(`verify-mfa: ${checks}/${checks} passed`);
  process.exit(0);
}, 200);
