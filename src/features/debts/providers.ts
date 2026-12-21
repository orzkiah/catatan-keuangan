/** Paylater & kredit yang umum di Indonesia. id disimpan di server, label untuk tampilan. */
export const PROVIDERS = [
  { id: 'shopee-paylater', label: 'Shopee PayLater' },
  { id: 'gopaylater', label: 'GoPayLater' },
  { id: 'kredivo', label: 'Kredivo' },
  { id: 'akulaku', label: 'Akulaku' },
  { id: 'traveloka-paylater', label: 'Traveloka PayLater' },
  { id: 'kartu-kredit', label: 'Kartu kredit' },
  { id: 'leasing', label: 'Leasing / kredit kendaraan' },
] as const;

export const providerLabel = (id: string | null) => PROVIDERS.find((p) => p.id === id)?.label ?? null;
