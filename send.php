<?php
/**
 * 下鴨別庵 お問い合わせフォームの送信先(本番サーバー pr-h.jp 用)
 *
 * - フォーム(js/main.js)から POST で受け取り、
 *   1) 担当者のアドレスへメールで知らせる(返信するとお客様に届く)
 *   2) お客様へ受付の自動返信メールを送る(日本語表示なら日本語、英語表示なら英語)
 * - 宛先・差出人・送信方法(SMTP)は同じフォルダの send-config.php に書く(公開リポジトリには入れない。見本は send-config.sample.php)。
 * - 宛先はサーバー側で固定。フォームから担当者の宛先を変えることはできない。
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
    // 文字コード: ブラウザからは UTF-8 で届く。UTF-8 として正しくない値(古い端末・外部ツールからの送信など)は
    // 日本語の文字コード(Shift_JIS / EUC-JP / JIS)を推定して UTF-8 に直し、それでも直せない分は取り除く(化けた文字をメールに流さない)
    if (!mb_check_encoding($v, 'UTF-8')) {
        $enc = mb_detect_encoding($v, ['SJIS-win', 'eucJP-win', 'ISO-2022-JP'], true);
        $v = $enc ? mb_convert_encoding($v, 'UTF-8', $enc) : mb_scrub($v, 'UTF-8');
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

$types = [
    'viewing' => ['ja' => '内覧予約', 'en' => 'Private viewing'],
    'brochure' => ['ja' => '資料請求', 'en' => 'Brochure'],
    'question' => ['ja' => 'その他のご質問', 'en' => 'Other question'],
];
$type = field('type', 20);
$family = field('family', 60);
$given = field('given', 60);
$email = field('email', 254);
$agree = field('agree', 10);

if (!isset($types[$type]) || $family === '' || $given === '' || $agree === ''
    || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(422, ['ok' => false, 'error' => 'invalid']);
}

// 同じ人(IP)からの送信は1時間に10回まで(自動返信を悪用した大量送信よけ)
$ipKey = hash('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? '') . '|shimogamobetsuan');
$rateFile = sys_get_temp_dir() . '/sgb_form_' . $ipKey;
$now = time();
$hits = [];
if (is_file($rateFile)) {
    $hits = array_filter(array_map('intval', explode(',', (string)file_get_contents($rateFile))), static fn($t) => $t > $now - 3600);
}
if (count($hits) >= 10) {
    respond(429, ['ok' => false, 'error' => 'rate']);
}
$hits[] = $now;
@file_put_contents($rateFile, implode(',', $hits), LOCK_EX);

$isEn = field('lang', 5) === 'en';
$kana = field('kana', 120);
$tel = field('tel', 40);
$message = field('message', 4000, true);
$country = field('country_label', 80) ?: field('country', 10);
if (field('country') === 'OTHER') {
    $country = field('country_other', 80) ?: ($isEn ? 'Other' : 'その他');
}
$page = field('page', 300);

// 内覧の希望日時: 2026-12-10 → 2026年12月10日（木） / Thu, 10 Dec 2026
function fmtDate(string $ymd, bool $en): string
{
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $ymd, $m) || !checkdate((int)$m[2], (int)$m[3], (int)$m[1])) {
        return '';
    }
    $ts = mktime(0, 0, 0, (int)$m[2], (int)$m[3], (int)$m[1]);
    if ($en) {
        return date('D, j M Y', $ts);
    }
    $dow = ['日', '月', '火', '水', '木', '金', '土'][(int)date('w', $ts)];
    return sprintf('%d年%d月%d日（%s）', (int)$m[1], (int)$m[2], (int)$m[3], $dow);
}
$choices = [];  // [第n希望 => [ja, en]]
if ($type === 'viewing') {
    foreach ([1, 2, 3] as $n) {
        $d = field('date' . $n, 10);
        $t = field('time' . $n, 20);
        if (fmtDate($d, false) !== '' || $t !== '') {
            $choices[$n] = [trim(fmtDate($d, false) . ' ' . $t), trim(fmtDate($d, true) . ($t !== '' ? ', ' . $t : ''))];
        }
    }
}
$nameJa = $family . ' ' . $given;
$nameEn = $given . ' ' . $family;
$sentAt = (new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo')))->format('Y年n月j日 H:i');

mb_language('uni');
mb_internal_encoding('UTF-8');

// 送信の方法(send-config.php の 'smtp')
// - 'smtp' があれば、Google Workspace などの SMTP サーバー経由で送る。Google が DKIM 署名を付けるので、
//   差出人を noreply@prhome.co.jp にすれば SPF・DKIM・DMARC がそろい、迷惑メールに入りにくい。
// - 'smtp' がない、または SMTP で送れなかったときは、このサーバーの sendmail(mail())で送る(問い合わせを落とさないため)。
$smtp = is_array($config['smtp'] ?? null) && ($config['smtp']['host'] ?? '') !== '' ? $config['smtp'] : null;

function sendMail(string $to, string $subject, string $body, string $fromName, string $fromAddr, ?string $replyTo = null): bool
{
    global $smtp;
    // 英数字だけの名前は "" で囲む(( ) や , が名前の一部として扱われるように)
    $name = preg_match('/^[\x20-\x7E]+$/', $fromName)
        ? '"' . addcslashes($fromName, '"\\') . '"'
        : mb_encode_mimeheader($fromName, 'UTF-8');
    $headers = [
        'From' => $name . ' <' . $fromAddr . '>',
        'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding' => 'base64',
    ];
    if ($replyTo !== null) {
        $headers['Reply-To'] = $replyTo;
    }
    // 件名・本文は UTF-8 の BASE64 にして自分で組み立てる(PHP の版による mb_send_mail の違いに左右されないように)。
    $subject = mb_encode_mimeheader(preg_replace('/[\r\n]+/', ' ', $subject), 'UTF-8', 'B', "\r\n");
    $body = chunk_split(base64_encode(str_replace("\n", "\r\n", $body)), 76, "\r\n");

    if ($smtp !== null) {
        $rcpts = array_map('trim', explode(',', $to));
        $domain = substr(strrchr($fromAddr, '@'), 1);
        $head = ['Date' => date('r'), 'To' => implode(', ', $rcpts), 'Subject' => $subject]
            + $headers
            + ['Message-ID' => '<' . bin2hex(random_bytes(16)) . '@' . $domain . '>'];
        $data = '';
        foreach ($head as $k => $v) {
            $data .= $k . ': ' . $v . "\r\n";
        }
        $data .= "\r\n" . $body;
        $err = smtpSend($smtp, $fromAddr, $rcpts, $data);
        if ($err === null) {
            return true;
        }
        error_log('[shimogamobetsuan send.php] SMTP failed, falling back to mail(): ' . $err);
    }
    // -f で配送上の差出人(Return-Path)も差出人アドレスにする。付けないとサーバー既定(apache@サーバー名)になり、
    // 受信側の SPF 認証が差出人のドメインで行われず、迷惑メールに入りやすい。
    // (mb_send_mail は PHP の版によって5番目の引数 -f を sendmail に渡さないことがあるため使わない)
    return mail($to, $subject, $body, $headers, '-f' . $fromAddr);
}

// SMTP で1通送る。成功なら null、失敗ならその理由(パスワードは含めない)を返す。
// 587 は STARTTLS、465 は最初から TLS。user が空なら認証しない(Google の SMTP リレーで、このサーバーの IP を許可した場合)。
function smtpSend(array $c, string $from, array $rcpts, string $data): ?string
{
    $host = (string)$c['host'];
    $port = (int)($c['port'] ?? 587);
    $user = (string)($c['user'] ?? '');
    $pass = (string)($c['pass'] ?? '');
    $helo = (string)($c['helo'] ?? ($_SERVER['SERVER_NAME'] ?? 'localhost'));
    $timeout = (int)($c['timeout'] ?? 15);
    $ssl = ['peer_name' => $host, 'verify_peer' => true, 'verify_peer_name' => true];
    if (!empty($c['cafile'])) {
        $ssl['cafile'] = (string)$c['cafile'];  // 通常は不要(サーバーの既定の証明書で確かめる)
    }
    $tlsCtx = stream_context_create(['ssl' => $ssl]);
    $fp = @stream_socket_client(($port === 465 ? 'ssl://' : 'tcp://') . $host . ':' . $port, $errno, $errstr, $timeout, STREAM_CLIENT_CONNECT, $tlsCtx);
    if (!$fp) {
        return "connect {$host}:{$port}: {$errstr} ({$errno})";
    }
    stream_set_timeout($fp, $timeout);
    // 応答を読む(複数行の応答は「250-」が続き、最後が「250 」)
    $read = static function () use ($fp): array {
        $text = '';
        while (($line = fgets($fp, 1024)) !== false) {
            $text .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') {
                break;
            }
        }
        return [(int)substr($text, 0, 3), trim($text)];
    };
    $cmd = static function (string $line, array $ok, string $label = '') use ($fp, $read): ?string {
        fwrite($fp, $line . "\r\n");
        [$code, $text] = $read();
        return in_array($code, $ok, true) ? null : ($label !== '' ? $label : strtok($line, ' ')) . ': ' . $text;
    };
    $fail = static function (string $msg) use ($fp): string {
        @fwrite($fp, "QUIT\r\n");
        fclose($fp);
        return $msg;
    };

    [$code, $text] = $read();
    if ($code !== 220) {
        return $fail('greeting: ' . $text);
    }
    if ($e = $cmd('EHLO ' . $helo, [250])) {
        return $fail($e);
    }
    if ($port !== 465) {
        if ($e = $cmd('STARTTLS', [220])) {
            return $fail($e);
        }
        if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT') ? STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT : 0))) {
            return $fail('STARTTLS: handshake failed');
        }
        if ($e = $cmd('EHLO ' . $helo, [250])) {
            return $fail($e);
        }
    }
    if ($user !== '') {
        if (($e = $cmd('AUTH LOGIN', [334]))
            || ($e = $cmd(base64_encode($user), [334], 'AUTH user'))
            || ($e = $cmd(base64_encode($pass), [235], 'AUTH pass'))) {
            return $fail($e);
        }
    }
    if ($e = $cmd('MAIL FROM:<' . $from . '>', [250])) {
        return $fail($e);
    }
    foreach ($rcpts as $r) {
        if ($e = $cmd('RCPT TO:<' . $r . '>', [250, 251])) {
            return $fail($e);
        }
    }
    if ($e = $cmd('DATA', [354])) {
        return $fail($e);
    }
    // 行頭の「.」は「..」にする(SMTP の決まり)
    $data = preg_replace('/^\./m', '..', rtrim($data, "\r\n"));
    if ($e = $cmd($data . "\r\n.", [250], 'DATA end')) {
        return $fail($e);
    }
    @fwrite($fp, "QUIT\r\n");
    fclose($fp);
    return null;
}

// ---------- 1) 担当者への通知 ----------
$lines = [];
$lines[] = '下鴨別庵のサイトから、お問い合わせが届きました。';
$lines[] = 'お客様には、受付の自動返信メール（' . ($isEn ? '英語' : '日本語') . '）をお送りしています。';
// 自動返信と同じ「■項目：内容」の一覧にする(担当者が見比べやすいように)
$lines[] = '';
$lines[] = '=================================================================';
$lines[] = '■物件名：下鴨別庵（京都市左京区田中上柳町）';
$lines[] = '■ご用件：' . $types[$type]['ja'];
if ($choices) {
    $lines[] = '■ご希望の内覧日時（日本時間）';
    foreach ($choices as $n => $c) {
        $lines[] = '　第' . ['', '一', '二', '三'][$n] . '希望：' . $c[0];
    }
}
$lines[] = '■お名前：' . $nameJa;
if ($kana !== '') {
    $lines[] = '■ふりがな：' . $kana;
}
$lines[] = '■お住まいの国・地域：' . ($country !== '' ? $country : '（未入力）');
$lines[] = '■電話番号：' . ($tel !== '' ? $tel : '（未入力）');
$lines[] = '■メールアドレス：' . $email;
$lines[] = '■ご質問・ご要望：';
$lines[] = $message !== '' ? $message : '（なし）';
$lines[] = '=================================================================';
$lines[] = '';
$lines[] = '表示言語：' . ($isEn ? '英語' : '日本語');
$lines[] = '送信日時：' . $sentAt;
if ($page !== '') {
    $lines[] = '送信したページ：' . $page;
}
$lines[] = '';
$lines[] = 'このメールに返信すると、お客様（' . $email . '）に届きます。';

$sent = sendMail(
    implode(', ', $to),
    '【下鴨別庵】' . $types[$type]['ja'] . '：' . $nameJa . ' 様',
    implode("\n", $lines),
    '下鴨別庵 お問い合わせフォーム',
    $from,
    $email
);
if (!$sent) {
    respond(500, ['ok' => false, 'error' => 'mail']);
}

// ---------- 1.5) AI振り分けシステム(お客様対応管理表)へも送る ----------
// jp サイトのほかのフォームと同じ仕組み(Cloudflare Worker → 全件シート → GAS で判定・社内通知)。
// 送る部品は同じサーバーの pr-h.jp テーマのものを使う。失敗してもフォームは止めない(メールは上で送れている)。
// form_type は shimogamo_viewing / shimogamo_brochure / shimogamo_question(Worker と GAS に登録済み)。
$asDir = __DIR__ . '/../wp-content/themes/pr-h.jp/phpinc';
if (is_file($asDir . '/define.php') && is_file($asDir . '/apps_script_client.php')) {
    try {
        require_once $asDir . '/define.php';
        require_once $asDir . '/apps_script_client.php';
        $note = ['ご用件：' . $types[$type]['ja']];
        foreach ($choices as $n => $c) {
            $note[] = '第' . ['', '一', '二', '三'][$n] . '希望：' . $c[0];
        }
        $note[] = '表示言語：' . ($isEn ? '英語' : '日本語');
        send_to_apps_script('shimogamo_' . $type, [
            'name' => $nameJa,
            'tel' => $tel,
            'email' => $email,
            'address' => '',
            'body' => implode("\n", $lines),
            'note' => implode(' / ', $note),
        ]);
    } catch (Throwable $e) {
        error_log('[shimogamobetsuan send.php] AI振り分け連携で例外: ' . $e->getMessage());
    }
} else {
    error_log('[shimogamobetsuan send.php] AI振り分け連携の部品が見つからないためスキップ: ' . $asDir);
}

// ---------- 2) お客様への自動返信(届かなくても、担当者には届いているので成功として返す) ----------
$rule = '=================================================================';
$sign = [
    '──────────────────────────────────',
    '株式会社プリンシパルホーム',
    '〒194-0012 東京都町田市金森3丁目23-11',
    'フリーダイヤル：0120-021-541　TEL：042-706-8386',
    'https://pr-h.jp/',
    '下鴨別庵 特設サイト：https://pr-h.jp/shimogamobetsuan/',
    '──────────────────────────────────',
];
$r = [];
if (!$isEn) {
    $subject = $type === 'viewing' ? '【下鴨別庵】内覧のお申し込みを承りました' : '【下鴨別庵】お問い合わせを承りました';
    $r[] = $nameJa . ' 様';
    $r[] = '';
    if ($type === 'viewing') {
        $r[] = 'このたびは、京都・下鴨の邸宅「下鴨別庵」の内覧にお申し込みいただき、';
        $r[] = '誠にありがとうございます。';
        $r[] = '株式会社プリンシパルホームでございます。';
        $r[] = '';
        $r[] = 'お申し込みの内容を拝見のうえ、担当者より3営業日以内に、';
        $r[] = '内覧の日時と当日のご案内をご連絡申し上げます。';
        $r[] = '内覧日時は、担当者からのご連絡をもって確定となります。';
        $r[] = '今しばらくお待ちくださいますよう、お願い申し上げます。';
    } else {
        $r[] = 'このたびは、京都・下鴨の邸宅「下鴨別庵」へお問い合わせいただき、';
        $r[] = '誠にありがとうございます。';
        $r[] = '株式会社プリンシパルホームでございます。';
        $r[] = '';
        $r[] = 'お問い合わせの内容を拝見のうえ、担当者より3営業日以内に、';
        $r[] = 'メールにてご返信申し上げます。';
        $r[] = '今しばらくお待ちくださいますよう、お願い申し上げます。';
    }
    $r[] = '';
    $r[] = '万が一、3営業日を過ぎても担当者からの連絡がない場合は、';
    $r[] = '誠に恐れ入りますが、下記の窓口までお問い合わせください。';
    $r[] = '';
    $r[] = '【お問い合わせ窓口】';
    $r[] = 'フリーダイヤル：0120-021-541';
    $r[] = '受付時間：9:30〜18:00（火曜・水曜定休）';
    $r[] = '';
    $r[] = 'お申し込みの内容は以下のとおりです。';
    $r[] = '念のため、お間違いがないかご確認ください。';
    $r[] = '';
    $r[] = $rule;
    $r[] = '■物件名：下鴨別庵（京都市左京区田中上柳町）';
    $r[] = '■ご用件：' . $types[$type]['ja'];
    if ($choices) {
        $r[] = '■ご希望の内覧日時（日本時間）';
        foreach ($choices as $n => $c) {
            $r[] = '　第' . ['', '一', '二', '三'][$n] . '希望：' . $c[0];
        }
    }
    $r[] = '■お名前：' . $nameJa;
    if ($kana !== '') {
        $r[] = '■ふりがな：' . $kana;
    }
    $r[] = '■お住まいの国・地域：' . ($country !== '' ? $country : '（未入力）');
    $r[] = '■電話番号：' . ($tel !== '' ? $tel : '（未入力）');
    $r[] = '■メールアドレス：' . $email;
    $r[] = '■ご質問・ご要望：';
    $r[] = $message !== '' ? $message : '（なし）';
    $r[] = $rule;
    $r[] = '';
    $r[] = '※本メールは送信専用のアドレスからお送りしております。';
    $r[] = '　ご返信いただいてもお答えいたしかねますので、ご了承ください。';
    $r[] = '※本メールにお心当たりのない場合は、お手数ですが上記窓口までご連絡ください。';
    $r[] = '';
    $r = array_merge($r, $sign);
    $fromName = '株式会社プリンシパルホーム（下鴨別庵）';
} else {
    $subject = $type === 'viewing'
        ? '[Shimogamo Betsuan] We have received your viewing request'
        : '[Shimogamo Betsuan] We have received your enquiry';
    $r[] = 'Dear ' . $nameEn . ',';
    $r[] = '';
    if ($type === 'viewing') {
        $r[] = 'Thank you for requesting a private viewing of the residence';
        $r[] = '"Shimogamo Betsuan" in Shimogamo, Kyoto.';
        $r[] = '';
        $r[] = 'Our staff will review your request and contact you by email within';
        $r[] = 'three business days to arrange the date, time and details of your visit.';
        $r[] = 'Your viewing is confirmed once you receive that email.';
    } else {
        $r[] = 'Thank you for contacting us about the residence';
        $r[] = '"Shimogamo Betsuan" in Shimogamo, Kyoto.';
        $r[] = '';
        $r[] = 'Our staff will review your message and reply by email within';
        $r[] = 'three business days.';
    }
    $r[] = '';
    $r[] = 'If you have not heard from us after three business days, please';
    $r[] = 'contact us again through the form on our website, or call us:';
    $r[] = '  +81-42-706-8386 (from outside Japan)';
    $r[] = '  0120-021-541 (toll-free within Japan)';
    $r[] = '  9:30-18:00 Japan time, closed on Tuesdays and Wednesdays';
    $r[] = '';
    $r[] = 'Here is a copy of your request:';
    $r[] = '';
    $r[] = $rule;
    $r[] = 'Property: Shimogamo Betsuan (Tanaka Kamiyanagi-cho, Sakyo-ku, Kyoto)';
    $r[] = 'Enquiry: ' . $types[$type]['en'];
    if ($choices) {
        $r[] = 'Preferred viewing dates (Japan time):';
        foreach ($choices as $n => $c) {
            $r[] = '  ' . ['', '1st', '2nd', '3rd'][$n] . ' choice: ' . $c[1];
        }
    }
    $r[] = 'Name: ' . $nameEn;
    $r[] = 'Country / region: ' . ($country !== '' ? $country : '-');
    $r[] = 'Phone: ' . ($tel !== '' ? $tel : '-');
    $r[] = 'Email: ' . $email;
    $r[] = 'Message:';
    $r[] = $message !== '' ? $message : '-';
    $r[] = $rule;
    $r[] = '';
    $r[] = '* This email was sent from a send-only address. Replies to this';
    $r[] = '  address cannot be answered.';
    $r[] = '* If you did not make this request, please let us know using the';
    $r[] = '  contact details above.';
    $r[] = '';
    $r[] = '──────────────────────────────────';
    $r[] = 'Principal Home Co., Ltd.';
    $r[] = '3-23-11 Kanamori, Machida-shi, Tokyo 194-0012, Japan';
    $r[] = 'Tel: +81-42-706-8386';
    $r[] = 'https://pr-h.jp/';
    $r[] = 'Shimogamo Betsuan: https://pr-h.jp/shimogamobetsuan/?lang=en';
    $r[] = '──────────────────────────────────';
    $fromName = 'Principal Home (Shimogamo Betsuan)';
}
sendMail($email, $subject, implode("\n", $r), $fromName, $from);

respond(200, ['ok' => true]);
