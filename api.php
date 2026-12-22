<?php
// Titipan sementara untuk memindahkan data antar perangkat. Tidak ada akun dan tidak ada data tetap di server.
// Paket disimpan dengan nama hash dari kode, dihapus setelah diterima atau setelah satu jam.
error_reporting(E_ALL);
ini_set('display_errors', '0');

const UMUR = 3600;
const BATAS = 2147483648; // total 2 GB
define('DIR', __DIR__ . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR);

function out(array $d, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(string $m, int $c = 400): void { out(['error' => $m], $c); }
function lan_ip(): ?string
{
    foreach ((array)@gethostbynamel(gethostname()) as $ip) {
        if (preg_match('/^(192\.168\.(?!56\.)|10\.|172\.(1[6-9]|2\d|3[01])\.)/', (string)$ip)) return $ip;
    }
    return null;
}

$a = (string)($_GET['a'] ?? '');
if ($a === 'ip') out(['ip' => lan_ip()]);

// Header khusus tidak bisa dikirim oleh situs lain tanpa izin
if (($_SERVER['HTTP_X_MEJA'] ?? '') !== '1') fail('Permintaan ditolak.', 403);
$code = (string)($_GET['code'] ?? '');
if (!preg_match('/^[A-HJ-NP-Z2-9]{12}$/', $code)) fail('Kode harus 12 huruf dan angka.');
if (!is_dir(DIR) && !@mkdir(DIR, 0770)) fail('Folder data tidak bisa dibuat di server.', 500);
$base = DIR . 'kirim_' . hash('sha256', $code);
$total = 0;
foreach ((array)glob(DIR . 'kirim_*') as $f) {
    if (@filemtime($f) < time() - UMUR) @unlink($f);
    else $total += (int)@filesize($f);
}

if ($a === 'put' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $off = (int)($_GET['offset'] ?? 0);
    clearstatcache();
    $have = is_file("$base.part") ? filesize("$base.part") : 0;
    if ($off < 0 || $off > $have) fail('Potongan tidak berurutan. Ulangi pengiriman.', 409);
    if ($total + 4194304 > BATAS || (@disk_free_space(DIR) ?: BATAS) < 104857600) fail('Ruang sementara di server penuh. Gunakan file cadangan.', 507);
    $dst = @fopen("$base.part", 'c+b');
    if (!$dst) fail('Folder data tidak bisa ditulis.', 500);
    ftruncate($dst, $off);
    fseek($dst, $off);
    $n = stream_copy_to_stream(fopen('php://input', 'rb'), $dst, 4194304);
    fclose($dst);
    out(['size' => $off + (int)$n]);
}
if ($a === 'done' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    clearstatcache();
    if (!is_file("$base.part") || filesize("$base.part") !== (int)($_GET['size'] ?? -1)) fail('Paket tidak lengkap. Ulangi pengiriman.', 409);
    if (!rename("$base.part", "$base.bin")) fail('Paket tidak bisa disimpan.', 500);
    out(['ok' => true]);
}
if ($a === 'has') out(['ready' => is_file("$base.bin")]);
if ($a === 'get') {
    if (!is_file("$base.bin")) fail('Kode tidak ditemukan, sudah dipakai, atau lewat satu jam.', 404);
    header('Content-Type: application/octet-stream');
    header('Content-Length: ' . filesize("$base.bin"));
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    while (ob_get_level()) ob_end_clean();
    readfile("$base.bin");
    exit;
}
if ($a === 'del' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    foreach (['bin', 'part'] as $x) if (is_file("$base.$x")) @unlink("$base.$x");
    out(['ok' => true]);
}
fail('Aksi tidak dikenal.', 404);
