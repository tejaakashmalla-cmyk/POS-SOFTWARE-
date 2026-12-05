"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const KEY_LENGTH = 32;

async function loadOrCreateDatabaseKey(
  userDataPath,
  databaseFile,
  safeStorage,
  isEncryptedDatabase
) {
  if (
    !safeStorage ||
    typeof safeStorage.isAsyncEncryptionAvailable !== "function" ||
    typeof safeStorage.encryptStringAsync !== "function" ||
    typeof safeStorage.decryptStringAsync !== "function"
  ) {
    throw new Error("Windows secure storage API is unavailable.");
  }

  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error("Windows secure storage is not available.");
  }

  fs.mkdirSync(userDataPath, { recursive: true });

  const keyFile = path.join(userDataPath, "sgv-pos.key");

  if (fs.existsSync(keyFile)) {
    const encryptedKey = fs.readFileSync(keyFile);
    const decrypted = await safeStorage.decryptStringAsync(encryptedKey);
    const keyText = decrypted.result;

    if (
      typeof keyText !== "string" ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(keyText)
    ) {
      throw new Error("Stored database key has an invalid format.");
    }

    const key = Buffer.from(keyText, "base64");

    if (
      key.length !== KEY_LENGTH ||
      key.toString("base64") !== keyText
    ) {
      throw new Error("Stored database key is invalid.");
    }

    return key;
  }

  if (fs.existsSync(databaseFile)) {
    const existingDatabase = fs.readFileSync(databaseFile);

    if (isEncryptedDatabase(existingDatabase)) {
      throw new Error(
        "The database is encrypted, but its protected key is missing. " +
        "The existing database has not been replaced."
      );
    }
  }

  const key = crypto.randomBytes(KEY_LENGTH);
  const encryptedKey = await safeStorage.encryptStringAsync(
    key.toString("base64")
  );

  const temporaryFile =
    `${keyFile}.${crypto.randomBytes(8).toString("hex")}.tmp`;

  try {
    fs.writeFileSync(temporaryFile, encryptedKey, { flag: "wx" });
    fs.renameSync(temporaryFile, keyFile);
  } catch (error) {
    try {
      if (fs.existsSync(temporaryFile)) {
        fs.unlinkSync(temporaryFile);
      }
    } catch {
      // Preserve the original error.
    }

    throw error;
  }

  return key;
}

module.exports = { loadOrCreateDatabaseKey };