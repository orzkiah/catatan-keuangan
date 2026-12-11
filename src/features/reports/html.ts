// HTML laporan untuk PDF & cetak. Grafik digambar sebagai SVG statis agar ikut tercetak.
import { formatDMY, formatLong, todayJakarta } from '@shared/dates';
import { formatRupiah, withAmountsShown } from '@shared/money';
import type { Report, ReportChart } from '@/lib/types';
import { changeTone, formatValue } from './format';

const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function chartSvg(c: ReportChart): string {
  const W = 680;
  const H = 200;
  if (c.kind === 'donut') {
    const total = c.items.reduce((s, i) => s + i.value, 0);
    if (!total) return '';
    let a = -Math.PI / 2;
    const R = 80;
    const r = 50;
    const arcs = c.items
      .map((i) => {
        const sweep = (i.value / total) * Math.PI * 2;
        const a2 = a + Math.min(sweep, Math.PI * 2 - 0.0001);
        const large = sweep > Math.PI ? 1 : 0;
        const p = (rad: number, ang: number) => `${100 + rad * Math.cos(ang)},${100 + rad * Math.sin(ang)}`;
        const d = `M${p(R, a)} A${R},${R} 0 ${large} 1 ${p(R, a2)} L${p(r, a2)} A${r},${r} 0 ${large} 0 ${p(r, a)} Z`;
        a = a2;
        return `<path d="${d}" fill="${esc(i.color)}"/>`;
      })
      .join('');
    const legend = c.items
      .map(
        (i, k) =>
          `<g transform="translate(230,${20 + k * 22})"><rect width="10" height="10" rx="2" fill="${esc(i.color)}"/><text x="16" y="9" font-size="11">${esc(i.label)} · ${esc(formatRupiah(i.value))} (${Math.round((i.value / total) * 1000) / 10}%)</text></g>`,
      )
      .join('');
    return `<svg viewBox="0 0 ${W} ${Math.max(H, 30 + c.items.length * 22)}" width="100%">${arcs}${legend}</svg>`;
  }
  if (c.kind === 'line') {
    if (!c.points.length) return '';
    const vals = c.points.map((p) => p.value);
    const min = Math.min(...vals, 0);
    const max = Math.max(...vals, 1);
    const x = (i: number) => 40 + (i / Math.max(1, c.points.length - 1)) * (W - 60);
    const y = (v: number) => 15 + (1 - (v - min) / (max - min || 1)) * (H - 45);
    const d = c.points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
    const labels = c.points
      .map((p, i) => (i % Math.ceil(c.points.length / 8) === 0 ? `<text x="${x(i)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5E6680">${esc(p.label)}</text>` : ''))
      .join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%"><path d="${d}" fill="none" stroke="#2D4BFF" stroke-width="2.5"/>${labels}</svg>`;
  }
  if (!c.points.length) return '';
  const max = Math.max(1, ...c.points.flatMap((p) => p.values));
  const groupW = (W - 40) / c.points.length;
  const barW = Math.max(3, Math.min(28, (groupW - 8) / c.series.length));
  const bars = c.points
    .map((p, i) =>
      p.values
        .map((v, k) => {
          const h = (v / max) * (H - 45);
          const bx = 30 + i * groupW + (groupW - barW * c.series.length) / 2 + k * barW;
          return `<rect x="${bx}" y="${H - 28 - h}" width="${barW - 1}" height="${h}" rx="2" fill="${esc(c.series[k]!.color)}"/>`;
        })
        .join(''),
    )
    .join('');
  const step = Math.ceil(c.points.length / 12);
  const labels = c.points
    .map((p, i) => (i % step === 0 ? `<text x="${30 + i * groupW + groupW / 2}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#5E6680">${esc(p.label)}</text>` : ''))
    .join('');
  const legend = c.series.map((s, k) => `<g transform="translate(${30 + k * 130},2)"><rect width="10" height="10" rx="2" fill="${esc(s.color)}"/><text x="16" y="9" font-size="11">${esc(s.label)}</text></g>`).join('');
  return `<svg viewBox="0 -14 ${W} ${H + 14}" width="100%">${legend}${bars}${labels}</svg>`;
}

/** Berkas PDF/cetak selalu berisi nominal asli, walau mode sembunyikan nominal aktif di layar. */
export function reportHtml(r: Report, filtersLabel: string, userName?: string): string {
  return withAmountsShown(() => buildReportHtml(r, filtersLabel, userName));
}

