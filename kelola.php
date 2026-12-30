<?php
// Halaman pemilik situs untuk mengatur iklan: logo sementara, nama sementara, tulisan berjalan, dan kartu.
// Kata sandinya ada di data/kelola.config.php, hanya di server. Contohnya: kelola.config.contoh.php
require __DIR__ . '/kampanye.php';
if (is_file(__DIR__ . '/data/kelola.config.php')) require_once __DIR__ . '/data/kelola.config.php';
defined('KELOLA_SANDI') || define('KELOLA_SANDI', '');

const JENIS = [
    'logo' => ['Logo aplikasi', 'Logo ekoffice diganti sementara, lalu kembali sendiri. Hanya satu logo dalam satu waktu.'],
    'nama' => ['Nama aplikasi', 'Nama ekoffice diganti sementara, lalu kembali sendiri. Hanya satu nama dalam satu waktu.'],
    'tulisan' => ['Tulisan berjalan', 'Tampil di bilah atas pada komputer, dan di bawah nama aplikasi pada HP. Misalnya: Aplikasi ini disponsori oleh ...'],
    'kartu' => ['Kartu iklan', 'Kartu berisi gambar, GIF, atau video singkat di layar utama. Tidak menutupi dokumen.'],
];
const MAKS_VIDEO = 5 * 1048576;
const MAKS_GERAK = 3 * 1048576; // GIF dan WebP bergerak
const DETIK_VIDEO = 30;
const LAMA_MASUK = 4 * 3600;
const MAKS_GAGAL = 8; // per alamat internet, dalam 15 menit
$lokal = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
$aman = ($_SERVER['HTTPS'] ?? 'off') !== 'off' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
$nonce = base64_encode(random_bytes(12));
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'none'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'nonce-$nonce'; script-src 'nonce-$nonce'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");

