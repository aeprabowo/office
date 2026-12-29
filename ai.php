<?php
// Perantara ke penyedia AI, karena sebagian besar penyedia tidak bisa dihubungi langsung dari browser.
// Key datang dari browser pada setiap permintaan dan tidak pernah disimpan atau dicatat di server.
// Alamat di URLS harus sama dengan daftar penyedia di assets/js/ai.js.
error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('zlib.output_compression', '0');

const URLS = [
    'expert' => ['https://andrieko.my.id/apikeybot/api/v1'],
    'gemini' => ['https://generativelanguage.googleapis.com/v1beta/openai'],
    'openai' => ['https://api.openai.com/v1'],
    'claude' => ['https://api.anthropic.com/v1'],
    'deepseek' => ['https://api.deepseek.com/v1'],
    'qwen' => ['https://dashscope-intl.aliyuncs.com/compatible-mode/v1', 'https://dashscope-us.aliyuncs.com/compatible-mode/v1', 'https://dashscope.aliyuncs.com/compatible-mode/v1'],
    'groq' => ['https://api.groq.com/openai/v1'],
    'openrouter' => ['https://openrouter.ai/api/v1'],
    'mistral' => ['https://api.mistral.ai/v1'],
    'xai' => ['https://api.x.ai/v1'],
    'together' => ['https://api.together.ai/v1'],
    'cerebras' => ['https://api.cerebras.ai/v1'],
    // Bukan AI: pencarian artikel di CORE, yang juga tidak bisa dihubungi langsung dari browser
    'core' => ['https://api.core.ac.uk/v3'],
];
// Jalur selain percakapan dan daftar model: gambar, video, dan suara.
const JALUR = [
    'openai' => '#^(images/(generations|edits)|audio/(speech|transcriptions))$#D',
    'xai' => '#^(images/(generations|edits)|videos/(generations|[A-Za-z0-9_\-]{8,80}))$#D',
    'openrouter' => '#^(images(/models)?|videos(/models|/[A-Za-z0-9_\-]{6,80}(/content\?index=0)?)?|audio/(speech|transcriptions)|models\?output_modalities=(speech|transcription))$#D',
    'gemini' => '#^(models/[a-z0-9][a-z0-9.\-]{1,80}:generateContent|interactions|files/[A-Za-z0-9_\-]{4,80}(:download\?alt=media)?)$#D',
    'groq' => '#^audio/(speech|transcriptions)$#D',
    'core' => '#^search/works/\?[A-Za-z0-9_.~%&=()\-]{3,3000}$#D',
    'cloudflare' => '#^run/@cf/(black-forest-labs/flux-(1-schnell|2-klein-4b)|openai/whisper-large-v3-turbo)$#D',
    'lokal' => '#^(images/(generations|edits)|audio/(speech|transcriptions))$#D', 'server' => '#^(images/(generations|edits)|audio/(speech|transcriptions))$#D', 'custom' => '#^(images/(generations|edits)|audio/(speech|transcriptions))$#D',
];
// Cloudflare memakai alamat berisi Account ID pengguna.
const CLOUDFLARE = '#^https://api\.cloudflare\.com/client/v4/accounts/[0-9a-f]{32}/ai/v1$#D';
// Penyedia dengan alamat bebas. Hanya dilayani bila ekoffice berjalan di komputer sendiri.
const BEBAS = ['lokal', 'server', 'custom'];

function out(array $d, int $code = 200): void
{
    if (!headers_sent()) {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
    }
    echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function privat(string $ip): bool
{
    return filter_var($ip, FILTER_VALIDATE_IP) && !filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
}
/** true bila ekoffice dibuka dari komputer sendiri atau jaringan kantor, bukan dari hosting publik. */
function server_lokal(): bool
{
    $host = strtolower(trim((string)preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? '')), '[]'));
    $ok = $host === 'localhost' || substr($host, -10) === '.localhost' || substr($host, -6) === '.local' || privat($host);
    $addr = (string)($_SERVER['SERVER_ADDR'] ?? '');
    return $ok && ($addr === '' || privat($addr));
}

