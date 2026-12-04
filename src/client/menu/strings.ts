/** Menu text in one table (the localisation seam, like hud/strings.ts). Indonesian first, per the brand. */
export const MSTR = {
  title: 'NumeroUno +62', pick: 'Pilih mode', start: 'Main', back: 'Kembali', settings: 'Pengaturan', reset: 'Kembalikan bawaan',
  deckTypes: 'Jenis kartu', perColour: 'jumlah per warna / total', defaultIs: (d: string) => `bawaan: ${d}`,
  summaryInvalid: (n: number) => `${n} isian belum benar. Perbaiki dulu sebelum main.`, summaryOk: 'Semua isian benar.',
  rangeInt: (a: number, b: number) => `Harus bilangan bulat ${a}–${b}`, oneOf: (v: string) => `Pilih salah satu: ${v}`, notBool: 'Harus ya atau tidak',
  count: 'Harus bilangan bulat 0–12', deckSmall: (n: number) => `Dek hanya ${n} kartu, minimal 40`, noNumber: 'Dek butuh minimal satu kartu angka',
  motion: 'Gerak', muted: 'Bisukan suara', players: 'Jumlah pemain', botMix: 'Bot lawan',
  motionOpt: { auto: 'Ikuti perangkat', normal: 'Normal', fast: 'Cepat', reduced: 'Dikurangi' } as Record<string, string>,
  botOpt: { mix: 'Campur', santai: 'Santai', lihai: 'Lihai', kejam: 'Kejam' } as Record<string, string>,
  arena: 'Arena', arenaOpt: { warung: 'Warung Kopi', pasarmalam: 'Pasar Malam' } as Record<string, string>,
  yes: 'Ya', no: 'Tidak',
  groups: { deck: 'Dek', mercy: 'Mercy', timing: 'Waktu', scoring: 'Skor', rules: 'Aturan' } as Record<string, string>,
  modes: {
    normal: ['Normal', 'Klasik, tanpa ampun-ampunan.'], noMercy: ['No Mercy', 'Tumpuk +kartu sampai ada yang tereliminasi.'],
    expansion: ['No Mercy + Ekspansi', 'Lebih banyak kartu sakti, lebih sadis.'], allWild: ['All Wild', 'Semua kartu liar, semua kacau.'],
    custom: ['Kustom', 'Atur sendiri semua aturan mainnya.'],
  } as Record<string, [string, string]>,
  knobs: {
    mode: 'Mode', players: 'Pemain', handSize: 'Kartu awal', stackingMode: 'Cara menumpuk', mercyEnabled: 'Mercy aktif', mercyLimit: 'Batas Mercy',
    mercyBonus: 'Bonus Mercy', mercyHandReturns: 'Kartu kembali saat Mercy', sevenZeroEnabled: 'Aturan 7 dan 0', sevenSwapMandatory: '7 wajib tukar',
    drawRule: 'Aturan ambil kartu', mustPlayDrawn: 'Wajib main kartu hasil ambil', turnTimerSec: 'Waktu giliran (detik)', catchWindowSec: 'Jendela tangkap (detik)',
    callPenalty: 'Denda lupa AMPUN', actionPointValue: 'Nilai kartu aksi', baseTarget: 'Target skor', coinsEnabled: 'Koin aktif',
    startCardBehavior: 'Kartu awal aksi', revDraw4TwoPlayer: 'Balik+4 dua pemain', discardAllTop: 'Buang Semua: teratas', disconnectGraceSec: 'Toleransi putus (detik)',
  } as Record<string, string>,
} as const;