function buildReportHtml(r: Report, filtersLabel: string, userName?: string) {
  const summary = r.summary
    .map((s) => {
      const ch =
        s.changePct !== undefined && s.changePct !== null
          ? `<div class="chg ${changeTone(s.key, s.changePct)}">${s.changePct > 0 ? '▲' : s.changePct < 0 ? '▼' : '•'} ${esc(formatValue(s.changePct, 'change'))} vs periode lalu</div>`
          : '';
      return `<div class="card"><div class="lbl">${esc(s.label)}</div><div class="val">${esc(formatValue(s.value, s.format))}</div>${s.hint ? `<div class="hint">${esc(s.hint)}</div>` : ''}${ch}</div>`;
    })
    .join('');
  const t = r.table;
  const table = t
    ? `<h2>${esc(t.title)}</h2><table><thead><tr>${t.columns.map((c) => `<th class="${c.align === 'right' ? 'r' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${t.rows
        .map((row) => `<tr>${t.columns.map((c) => `<td class="${c.align === 'right' ? 'r' : ''}">${esc(formatValue(row[c.key], c.format))}</td>`).join('')}</tr>`)
        .join('')}${t.totals ? `<tr class="tot">${t.columns.map((c) => `<td class="${c.align === 'right' ? 'r' : ''}">${esc(formatValue(t.totals![c.key], c.format))}</td>`).join('')}</tr>` : ''}</tbody></table>`
    : '';
  const txs = r.transactions?.length
    ? `<h2>Detail transaksi (${r.transactions.length}${r.transactionsTruncated ? '+, dipotong' : ''})</h2><table><thead><tr><th>Tanggal</th><th>Nama</th><th>Kategori</th><th>Akun</th><th class="r">Nominal</th></tr></thead><tbody>${r.transactions
        .map(
          (x) =>
            `<tr><td>${esc(formatDMY(x.date))}</td><td>${esc(x.name)}</td><td>${esc(x.type === 'TRANSFER' ? 'Transfer' : (x.category?.name ?? '–'))}</td><td>${esc(x.account.name)}${x.toAccount ? ` → ${esc(x.toAccount.name)}` : ''}</td><td class="r ${x.type === 'INCOME' ? 'income' : x.type === 'EXPENSE' ? 'expense' : ''}">${x.type === 'INCOME' ? '+' : x.type === 'EXPENSE' ? '−' : ''}${esc(formatRupiah(x.amount))}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : '';
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>${esc(r.title)}</title><style>
  @page { margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #0E1430; font-size: 11px; margin: 0; }
  .head { background: #2D4BFF; color: #fff; border-radius: 14px; padding: 16px 20px; display: flex; justify-content: space-between; align-items: flex-end; }
  .head h1 { margin: 0; font-size: 20px; } .head .sub { opacity: .85; margin-top: 4px; }
  .brand { font-weight: 800; font-size: 14px; letter-spacing: .5px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 14px 0; }
  .card { border: 1px solid #E3E7F0; border-radius: 10px; padding: 10px; break-inside: avoid; }
  .lbl { color: #5E6680; font-size: 10px; } .val { font-weight: 800; font-size: 14px; margin-top: 3px; }
  .hint { color: #8A91A8; font-size: 9.5px; margin-top: 2px; } .chg { font-size: 9.5px; margin-top: 3px; font-weight: 600; }
  .income { color: #139A4B; } .expense { color: #D92D3A; } .neutral { color: #5E6680; }
  h2 { font-size: 13px; margin: 18px 0 6px; }
  table { width: 100%; border-collapse: collapse; } th { background: #F1F3F9; text-align: left; font-size: 10px; color: #5E6680; padding: 6px; }
  td { border-bottom: 1px solid #EEF0F5; padding: 5px 6px; } .r { text-align: right; white-space: nowrap; }
  tr.tot td { font-weight: 800; border-top: 2px solid #0E1430; } tr { break-inside: avoid; }
  .chart { border: 1px solid #E3E7F0; border-radius: 10px; padding: 10px; }
  .foot { margin-top: 18px; color: #8A91A8; font-size: 9px; }
</style></head><body>
<div class="head"><div><h1>${esc(r.title)}</h1><div class="sub">${esc(r.period.label)}${r.previousPeriod ? ` · dibandingkan ${esc(r.previousPeriod.label)}` : ''}</div>${filtersLabel ? `<div class="sub">${esc(filtersLabel)}</div>` : ''}</div><div class="brand">RUPIALOG</div></div>
<div class="grid">${summary}</div>
${r.chart ? `<div class="chart">${chartSvg(r.chart)}</div>` : ''}
${table}
${txs}
<div class="foot">Dibuat ${esc(formatLong(todayJakarta()))}${userName ? ` untuk ${esc(userName)}` : ''} · Hanya transaksi berstatus selesai yang dihitung; transfer antar-akun tidak dihitung sebagai pemasukan/pengeluaran.</div>
</body></html>`;
}
