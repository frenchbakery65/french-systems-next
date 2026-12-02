/** Port dari GajiTest, GajiUpahHarianTest, JatahLiburTest (bagian gaji), dan RekapGajiTest. */
import { beforeEach, describe, expect, it } from 'vitest';
import { hitungSlip, hitungTotal, jamLembur, keteranganTelat, keteranganTidakMasuk, MANUAL_KOSONG, type AturanGaji, type KaryawanGaji, type Manual } from '@/lib/gaji/hitung';
import { baris, judulPeriode, periksa, selTotal, susun, total, LABEL_TOTAL } from '@/lib/gaji/rekap';
import type { KaryawanAbsen } from '@/lib/absensi/tipe';
import { tambahHari } from '@/lib/tanggal';
import { Dunia } from './bantu';

const ATURAN: AturanGaji = {
  tanggalTutupBuku: 29, liburNasionalKurangiJatah: false, hariPerBulan: 30, jamKerjaPerHari: 9, metodePotonganTelat: 'per_jam',
  potonganTelatPerKali: 2500, telatMinimalMenit: 60, telatPembulatanMenit: 60, potonganAlpaPerHari: 0, lemburOtomatis: true,
  lemburMinimalMenit: 60, lemburPembulatanMenit: 60, uangMakan: 0, potonganLupaFinger: 0, prorataGajiPokok: true, mulaiPakai: null,
};

const gajiK = (k: KaryawanAbsen, lain: Partial<KaryawanGaji> = {}): KaryawanGaji =>
  Object.assign(k, { jabatan: null, tarifLemburPerJam: 0, tunjanganLoyalitas: 0, ...lain });

function slip(w: Dunia, k: KaryawanGaji, mulai: string, selesai: string, aturan: Partial<AturanGaji> = {}, manual: Partial<Manual> = {}) {
  const a = { ...ATURAN, ...aturan };
  w.aturan = a;
  const r = w.hitung(mulai, selesai, k, true).rekap()[0];
  return hitungSlip(k, r, { mulai, selesai, aturan: a, jadwal: w.hitung(mulai, mulai, k).data.jadwal, libur: w.libur }, { ...MANUAL_KOSONG, ...manual });
}

describe('slip contoh kertas (Rebecca, Kontrak)', () => {
  let w: Dunia;
  let k: KaryawanGaji;
  beforeEach(() => {
    w = new Dunia('2026-09-30 10:00:00');
    k = gajiK(w.tambah({ pin: '5005', nama: 'Rebecca R. Siburian', jenisPekerja: 'Kontrak', gajiPokok: 750000 }),
      { tarifLemburPerJam: 75000, tunjanganLoyalitas: 350000, jabatan: 'SPG_TOKO' });
    // Hadir semua hari kerja; satu hari telat; dua hari pulang jam 19:00 (lembur 2 jam)
    let no = 0;
    for (let d = '2026-08-30'; d <= '2026-09-29'; d = tambahHari(d, 1)) {
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (dow === 0 || dow === 6) continue;
      no++;
      w.log(k, `${d} ${no === 3 ? '08:10:00' : '07:50:00'}`, 0);
      w.log(k, `${d} ${[5, 10].includes(no) ? '19:00:00' : '17:02:00'}`, 1);
    }
  });

  it('angka sama dengan slip contoh', () => {
    const s = slip(w, k, '2026-08-30', '2026-09-29', { metodePotonganTelat: 'per_kali', uangMakan: 150000 },
      { tunjanganProfesi: 100000, bonus: 400000, potKasbon: 500000, potLain: 20000 });
    // 750.000 + profesi 100.000 + loyalitas 350.000 + makan 150.000 + lembur 4 × 75.000 + bonus 400.000
    expect([s.telat, jamLembur(s), s.upahLembur, s.tunjanganProfesi, s.tunjanganLoyalitas, s.uangMakan, s.totalPenerimaan])
      .toEqual([1, 4, 300000, 100000, 350000, 150000, 2050000]);
    // kasbon 500.000 + telat 2.500 + lain 20.000
    expect([s.potTelat, s.potAlpa, s.totalPotongan, s.gajiBersih]).toEqual([2500, 0, 522500, 1527500]);
  });

  it('jam lembur manual menimpa otomatis', () => {
    const s = slip(w, k, '2026-08-30', '2026-09-29', {}, { bonus: 400000, jamLemburManual: 1.5 });
    expect([s.bonus, jamLembur(s), s.upahLembur]).toEqual([400000, 1.5, 112500]);
  });

  it('uang makan sama rata untuk semua jenis pekerja, tidak tergantung hari hadir', () => {
    for (const jenis of ['Harian', 'Kontrak', 'Magang']) {
      k.jenisPekerja = jenis;
      expect(slip(w, k, '2026-08-30', '2026-09-29', { uangMakan: 150000 }).uangMakan).toBe(150000);
    }
  });
});

