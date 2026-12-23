// Learn more https://docs.expo.io/guides/customizing-metro
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Folder server/ dan output/ (video iklan) punya node_modules sendiri dan bukan bagian dari bundle aplikasi.
const output = path.join(__dirname, 'output').replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
config.resolver.blockList = [/[\\/]server[\\/].*/, new RegExp(`^${output}[\\\\/].*`)];

module.exports = config;
