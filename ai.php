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
];
// Jalur selain percakapan dan daftar model: membuat gambar.
const JALUR = [
    'openai' => '#^images/generations$#', 'xai' => '#^images/generations$#',
    'openrouter' => '#^images(/models)?$#', 'gemini' => '#^models/[a-z0-9][a-z0-9.\-]{1,80}:generateContent$#',
    'cloudflare' => '#^run/@cf/black-forest-labs/flux-1-schnell$#',
    'lokal' => '#^images/generations$#', 'server' => '#^images/generations$#', 'custom' => '#^images/generations$#',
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
$jalur = (string)($in['jalur'] ?? '');
if ($jalur !== '' && !preg_match(JALUR[$p] ?? '#^$#', $jalur)) out(['error' => 'Jalur AI tidak dikenal.'], 400);
$asli = $p === 'gemini' && $jalur !== '';
if ($asli) $url = substr($url, 0, -strlen('/openai'));
if ($p === 'cloudflare' && $jalur !== '') $url = substr($url, 0, -strlen('/v1'));
$hdr = ['Content-Type: application/json', 'Accept: application/json', 'Expect:'];
if ($key !== '') $hdr[] = $asli ? 'x-goog-api-key: ' . $key : 'Authorization: Bearer ' . $key;
if ($p === 'claude') { $hdr[] = 'x-api-key: ' . $key; $hdr[] = 'anthropic-version: 2023-06-01'; }

@set_time_limit(0);
$beat = microtime(true);
$ch = curl_init($url . '/' . ($jalur !== '' ? $jalur : ($body ? 'chat/completions' : 'models')));
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 12,
    CURLOPT_TIMEOUT => $body ? 600 : 20,
    CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
    CURLOPT_HTTPHEADER => $hdr,
    CURLOPT_NOPROGRESS => false,
    // Spasi di depan JSON menjaga sambungan tetap hidup selama AI menulis, dan memberi tahu bila pengguna membatalkan
    CURLOPT_PROGRESSFUNCTION => function () use (&$beat): int {
        if (microtime(true) - $beat < 8) return 0;
        $beat = microtime(true);
        if (!headers_sent()) { header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Accel-Buffering: no'); }
        echo ' ';
        while (ob_get_level()) ob_end_flush();
        flush();
        return connection_aborted() ? 1 : 0;
    },
]);
if ($body) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE));
$raw = curl_exec($ch);
$http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$no = curl_errno($ch);
$err = curl_error($ch);
curl_close($ch);
$data = is_string($raw) ? json_decode($raw, true) : null;
out(['http' => $http, 'data' => $data, 'raw' => $data === null && is_string($raw) ? substr(trim(strip_tags($raw)), 0, 500) : '', 'net' => $no ? ($no === 28 ? 'timeout' : ($no === 60 || $no === 77 ? 'ssl' : 'gagal')) : '', 'detail' => $no ? $err : '']);
