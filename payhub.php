<?php
// Donasi lewat PayHub: membuat tagihan dan memeriksa statusnya. Key dan secret hanya ada di payhub.config.php di server.
//   GET  ?a=info            {aktif}
//   POST ?a=buat            nominal, nama?, pesan?  ->  tagihan beserta QRIS dan rekening
//   GET  ?a=status&id=EKO-  {status}
//   POST ?a=kirim           id  ->  memberi tahu pemilik bahwa donatur sudah membayar
// Panduan API: https://duit.andrieko.my.id/INTEGRASI.md
error_reporting(E_ALL);
ini_set('display_errors', '0');
if (is_file(__DIR__ . '/payhub.config.php')) require_once __DIR__ . '/payhub.config.php';
defined('PAYHUB_URL') || define('PAYHUB_URL', getenv('PAYHUB_URL') ?: 'https://duit.andrieko.my.id');
defined('PAYHUB_KEY') || define('PAYHUB_KEY', (string)getenv('PAYHUB_KEY'));
defined('PAYHUB_SECRET') || define('PAYHUB_SECRET', (string)getenv('PAYHUB_SECRET'));

const NOMINAL_MIN = 1000;
const NOMINAL_MAKS = 10000000;
const BATAS_PER_JAM = 10;
const POLA_ID = '/^EKO-\d{8}-[0-9a-f]{16}$/D';
define('CATATAN', __DIR__ . '/data/payhub'); // folder data tidak bisa dibuka dari browser

function balas(array $d, int $kode = 200): void
{
    http_response_code($kode);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function gagal(string $m, int $kode = 400): void { balas(['error' => $m], $kode); }
function aktif(): bool { return PAYHUB_KEY !== '' && PAYHUB_SECRET !== '' && function_exists('curl_init'); }

/** Panggil API PayHub. Yang ditandatangani harus persis sama dengan yang dikirim. */
function payhub(string $cara, array $q, ?array $data = null): array
{
    $query = http_build_query($q);
    $isi = $data === null ? '' : json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $ts = (string)time();
    $c = curl_init(rtrim(PAYHUB_URL, '/') . '/api.php?' . $query);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $cara, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-PayHub-Key: ' . PAYHUB_KEY, 'X-PayHub-Timestamp: ' . $ts,
            'X-PayHub-Signature: ' . hash_hmac('sha256', "$ts\n$cara\n$query\n$isi", PAYHUB_SECRET)]]);
    if ($data !== null) curl_setopt($c, CURLOPT_POSTFIELDS, $isi);
    $r = curl_exec($c);
    $kode = (int)curl_getinfo($c, CURLINFO_HTTP_CODE);
    $j = is_string($r) ? json_decode($r, true) : null;
    if ($kode >= 400 || !is_array($j) || isset($j['error']) || !is_array($j['payment'] ?? null)) {
        error_log('ekoffice payhub ' . ($q['action'] ?? '') . " HTTP $kode " . substr((string)($j['error'] ?? curl_error($c)), 0, 200));
        throw new RuntimeException('PayHub');
    }
    return $j['payment'];
}
function folder(string $sub): string
{
    $d = CATATAN . "/$sub";
    if (!is_dir($d)) @mkdir($d, 0770, true);
    return $d;
}
/** Status akhir yang sudah dikabarkan PayHub lewat payhub-callback.php, atau null. */
function catatan(string $id): ?array
{
    $j = json_decode((string)@file_get_contents(folder('donasi') . "/$id.json"), true);
    return is_array($j) ? $j : null;
}
/** false bila satu jaringan sudah terlalu sering membuat tagihan dalam satu jam. */
function boleh(string $jenis, int $batas): bool
{
    $f = @fopen(folder('batas') . '/' . hash('sha256', $jenis . ($_SERVER['REMOTE_ADDR'] ?? '')) . '.json', 'c+');
    if (!$f) gagal('Folder data di server tidak bisa ditulis.', 500);
    flock($f, LOCK_EX);
    $l = array_values(array_filter((array)json_decode((string)stream_get_contents($f), true), fn($t) => is_int($t) && $t > time() - 3600));
    $ok = count($l) < $batas;
    if ($ok) $l[] = time();
    ftruncate($f, 0);
    rewind($f);
    fwrite($f, json_encode($l));
    fclose($f);
    return $ok;
}
function teks($s, int $n): string { return mb_substr(trim(preg_replace('/[\p{C}<>\s]+/u', ' ', is_string($s) ? $s : '') ?? ''), 0, $n); }
/** Terima kabar dari PayHub. Tanda tangan diperiksa dari isi mentah, dan kabar yang sama boleh datang berkali-kali. */
function kabar(): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') gagal('POST saja.', 405);
    $isi = (string)file_get_contents('php://input', false, null, 0, 65536);
    $ts = (string)($_SERVER['HTTP_X_PAYHUB_TIMESTAMP'] ?? '');
    if (!aktif() || !ctype_digit($ts) || abs(time() - (int)$ts) > 600 || !hash_equals(hash_hmac('sha256', "$ts.$isi", PAYHUB_SECRET), (string)($_SERVER['HTTP_X_PAYHUB_SIGNATURE'] ?? ''))) gagal('Tanda tangan tidak valid.', 401);
    $j = json_decode($isi, true);
    $p = is_array($j['payment'] ?? null) ? $j['payment'] : [];
    $id = (string)($p['external_id'] ?? '');
    $status = (string)($p['status'] ?? '');
    if (preg_match(POLA_ID, $id) && in_array($status, ['approved', 'rejected', 'expired', 'cancelled'], true) && (catatan($id)['status'] ?? '') !== 'approved') {
        if (@file_put_contents(folder('donasi') . "/$id.json", json_encode(['status' => $status, 'waktu' => date('c')]), LOCK_EX) === false) gagal('Catatan tidak bisa ditulis.', 500);
    }
    balas(['ok' => true]);
}

