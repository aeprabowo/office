<?php
// Iklan yang sedang atau segera tayang: logo sementara, nama sementara, tulisan berjalan, dan kartu. Diisi lewat kelola.php.
//   GET ?v=TANDA  ->  {waktu, v, item: [{id, jenis, mulai, selesai, pengiklan, judul, teks, tautan, gambar, media?}]}, atau {waktu, v, sama: true} bila belum ada yang berubah
//   GET ?a=media&f=NAMA  ->  video atau gambar bergerak milik kartu iklan. gambar tetap berisi gambar diam sebagai cadangan
//   POST ?a=catat {n, isi: [{id, tgl, t, k, p}], pakai: [{tgl, j, b, n}], m?, j?}  ->  {ok: true}
//     isi: tambahan tayang, klik, dan perangkat tiap iklan per hari. pakai: perangkat ini aktif pada tgl, dengan jenis j,
//     b = 1 bila pertama kali di bulan itu, n = 1 bila pertama kali sama sekali. Perangkat sendiri yang tahu, jadi tidak perlu nomor pengenal.
//     m = 1: satu perangkat berjenis j mematikan penghitungan, dan ini angka terakhir darinya. m = -1: perangkat itu menyalakannya lagi.
// Isinya hanya teks, gambar, dan tautan. Tidak ada kode dari pengiklan. Statistik tidak memuat identitas pengguna.
error_reporting(E_ALL);
ini_set('display_errors', '0');
date_default_timezone_set('Asia/Jakarta');

define('KAMPANYE', __DIR__ . '/data/kampanye'); // folder data tidak bisa dibuka dari browser dan tidak ikut ke GitHub
const LEBIH_AWAL = 2 * 86400; // jadwal dikirim dua hari sebelumnya, supaya mulai tepat waktu walaupun perangkat sedang tanpa internet
const MEDIA = ['mp4' => 'video/mp4', 'webm' => 'video/webm', 'gif' => 'image/gif', 'webp' => 'image/webp'];
const POLA_MEDIA = '/^[0-9a-f]{32}\.(mp4|webm|gif|webp)$/D';

// Batas statistik, supaya angka tidak mudah digelembungkan: satu kiriman, dan satu alamat internet per iklan per hari
const MAKS_KIRIM = ['t' => 48, 'k' => 20, 'p' => 1];
const MAKS_ALAMAT = ['t' => 400, 'k' => 40, 'p' => 100];
const MAKS_PAKAI = 500; // perangkat aktif dari satu alamat internet per hari. Operator seluler memakai satu alamat untuk banyak HP
const MAKS_MATI = 100; // perangkat yang mematikan, atau menyalakan lagi, dari satu alamat internet per hari
const JENIS_PAKAI = ['android' => 'Aplikasi Android', 'pasang' => 'Terpasang di komputer', 'web' => 'Browser komputer', 'hp' => 'Browser HP'];
const TELAT = 7; // hari. Hitungan dari perangkat yang lama tanpa internet masih diterima

