<?php
// Titik temu: membantu dua perangkat saling menemukan sebelum tersambung langsung.
// Yang lewat di sini hanya data perkenalan yang sudah dienkripsi di perangkat, dan dihapus dalam dua menit. Isi dokumen tidak pernah lewat sini.
error_reporting(E_ALL);
ini_set('display_errors', '0');

const UMUR = 120;      // detik
const PESAN = 16000;   // huruf per pesan
const KOTAK = 262144;  // besar satu kotak
const BANYAK = 4000;   // jumlah kotak sekaligus
define('DIR', __DIR__ . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR);

header('Access-Control-Allow-Origin: *'); // tanpa cookie, dan isinya hanya terbaca oleh pemilik kode
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function balas(array $d, int $kode = 200): void
{
    http_response_code($kode);
    echo json_encode($d, JSON_UNESCAPED_SLASHES);
    exit;
}

$k = (string)($_GET['k'] ?? '');
if (!preg_match('/^[a-f0-9]{64}$/', $k)) balas(['error' => 'Alamat kotak salah.'], 400);
$file = DIR . 'temu_' . $k;

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $m = [];
    foreach (is_file($file) ? (array)@file($file, FILE_IGNORE_NEW_LINES) : [] as $b) {
        $p = explode(' ', $b, 3);
        if (count($p) === 3 && (int)$p[0] >= time() - UMUR) $m[] = [$p[1], $p[2]];
    }
    balas(['m' => $m]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') balas(['error' => 'Tidak didukung.'], 405);

$isi = (string)file_get_contents('php://input', false, null, 0, PESAN + 1);
if (strlen($isi) > PESAN || !preg_match('~^[A-Za-z0-9+/=]+$~', $isi)) balas(['error' => 'Pesan tidak sah.'], 400);
if (!is_dir(DIR) && !@mkdir(DIR, 0770)) balas(['error' => 'Folder data tidak bisa dibuat di server.'], 500);
if (random_int(1, 20) === 1 || !is_file($file)) {
    $n = 0;
    foreach ((array)glob(DIR . 'temu_*') as $f) {
        if (@filemtime($f) < time() - UMUR) @unlink($f);
        else $n++;
    }
    if ($n >= BANYAK) balas(['error' => 'Titik temu sedang penuh. Coba sebentar lagi.'], 507);
}
$f = @fopen($file, 'c+b');
if (!$f || !flock($f, LOCK_EX)) balas(['error' => 'Folder data tidak bisa ditulis.'], 500);
$sisa = [];
foreach (explode("\n", (string)stream_get_contents($f)) as $b) if ((int)$b >= time() - UMUR) $sisa[] = $b;
$sisa[] = time() . ' ' . bin2hex(random_bytes(6)) . ' ' . $isi;
$teks = implode("\n", $sisa) . "\n";
if (strlen($teks) > KOTAK) balas(['error' => 'Terlalu banyak percobaan. Tunggu dua menit.'], 429);
ftruncate($f, 0);
rewind($f);
fwrite($f, $teks);
fclose($f);
balas(['ok' => true]);
