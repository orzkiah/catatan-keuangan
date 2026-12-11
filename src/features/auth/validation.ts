// Validasi di sisi aplikasi (server tetap memvalidasi ulang dengan aturan yang sama).

export function validateEmail(v: string): string | null {
  if (!v.trim()) return 'Email wajib diisi.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) return 'Format email tidak valid.';
  return null;
}

export function validatePassword(v: string): string | null {
  if (!v) return 'Password wajib diisi.';
  if (v.length < 8) return 'Password minimal 8 karakter.';
  if (!/[A-Za-z]/.test(v)) return 'Password harus mengandung huruf.';
  if (!/[0-9]/.test(v)) return 'Password harus mengandung angka.';
  return null;
}

export function passwordChecks(v: string) {
  return [
    { label: 'Minimal 8 karakter', ok: v.length >= 8 },
    { label: 'Mengandung huruf', ok: /[A-Za-z]/.test(v) },
    { label: 'Mengandung angka', ok: /[0-9]/.test(v) },
  ];
}
