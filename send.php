<?php
/**
 * 下鴨別庵 お問い合わせフォームの送信先(本番サーバー pr-h.jp 用)
 *
 * - フォーム(js/main.js)から POST で受け取り、担当者のアドレスへメールで知らせる。
 * - 宛先・差出人は同じフォルダの send-config.php に書く(公開リポジトリには入れない。見本は send-config.sample.php)。
 * - 宛先はサーバー側で固定。フォームから宛先を変えることはできない。
 * - 返事は JSON。成功 {"ok":true} / 失敗は 4xx・5xx。
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $code, array $body): void
{
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'error' => 'method']);
}

$configFile = __DIR__ . '/send-config.php';
if (!is_file($configFile)) {
    respond(500, ['ok' => false, 'error' => 'config']);
}
$config = require $configFile;
$to = array_values(array_filter((array)($config['to'] ?? []), static fn($a) => filter_var($a, FILTER_VALIDATE_EMAIL)));
$from = (string)($config['from'] ?? '');
if (!$to || !filter_var($from, FILTER_VALIDATE_EMAIL)) {
    respond(500, ['ok' => false, 'error' => 'config']);
}

// 別のサイトから送られたものは受け付けない(ブラウザが Origin を付けたときだけ確かめる)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '') {
    $originHost = strtolower((string)parse_url($origin, PHP_URL_HOST));
    $selfHost = strtolower(preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? '')));
    if ($originHost === '' || $originHost !== $selfHost) {
        respond(403, ['ok' => false, 'error' => 'origin']);
    }
}

// 入力値: 文字列だけを受け取り、前後の空白を落とし、長さを切る
function field(string $name, int $max = 200, bool $multiline = false): string
{
    $v = $_POST[$name] ?? '';
    if (!is_string($v)) {
        return '';
    }
    $v = str_replace("\0", '', $v);
    $v = $multiline ? preg_replace("/\r\n?/", "\n", $v) : preg_replace('/[\r\n\t]+/', ' ', $v);
    $v = trim((string)$v);
    return mb_substr($v, 0, $max, 'UTF-8');
}

// 迷惑送信よけ: 人には見えない欄に何か入っていたら、送ったふりをして終える
if (field('website') !== '') {
    respond(200, ['ok' => true]);
}

$types = ['viewing' => '内覧予約', 'brochure' => '資料請求', 'question' => 'その他のご質問'];
$type = field('type', 20);
$family = field('family', 60);
$given = field('given', 60);
$email = field('email', 254);
$agree = field('agree', 10);

if (!isset($types[$type]) || $family === '' || $given === '' || $agree === ''
    || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(422, ['ok' => false, 'error' => 'invalid']);
}

$kana = field('kana', 120);
$tel = field('tel', 40);
$message = field('message', 4000, true);
$country = field('country_label', 80) ?: field('country', 10);
if (field('country') === 'OTHER') {
    $country = field('country_other', 80) ?: 'その他';
}
$lang = field('lang', 5) === 'en' ? '英語' : '日本語';
$page = field('page', 300);

// 内覧の希望日時: 2026-12-10 → 2026年12月10日（木）
function jpDate(string $ymd): string
{
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $ymd, $m) || !checkdate((int)$m[2], (int)$m[3], (int)$m[1])) {
        return '';
    }
    $dow = ['日', '月', '火', '水', '木', '金', '土'][(int)date('w', mktime(0, 0, 0, (int)$m[2], (int)$m[3], (int)$m[1]))];
    return sprintf('%d年%d月%d日（%s）', (int)$m[1], (int)$m[2], (int)$m[3], $dow);
}

$lines = [];
$lines[] = '下鴨別庵のサイトから、お問い合わせが届きました。';
$lines[] = '';
$lines[] = '■ ご用件';
$lines[] = $types[$type];
if ($type === 'viewing') {
    foreach ([1, 2, 3] as $n) {
        $d = jpDate(field('date' . $n, 10));
        $t = field('time' . $n, 20);
        if ($d !== '' || $t !== '') {
            $lines[] = '';
            $lines[] = "■ 第{$n}希望（日本時間）";
            $lines[] = trim($d . ' ' . $t);
        }
    }
}
if ($message !== '') {
    $lines[] = '';
    $lines[] = '■ ご質問・ご要望';
    $lines[] = $message;
}
$lines[] = '';
$lines[] = '■ お名前';
$lines[] = $family . ' ' . $given;
if ($kana !== '') {
    $lines[] = '';
    $lines[] = '■ ふりがな';
    $lines[] = $kana;
}
$lines[] = '';
$lines[] = '■ お住まいの国・地域';
$lines[] = $country !== '' ? $country : '（未入力）';
$lines[] = '';
$lines[] = '■ メールアドレス';
$lines[] = $email;
$lines[] = '';
$lines[] = '■ 電話番号';
$lines[] = $tel !== '' ? $tel : '（未入力）';
$lines[] = '';
$lines[] = '――――――――――――――――';
$lines[] = '表示言語：' . $lang;
$lines[] = '送信日時：' . (new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo')))->format('Y年n月j日 H:i');
if ($page !== '') {
    $lines[] = '送信したページ：' . $page;
}
$lines[] = '';
$lines[] = 'このメールに返信すると、お客様（' . $email . '）に届きます。';

$subject = '【下鴨別庵】' . $types[$type] . '：' . $family . ' ' . $given . ' 様';
$subject = preg_replace('/[\r\n]+/', ' ', $subject);

mb_language('uni');
mb_internal_encoding('UTF-8');
$headers = [
    'From' => mb_encode_mimeheader('下鴨別庵 お問い合わせフォーム', 'UTF-8') . ' <' . $from . '>',
    'Reply-To' => $email,
];

$sent = mb_send_mail(implode(', ', $to), $subject, implode("\n", $lines), $headers);
if (!$sent) {
    respond(500, ['ok' => false, 'error' => 'mail']);
}
respond(200, ['ok' => true]);