describe('potongan tidak hadir, prorata harian', () => {
  it('potongan alpa (Kontrak) masuk pot. tidak masuk', () => {
    const w = new Dunia('2026-09-30 10:00:00');
    const k = gajiK(w.tambah({ jenisPekerja: 'Kontrak', gajiPokok: 750000 }));
    w.log(k, '2026-09-01 07:50:00'); w.log(k, '2026-09-01 17:00:00');
    const s = slip(w, k, '2026-08-30', '2026-09-29', { potonganAlpaPerHari: 25000 });
    expect(s.alpa).toBeGreaterThan(0);
    expect([s.potAlpa, s.totalPotongan]).toEqual([s.alpa * 25000, s.alpa * 25000]);
  });

  it('gaji pokok prorata menurut hari kerja, uang makan tetap penuh', () => {
    const w = new Dunia('2026-09-30 10:00:00');
    const k = gajiK(w.tambah({ jenisPekerja: 'Kontrak', gajiPokok: 750000, tanggalMasuk: '2026-09-15' }));
    w.log(k, '2026-09-15 07:50:00'); w.log(k, '2026-09-15 17:00:00');
    const s = slip(w, k, '2026-08-30', '2026-09-29', { uangMakan: 150000 });
    expect(s.gajiPokok).toBe(Math.round((750000 * 11) / 22)); // 15–29 Sep = 11 dari 22 hari kerja
    expect(s.uangMakan).toBe(150000);
    expect(s.catatanHitung).toContain('Gaji pokok prorata 11/22 hari kerja');
  });
});