function e($s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function teks($s, int $n): string { return mb_substr(trim(preg_replace('/[\p{C}<>\s]+/u', ' ', is_string($s) ? $s : '') ?? ''), 0, $n); }
function tgl(int $t): string { return date('d-m-Y H:i', $t); }
function pindah(string $q = ''): void { header('Location: kelola.php' . $q, true, 303); exit; }

/** Baca, ubah, lalu tulis isi kampanye tanpa bertabrakan. */
function ubah(callable $f): void
{
    if (!is_dir(KAMPANYE)) @mkdir(KAMPANYE, 0770, true);
    $k = @fopen(KAMPANYE . '/kunci', 'c');
    if (!$k) throw new RuntimeException('Folder data di server tidak bisa ditulis.');
    flock($k, LOCK_EX);
    try {
        $baru = json_encode(['item' => $f(kampanye())], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $s = KAMPANYE . '/isi.baru';
        if ($baru === false || @file_put_contents($s, $baru) === false || !@rename($s, KAMPANYE . '/isi.json')) throw new RuntimeException('Folder data di server tidak bisa ditulis.');
    } finally { fclose($k); }
}
/** Jumlah gagal masuk dari alamat ini dalam 15 menit. tambah: catat satu lagi. hapus: mulai dari nol. */
function gagalMasuk(string $apa = ''): int
{
    $d = KAMPANYE . '/masuk';
    if (!is_dir($d)) @mkdir($d, 0770, true);
    $f = @fopen($d . '/' . hash('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? '')) . '.json', 'c+');
    if (!$f) return MAKS_GAGAL;
    flock($f, LOCK_EX);
    $l = array_values(array_filter((array)json_decode((string)stream_get_contents($f), true), fn($t) => is_int($t) && $t > time() - 900));
    if ($apa === 'tambah') $l[] = time();
    if ($apa === 'hapus') $l = [];
    ftruncate($f, 0);
    rewind($f);
    fwrite($f, json_encode($l));
    fclose($f);
    return count($l);
}
/** Gambar unggahan digambar ulang, jadi yang tersimpan pasti gambar. Hasilnya data URI, atau '' bila tidak ada unggahan. */
function gambar(string $kolom, bool $persegi): string
{
    $u = $_FILES[$kolom] ?? null;
    if (!$u || ($u['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) return '';
    if ($u['error'] !== UPLOAD_ERR_OK || $u['size'] > 8 * 1048576) throw new InvalidArgumentException('Gambar gagal diunggah. Paling besar ' . round(min(8 * 1048576, batasUnggah()) / 1048576, 1) . ' MB.');
    if (!function_exists('imagecreatefromstring')) throw new RuntimeException('Server belum mengaktifkan GD untuk mengolah gambar.');
    [$w, $h, $jenis] = @getimagesize($u['tmp_name']) ?: [0, 0, 0];
    if (!in_array($jenis, [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP, IMAGETYPE_GIF], true)) throw new InvalidArgumentException('Gambar harus PNG, JPG, atau WebP.');
    if ($w * $h > 24000000) throw new InvalidArgumentException('Ukuran gambar terlalu besar. Kecilkan dulu, misalnya menjadi 1200 piksel.');
    $a = @imagecreatefromstring((string)file_get_contents($u['tmp_name']));
    if (!$a) throw new InvalidArgumentException('Gambar ini tidak bisa dibaca.');
    $maks = $persegi ? 512 : 1000;
    $s = $persegi ? $maks / max($w, $h) : min(1, $maks / max($w, $h));
    $lw = max(1, (int)round($w * $s));
    $lh = max(1, (int)round($h * $s));
    [$W, $H] = $persegi ? [$maks, $maks] : [$lw, $lh];
    $b = imagecreatetruecolor($W, $H);
    imagealphablending($b, false);
    imagesavealpha($b, true);
    imagefill($b, 0, 0, imagecolorallocatealpha($b, 255, 255, 255, 127));
    imagecopyresampled($b, $a, intdiv($W - $lw, 2), intdiv($H - $lh, 2), 0, 0, $lw, $lh, $w, $h);
    ob_start();
    imagepng($b, null, 9);
    $x = (string)ob_get_clean();
    $m = 'png';
    if (strlen($x) > 200000) {
        ob_start();
        if (function_exists('imagewebp')) { imagewebp($b, null, 85); $m = 'webp'; }
        else {
            $c = imagecreatetruecolor($W, $H);
            imagefill($c, 0, 0, imagecolorallocate($c, 255, 255, 255));
            imagecopy($c, $b, 0, 0, 0, 0, $W, $H);
            imagejpeg($c, null, 85);
            $m = 'jpeg';
        }
        $x = (string)ob_get_clean();
    }
    if ($x === '' || strlen($x) > 700000) throw new InvalidArgumentException('Gambar ini terlalu besar. Pakai gambar yang lebih sederhana.');
    return "data:image/$m;base64," . base64_encode($x);
}
/** Batas unggah dari pengaturan PHP di server, dalam byte. */
function batasUnggah(): int
{
    $l = [];
    foreach (['upload_max_filesize', 'post_max_size'] as $k) {
        $v = trim((string)ini_get($k));
        $n = (float)$v * (['K' => 1024, 'M' => 1048576, 'G' => 1073741824][strtoupper(substr($v, -1))] ?? 1);
        if ($n > 0) $l[] = (int)$n;
    }
    return $l ? min($l) : PHP_INT_MAX;
}
/** Simpan video, GIF, atau WebP bergerak apa adanya setelah jenisnya dikenali dari isinya. null bila unggahannya gambar diam atau kosong. */
function media(string $kolom): ?array
{
    $u = $_FILES[$kolom] ?? null;
    if (!$u || $u['error'] === UPLOAD_ERR_NO_FILE) return null;
    if ($u['error'] === UPLOAD_ERR_INI_SIZE) throw new InvalidArgumentException('Berkas melebihi batas unggah server (' . round(batasUnggah() / 1048576, 1) . ' MB).');
    if ($u['error'] !== UPLOAD_ERR_OK) throw new InvalidArgumentException('Berkas gagal diunggah. Coba sekali lagi.');
    $isi = (string)file_get_contents($u['tmp_name'], false, null, 0, MAKS_VIDEO + 1);
    $e = '';
    if (substr($isi, 4, 4) === 'ftyp') $e = substr($isi, 8, 4) === 'qt  ' ? 'mov' : 'mp4';
    elseif (str_starts_with($isi, "\x1A\x45\xDF\xA3")) $e = str_contains(substr($isi, 0, 64), 'webm') ? 'webm' : 'mkv';
    elseif (preg_match('/^GIF8[79]a/', $isi) && preg_match_all('/\x21\xF9\x04.{4}\x00/s', $isi) > 1) $e = 'gif';
    elseif (str_starts_with($isi, 'RIFF') && substr($isi, 8, 4) === 'WEBP' && str_contains(substr($isi, 12, 64), 'ANIM')) $e = 'webp';
    if ($e === '') {
        if (str_starts_with((string)$u['type'], 'video/')) throw new InvalidArgumentException('Video harus MP4 atau WebM.');
        return null;
    }
    if (!isset(MEDIA[$e])) throw new InvalidArgumentException('Video harus MP4 atau WebM. Ubah dulu videonya, misalnya dengan aplikasi pengedit video di HP.');
    $video = str_starts_with(MEDIA[$e], 'video/');
    $maks = $video ? MAKS_VIDEO : MAKS_GERAK;
    if ($u['size'] > $maks) throw new InvalidArgumentException(($video ? 'Video' : 'Gambar bergerak') . ' paling besar ' . $maks / 1048576 . ' MB.');
    $f = substr(hash('sha256', $isi), 0, 32) . '.' . $e;
    $d = KAMPANYE . '/media';
    if (!is_dir($d)) @mkdir($d, 0770, true);
    if (@file_put_contents("$d/$f", $isi, LOCK_EX) === false) throw new RuntimeException('Folder data di server tidak bisa ditulis.');
    return ['f' => $f, 'j' => $video ? 'video' : 'gerak', 'b' => (int)$u['size']];
}
/** Hapus berkas media yang tidak dipakai iklan mana pun. */
function rapikanMedia(): void
{
    $pakai = array_column(array_column(kampanye(), 'media'), 'f');
    foreach ((array)glob(KAMPANYE . '/media/*') as $f) if (!in_array(basename($f), $pakai, true)) @unlink($f);
}
/** Apakah "Pindah ke alamat web baru" sedang ditampilkan untuk semua pengguna. */
function alamatTerbuka(): bool { return (json_decode((string)@file_get_contents(KAMPANYE . '/setelan.json'), true)['alamat'] ?? false) === true; }
function waktu(string $kolom): int
{
    $d = DateTime::createFromFormat('!Y-m-d\TH:i', substr((string)($_POST[$kolom] ?? ''), 0, 16));
    if (!$d) throw new InvalidArgumentException('Tanggal mulai dan selesai harus diisi.');
    return $d->getTimestamp();
}
/** Isi formulir menjadi satu kampanye. lama: kampanye yang sedang diubah, atau null. */
function bacaForm(string $jenis, ?array $lama): array
{
    $x = ['id' => $lama['id'] ?? bin2hex(random_bytes(6)), 'mulai' => waktu('mulai'), 'selesai' => waktu('selesai')];
    if ($x['selesai'] <= $x['mulai']) throw new InvalidArgumentException('Tanggal selesai harus sesudah tanggal mulai.');
    if ($x['selesai'] <= time()) throw new InvalidArgumentException('Tanggal selesai sudah lewat.');
    $lamaGbr = empty($_POST['tanpa_gambar']) ? (string)($lama['gambar'] ?? '') : '';
    $med = null;
    if ($jenis === 'kartu' && ($med = media('gambar'))) {
        $gbr = gambar('sampul', false) ?: ($med['j'] === 'gerak' && str_ends_with($med['f'], '.gif') ? gambar('gambar', false) : '');
        if ($gbr === '') throw new InvalidArgumentException('Gambar diam dari video belum terbaca. Pilih gambar diamnya sendiri, lalu simpan lagi.');
    } elseif ($jenis === 'nama') $gbr = '';
    else {
        $baru = gambar('gambar', $jenis === 'logo');
        $gbr = $baru ?: $lamaGbr;
        if ($jenis === 'kartu' && !$baru && $lamaGbr !== '' && !empty($lama['media'])) {
            $med = $lama['media'];
            $gbr = gambar('sampul', false) ?: $lamaGbr;
        }
    }
    $url = trim((string)($_POST['tautan'] ?? ''));
    if ($url !== '' && (!preg_match('~^https://[^\s/]+\.[^\s/]+~i', $url) || !filter_var($url, FILTER_VALIDATE_URL) || strlen($url) > 500)) throw new InvalidArgumentException('Tautan harus alamat lengkap yang diawali https://');
    $x += ['jenis' => $jenis, 'pengiklan' => teks($_POST['pengiklan'] ?? '', 40), 'judul' => teks($_POST['judul'] ?? '', $jenis === 'nama' ? 30 : 60), 'teks' => teks($_POST['teks'] ?? '', 140), 'tautan' => $url, 'gambar' => $gbr];
    $wajib = ['logo' => ['gambar', 'Pilih gambar logonya dulu.'], 'nama' => ['judul', 'Nama aplikasi harus diisi.'], 'tulisan' => ['teks', 'Tulisannya harus diisi.'], 'kartu' => ['judul', 'Judul iklan harus diisi.']][$jenis];
    if ($x[$wajib[0]] === '') throw new InvalidArgumentException($wajib[1]);
    if ($med) $x['media'] = $med;
    return $x;
}

/* ---------- masuk ---------- */
$siap = mb_strlen(KELOLA_SANDI) >= 12;
$salah = '';
$masuk = false;
// GET ?a=menu -> {alamat: bool}. Dipakai jendela Pindah data: bolehkah browser ini melihat "Pindah ke alamat web baru".
// Browser yang belum pernah masuk tidak diberi cookie.
$menu = ($_GET['a'] ?? '') === 'menu';
if ($siap && ($aman || $lokal) && (!$menu || isset($_COOKIE['ekokelola']))) {
    session_name('ekokelola');
    session_set_cookie_params(['lifetime' => 0, 'path' => rtrim(dirname((string)$_SERVER['SCRIPT_NAME']), '/\\') . '/', 'secure' => $aman, 'httponly' => true, 'samesite' => 'Strict']);
    ini_set('session.use_strict_mode', '1');
    session_start();
    $cap = hash('sha256', 'ekokelola' . KELOLA_SANDI); // mengganti kata sandi mengeluarkan semua yang sedang masuk
    $masuk = hash_equals($cap, (string)($_SESSION['cap'] ?? '')) && time() - (int)($_SESSION['at'] ?? 0) < LAMA_MASUK;
    if ($masuk && !$menu) $_SESSION['at'] = time();
    $_SESSION['kunci'] ??= bin2hex(random_bytes(16));
}
if ($menu) {
    header('Content-Type: application/json; charset=utf-8');
    exit(json_encode(['alamat' => $masuk || alamatTerbuka()]));
}
$aksi = $_SERVER['REQUEST_METHOD'] === 'POST' ? (string)($_POST['aksi'] ?? '') : '';
$jenis = is_string($_REQUEST['jenis'] ?? null) && isset(JENIS[$_REQUEST['jenis']]) ? $_REQUEST['jenis'] : '';
$form = null; // kampanye yang tampil di formulir
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $siap && ($aman || $lokal)) {
    if (!$_POST) $salah = 'Kiriman terlalu besar. Pakai gambar yang lebih kecil.';
    elseif (!hash_equals((string)$_SESSION['kunci'], (string)($_POST['kunci'] ?? ''))) $salah = 'Halaman ini sudah kedaluwarsa. Coba sekali lagi.';
    elseif ($aksi === 'masuk') {
        if (gagalMasuk() >= MAKS_GAGAL) $salah = 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.';
        elseif (hash_equals(KELOLA_SANDI, (string)($_POST['sandi'] ?? ''))) {
            gagalMasuk('hapus');
            session_regenerate_id(true);
            $_SESSION = ['cap' => $cap, 'at' => time(), 'kunci' => bin2hex(random_bytes(16))];
            pindah();
        } else { gagalMasuk('tambah'); $salah = 'Kata sandi salah.'; }
    } elseif (!$masuk) $salah = 'Silakan masuk lagi.';
    elseif ($aksi === 'keluar') { $_SESSION = []; session_destroy(); pindah(); }
    elseif ($aksi === 'alamat') {
        try {
            catatFile('.', 'setelan', fn($j) => ['alamat' => ($_POST['buka'] ?? '') === '1'] + $j);
            pindah('?ok=alamat');
        } catch (RuntimeException $x) { $salah = $x->getMessage(); }
    } elseif ($jenis !== '') {
        $id = (string)($_POST['id'] ?? '');
        try {
            if ($aksi === 'simpan') {
                $lama = null;
                foreach (kampanye() as $k) if ($k['id'] === $id && $k['jenis'] === $jenis) $lama = $k;
                $form = $lama ?? [];
                foreach (['pengiklan', 'judul', 'teks', 'tautan'] as $k) if (isset($_POST[$k])) $form[$k] = (string)$_POST[$k];
                foreach (['mulai', 'selesai'] as $k) $form[$k] = strtotime((string)($_POST[$k] ?? '')) ?: time();
                $x = bacaForm($jenis, $lama);
                ubah(function ($d) use ($jenis, $x) {
                    $l = array_values(array_filter($d, fn($k) => $k['id'] !== $x['id']));
                    $sama = array_values(array_filter($l, fn($k) => $k['jenis'] === $jenis && $k['selesai'] > time() && $k['mulai'] < $x['selesai'] && $x['mulai'] < $k['selesai']));
                    if (in_array($jenis, ['logo', 'nama'], true) && $sama) throw new InvalidArgumentException('Tanggalnya bertabrakan dengan ' . strtolower(JENIS[$jenis][0]) . ' "' . judul($sama[0]) . '" (' . tgl($sama[0]['mulai']) . ' sampai ' . tgl($sama[0]['selesai']) . ').');
                    if (count($sama) >= 5) throw new InvalidArgumentException('Paling banyak 5 ' . strtolower(JENIS[$jenis][0]) . ' di waktu yang sama.');
                    $l[] = $x;
                    usort($l, fn($a, $b) => $b['mulai'] <=> $a['mulai']);
                    return $l;
                });
                rapikanMedia();
                pindah('?ok=simpan&dari=' . $x['id']);
            }
            if ($aksi === 'henti' || $aksi === 'hapus') {
                ubah(function ($d) use ($jenis, $id, $aksi) {
                    foreach ($d as $i => $k) if ($k['id'] === $id) {
                        if ($aksi === 'hapus') unset($d[$i]); else $d[$i]['selesai'] = min($k['selesai'], time());
                    }
                    return array_values($d);
                });
                if ($aksi === 'hapus' && preg_match('/^[0-9a-f]{12}$/D', $id)) @unlink(KAMPANYE . "/statistik/$id.json");
                rapikanMedia();
                pindah('?ok=' . $aksi);
            }
        } catch (InvalidArgumentException | RuntimeException $x) { $salah = $x->getMessage(); if ($masuk) rapikanMedia(); }
    }
}
if (!$form && $masuk && $jenis !== '') {
    $form = ['mulai' => time(), 'selesai' => strtotime('+30 days')];
    foreach (kampanye() as $k) {
        if ($k['id'] === (string)($_GET['id'] ?? '') && $k['jenis'] === $jenis) $form = $k;
        if ($k['id'] === (string)($_GET['dari'] ?? '')) $form = array_intersect_key($k, array_flip(['pengiklan', 'tautan', 'mulai', 'selesai'])); // pengiklan yang sama, jenis lain
    }
}
$kunci = '<input type="hidden" name="kunci" value="' . e($_SESSION['kunci'] ?? '') . '">';
$kabar = ['simpan' => 'Tersimpan.', 'henti' => 'Sudah dihentikan.', 'hapus' => 'Sudah dihapus.', 'alamat' => 'Tersimpan. Berlaku saat jendela Pindah data dibuka lagi.'][$_GET['ok'] ?? ''] ?? '';

/** Nama iklan di daftar dan laporan. */
function judul(array $x): string { return ['logo' => 'Logo ' . ($x['pengiklan'] ?: 'sementara'), 'tulisan' => $x['teks']][$x['jenis']] ?? $x['judul']; }
function angka(int $n): string { return number_format($n, 0, ',', '.'); }
function persen(int $klik, int $tayang): string { return $tayang ? number_format(100 * $klik / $tayang, 2, ',', '.') . '%' : '-'; }
/** Jumlah [tayang, klik, perangkat] dari semua hari. */
function jumlah(array $s): array { return [array_sum(array_column($s, 't')), array_sum(array_column($s, 'k')), array_sum(array_column($s, 'p'))]; }
/** Semua hari tayang sampai hari ini, termasuk yang kosong. */
function harian(array $x): array
{
    $s = statistik($x['id']);
    $l = [];
    for ($d = new DateTime(date('Y-m-d', $x['mulai'])), $akhir = date('Y-m-d', min(time(), $x['selesai'])); $d->format('Y-m-d') <= $akhir; $d->modify('+1 day')) $l[$d->format('Y-m-d')] = ($s[$d->format('Y-m-d')] ?? []) + ['t' => 0, 'k' => 0, 'p' => 0];
    foreach ($s as $k => $v) $l[$k] ??= $v + ['t' => 0, 'k' => 0, 'p' => 0]; // jadwalnya pernah diubah
    ksort($l);
    return $l;
}
/** Jumlah satu hitungan (h, b, n, m, atau y) untuk tanggal yang diawali $awal, satu jenis atau semua. */
function pakai(string $awal, string $k, string $jenis = ''): int
{
    static $s = null;
    $s ??= pemakaian();
    $n = 0;
    foreach ($s as $tgl => $l) if ($awal === '' || str_starts_with($tgl, $awal)) foreach ($l as $j => $v) if ($jenis === '' || $j === $jenis) $n += $v[$k] ?? 0;
    return $n;
}
/** Semua hari sejak penghitungan dimulai, terbaru lebih dulu. */
function hariPakai(): array
{
    $s = array_keys(pemakaian());
    $l = [];
    if ($s) for ($d = new DateTime(min($s)); $d->format('Y-m-d') <= date('Y-m-d'); $d->modify('+1 day')) $l[] = $d->format('Y-m-d');
    return array_reverse($l);
}
function bulan(string $b): string { return ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][(int)substr($b, 5, 2) - 1] . ' ' . substr($b, 0, 4); }
function kotak(array $l): string { $o = '<div class="angka">'; foreach ($l as $n => $v) $o .= '<div><b>' . angka($v) . '</b><span>' . e($n) . '</span></div>'; return $o . '</div>'; }
function ringkasPakai(): array
{
    return ['Aktif hari ini' => pakai(date('Y-m-d'), 'h'), 'Aktif bulan ini' => pakai(date('Y-m'), 'b'), 'Aktif bulan lalu' => pakai(date('Y-m', strtotime('first day of last month')), 'b'), 'Pernah tercatat' => pakai('', 'n'), 'Sedang mematikan penghitungan' => max(0, pakai('', 'm') - pakai('', 'y'))];
}
const ARTI_PAKAI = 'Yang dihitung adalah perangkat yang membuka ekoffice, bukan orang. Satu orang dengan laptop dan HP dihitung dua, dan perangkat yang data browsernya dihapus dihitung lagi sebagai baru. ekoffice tidak memakai akun, jadi tidak ada nama, kontak, atau daftar pengguna. Pengguna bisa mematikan penghitungan ini. Perangkat yang mematikannya mengirim satu angka terakhir lalu tidak dihitung lagi, dan angkanya dikurangi bila dinyalakan kembali. Yang mematikan sebelum versi 4.49 tidak tercatat, dan yang kemudian menghapus ekoffice tetap ada di angka itu. Perangkat tanpa internet menyusul sampai ' . TELAT . ' hari.';
$pengguna = $masuk && ($_GET['laporan'] ?? '') === 'pengguna';
if ($pengguna && isset($_GET['csv'])) {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="jumlah-pengguna-ekoffice.csv"');
    echo "\u{FEFF}Tanggal;Perangkat aktif;", implode(';', JENIS_PAKAI), ";Perangkat baru;Mematikan penghitungan;Menyalakan lagi\r\n";
    foreach (array_reverse(hariPakai()) as $h) echo date('d-m-Y', strtotime($h)), ';', pakai($h, 'h'), ';', implode(';', array_map(fn($j) => pakai($h, 'h', $j), array_keys(JENIS_PAKAI))), ';', pakai($h, 'n'), ';', pakai($h, 'm'), ';', pakai($h, 'y'), "\r\n";
    exit;
}
$laporan = null;
if ($masuk && isset($_GET['laporan'])) foreach (kampanye() as $k) if ($k['id'] === (string)$_GET['laporan'] && $k['mulai'] <= time()) $laporan = $k;
if ($laporan && isset($_GET['csv'])) {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="laporan-iklan-' . trim(substr(preg_replace('/[^a-z0-9]+/', '-', strtolower($laporan['jenis'] . '-' . judul($laporan))), 0, 40), '-') . '.csv"');
    echo "\u{FEFF}Tanggal;Tayang;Klik;Perangkat\r\n"; // titik koma: Excel berbahasa Indonesia langsung memisahkan kolomnya
    foreach (harian($laporan) as $h => $v) echo date('d-m-Y', strtotime($h)), ";$v[t];$v[k];$v[p]\r\n";
    exit;
}

function daftar(string $jenis, array $l, string $kunci): void
{
    if (!$l) { echo '<p class="mut">Belum ada.</p>'; return; }
    foreach ($l as $x) {
        $t = time();
        [$st, $c] = $x['selesai'] <= $t ? ['Selesai', ''] : ($x['mulai'] > $t ? ['Terjadwal', 'nanti'] : ['Sedang tayang', 'on']);
        echo '<article>', $x['gambar'] !== '' ? '<img src="' . e($x['gambar']) . '" alt="">' : '<i></i>', '<div><b>', e(judul($x)), '</b> <span class="st ', $c, '">', $st, '</span>', isset($x['media']) ? ' <span class="st">' . ($x['media']['j'] === 'video' ? 'Video' : 'Gambar bergerak') . '</span>' : '';
        [$tayang, $klik] = jumlah(statistik($x['id']));
        echo '<p>', e(implode(' · ', array_filter([$x['pengiklan'], $jenis === 'tulisan' ? '' : $x['teks'], $x['tautan']]))), '</p>';
        if ($x['mulai'] <= $t) echo '<p><b>', angka($tayang), '</b> tayang, <b>', angka($klik), '</b> klik</p>';
        echo '<p class="mut">', tgl($x['mulai']), ' sampai ', tgl($x['selesai']), ' WIB</p><form method="post">', $kunci, '<input type="hidden" name="jenis" value="', $jenis, '"><input type="hidden" name="id" value="', e($x['id']), '">';
        if ($x['selesai'] > $t) echo '<a class="b" href="?jenis=', $jenis, '&amp;id=', e($x['id']), '#isi">Ubah</a>';
        if ($x['mulai'] <= $t) echo '<a class="b" href="?laporan=', e($x['id']), '">Laporan</a>';
        echo $c === 'on' ? '<button class="b" name="aksi" value="henti">Hentikan sekarang</button>' : '<button class="b" name="aksi" value="hapus">' . ($x['mulai'] <= $t ? 'Hapus beserta statistiknya' : 'Hapus') . '</button>', '</form></div></article>';
    }
}
?><!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Iklan dan pengguna ekoffice</title>
<link rel="icon" href="assets/img/ikon.svg">
<style nonce="<?= $nonce ?>">
*{box-sizing:border-box}body{margin:0;background:#f2f4ec;color:#16271f;font:16px/1.5 system-ui,sans-serif}main{max-width:860px;margin:auto;padding:22px 18px 60px}
header{display:flex;align-items:center;gap:12px;flex-wrap:wrap}header h1{flex:1;font-size:22px;margin:0}h2{font-size:18px;margin:0 0 4px}.mut{color:#4d5e55;font-size:14px;margin:4px 0}
section{background:#fff;border:1px solid #cbd3c4;border-radius:14px;padding:18px;margin-top:16px}article{display:flex;gap:14px;padding:14px 0;border-top:1px solid #e4e8df}section>.b{margin-bottom:14px}article p{margin:2px 0;overflow-wrap:anywhere}article>div{flex:1;min-width:0}article img,article i{width:74px;height:74px;object-fit:contain;border-radius:10px;background:#f8f9f3;flex:none}
.b{display:inline-block;font:inherit;font-weight:600;padding:8px 14px;margin:8px 8px 0 0;border:1px solid #cbd3c4;border-radius:9px;background:#fff;color:#14432f;text-decoration:none;cursor:pointer}.pri{background:#14432f;color:#f4ecd2;border-color:#14432f}
.st{font-size:13px;padding:2px 9px;border-radius:99px;background:#eceee8;margin-left:4px}.st.on{background:#14432f;color:#fff}.st.nanti{background:#f3e8c6}
label{display:block;font-weight:600;margin-top:14px}label small{display:block;font-weight:400;color:#4d5e55}label.ck{font-weight:400}input:not([type=checkbox]):not([type=hidden]),textarea{display:block;width:100%;font:inherit;padding:10px;margin-top:4px;border:1px solid #9fab9b;border-radius:9px;background:#fff;color:inherit}.dua{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}@media(max-width:560px){.dua{grid-template-columns:1fr}}
.salah,.kabar{padding:11px 14px;border-radius:10px;margin:16px 0 0}.salah{background:#fbe6e3;color:#7a1c1c}.kabar{background:#dff0e4}.kabar a{color:#14432f;font-weight:600;margin-left:10px;display:inline-block}code{background:#eceee8;padding:1px 5px;border-radius:5px;overflow-wrap:anywhere}[hidden]{display:none!important}.kini{display:block;max-width:180px;max-height:110px;margin-top:8px;border-radius:8px}
table{width:100%;border-collapse:collapse;margin-top:14px;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:7px 6px;border-bottom:1px solid #e4e8df}th:first-child,td:first-child{text-align:left;white-space:nowrap}tfoot td{font-weight:700;border-top:2px solid #14432f}.angka{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:16px 0}.angka div{background:#f2f4ec;border-radius:10px;padding:10px 12px}.angka b{display:block;font-size:24px;line-height:1.3}.angka span{font-size:14px;color:#4d5e55}.sub{margin:26px 0 0;font-size:16px}.lebar{overflow-x:auto}.gbr{display:block;max-width:260px;max-height:150px;border-radius:8px;margin:12px 0}
@media print{body{background:#fff}header,.takcetak{display:none}main{padding:0;max-width:none}section{border:0;padding:0}thead{display:table-header-group}tr{break-inside:avoid}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style>
</head>
<body>
<main>
<header><h1>Iklan dan pengguna ekoffice</h1><?php if ($masuk): ?><form method="post"><?= $kunci ?><button class="b" name="aksi" value="keluar">Keluar</button></form><?php endif ?></header>
<?php if ($salah !== ''): ?><p class="salah" role="alert"><?= e($salah) ?></p><?php elseif ($kabar !== ''): ?><p class="kabar" role="status"><?= e($kabar) ?><?php if ($masuk && ($_GET['ok'] ?? '') === 'simpan' && preg_match('/^[0-9a-f]{12}$/D', (string)($_GET['dari'] ?? ''))): ?> Pasang juga untuk pengiklan dan jadwal yang sama:<?php foreach (JENIS as $j => [$n]): ?> <a href="?jenis=<?= $j ?>&amp;dari=<?= e($_GET['dari']) ?>"><?= $n ?></a><?php endforeach; endif ?></p><?php endif ?>
<?php if (!$siap): ?>
<section><h2>Buat kata sandi dulu</h2><p>Halaman ini belum bisa dipakai karena kata sandinya belum dibuat. Hanya pemilik hosting yang bisa membuatnya.</p>
<ol><li>Buka File Manager di hPanel, lalu buka folder ekoffice dan folder <code>data</code> di dalamnya.</li><li>Buat file baru bernama <code>kelola.config.php</code>.</li><li>Isi dengan dua baris ini, dan ganti tulisannya dengan kata sandi Anda (paling sedikit 12 huruf, tanpa tanda kutip):<br><code>&lt;?php</code><br><code>define('KELOLA_SANDI', 'kata sandi Anda');</code></li><li>Simpan, lalu muat ulang halaman ini.</li></ol></section>
<?php elseif (!$aman && !$lokal): ?>
<section><p>Halaman ini hanya bisa dibuka lewat alamat https.</p></section>
<?php elseif (!$masuk): ?>
<section><form method="post"><?= $kunci ?><label>Kata sandi<input type="password" name="sandi" autocomplete="current-password" required autofocus></label><button class="b pri" name="aksi" value="masuk">Masuk</button></form></section>
<?php elseif ($pengguna): $hr = hariPakai(); ?>
<section><h2>Jumlah pengguna ekoffice</h2><p class="mut">Data per <?= tgl(time()) ?> WIB<?= $hr ? ', dihitung sejak ' . date('d-m-Y', strtotime(end($hr))) : '' ?>.</p>
<?= kotak(ringkasPakai()) ?>
<div class="takcetak"><button class="b pri" id="cetak" type="button">Cetak atau simpan PDF</button><a class="b" href="?laporan=pengguna&amp;csv=1">Unduh untuk Excel (CSV)</a><a class="b" href="kelola.php">Kembali</a></div>
<?php foreach ([['Perangkat aktif per bulan', 'Bulan', 'b', array_slice(array_unique(array_map(fn($h) => substr($h, 0, 7), $hr)), 0, 12)], ['Perangkat aktif per hari, 30 hari terakhir', 'Tanggal', 'h', array_slice($hr, 0, 30)]] as [$j, $kol, $k, $l]): ?>
<h2 class="sub"><?= $j ?></h2><div class="lebar"><table><thead><tr><th><?= $kol ?></th><th>Jumlah</th><?php foreach (JENIS_PAKAI as $n): ?><th><?= $n ?></th><?php endforeach ?><th>Baru</th><th>Mematikan</th></tr></thead><tbody>
<?php foreach ($l as $h): ?><tr><td><?= $k === 'b' ? bulan($h) : date('d-m-Y', strtotime($h)) ?></td><td><b><?= angka(pakai($h, $k)) ?></b></td><?php foreach (JENIS_PAKAI as $n => $_): ?><td><?= angka(pakai($h, $k, $n)) ?></td><?php endforeach ?><td><?= angka(pakai($h, 'n')) ?></td><td><?= angka(pakai($h, 'm')) ?></td></tr>
<?php endforeach ?></tbody></table></div><?php if (!$l): ?><p class="mut">Belum ada.</p><?php endif ?>
<?php endforeach ?>
<p class="mut"><?= ARTI_PAKAI ?></p>
</section><script nonce="<?= $nonce ?>">document.getElementById('cetak').onclick = () => print();</script>
<?php elseif ($laporan): $h = harian($laporan); [$t, $k, $p] = jumlah($h); ?>
<section><h2>Laporan <?= e(strtolower(JENIS[$laporan['jenis']][0])) ?>: <?= e(judul($laporan)) ?></h2>
<p class="mut"><?= $laporan['pengiklan'] !== '' ? e($laporan['pengiklan']) . '. ' : '' ?>Tayang di ekoffice <?= tgl($laporan['mulai']) ?> sampai <?= tgl($laporan['selesai']) ?> WIB. Data per <?= tgl(time()) ?> WIB.</p>
<?php if ($laporan['gambar'] !== ''): ?><img class="gbr" src="<?= e($laporan['gambar']) ?>" alt="Gambar iklan"><?php endif ?>
<div class="angka"><div><b><?= angka($t) ?></b><span>Tayang</span></div><div><b><?= angka($k) ?></b><span>Klik</span></div><div><b><?= persen($k, $t) ?></b><span>Klik per tayang</span></div><div><b><?= angka((int)round($p / max(1, count($h)))) ?></b><span>Rata-rata perangkat per hari</span></div></div>
<div class="takcetak"><button class="b pri" id="cetak" type="button">Cetak atau simpan PDF</button><a class="b" href="?laporan=<?= e($laporan['id']) ?>&amp;csv=1">Unduh untuk Excel (CSV)</a><a class="b" href="kelola.php">Kembali</a></div>
<table><thead><tr><th>Tanggal</th><th>Tayang</th><th>Klik</th><th>Klik per tayang</th><th>Perangkat</th></tr></thead><tbody>
<?php foreach ($h as $d => $v): ?><tr><td><?= date('d-m-Y', strtotime($d)) ?></td><td><?= angka($v['t']) ?></td><td><?= angka($v['k']) ?></td><td><?= persen($v['k'], $v['t']) ?></td><td><?= angka($v['p']) ?></td></tr>
<?php endforeach ?></tbody><tfoot><tr><td>Jumlah</td><td><?= angka($t) ?></td><td><?= angka($k) ?></td><td><?= persen($k, $t) ?></td><td></td></tr></tfoot></table>
<p class="mut"><?= JENIS[$laporan['jenis']][0] ?> dihitung sebagai iklan sendiri. Satu tayang dihitung bila iklan terlihat di layar paling sedikit <?= $laporan['jenis'] === 'tulisan' ? 'tiga detik' : 'satu detik' ?>, paling banyak sekali tiap 30 menit di satu perangkat. Perangkat adalah jumlah perangkat yang menampilkan iklan pada hari itu. Hitungan dari perangkat tanpa internet menyusul sampai <?= TELAT ?> hari. Pengguna ekoffice tidak memakai akun dan tidak dikenali, jadi angka ini adalah hitungan dari aplikasi, bukan audit pihak ketiga.</p>
<h2 class="sub">Jumlah pengguna ekoffice</h2><?= kotak(ringkasPakai()) ?><p class="mut"><?= ARTI_PAKAI ?></p>
</section><script nonce="<?= $nonce ?>">document.getElementById('cetak').onclick = () => print();</script>
<?php elseif ($jenis !== '' && $form): $ubah = isset($form['id']); ?>
<section id="isi"><h2><?= $ubah ? 'Ubah' : 'Tambah' ?> <?= strtolower(JENIS[$jenis][0]) ?></h2><p class="mut"><?= JENIS[$jenis][1] ?></p>
<form method="post" enctype="multipart/form-data"><?= $kunci ?><input type="hidden" name="jenis" value="<?= $jenis ?>"><input type="hidden" name="id" value="<?= e($form['id'] ?? '') ?>">
<?php if ($jenis === 'nama'): ?>
<label>Nama aplikasi sementara<small>Paling panjang 30 huruf.</small><input name="judul" maxlength="30" required value="<?= e($form['judul'] ?? '') ?>"></label>
<?php elseif ($jenis === 'kartu'): ?>
<label>Judul<input name="judul" maxlength="60" required value="<?= e($form['judul'] ?? '') ?>"></label>
<label>Keterangan<small>Paling panjang 140 huruf, boleh kosong.</small><textarea name="teks" maxlength="140" rows="2"><?= e($form['teks'] ?? '') ?></textarea></label>
<?php elseif ($jenis === 'tulisan'): ?>
<label>Tulisan<small>Paling panjang 140 huruf. Misalnya: Aplikasi ini disponsori oleh Toko Buku Ceria</small><input name="teks" maxlength="140" required value="<?= e($form['teks'] ?? '') ?>"></label>
<?php endif ?>
<?php if ($jenis === 'kartu'): $mb = fn($n) => round(min($n, batasUnggah()) / 1048576, 1) . ' MB'; ?>
<label>Gambar, GIF, atau video<small>Boleh kosong. Paling bagus mendatar, misalnya 1200 x 628 piksel. Video MP4 (H.264) atau WebM paling lama <?= DETIK_VIDEO ?> detik dan <?= $mb(MAKS_VIDEO) ?>. GIF atau WebP bergerak paling besar <?= $mb(MAKS_GERAK) ?>. Makin kecil makin baik, karena tiap perangkat mengunduhnya sekali.</small><input type="file" name="gambar" id="berkas" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" data-video="<?= min(MAKS_VIDEO, batasUnggah()) ?>" data-gerak="<?= min(MAKS_GERAK, batasUnggah()) ?>" data-detik="<?= DETIK_VIDEO ?>"></label>
<p class="mut" id="ket" role="status"></p><div id="pratinjau"></div>
<label id="lsampul"<?= empty($form['media']) ? ' hidden' : '' ?>>Gambar diam<small>Tampil sebelum video diputar, saat perangkat menghemat data, dan saat tanpa internet. Bila dikosongkan, diambil otomatis dari video.</small><input type="file" name="sampul" id="sampul" accept="image/png,image/jpeg,image/webp"></label>
<?php elseif ($jenis !== 'nama'): ?><label>Logo<small>PNG, JPG, atau WebP<?= $jenis === 'logo' ? '. Paling bagus berbentuk persegi.' : ', boleh kosong. Tampil kecil di depan tulisan.' ?></small><input type="file" name="gambar" accept="image/png,image/jpeg,image/webp"<?= $jenis === 'logo' && empty($form['gambar']) ? ' required' : '' ?>></label><?php endif ?>
<?php if (($form['media']['j'] ?? '') === 'video'): ?><video class="kini" controls muted playsinline preload="none" poster="<?= e($form['gambar']) ?>" src="kampanye.php?a=media&amp;f=<?= e($form['media']['f']) ?>"></video><?php endif ?>
<?php if (!empty($form['gambar'])): ?><img class="kini" src="<?= e($form['gambar']) ?>" alt="Gambar yang dipakai sekarang"><?php if ($jenis !== 'logo'): ?><label class="ck"><input type="checkbox" name="tanpa_gambar" value="1"> Hapus <?= empty($form['media']) ? 'gambar' : 'gambar dan video' ?> ini</label><?php endif; endif ?>
<label>Nama pemasang iklan<small>Bila diisi, tanda "Iklan" ditampilkan supaya pengguna tahu ini berbayar. Kosongkan hanya bila ini bukan iklan, misalnya pengumuman Anda sendiri.</small><input name="pengiklan" maxlength="40" value="<?= e($form['pengiklan'] ?? '') ?>"></label>
<label>Tautan<small>Dibuka di browser saat diklik. Harus diawali https://, boleh kosong. Tanpa tautan, klik tidak dihitung.</small><input type="url" name="tautan" maxlength="500" placeholder="https://" value="<?= e($form['tautan'] ?? '') ?>"></label>
<div class="dua"><label>Mulai (WIB)<input type="datetime-local" name="mulai" required value="<?= date('Y-m-d\TH:i', $form['mulai']) ?>"></label><label>Selesai (WIB)<input type="datetime-local" name="selesai" required value="<?= date('Y-m-d\TH:i', $form['selesai']) ?>"></label></div>
<button class="b pri" name="aksi" value="simpan">Simpan</button><a class="b" href="kelola.php">Batal</a></form></section>
<?php if ($jenis === 'kartu'): ?><script nonce="<?= $nonce ?>">
// Memeriksa video sebelum diunggah dan mengambil gambar diamnya. Semuanya di browser ini.
const $ = (i) => document.getElementById(i), B = $('berkas'), S = $('sampul'), K = $('ket'), P = $('pratinjau'), MB = (n) => (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
let sendiri = false, urut = 0;
S.onchange = () => { sendiri = S.files.length > 0; if (sendiri) B.setCustomValidity(''); };
const taruh = (sumber, w, h) => new Promise((ok, no) => {
  const s = Math.min(1, 1000 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
  c.getContext('2d').drawImage(sumber, 0, 0, c.width, c.height);
  c.toBlob((b) => { if (!b) return no(new Error()); if (!sendiri) { const d = new DataTransfer(); d.items.add(new File([b], 'sampul.jpg', { type: 'image/jpeg' })); S.files = d.files; } ok(); }, 'image/jpeg', 0.88);
});
const tunggu = (v, n) => new Promise((ok, no) => { v.addEventListener(n, ok, { once: true }); v.addEventListener('error', () => no(new Error('Video ini tidak bisa diputar di browser ini. Simpan ulang sebagai MP4 (H.264).')), { once: true }); setTimeout(() => no(new Error('Video ini terlalu lama dibaca. Simpan ulang sebagai MP4 (H.264).')), 20000); });
B.onchange = async () => {
  const n = ++urut, f = B.files[0]; P.replaceChildren(); K.textContent = ''; B.setCustomValidity(''); if (!sendiri) S.value = ''; $('lsampul').hidden = !f || !/^video|gif|webp/.test(f.type); if (!f) return;
  const video = f.type.startsWith('video/'), maks = video ? +B.dataset.video : /gif|webp/.test(f.type) ? +B.dataset.gerak : Infinity;
  try {
    if (f.size > maks) throw new Error(`Berkas ini ${MB(f.size)}. Paling besar ${MB(maks)}.`);
    if (!/^video|gif|webp/.test(f.type)) return;
    B.setCustomValidity('Berkas masih dibaca. Tunggu sebentar.'); K.textContent = 'Membaca berkas…';
    if (video) {
      const v = document.createElement('video'); v.className = 'kini'; v.muted = true; v.playsInline = true; v.controls = true; v.preload = 'auto'; const siap = tunggu(v, 'loadeddata'); v.src = URL.createObjectURL(f); P.append(v); await siap;
      if (!(v.duration <= +B.dataset.detik + 0.5)) throw new Error(`Lama video ${Number.isFinite(v.duration) ? Math.round(v.duration) + ' detik' : 'tidak diketahui'}. Paling lama ${B.dataset.detik} detik.`);
      const pindah = tunggu(v, 'seeked'); v.currentTime = Math.min(1, v.duration / 2); await pindah; await taruh(v, v.videoWidth, v.videoHeight); if (n !== urut) return;
      K.textContent = `Siap: ${Math.round(v.duration)} detik, ${MB(f.size)}. Gambar diam sudah diambil dari video.`;
    } else { const b = await createImageBitmap(f); await taruh(b, b.width, b.height); if (n !== urut) return; const i = document.createElement('img'); i.className = 'kini'; i.src = URL.createObjectURL(f); P.append(i); K.textContent = `Siap: ${MB(f.size)}.`; }
    B.setCustomValidity('');
  } catch (e) { if (n !== urut) return; const m = e.message || 'Berkas ini tidak bisa dibaca.'; B.setCustomValidity(m); K.textContent = m; }
};
</script><?php endif ?>
<?php else: $d = kampanye(); ?>
<section><h2>Pengguna</h2><p class="mut">Jumlah perangkat yang membuka ekoffice, tanpa identitas.</p><?= kotak(ringkasPakai()) ?><a class="b" href="?laporan=pengguna">Laporan pengguna</a></section>
<?php foreach (JENIS as $j => [$n, $ket]): ?>
<section><h2><?= $n ?></h2><p class="mut"><?= $ket ?></p><a class="b pri" href="?jenis=<?= $j ?>">Tambah <?= strtolower($n) ?></a><?php daftar($j, array_values(array_filter($d, fn($x) => $x['jenis'] === $j)), $kunci) ?></section>
<?php endforeach ?>
<section><h2>Pindah alamat web</h2><p class="mut">Bila ekoffice pindah domain atau hosting, file pengguna tidak ikut dengan sendirinya karena tersimpan di browser per alamat. Pilihan "Pindah ke alamat web baru" di jendela Pindah data mengirimkannya ke alamat baru.</p>
<?php $buka = alamatTerbuka(); ?><p>Sekarang tampil untuk: <b><?= $buka ? 'semua pengguna' : 'Anda saja, selama masuk di browser ini' ?></b></p>
<form method="post"><?= $kunci ?><input type="hidden" name="buka" value="<?= $buka ? '0' : '1' ?>"><button class="b" name="aksi" value="alamat"><?= $buka ? 'Tampilkan untuk saya saja' : 'Tampilkan untuk semua pengguna' ?></button></form>
<p class="mut">Nyalakan untuk semua pengguna hanya saat ekoffice benar-benar pindah, dan biarkan alamat lama tetap hidup sampai mereka selesai memindahkan filenya.</p></section>
<p class="mut">Perangkat yang tersambung internet memeriksa perubahan setiap dibuka dan setiap setengah jam. Jadwal dikirim ke perangkat dua hari sebelum mulai. Perangkat yang sedang tanpa internet tetap mengikuti tanggal yang sudah diterimanya, tetapi baru tahu soal Hentikan sekarang setelah tersambung lagi.</p>
<?php endif ?>
</main>
</body>
</html>
