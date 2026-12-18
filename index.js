// Entri aplikasi: daftarkan penangan widget Android dulu, baru Expo Router (urutan ini disyaratkan pustaka widget).
require('./src/features/widget').registerWidget();
require('expo-router/entry');
