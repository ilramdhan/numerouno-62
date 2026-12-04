/** All HUD text in one table (the localisation seam; no i18n system exists yet, M1-E4-S05+). Indonesian first, per the brand. */
export const STR = {
  you: 'Kamu', seat: (n: number) => `Pemain ${n}`, cards: (n: number) => `${n} kartu`, ticker: (n: number) => `+${n} kartu`,
  yourTurn: 'Giliranmu', turnOf: (n: string) => `Giliran ${n}`, roundOver: 'Ronde selesai',
  draw: 'Ambil', pass: 'Lewati', mercy: 'Mercy', out: 'Keluar', called: 'AMPUN!', offender: 'Lupa AMPUN',
  ampun: 'AMPUN!', ampunDisabled: 'AMPUN! belum bisa', catch: 'TANGKAP!',
  stackTitle: (n: number) => `Tumpukan +${n}`, stackHint: (victim: string) => `balas / ambil, ${victim}`,
  pickColor: 'Pilih warna', pickDiscard: 'Warna yang dibuang', pickTarget: 'Pilih lawan', pickTop: 'Kartu teratas', cancel: 'Batal',
  wins: (n: string) => `${n} menang!`, hand: 'Kartu di tanganmu', mercyOf: (c: number, l: number) => `Mercy ${c} dari ${l}`,
  colour: { red: 'Bara', yellow: 'Kunyit', green: 'Daun', blue: 'Laut' } as Record<string, string>,
} as const;