if (basename((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) !== basename(__FILE__)) return; // dipakai payhub-callback.php

// Boleh dipanggil dari ekoffice di alamat lain (localhost). Tidak ada cookie atau rahasia di jawabannya.
header('Access-Control-Allow-Origin: *');
$a = (string)($_GET['a'] ?? '');
if ($a === 'kabar') kabar(); // payhub-callback.php diarahkan ke sini oleh .htaccess
if ($a === 'info') balas(['aktif' => aktif()]);
if (!aktif()) gagal('Pembayaran langsung belum diaktifkan.', 503);

if ($a === 'status') {
    $id = (string)($_GET['id'] ?? '');
    if (!preg_match(POLA_ID, $id)) gagal('Nomor donasi tidak dikenal.');
    if ($c = catatan($id)) balas(['status' => (string)$c['status']]);
    try { balas(['status' => (string)payhub('GET', ['action' => 'get', 'id' => $id])['status']]); }
    catch (RuntimeException $e) { gagal('Status belum bisa diperiksa.', 502); }
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') gagal('Permintaan tidak dikenal.');
$in = json_decode((string)file_get_contents('php://input', false, null, 0, 8192), true);
if (!is_array($in)) gagal('Permintaan tidak lengkap.');

if ($a === 'buat') {
    $n = (int)($in['nominal'] ?? 0);
    if ($n < NOMINAL_MIN || $n > NOMINAL_MAKS) gagal('Nominal donasi antara Rp1.000 dan Rp10.000.000.');
    foreach (['donasi' => 40 * 86400, 'batas' => 7200] as $d => $umur) foreach ((array)glob(folder($d) . '/*.json') as $f) if (@filemtime($f) < time() - $umur) @unlink($f);
    if (!boleh('buat', BATAS_PER_JAM)) gagal('Terlalu banyak permintaan donasi dari jaringan ini. Coba lagi sekitar satu jam lagi.', 429);
    $nama = teks($in['nama'] ?? '', 60);
    $id = 'EKO-' . date('Ymd') . '-' . bin2hex(random_bytes(8));
    try {
        $p = payhub('POST', ['action' => 'create'], ['external_id' => $id, 'amount' => $n, 'description' => 'Donasi ekoffice' . ($nama !== '' ? " dari $nama" : ''),
            'customer_name' => $nama !== '' ? $nama : 'Donatur', 'customer_ref' => 'donasi', 'metadata' => ['jenis' => 'donasi', 'pesan' => teks($in['pesan'] ?? '', 200)], 'expires_minutes' => 120]);
    } catch (RuntimeException $e) { gagal('Tagihan donasi belum bisa dibuat. Coba lagi sebentar.', 502); }
    $cara = [];
    foreach ((array)($p['methods'] ?? []) as $m) {
        if (($m['type'] ?? '') === 'qris' && !empty($m['qris_string'])) $cara[] = ['jenis' => 'qris', 'nama' => (string)($m['name'] ?? 'QRIS'), 'isi' => (string)$m['qris_string'], 'an' => (string)($m['merchant_name'] ?? '')];
        elseif (($m['type'] ?? '') === 'transfer' && !empty($m['account_no'])) $cara[] = ['jenis' => 'bank', 'nama' => (string)($m['bank_name'] ?? $m['name'] ?? 'Bank'), 'isi' => (string)$m['account_no'], 'an' => (string)($m['account_holder'] ?? '')];
    }
    balas(['id' => $id, 'total' => (int)$p['amount_total'], 'unik' => (int)($p['unique_code'] ?? 0), 'detik' => 7200, 'laman' => (string)($p['pay_url'] ?? ''), 'cara' => $cara]);
}
if ($a === 'kirim') {
    $id = is_string($in['id'] ?? null) ? $in['id'] : '';
    if (!preg_match(POLA_ID, $id)) gagal('Nomor donasi tidak dikenal.');
    if (!boleh('kirim', 20)) gagal('Terlalu sering. Pembayaran tetap diperiksa otomatis.', 429);
    try {
        $p = payhub('GET', ['action' => 'get', 'id' => $id]);
        if ($p['status'] === 'pending') $p = payhub('POST', ['action' => 'submit'], ['id' => (string)$p['id'], 'note' => 'Donatur menyatakan sudah membayar dari ekoffice.']);
        balas(['status' => (string)$p['status']]);
    } catch (RuntimeException $e) { gagal('Kabar belum terkirim. Pembayaran tetap diperiksa otomatis.', 502); }
}
gagal('Permintaan tidak dikenal.');