function kampanye(): array
{
    $j = json_decode((string)@file_get_contents(KAMPANYE . '/isi.json'), true);
    $l = array_values((array)($j['item'] ?? []));
    if (isset($j['item']) || !is_array($j)) return $l;
    // Susunan versi 4.12 sampai 4.14: takeover berisi nama dan logo sekaligus, dan iklan hanya kartu
    $dasar = ['pengiklan' => '', 'judul' => '', 'teks' => '', 'tautan' => '', 'gambar' => ''];
    foreach ((array)($j['takeover'] ?? []) as $x) {
        if ($x['gambar'] !== '') $l[] = ['id' => $x['id'], 'jenis' => 'logo', 'mulai' => $x['mulai'], 'selesai' => $x['selesai'], 'gambar' => $x['gambar']] + $dasar;
        if ($x['nama'] !== '') $l[] = ['id' => substr(md5($x['id']), 0, 12), 'jenis' => 'nama', 'mulai' => $x['mulai'], 'selesai' => $x['selesai'], 'judul' => $x['nama']] + $dasar;
    }
    foreach ((array)($j['iklan'] ?? []) as $x) $l[] = ['jenis' => 'kartu'] + $x + $dasar;
    return $l;
}
/** Statistik satu iklan: tanggal => [t => tayang, k => klik, p => perangkat]. */
function statistik(string $id): array
{
    $j = json_decode((string)@file_get_contents(KAMPANYE . "/statistik/$id.json"), true);
    return is_array($j) ? $j : [];
}
/** Pemakaian ekoffice: tanggal => jenis => [h => perangkat aktif hari itu, b => yang pertama kali aktif bulan itu, n => yang baru, m => yang mematikan penghitungan, y => yang menyalakannya lagi]. */
function pemakaian(): array
{
    $j = json_decode((string)@file_get_contents(KAMPANYE . '/statistik/pakai.json'), true);
    return is_array($j) ? $j : [];
}
function tanggalSah($t): bool
{
    return is_string($t) && preg_match('/^\d{4}-\d\d-\d\d$/D', $t) && $t <= date('Y-m-d') && $t >= date('Y-m-d', strtotime('-' . TELAT . ' days'));
}
/** Baca, ubah, lalu tulis satu file JSON tanpa bertabrakan. */
function catatFile(string $sub, string $nama, callable $f): void
{
    $d = KAMPANYE . "/$sub";
    if (!is_dir($d)) @mkdir($d, 0770, true);
    $h = @fopen("$d/$nama.json", 'c+');
    if (!$h) throw new RuntimeException('Folder data di server tidak bisa ditulis.');
    flock($h, LOCK_EX);
    $j = json_decode((string)stream_get_contents($h), true);
    $isi = json_encode($f(is_array($j) ? $j : []));
    ftruncate($h, 0);
    rewind($h);
    fwrite($h, $isi);
    fclose($h);
}
/** Tanda alamat internet yang berganti tiap hari dan tidak bisa dibalik. Catatan hari sebelumnya dihapus. */
function tandaAlamat(): string
{
    $hari = date('Y-m-d');
    $garam = '';
    catatFile('batas', "$hari-garam", function ($j) use (&$garam) { $garam = $j['g'] ??= bin2hex(random_bytes(16)); return $j; });
    if (random_int(1, 50) === 1) foreach ((array)glob(KAMPANYE . '/batas/*.json') as $f) if (!str_starts_with(basename($f), $hari)) @unlink($f);
    return $hari . '-' . substr(hash_hmac('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? ''), $garam), 0, 24);
}
function catat(): void
{
    $in = json_decode((string)file_get_contents('php://input', false, null, 0, 16384), true);
    $n = $in['n'] ?? '';
    if (!is_string($n) || !preg_match('/^[0-9a-f]{16}$/D', $n) || !is_array($in['isi'] ?? null)) { http_response_code(400); echo '{"ok":false}'; return; }
    $iklan = array_column(kampanye(), null, 'id');
    $terima = [];
    foreach (array_slice(array_values($in['isi']), 0, 60) as $x) {
        $id = is_array($x) && is_string($x['id'] ?? null) ? $x['id'] : '';
        $tgl = is_array($x) ? ($x['tgl'] ?? '') : '';
        if (!isset($iklan[$id]) || !tanggalSah($tgl)) continue;
        if ($tgl < date('Y-m-d', $iklan[$id]['mulai']) || $tgl > date('Y-m-d', $iklan[$id]['selesai'])) continue;
        $b = [];
        foreach (MAKS_KIRIM as $k => $m) $b[$k] = max(0, min($m, is_int($x[$k] ?? null) ? $x[$k] : 0));
        if (isset($terima["$id $tgl"])) continue;
        $terima["$id $tgl"] = $b;
    }
    $pakai = [];
    foreach (array_slice(array_values((array)($in['pakai'] ?? [])), 0, TELAT + 1) as $x) if (is_array($x) && tanggalSah($x['tgl'] ?? '') && is_string($x['j'] ?? null) && isset(JENIS_PAKAI[$x['j']])) $pakai[$x['tgl']] = [$x['j'], (int)(($x['b'] ?? 0) === 1), (int)(($x['n'] ?? 0) === 1)];
    $ubah = in_array($in['m'] ?? 0, [1, -1], true) && is_string($in['j'] ?? null) && isset(JENIS_PAKAI[$in['j']]) ? ($in['m'] === 1 ? 'm' : 'y') : '';
    catatFile('batas', tandaAlamat(), function ($j) use ($n, &$terima, &$pakai, &$ubah) {
        $lama = $j['n'] ?? [];
        if (in_array($n, $lama, true)) { $terima = $pakai = []; $ubah = ''; return $j; } // kiriman ulang karena jawaban sebelumnya tidak sampai
        $j['n'] = array_slice([...$lama, $n], -500);
        foreach ($terima as $kunci => $b) {
            $id = substr($kunci, 0, 12);
            foreach ($b as $k => $v) {
                $v = $terima[$kunci][$k] = min($v, max(0, MAKS_ALAMAT[$k] - ($j['i'][$id][$k] ?? 0)));
                $j['i'][$id][$k] = ($j['i'][$id][$k] ?? 0) + $v;
            }
        }
        $pakai = array_slice($pakai, 0, max(0, MAKS_PAKAI - ($j['pakai'] ?? 0)));
        $j['pakai'] = ($j['pakai'] ?? 0) + count($pakai);
        if ($ubah && ($j[$ubah] = ($j[$ubah] ?? 0) + 1) > MAKS_MATI) $ubah = '';
        return $j;
    });
    if ($pakai || $ubah) catatFile('statistik', 'pakai', function ($s) use ($pakai, $ubah, $in) {
        if ($ubah) $s[date('Y-m-d')][$in['j']][$ubah] = ($s[date('Y-m-d')][$in['j']][$ubah] ?? 0) + 1;
        foreach ($pakai as $tgl => [$j, $b, $baru]) foreach (['h' => 1, 'b' => $b, 'n' => $baru] as $k => $v) $s[$tgl][$j][$k] = ($s[$tgl][$j][$k] ?? 0) + $v;
        return $s;
    });
    foreach ($terima as $kunci => $b) if (array_sum($b)) {
        [$id, $tgl] = explode(' ', $kunci);
        catatFile('statistik', $id, function ($j) use ($tgl, $b) { foreach ($b as $k => $v) $j[$tgl][$k] = ($j[$tgl][$k] ?? 0) + $v; return $j; });
    }
    echo '{"ok":true}';
}

if (basename((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) !== basename(__FILE__)) return; // dipakai kelola.php

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Access-Control-Allow-Origin: *'); // dibaca juga oleh ekoffice di localhost
if (($_GET['a'] ?? '') === 'media') {
    $f = $_GET['f'] ?? '';
    $p = KAMPANYE . '/media/' . (is_string($f) ? $f : '');
    if (!is_string($f) || !preg_match(POLA_MEDIA, $f, $m) || !is_file($p)) { http_response_code(404); exit('{"ok":false}'); }
    ini_set('zlib.output_compression', '0');
    header('Content-Type: ' . MEDIA[$m[1]]);
    header('Content-Length: ' . filesize($p));
    header('Cache-Control: public, max-age=31536000, immutable'); // nama berkas berasal dari isinya
    header("Content-Security-Policy: default-src 'none'; sandbox");
    readfile($p);
    exit;
}
if (($_GET['a'] ?? '') === 'catat') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); exit('{"ok":false}'); }
    try { catat(); } catch (RuntimeException $x) { http_response_code(500); echo '{"ok":false}'; }
    exit;
}
$t = time();
$isi = ['item' => array_values(array_filter(kampanye(), fn($x) => $x['selesai'] > $t && $x['mulai'] < $t + LEBIH_AWAL))];
$v = substr(hash('sha256', json_encode($isi)), 0, 16);
echo json_encode(['waktu' => $t, 'v' => $v] + (($_GET['v'] ?? '') === $v ? ['sama' => true] : $isi), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
