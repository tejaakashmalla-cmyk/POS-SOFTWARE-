"use strict";

const crypto = require("node:crypto");

const MAGIC = Buffer.from("SGVDB001", "ascii");
const KEY_LENGTH = 32;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function isEncryptedDatabase(data) {
  return Buffer.isBuffer(data) &&
    data.length >= MAGIC.length &&
    data.subarray(0, MAGIC.length).equals(MAGIC);
}

function validateKey(key) {
  if (!Buffer.isBuffer(key) || key.length !== KEY_LENGTH) {
    throw new Error("Invalid SGV database encryption key.");
  }
}

function encryptDatabase(plaintext, key) {
  validateKey(key);

  if (!Buffer.isBuffer(plaintext)) {
    throw new Error("Database data must be a Buffer.");
  }

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  cipher.setAAD(MAGIC);

  const ciphertext = Buffer.concat([
    cipher.update(plaintext),
    cipher.final()
  ]);

  const tag = cipher.getAuthTag();

  return Buffer.concat([MAGIC, iv, tag, ciphertext]);
}

function decryptDatabase(encryptedData, key) {
  validateKey(key);

  if (!isEncryptedDatabase(encryptedData)) {
    throw new Error("The database file is not in SGV encrypted format.");
  }

  const minimumLength = MAGIC.length + IV_LENGTH + TAG_LENGTH;

  if (encryptedData.length < minimumLength) {
    throw new Error("The encrypted database file is incomplete.");
  }

  const ivStart = MAGIC.length;
  const tagStart = ivStart + IV_LENGTH;
  const ciphertextStart = tagStart + TAG_LENGTH;

  const iv = encryptedData.subarray(ivStart, tagStart);
  const tag = encryptedData.subarray(tagStart, ciphertextStart);
  const ciphertext = encryptedData.subarray(ciphertextStart);

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);

  decipher.setAAD(MAGIC);
  decipher.setAuthTag(tag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final()
  ]);
}

module.exports = {
  isEncryptedDatabase,
  encryptDatabase,
  decryptDatabase
};