"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const PRODUCT_CODE = "SGV-POS";
const PUBLIC_KEY_PATH = path.join(__dirname, "license-public.pem");

function getMachineFingerprint() {
  if (process.platform !== "win32") {
    throw new Error("SGV activation currently supports Windows only.");
  }

  const output = execFileSync(
    "reg.exe",
    [
      "query",
      "HKLM\\SOFTWARE\\Microsoft\\Cryptography",
      "/v",
      "MachineGuid"
    ],
    {
      encoding: "utf8",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    }
  );

  const match = output.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);

  if (!match || !match[1].trim()) {
    throw new Error("Could not read this computer's Windows machine ID.");
  }

  return crypto
    .createHash("sha256")
    .update(`${PRODUCT_CODE}:${match[1].trim().toLowerCase()}`, "utf8")
    .digest("hex")
    .toUpperCase()
    .slice(0, 32);
}

function verifyLicenseToken(token, expectedFingerprint) {
  try {
    if (
      typeof token !== "string" ||
      token.length === 0 ||
      token.length > 16384
    ) {
      return { valid: false, reason: "Invalid license format." };
    }

    const parts = token.trim().split(".");

    if (parts.length !== 2) {
      return { valid: false, reason: "Invalid license format." };
    }

    const [encodedPayload, encodedSignature] = parts;

    if (
      !/^[A-Za-z0-9_-]+$/.test(encodedPayload) ||
      !/^[A-Za-z0-9_-]+$/.test(encodedSignature)
    ) {
      return { valid: false, reason: "Invalid license encoding." };
    }

    const payloadBytes = Buffer.from(encodedPayload, "base64url");
    const signature = Buffer.from(encodedSignature, "base64url");

    if (
      payloadBytes.toString("base64url") !== encodedPayload ||
      signature.toString("base64url") !== encodedSignature
    ) {
      return { valid: false, reason: "Invalid license encoding." };
    }

    const publicKey = crypto.createPublicKey(
      fs.readFileSync(PUBLIC_KEY_PATH)
    );

    const signatureValid = crypto.verify(
      null,
      Buffer.from(encodedPayload, "utf8"),
      publicKey,
      signature
    );

    if (!signatureValid) {
      return { valid: false, reason: "License signature is invalid." };
    }

    const payload = JSON.parse(payloadBytes.toString("utf8"));

    if (
      !payload ||
      payload.v !== 1 ||
      payload.product !== PRODUCT_CODE ||
      typeof payload.machineId !== "string" ||
      typeof payload.licenseId !== "string" ||
      !payload.licenseId.trim() ||
      typeof payload.customer !== "string" ||
      !payload.customer.trim() ||
      typeof payload.issuedAt !== "string" ||
      !Number.isFinite(Date.parse(payload.issuedAt))
    ) {
      return { valid: false, reason: "License information is incomplete." };
    }

    if (payload.machineId !== expectedFingerprint) {
      return {
        valid: false,
        reason: "This license belongs to a different computer."
      };
    }

    const issuedAtTime = Date.parse(payload.issuedAt);
    const expiresAtTime = Date.parse(payload.expiresAt);

    if (
      typeof payload.expiresAt !== "string" ||
      !Number.isFinite(expiresAtTime)
    ) {
      return { valid: false, reason: "A one-year expiry is required." };
    }

    const issueDate = new Date(issuedAtTime);
    const expiryYear = issueDate.getUTCFullYear() + 1;
    const expiryMonth = issueDate.getUTCMonth();
    const expiryLastDay = new Date(
      Date.UTC(expiryYear, expiryMonth + 1, 0)
    ).getUTCDate();

    const expectedExpiry = Date.UTC(
      expiryYear,
      expiryMonth,
      Math.min(issueDate.getUTCDate(), expiryLastDay),
      issueDate.getUTCHours(),
      issueDate.getUTCMinutes(),
      issueDate.getUTCSeconds(),
      issueDate.getUTCMilliseconds()
    );

    if (expiresAtTime !== expectedExpiry) {
      return {
        valid: false,
        reason: "License must expire exactly one calendar year after issue."
      };
    }

    if (Date.now() >= expiresAtTime) {
      return { valid: false, reason: "This license has expired." };
    }

    return {
      valid: true,
      license: {
        licenseId: payload.licenseId,
        customer: payload.customer,
        issuedAt: payload.issuedAt,
        expiresAt: payload.expiresAt
      }
    };
  } catch {
    return { valid: false, reason: "License verification failed." };
  }
}

module.exports = {
  getMachineFingerprint,
  verifyLicenseToken
};