describe('karyawan harian: periode dianggap 30 hari, gaji = (30 − tidak masuk) × upah harian', () => {
  const harian = (w: Dunia, lain: Partial<KaryawanAbsen> = {}) =>
    gajiK(w.tambah({ jenisPekerja: 'Harian', gajiPokok: 1_000_000, upahHarian: 0, shiftId: 4, tanggalMasuk: '2026-01-01', ...lain }));
  // periode 31 hari (30 Sep – 30 Okt): tetap dihitung 30 hari
  const M = '2026-09-30';
  const S = '2026-10-30';

  it('masuk penuh: tepat gaji pokok walau periode 31 hari', () => {
    const w = new Dunia('2026-10-31 10:00:00');
    const k = harian(w);
    w.masukSemua(k, M, S);
    const s = slip(w, k, M, S, { uangMakan: 150_000 });
    expect([s.hadir, s.alpa, s.gajiPokok, s.potAlpa, s.gajiBersih]).toEqual([31, 0, 1_000_000, 0, 1_150_000]);
  });

  it('tidak masuk 2 hari: gaji pokok 28 hari × 33.333, tanpa potongan terpisah', () => {
    const w = new Dunia('2026-10-31 10:00:00');
    const k = harian(w);
    w.masukSemua(k, M, S, ['2026-10-05', '2026-10-12']);
    const s = slip(w, k, M, S, { potonganAlpaPerHari: 25_000 });
    expect([s.hadir, s.alpa, s.upahHarian, s.gajiPokok, s.potAlpa, s.gajiBersih]).toEqual([29, 2, 33_333, 933_333, 0, 933_333]);
    expect(s.catatanHitung).toContain('Gaji harian 28 hari (30 hari − 2 tidak masuk) × Rp33.333');
    expect(keteranganTidakMasuk(s)).toBe('tidak masuk 2 hari');
  });

  it('tunjangan ikut dihitung: loyalitas & profesi sebesar hari dibayar', () => {
    const w = new Dunia('2026-10-31 10:00:00');
    const k = harian(w, { gajiPokok: 1_500_000 });
    k.tunjanganLoyalitas = 300_000;
    w.masukSemua(k, M, S, ['2026-10-05', '2026-10-12']); // tidak masuk 2 hari
    const s = slip(w, k, M, S, {}, { tunjanganProfesi: 600_000 });
    // upah harian = (1.500.000 + 600.000 + 300.000) ÷ 30 = 80.000
    expect([s.upahHarian, s.gajiPokok, s.tunjanganLoyalitas, s.tunjanganProfesi, s.potAlpa]).toEqual([80_000, 1_400_000, 280_000, 600_000, 40_000]);
    // yang diterima = 28 hari × 80.000
    expect(s.gajiPokok + s.tunjanganLoyalitas + s.tunjanganProfesi - s.potAlpa).toBe(28 * 80_000);
  });

  it('upah harian diisi sendiri: dibayar hari × upah harian', () => {
    const w = new Dunia('2026-10-31 10:00:00');
    const k = harian(w, { upahHarian: 60_000 });
    w.masukSemua(k, M, S, ['2026-10-05']);
    expect(slip(w, k, M, S).gajiPokok).toBe(29 * 60_000);
  });

  it('izin, sakit, cuti, libur di Jadwal shift tidak dibayar; dinas luar dibayar', () => {
    const w = new Dunia('2026-10-31 10:00:00');
    const k = harian(w, { gajiPokok: 1_500_000 });
    w.masukSemua(k, M, S, ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-06']);
    for (const [tgl, jenis] of [['2026-10-01', 'izin'], ['2026-10-02', 'sakit'], ['2026-10-03', 'cuti'], ['2026-10-04', 'dinas']]) {
      w.izin.push({ karyawanId: k.id, jenis, kurangiJatah: false, tanggalMulai: tgl, tanggalSelesai: tgl, keterangan: null });
    }
    w.jadwalKhusus.push({ karyawanId: k.id, tanggal: '2026-10-06', shiftId: null, libur: true });
    const s = slip(w, k, M, S);
    expect([s.alpa, s.gajiPokok, s.potAlpa]).toEqual([4, 1_300_000, 0]); // 26 hari × 50.000
  });

  it('tidak punya hari libur: Minggu & libur nasional hari kerja biasa, bukan lembur sehari penuh', () => {
    const w = new Dunia('2026-10-31 10:00:00');
    w.libur['2026-10-05'] = 'Libur contoh';
    const k = harian(w, { hariLiburMingguan: [0] }); // libur rutin diabaikan untuk harian
    w.masukSemua(k, '2026-10-04', '2026-10-05'); // Minggu + libur nasional
    const hari = w.hariRekap(k, '2026-10-04', '2026-10-05');
    expect([hari['2026-10-04'].status, hari['2026-10-05'].status]).toEqual(['hadir', 'hadir']);
    w.masukSemua(k, M, S);
    expect(jamLembur(slip(w, k, M, S))).toBe(0);
  });

  it('masuk di tengah periode: hari aktif − tidak masuk', () => {
    const w = new Dunia('2026-10-31 10:00:00');
    const k = harian(w, { gajiPokok: 1_500_000, tanggalMasuk: '2026-10-16' }); // aktif 15 hari
    w.masukSemua(k, '2026-10-16', S, ['2026-10-20']);
    const s = slip(w, k, M, S);
    expect([s.alpa, s.gajiPokok, s.potAlpa]).toEqual([1, 700_000, 0]); // 14 hari × 50.000
    expect(s.catatanHitung).toContain('Gaji harian 14 hari (15 hari − 1 tidak masuk) × Rp50.000');
  });
});

describe('lupa finger: scan masuk atau pulang tidak ada di mesin', () => {
  it('dipotong per hari, tetap walau dikoreksi; hari tanpa scan & pulang hari ini tidak dihitung', () => {
    const w = new Dunia('2026-09-10 10:00:00');
    const k = gajiK(w.tambah({ jenisPekerja: 'Bulanan', gajiPokok: 2_700_000, shiftId: 4 }));
    w.masukSemua(k, '2026-09-01', '2026-09-09', ['2026-09-02', '2026-09-03', '2026-09-04', '2026-09-08']);
    w.log(k, '2026-09-02 07:55', 0);                 // lupa scan pulang
    w.log(k, '2026-09-03 17:00', 1);                 // lupa scan masuk
    w.log(k, '2026-09-04 07:55', 0);                 // lupa pulang, lalu dikoreksi Admin → tetap dipotong
    w.koreksi.push({ karyawanId: k.id, tanggal: '2026-09-04', jamMasuk: null, jamPulang: '17:00:00', alasan: 'lupa' });
    // 8 Sep: tidak ada scan sama sekali → tidak masuk, bukan lupa finger
    w.log(k, '2026-09-10 07:55', 0);                 // hari ini, belum pulang → belum lupa
    const s = slip(w, k, '2026-09-01', '2026-09-10', { potonganLupaFinger: 5_000 });
    expect([s.lupaFinger, s.potFinger]).toEqual([3, 15_000]);
    expect(s.totalPotongan).toBe(s.potKasbon + s.potTelat + s.potAlpa + 15_000 + s.potLain);
    expect(s.catatanHitung).toContain('Lupa finger 3 hari × Rp5.000');
  });
});

describe('upah harian, telat sebulan, lembur per jam', () => {
  let w: Dunia;
  let k: KaryawanGaji;
  beforeEach(() => {
    w = new Dunia('2026-09-30 10:00:00');
    k = gajiK(w.tambah({ pin: '7', jenisPekerja: 'Bulanan', gajiPokok: 2700000, upahHarian: 90000, shiftId: 4 }));
  });
  const absen = (tgl: string, masuk: string, pulang = '17:02:00') => { w.log(k, `${tgl} ${masuk}`, 0); w.log(k, `${tgl} ${pulang}`, 1); };
  const s = (a: Partial<AturanGaji> = {}) => slip(w, k, '2026-08-30', '2026-09-29', a);

  it('telat dijumlah sebulan × upah per jam', () => {
    absen('2026-09-01', '08:30:00'); absen('2026-09-02', '09:30:00');
    const x = s();
    expect([x.upahHarian, x.upahPerJam, x.telat, x.menitTelat, x.menitTelatDipotong, x.potTelat]).toEqual([90000, 10000, 2, 120, 120, 20000]);
    expect(keteranganTelat(x)).toBe('telat 2 jam'); // slip hanya menulis total waktu, tanpa perkalian rupiah
  });

  it('telat di bawah batas tidak dipotong', () => {
    absen('2026-09-01', '08:20:00'); absen('2026-09-02', '08:25:00');
    const x = s();
    expect([x.menitTelat, x.menitTelatDipotong, x.potTelat]).toEqual([45, 0, 0]);
    expect(x.catatanHitung).toContain('Telat 45 mnt belum mencapai 1 jam, tidak dipotong');
    expect(keteranganTelat(x)).toBe('telat 45 mnt');
  });

  it('telat dibulatkan ke bawah per jam', () => {
    absen('2026-09-01', '10:40:00');
    expect([s().menitTelat, s().menitTelatDipotong, s().potTelat]).toEqual([160, 120, 20000]);
  });

  it('lembur pakai upah per jam jika tarif khusus kosong', () => {
    absen('2026-09-01', '07:50:00', '20:00:00');
    expect([jamLembur(s()), s().tarifLembur, s().upahLembur]).toEqual([3, 10000, 30000]);
    k.tarifLemburPerJam = 15000;
    expect(s().upahLembur).toBe(45000);
  });

  it('upah harian kosong = (gaji pokok + tunjangan) ÷ 30', () => {
    k.upahHarian = 0;
    const x = s();
    expect([x.upahHarian, x.upahPerJam]).toEqual([90000, 10000]);
    expect(x.catatanHitung).toContain('Upah harian (gaji pokok + tunj. profesi + tunj. loyalitas) ÷ 30 hari = 90.000');
  });

  it('upah harian dihitung per karyawan dari gaji pokok, loyalitas, dan profesi masing-masing', () => {
    const buat = (gajiPokok: number, loyalitas: number) =>
      gajiK(w.tambah({ jenisPekerja: 'Bulanan', gajiPokok, shiftId: 4 }), { tunjanganLoyalitas: loyalitas });
    const a = buat(1_500_000, 0);
    const b = buat(2_000_000, 500_000);
    const c = buat(1_200_000, 300_000);
    for (const x of [a, b, c]) w.masukSemua(x, '2026-08-30', '2026-09-29');
    const hasil = [[a, 0], [b, 400_000], [c, 900_000]].map(([x, profesi]) =>
      slip(w, x as KaryawanGaji, '2026-08-30', '2026-09-29', {}, { tunjanganProfesi: profesi as number }).upahHarian);
    // (1.500.000 + 0 + 0) ÷ 30, (2.000.000 + 400.000 + 500.000) ÷ 30, (1.200.000 + 900.000 + 300.000) ÷ 30
    expect(hasil).toEqual([50_000, 96_667, 80_000]);
  });

  it('contoh Yuli: (1.000.000 + 750.000 + 1.000.000) ÷ 30 = 91.667/hari; lembur & telat pakai upah itu ÷ 9 jam', () => {
    const y = gajiK(w.tambah({ jenisPekerja: 'Bulanan', gajiPokok: 1_000_000, shiftId: 4 }), { tunjanganLoyalitas: 1_000_000 });
    w.masukSemua(y, '2026-08-30', '2026-09-29', ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-07']); // libur 4, jatah 2
    w.log(y, '2026-09-07 09:00', 0); w.log(y, '2026-09-07 19:00', 1); // telat 1 jam, lembur 2 jam
    const x = slip(w, y, '2026-08-30', '2026-09-29', {}, { tunjanganProfesi: 750_000 });
    expect([x.upahHarian, x.upahPerJam, x.liburLebih, x.potAlpa]).toEqual([91_667, 10_185, 2, 183_334]);
    expect([x.tarifLembur, jamLembur(x), x.upahLembur]).toEqual([10_185, 2, 20_370]);
    // telat 1 jam × (2.750.000 ÷ 30 ÷ 9 = 10.185)
    expect([x.menitTelatDipotong, x.potTelat]).toEqual([60, 10_185]);
  });

  it('metode per kali', () => {
    absen('2026-09-01', '08:30:00'); absen('2026-09-02', '09:30:00');
    const x = s({ metodePotonganTelat: 'per_kali' });
    expect([x.telat, x.menitTelatDipotong, x.potTelat]).toEqual([2, 0, 5000]);
    expect(keteranganTelat(x)).toBe('telat 2 jam');
    expect(keteranganTelat({ telat: 3, menitTelat: 0 })).toBe('telat 3×'); // slip lama tanpa menit telat
  });
});

describe('gaji bulanan: jatah libur & dipukul rata 30 hari', () => {
  let w: Dunia;
  beforeEach(() => { w = new Dunia('2026-12-05 10:00:00'); });
  const bulanan = (lain: Partial<KaryawanAbsen> = {}) => gajiK(w.tambah({ jenisPekerja: 'Bulanan', gajiPokok: 2700000, shiftId: 4, ...lain }));

  it('tabel contoh periode 29/30/31 hari: gaji pokok utuh, potongan libur lebih', () => {
    const a = bulanan();
    const b = bulanan();
    const c = bulanan();
    w.masukSemua(a, '2026-09-01', '2026-11-29', ['2026-09-05', '2026-09-06', '2026-10-05', '2026-10-06', '2026-11-05', '2026-11-06']);
    w.masukSemua(b, '2026-09-01', '2026-10-31', ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-20', '2026-10-01', '2026-10-15', '2026-10-31']);
    w.masukSemua(c, '2026-09-01', '2026-09-30', ['2026-09-17']);
    const contoh: [KaryawanGaji, string, string, number, number, number, number][] = [
      [a, '2026-11-01', '2026-11-29', 29, 2, 0, 0],
      [a, '2026-09-01', '2026-09-30', 30, 2, 0, 0],
      [a, '2026-10-01', '2026-10-31', 31, 2, 0, 0],
      [c, '2026-09-01', '2026-09-30', 30, 1, 0, 0],
      [b, '2026-10-01', '2026-10-31', 31, 3, 1, 90000],
      [b, '2026-09-01', '2026-09-30', 30, 5, 3, 270000],
    ];
    for (const [k, m, sel, panjang, libur, lebih, potongan] of contoh) {
      const x = slip(w, k, m, sel);
      expect([x.panjangPeriode, x.liburTerpakai, x.liburLebih, x.potAlpa, x.gajiPokok, x.upahHarian], `${m} libur ${libur}`)
        .toEqual([panjang, libur, lebih, potongan, 2700000, 90000]);
      expect(x.gajiBersih).toBe(2700000 - potongan);
    }
    expect(slip(w, b, '2026-10-01', '2026-10-31').catatanHitung).toContain('Libur 3 hari, jatah 2 → dipotong 1 × Rp90.000');
    expect(keteranganTidakMasuk(slip(w, b, '2026-10-01', '2026-10-31'))).toBe('libur lebih 1 hari');
  });

  it('uang makan & tunjangan loyalitas tetap penuh walau libur lebih', () => {
    const k = bulanan();
    k.tunjanganLoyalitas = 200000;
    w.masukSemua(k, '2026-09-01', '2026-09-10');
    const x = slip(w, k, '2026-09-01', '2026-09-30', { uangMakan: 150000 });
    // upah harian = (2.700.000 + 200.000) ÷ 30 = 96.667
    expect([x.uangMakan, x.tunjanganLoyalitas, x.liburLebih, x.potAlpa]).toEqual([150000, 200000, 18, 18 * 96_667]);
    expect(x.gajiBersih).toBe(2700000 + 150000 + 200000 - 18 * 96_667);
  });

  it('prorata dipukul rata 30 hari (periode 29/30/31 hari)', () => {
    const g = (lain: Partial<KaryawanAbsen>, m: string, s: string) => slip(w, bulanan(lain), m, s);
    expect(g({ tanggalMasuk: '2026-10-17' }, '2026-10-01', '2026-10-31').gajiPokok).toBe(1350000);
    expect(g({ tanggalMasuk: '2026-10-17' }, '2026-10-01', '2026-10-31').catatanHitung).toContain('Gaji pokok prorata 15/30 hari');
    expect(g({ tanggalMasuk: '2027-02-13' }, '2027-01-30', '2027-02-27').gajiPokok).toBe(1350000);
    expect(g({ tanggalMasuk: '2026-10-02' }, '2026-10-01', '2026-10-31').gajiPokok).toBe(2700000);
    const penuh = g({}, '2026-10-01', '2026-10-31');
    expect([penuh.gajiPokok, (penuh.catatanHitung ?? '').includes('prorata')]).toEqual([2700000, false]);
    expect(g({ tanggalKeluar: '2026-09-10' }, '2026-09-01', '2026-09-30').gajiPokok).toBe(900000);
  });

  it('potongan libur dibatasi sebesar gaji pokok', () => {
    const k = bulanan({ gajiPokok: 300000, upahHarian: 50000 }); // lebih 28 hari × 50.000 > gaji pokok
    const x = slip(w, k, '2026-09-01', '2026-09-30'); // tidak pernah masuk
    expect([x.potAlpa, x.gajiBersih]).toEqual([300000, 0]);
    expect(x.catatanHitung).toContain('dibatasi sebesar gaji pokok');
  });
});

describe('rekap gaji seperti kertas', () => {
  const dasar = { ...MANUAL_KOSONG, departemen: null, jabatan: null, upahHarian: 0, upahPerJam: 0, hariKerja: 26, telat: 0, menitTelat: 0,
    menitTelatDipotong: 0, alpa: 0, izin: 0, panjangPeriode: 31, jatahLibur: 0, liburTerpakai: 0, liburLebih: 0, jamLemburOtomatis: 0,
    tarifLembur: 10000, uangMakan: 0, tunjanganLoyalitas: 0, potTelat: 0, potAlpa: 0, lupaFinger: 0, potFinger: 0, catatanHitung: null, jenisPekerja: 'Harian' };
  const buat = (pin: string, nama: string, lain: Record<string, number | string | null>) =>
    ({ ...hitungTotal({ ...dasar, pin, nama, hadir: 0, gajiPokok: 0, ...lain } as Parameters<typeof hitungTotal>[0]), id: Number(pin), karyawanId: Number(pin) });

  it('contoh RUM: 2.300.000 / 542.120 / 1.757.880, urut NIP numerik, bersih = gaji_bersih', () => {
    const rum = buat('12', 'Rum', { gajiPokok: 800000, jamLemburOtomatis: 30, tunjanganLoyalitas: 150000, uangMakan: 150000, tunjanganProfesi: 450000, bonus: 450000, potKasbon: 500000, potTelat: 42120, hadir: 26 });
    const zaki = buat('101', 'Zaki', { gajiPokok: 2700000, potAlpa: 90000, potLain: 125000, tunjanganProfesi: 75000, hadir: 27, alpa: 1 });
    const budi = buat('3', 'Budi', { gajiPokok: 1500000, uangMakan: 200000, potLain: 30000, hadir: 25 });
    const r = susun([rum, zaki, budi]);
    expect(r.karyawan.map((x) => x.slip.nama)).toEqual(['Budi', 'Rum', 'Zaki']);
    expect(total(baris(rum))).toEqual({ penerimaan: 2300000, potongan: 542120, bersih: 1757880 });
    for (const x of r.karyawan) expect([x.total.penerimaan, x.total.potongan, x.total.bersih]).toEqual([x.slip.totalPenerimaan, x.slip.totalPotongan, x.slip.gajiBersih]);
    expect(baris(zaki).slice(10)).toEqual([0, 0, 90000, 0, 125000]); // kasbon, telat, libur/tidak masuk, lupa finger, lain terpisah
    expect(r.grand.bersih).toBe(rum.gajiBersih + zaki.gajiBersih + budi.gajiBersih);
    expect(selTotal(total(baris(rum)), LABEL_TOTAL).filter(([, j]) => j).map(([n, j, isi]) => [n, j, isi]))
      .toEqual([[2, 'label', 'TOTAL PENERIMAAN'], [1, 'nilai', 2300000], [2, 'label', 'TOTAL POTONGAN'], [1, 'nilai', 542120], [4, 'label', 'PENERIMAAN BERSIH'], [1, 'nilai', 1757880]]);
    expect(judulPeriode('2026-08-30', '2026-09-29')).toBe('Periode 30/08/2026 – 29/09/2026');
  });

  it('periksa data janggal', () => {
    const nol = { ...buat('1', 'Nol', { hadir: 20, jenisPekerja: 'Bulanan' }), gajiPokokKaryawan: 0 };
    const ketik = { ...buat('2', 'Ketik', { gajiPokok: 123321, hadir: 25, jenisPekerja: 'Bulanan' }), gajiPokokKaryawan: 123321 };
    const jarang = { ...buat('3', 'Jarang', { gajiPokok: 2700000, hadir: 4, jenisPekerja: 'Bulanan' }), gajiPokokKaryawan: 2700000 };
    const normal = { ...buat('4', 'Normal', { gajiPokok: 2700000, hadir: 26 }), gajiPokokKaryawan: 2700000 };
    const c = periksa([nol, ketik, jarang, normal], '2026-08-30', '2026-09-29', '2026-10-12');
    expect([c.gaji0.map((s) => s.nama), c.tidakBulat.map((s) => s.nama), c.jarang.map((s) => s.nama)]).toEqual([['Nol'], ['Ketik'], ['Jarang']]);
  });
});