// Header khusus tidak bisa dikirim oleh situs lain tanpa izin
if (($_SERVER['HTTP_X_MEJA'] ?? '') !== '1' || $_SERVER['REQUEST_METHOD'] !== 'POST') out(['error' => 'Permintaan ditolak.'], 403);
if (!function_exists('curl_init')) out(['error' => 'Ekstensi cURL di PHP belum aktif. Aktifkan extension=curl di php.ini.'], 500);
$in = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($in)) out(['error' => 'Permintaan tidak terbaca.'], 400);

$p = (string)($in['p'] ?? '');
$url = rtrim(trim((string)($in['url'] ?? '')), '/');
$key = trim((string)($in['key'] ?? ''));
if (preg_match('/[\x00-\x20\x7f-\xff]/', $key)) out(['error' => 'API key berisi spasi atau karakter yang tidak dikenal. Salin ulang key-nya.'], 400);
if (isset(URLS[$p])) {
    if ($url === '') $url = URLS[$p][0];
    if (!in_array($url, URLS[$p], true)) out(['error' => 'Alamat penyedia tidak dikenal.'], 400);
} elseif ($p === 'cloudflare') {
    if (!preg_match(CLOUDFLARE, $url)) out(['error' => 'Account ID Cloudflare tidak benar. Isinya 32 huruf dan angka.'], 400);
} elseif (in_array($p, BEBAS, true)) {
    if (!server_lokal()) out(['error' => 'Alamat AI sendiri hanya bisa dipakai lewat server bila ekoffice dijalankan di komputer sendiri.'], 403);
    if (!preg_match('#^https?://[^\s@?\#]+$#i', $url)) out(['error' => 'Alamat AI harus diawali http:// atau https://, sampai /v1.'], 400);
} else out(['error' => 'Penyedia tidak dikenal.'], 400);

$body = isset($in['body']) && is_array($in['body']) ? $in['body'] : null;
$form = isset($in['form']) && is_array($in['form']) ? $in['form'] : null;
$biner = !empty($in['biner']);
$jalur = (string)($in['jalur'] ?? '');
// Hasil video xAI ada di alamat tersendiri dan diunduh tanpa key
$unduh = $p === 'xai' && $biner && preg_match('#^https://([a-z0-9\-]+\.)*(x\.ai|grok\.com)/[^\s\\\\]+$#D', $jalur) ? $jalur : '';
if ($unduh !== '') $key = '';
elseif ($jalur !== '' && !preg_match(JALUR[$p] ?? '#^$#', $jalur)) out(['error' => 'Jalur AI tidak dikenal.'], 400);
if ($p === 'core' && ($key === '' || $jalur === '')) out(['error' => 'API key CORE belum diisi.'], 400);
$asli = $p === 'gemini' && $jalur !== '';
if ($asli) $url = substr($url, 0, -strlen('/openai'));
if ($p === 'cloudflare' && $jalur !== '') $url = substr($url, 0, -strlen('/v1'));
// Kolom multipart: teks, atau file berupa {data (base64), nama, tipe}
$pos = $body ? json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE) : null;
$tipe = 'application/json';
if ($form) {
    $batas = 'eko' . bin2hex(random_bytes(12));
    $tipe = 'multipart/form-data; boundary=' . $batas;
    $pos = '';
    foreach ($form as $k => $isi) {
        $k = preg_replace('/[^A-Za-z0-9_\[\]]/', '', (string)$k);
        foreach (is_array($isi) ? $isi : [$isi] as $x) {
            $pos .= '--' . $batas . "\r\nContent-Disposition: form-data; name=\"$k\"";
            if (is_array($x)) {
                $nama = preg_replace('/[^A-Za-z0-9._\-]/', '_', (string)($x['nama'] ?? 'file'));
                $jenis = preg_match('#^[a-z]+/[a-z0-9.+\-]+$#i', (string)($x['tipe'] ?? '')) ? $x['tipe'] : 'application/octet-stream';
                $pos .= "; filename=\"$nama\"\r\nContent-Type: $jenis\r\n\r\n" . base64_decode((string)($x['data'] ?? '')) . "\r\n";
            } else $pos .= "\r\n\r\n" . (string)$x . "\r\n";
        }
    }
    $pos .= '--' . $batas . "--\r\n";
}
unset($in, $body, $form);
$hdr = ['Content-Type: ' . $tipe, 'Accept: ' . ($biner ? '*/*' : 'application/json'), 'Expect:'];
if ($key !== '') $hdr[] = $asli ? 'x-goog-api-key: ' . $key : 'Authorization: Bearer ' . $key;
if ($p === 'claude') { $hdr[] = 'x-api-key: ' . $key; $hdr[] = 'anthropic-version: 2023-06-01'; }

