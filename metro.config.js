// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Folder server/ punya node_modules sendiri dan bukan bagian dari bundle aplikasi.
config.resolver.blockList = [/[\\/]server[\\/].*/];

module.exports = config;
