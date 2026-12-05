"use strict";

const fs = require("node:fs");
const path = require("node:path");
const licenseTools = require("./license");

function createActivationManager(app, safeStorage) {
  const licenseFile = path.join(
    app.getPath("userData"),
    "activation.dat"
  );

  let machineFingerprint = null;
  let currentLicense = null;

  function getFingerprint() {
    if (!machineFingerprint) {
      machineFingerprint = licenseTools.getMachineFingerprint();
    }
    return machineFingerprint;
  }

  async function ensureEncryptionAvailable() {
    if (
      !safeStorage ||
      typeof safeStorage.isAsyncEncryptionAvailable !== "function" ||
      typeof safeStorage.encryptStringAsync !== "function" ||
      typeof safeStorage.decryptStringAsync !== "function"
    ) {
      throw new Error("Windows secure storage is unavailable.");
    }

    const available = await safeStorage.isAsyncEncryptionAvailable();

    if (!available) {
      throw new Error("Windows encryption is not available.");
    }
  }

  async function getStatus() {
    const fingerprint = getFingerprint();

    if (!fs.existsSync(licenseFile)) {
      currentLicense = null;

      return {
        activated: false,
        machineFingerprint: fingerprint,
        message: "This installation has not been activated."
      };
    }

    try {
      await ensureEncryptionAvailable();

      const encrypted = fs.readFileSync(licenseFile);
      const decrypted = await safeStorage.decryptStringAsync(encrypted);

      const verification = licenseTools.verifyLicenseToken(
        decrypted.result,
        fingerprint
      );

      if (!verification.valid) {
        currentLicense = null;

        return {
          activated: false,
          machineFingerprint: fingerprint,
          message: verification.reason
        };
      }

      currentLicense = verification.license;

      return {
        activated: true,
        machineFingerprint: fingerprint,
        license: currentLicense
      };
    } catch {
      currentLicense = null;

      return {
        activated: false,
        machineFingerprint: fingerprint,
        message: "Saved activation could not be verified."
      };
    }
  }

  async function activate(token) {
    if (typeof token !== "string" || !token.trim()) {
      return {
        success: false,
        message: "Enter your activation license."
      };
    }

    const fingerprint = getFingerprint();
    const verification = licenseTools.verifyLicenseToken(
      token.trim(),
      fingerprint
    );

    if (!verification.valid) {
      return {
        success: false,
        message: verification.reason
      };
    }

    try {
      await ensureEncryptionAvailable();

      fs.mkdirSync(path.dirname(licenseFile), { recursive: true });

      const encrypted = await safeStorage.encryptStringAsync(token.trim());
      const temporaryFile = `${licenseFile}.tmp`;

      fs.writeFileSync(temporaryFile, encrypted);

      try {
        fs.renameSync(temporaryFile, licenseFile);
      } catch (error) {
        if (error.code === "EEXIST" || error.code === "EPERM") {
          fs.copyFileSync(temporaryFile, licenseFile);
          fs.unlinkSync(temporaryFile);
        } else {
          throw error;
        }
      }

      currentLicense = verification.license;

      return {
        success: true,
        license: currentLicense
      };
    } catch {
      currentLicense = null;

      return {
        success: false,
        message: "Activation could not be securely saved on this computer."
      };
    }
  }

  function isActivated() {
    return currentLicense !== null;
  }

  return {
    getStatus,
    activate,
    isActivated
  };
}

module.exports = { createActivationManager };