@set_time_limit(0);
$beat = microtime(true);
$file = false;
$raw = '';
$ch = curl_init($unduh !== '' ? $unduh : $url . '/' . ($jalur !== '' ? $jalur : ($pos !== null ? 'chat/completions' : 'models')));
curl_setopt_array($ch, [
    CURLOPT_CONNECTTIMEOUT => 12,
    CURLOPT_TIMEOUT => $pos !== null || $biner ? 600 : 20,
    // Unduhan video sering dialihkan ke gudang file penyedianya
    CURLOPT_FOLLOWLOCATION => $biner && $pos === null,
    CURLOPT_MAXREDIRS => 3,
    CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
    // Video dan suara diteruskan sepotong demi sepotong, supaya tidak memenuhi memori server
    CURLOPT_WRITEFUNCTION => function ($c, string $s) use (&$raw, &$file, $biner): int {
        if ($biner && !$file && $raw === '' && !headers_sent() && curl_getinfo($c, CURLINFO_HTTP_CODE) === 200
            && preg_match('#^((audio|video|image)/[a-z0-9.+\-]+|application/octet-stream|binary/octet-stream)#i', (string)curl_getinfo($c, CURLINFO_CONTENT_TYPE), $m)) {
            $file = true;
            header('Content-Type: ' . $m[0]);
            header('X-Eko-File: 1');
            header('Cache-Control: no-store');
            header('X-Content-Type-Options: nosniff');
            header('Content-Disposition: attachment');
            header('X-Accel-Buffering: no');
            while (ob_get_level()) ob_end_clean();
        }
        if ($file) { echo $s; flush(); return connection_aborted() ? 0 : strlen($s); }
        $raw .= $s;
        return strlen($s);
    },
    CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
    CURLOPT_HTTPHEADER => $hdr,
    CURLOPT_NOPROGRESS => false,
    // Spasi di depan JSON menjaga sambungan tetap hidup selama AI menulis, dan memberi tahu bila pengguna membatalkan
    CURLOPT_PROGRESSFUNCTION => function () use (&$beat, &$file, $biner): int {
        if ($file || $biner || microtime(true) - $beat < 8) return 0;
        $beat = microtime(true);
        if (!headers_sent()) { header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Accel-Buffering: no'); }
        echo ' ';
        while (ob_get_level()) ob_end_flush();
        flush();
        return connection_aborted() ? 1 : 0;
    },
]);
if ($pos !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $pos);
curl_exec($ch);
if ($file) exit;
$http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$no = curl_errno($ch);
$err = curl_error($ch);
curl_close($ch);
$data = json_decode($raw, true);
out(['http' => $http, 'data' => $data, 'raw' => $data === null ? substr(trim(strip_tags($raw)), 0, 500) : '', 'net' => $no ? ($no === 28 ? 'timeout' : ($no === 60 || $no === 77 ? 'ssl' : 'gagal')) : '', 'detail' => $no ? $err : '']);
