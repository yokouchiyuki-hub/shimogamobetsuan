<?php
// 一時的な診断用（文字化けの原因調査）。メールは送らない。確認後に削除する。
header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');
if (!hash_equals('b44f11495dc42f743d1b1849cfe495ec2d7c1bde0db26fdb6411bc309fb2a130', hash('sha256', (string)($_GET['k'] ?? '')))) { http_response_code(404); exit; }
$ini = [];
foreach (['mbstring.encoding_translation','mbstring.http_input','mbstring.http_output','mbstring.internal_encoding','mbstring.language','mbstring.detect_order','mbstring.func_overload','default_charset','input_encoding','internal_encoding','sendmail_path','mail.add_x_header'] as $k) { $ini[$k] = ini_get($k); }
$v = $_POST['family'] ?? null;
$raw = file_get_contents('php://input');
$json = json_decode((string)$raw, true);
echo json_encode([
  'php' => PHP_VERSION, 'sapi' => PHP_SAPI, 'ini' => $ini,
  'mb_internal' => mb_internal_encoding(), 'mb_language' => mb_language(),
  'ctype' => $_SERVER['CONTENT_TYPE'] ?? '',
  'post_hex' => $v === null ? null : bin2hex($v), 'post_utf8' => $v === null ? null : mb_check_encoding($v, 'UTF-8'),
  'fields' => array_map(static fn($x) => is_string($x) ? ['utf8' => mb_check_encoding($x, 'UTF-8'), 'v' => $x, 'hex' => bin2hex(substr($x, 0, 24))] : null, $_POST),
  'raw_len' => strlen((string)$raw), 'json_hex' => is_array($json) && isset($json['family']) ? bin2hex($json['family']) : null,
], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
