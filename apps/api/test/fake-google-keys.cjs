// Preloaded only by google-auth.test.cjs: replaces Google's signing keys with the test key pair.
const Module = require('node:module');
const jose = require('jose');
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request !== 'jose') return load.call(this, request, ...rest);
  return { ...jose, createRemoteJWKSet: () => jose.createLocalJWKSet(JSON.parse(process.env.TEST_JWKS)) };
};
