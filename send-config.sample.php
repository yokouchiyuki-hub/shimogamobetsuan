<?php
// send-config.php の見本。コピーして send-config.php にし、宛先を書き換えて send.php と同じフォルダに置く
return [
    'to' => [
        'someone@example.com',
    ],
    // 差出人。SMTP(Google Workspace)で送るときは、その組織のドメインのアドレスにする(例 noreply@prhome.co.jp)
    'from' => 'noreply@example.com',

    // 送信方法。書かなければ、このサーバーの sendmail で送る(DKIM 署名がないので迷惑メールに入りやすい)。
    // Google Workspace 経由で送ると、Google が DKIM 署名を付けるので受信トレイに届きやすい。どちらか一方を使う。
    //
    // A) SMTP リレー(Google 管理コンソールで、このサーバーの IP を許可したとき。パスワード不要)
    // 'smtp' => [
    //     'host' => 'smtp-relay.gmail.com',
    //     'port' => 587,
    //     'helo' => 'pr-h.jp',
    // ],
    //
    // B) 差出人アカウントのアプリパスワードで送る
    // 'smtp' => [
    //     'host' => 'smtp.gmail.com',
    //     'port' => 587,
    //     'user' => 'noreply@example.com',
    //     'pass' => 'アプリパスワード16桁',
    //     'helo' => 'pr-h.jp',
    // ],
];
