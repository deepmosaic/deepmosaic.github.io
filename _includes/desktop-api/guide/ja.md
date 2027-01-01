# Deepmosaic デスクトップ API・MCP のはじめかた

## 1. このページについて

Deepmosaic デスクトップ API は、同じ PC で動くスクリプトや AI のクライアントから、起動中の Deepmosaic を操作するための機能です。

- 使えるのは、契約が有効な Enterprise プランの組織の利用者です。管理者もメンバーも使えます。
- Microsoft Store 版の Deepmosaic で使えます。
- つながるのは同じ PC からだけです。ほかの PC やインターネットからはつながりません。

使い方は 2 つあります。どちらも同じサーバーで動き、同じトークンを使います。

- **REST**: スクリプトや RPA ツールから、HTTP と JSON で呼びます。
- **MCP**: Claude Code や Claude Desktop などの AI のクライアントから、ツール (tool) として呼びます。

動画の取り込み、検出、枠の編集、書き出しなどを操作できます。

すべての操作の仕様は、次の URL で読めます。API が動いている間だけ開けます。

- 仕様書: `http://127.0.0.1:33376/docs`
- OpenAPI の定義: `http://127.0.0.1:33376/v1/openapi.json`

この案内は、「API・MCP」のページの「ドキュメントを開く」から開けます。

## 2. 準備

1. Deepmosaic にサインインし、アカウントのメニューの「組織」を選びます。開いた「組織の管理」で「API・MCP」を選びます。

   「API・MCP」が出ないときは、契約が有効な Enterprise プランの組織のアカウントでサインインしているかを確かめてください。組織のお支払いの確認中と利用の停止中は、項目が出ず、動いていた API も止まります。

2. 「API・MCP を動かす」をオンにします。初めはオフです。

   オンにするとすぐに動き、次に Deepmosaic を起動したときも自動で動きます。オフにすると止まり、次に起動したときも動きません。

3. 「トークンを発行」を押します。「トークンの名前」を入力し、「このトークンでできること」で範囲を選んで、「発行する」を押します。範囲は次の 2 つで、初めは Read が選ばれています。

   - **Read**: 一覧や状態を見るだけです。変更はできません。
   - **Write**: 見ることに加えて、操作、処理の開始、上書き、削除ができます。

   検出や書き出しを動かすなら Write を選びます。

   トークンの値が出るのは、発行したときの 1 回だけです。その場でコピーしてください。保管のしかたは「3. トークンの保管場所」にあります。

4. 「組織の管理」を閉じます。

   開いたままだと、検出の開始や設定の変更など、アプリの画面を通す操作が 409 `ui_dialog_open` で断られます。

5. `GET /v1/state` を呼んで、つながることを確かめます。確かめ方は「4. つなぎ方」にあります。

## 3. トークンの保管場所

トークンは、Deepmosaic を操作するための鍵です。パスワードと同じように扱ってください。

### トークンを書いてはいけない場所

- リポジトリ、共有のフォルダ、チャット、チケットに貼らないでください。
- Claude Code の `--scope project` は、設定を `.mcp.json` に書きます。このファイルはリポジトリに入るので、トークンの値を書かず、`${DEEPMOSAIC_DESKTOP_API_TOKEN}` の参照だけにします。HTTP でつなぐときは、自分だけの設定に入る `--scope user` を勧めます。
- URL のクエリや本文に入れないでください。API は `Authorization` ヘッダのトークンだけを受け付けます。
- stdio の入口は、トークンを環境変数だけから読みます。コマンドの引数では受け付けません。
- RPA ツールなどの実行の記録にヘッダが残る場合は、記録に出ないように伏せてください。

### 環境変数に置く

Windows のユーザー環境変数 `DEEPMOSAIC_DESKTOP_API_TOKEN` に置きます。PowerShell で次を実行すると入力を求められるので、コピーしたトークンを貼り付けて Enter を押します。

```powershell
[Environment]::SetEnvironmentVariable('DEEPMOSAIC_DESKTOP_API_TOKEN', (Read-Host 'Paste your token'), 'User')
```

トークンの値をコマンドの中に直接書かないでください。PowerShell のコマンドの履歴に残ることがあります。

設定した後は、開いているターミナルと AI のクライアントを再起動します。再起動するまでは、新しい値が読まれません。

ユーザー環境変数は、同じ Windows ユーザーで動くほかのプログラムからも読めます。

### 設定ファイルに値で書く場合

クライアントによっては、設定ファイルにトークンの値を書きます。

- Claude Desktop では、`%APPDATA%\Claude\claude_desktop_config.json` の `env` に書きます。
- 「API・MCP」のページの「MCP の設定」の内容にトークンの値を入れて使った場合も、そのクライアントの設定ファイルに値が残ります。

値を書いたファイルは、共有のフォルダ、同期するフォルダ、ほかの人も読めるバックアップ先に置かないでください。

### 分けて発行し、要らなくなったら取り消す

- トークンは 5 本まで発行できます。クライアントごとに分けて名前を付けておくと、1 本ずつ見分けて取り消せます。
- 範囲は、要る分だけにします。見るだけなら Read で足ります。
- 漏れたとき、漏れた疑いがあるときは、「API・MCP」のページでそのトークンを取り消し、発行し直してください。取り消したときから、そのトークンの要求は断られます。
- アプリでコピーしたトークンは、クリップボードの履歴には残りません。貼り付けた先には残ります。
- Deepmosaic に別の人がサインインすると、それまでのトークンはすべて無効になります。

## 4. つなぎ方

### どれを選ぶか

| つなぐもの | つなぎ方 |
|---|---|
| PowerShell | REST を HTTP で呼ぶ |
| curl | REST を HTTP で呼ぶ |
| Claude Code | MCP の HTTP (stdio も選べる) |
| Claude Desktop | MCP の stdio |
| Cursor (Grok Build) | MCP の HTTP |
| Codex | MCP の HTTP (stdio も選べる) |

**ほかの Windows ユーザーが同時にサインインしている PC (共有の PC やリモートデスクトップ) では、stdio を選べるアプリはすべて stdio でつないでください。** stdio の入口は、つないだ相手が本物の Deepmosaic かを確かめてからトークンを送ります。HTTP で直接つなぐ形と mcp-remote では、ほかのプログラムが先に同じポートを使っていても見分けられず、そのプログラムにトークンを送ってしまいます。

MCP のクライアントに貼り付ける内容は、「API・MCP」のページの「MCP の設定」からもコピーできます。コピーした内容の `<発行したトークン>` と書かれた部分を、発行したトークンの値に置き換えてください。この節の `<token>` も同じです。発行した直後の画面では、トークンの値を入れた内容をコピーできます。

以下の例は、環境変数 `DEEPMOSAIC_DESKTOP_API_TOKEN` を使います。置き方は「3. トークンの保管場所」にあります。

### PowerShell

Windows PowerShell 5.1 と PowerShell 7 の両方で動く書き方です。

```powershell
$r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:33376/v1/state' -Headers @{ Authorization = "Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" }
[Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) | ConvertFrom-Json
```

5.1 の `Invoke-RestMethod` は、応答の日本語を正しく読めません。プロジェクトやファイルの名前が文字化けするので、上のように UTF-8 として読みます。PowerShell 7 だけで使うなら、`Invoke-RestMethod` でかまいません。

断られたときは例外になります。理由は応答の本文に入っていて、読み方が 5.1 と 7 で違います。次の書き方は両方で動きます。

```powershell
try {
  $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:33376/v1/state' -Headers @{ Authorization = "Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" }
  [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) | ConvertFrom-Json
} catch {
  $response = $_.Exception.Response
  if ($_.ErrorDetails) {
    # PowerShell 7
    $_.ErrorDetails.Message
  } elseif ($response) {
    # Windows PowerShell 5.1
    $stream = $response.GetResponseStream()
    $stream.Position = 0
    [IO.StreamReader]::new($stream, [Text.Encoding]::UTF8).ReadToEnd()
  } else {
    # No response (Deepmosaic is not running, or the API is off)
    $_.Exception.Message
  }
}
```

### curl

PowerShell の中で実行します。Windows PowerShell 5.1 の `curl` は別のコマンドの別名なので、`curl.exe` と書きます。

```powershell
curl.exe -sS -H "Authorization: Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" http://127.0.0.1:33376/v1/state
```

これは結果を画面で見るための例です。5.1 で結果を変数や `ConvertFrom-Json` に渡すと、日本語が文字化けすることがあります。値を使うときは、上の PowerShell の書き方にしてください。

### Claude Code

HTTP でつなぎます。PowerShell で次を実行します。

```powershell
claude mcp add --transport http --scope user deepmosaic http://127.0.0.1:33376/mcp --header 'Authorization: Bearer ${DEEPMOSAIC_DESKTOP_API_TOKEN}'
```

- `--header` の値は、必ず単一引用符で囲みます。二重引用符にすると、PowerShell が先に `${…}` を自分の変数として読み、空にしてしまいます。
- 「MCP の設定」からコピーした命令は、トークンの値を入れる形です。上の命令は環境変数の名前だけを書くので、命令にも設定ファイルにも値が残りません。
- 環境変数を置いた後は、ターミナルと Claude Code を再起動してください。

stdio でつなぐときは、代わりに次を実行します。

```powershell
claude mcp add --scope user deepmosaic --env 'DEEPMOSAIC_DESKTOP_API_TOKEN=${DEEPMOSAIC_DESKTOP_API_TOKEN}' '--' Deepmosaic.exe --mcp-stdio
```

- `'--'` は引用符で囲みます。囲まないと PowerShell が取り除くことがあり、後ろの `--mcp-stdio` が Claude Code への指定として読まれます。
- 同じ名前では 2 つ登録できません。HTTP から切り替えるときは、先に `claude mcp remove deepmosaic --scope user` で外します。

くわしくは [Claude Code の MCP の文書](https://code.claude.com/docs/en/mcp) (英語) にあります。

### Claude Desktop

1. Claude Desktop の設定 → 開発者 → 構成を編集 (英語の画面では Settings → Developer → Edit Config) を選び、`%APPDATA%\Claude\claude_desktop_config.json` を開きます。
2. 下の内容を貼り付けて保存します。
3. Claude Desktop を完全に終了して、再起動します。ウィンドウを閉じるだけでは終了しません。通知領域 (トレイ) のアイコンから終了してください。

```json
{
  "mcpServers": {
    "deepmosaic": {
      "command": "Deepmosaic.exe",
      "args": ["--mcp-stdio"],
      "env": {
        "DEEPMOSAIC_DESKTOP_API_TOKEN": "<token>"
      }
    }
  }
}
```

このファイルにはトークンの値が残ります。「3. トークンの保管場所」のとおり、共有したり同期したりしないでください。

上の内容でつながらない場合は、代わりに次の内容を貼り付けます。mcp-remote で中継するため、Node.js が必要です。

```json
{
  "mcpServers": {
    "deepmosaic": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://127.0.0.1:33376/mcp",
        "--allow-http",
        "--header",
        "Authorization:${DEEPMOSAIC_AUTH}"
      ],
      "env": {
        "DEEPMOSAIC_AUTH": "Bearer <token>"
      }
    }
  }
}
```

`Authorization:` の後ろに空白を入れないでください。Windows の Claude Desktop では、空白の入った引数が正しく渡りません。

つながらないときの記録は、`%APPDATA%\Claude\logs` の `mcp.log` と `mcp-server-deepmosaic.log` にあります。

くわしくは [ローカルの MCP サーバーのつなぎ方の文書](https://modelcontextprotocol.io/docs/develop/connect-local-servers) (英語) にあります。

### Cursor (Grok Build)

`%USERPROFILE%\.cursor\mcp.json` に、次の内容を貼り付けます。

```json
{
  "mcpServers": {
    "deepmosaic": {
      "url": "http://127.0.0.1:33376/mcp",
      "headers": {
        "Authorization": "Bearer <token>"
      }
    }
  }
}
```

このファイルにもトークンの値が残ります。共有したり同期したりしないでください。

共有の PC では、代わりに Claude Desktop の 1 つ目の内容 (stdio) を貼り付けます。

### Codex

`%USERPROFILE%\.codex\config.toml` に、次の 2 つのうち、どちらか 1 つだけを書きます。どちらも同じ名前で登録するので、両方を書くと Codex が設定ファイルを読めません。「MCP の設定」には Codex 用の内容がないので、ここからコピーしてください。

HTTP でつなぐときは、次の内容です。

```toml
[mcp_servers.deepmosaic]
url = "http://127.0.0.1:33376/mcp"
bearer_token_env_var = "DEEPMOSAIC_DESKTOP_API_TOKEN"
```

stdio でつなぐときは、次の内容です。共有の PC では、こちらを使います。

```toml
[mcp_servers.deepmosaic]
command = "Deepmosaic.exe"
args = ["--mcp-stdio"]
env_vars = ["DEEPMOSAIC_DESKTOP_API_TOKEN"]
```

- どちらも、トークンを環境変数から読みます。設定ファイルに値は残りません。環境変数を置いた後は、ターミナルと Codex を再起動してください。
- stdio では、環境変数を置いただけではトークンが渡りません。`env_vars` に、上のとおり環境変数の名前を書きます。
- `codex mcp list` は、登録した設定を表示するだけです。つながったかは分かりません。
- トークンが違うときに、Codex が `codex mcp login deepmosaic` の実行を勧めることがあります。実行する必要はありません。環境変数に置いたトークンを直してください。

### すでに設定ファイルがあるとき

Claude Desktop と Cursor (Grok Build) の設定ファイルにほかのサーバーが書かれているときは、`mcpServers` の中に `deepmosaic` の部分だけを足してください。全体を置き換えると、ほかのサーバーの設定が消えます。

Codex の設定ファイルにほかの設定が書かれているときは、ファイルの末尾に足してください。

### ほかの MCP クライアント

HTTP の MCP サーバーを登録できるクライアントでは、次の URL とヘッダーを登録します。

```text
URL: http://127.0.0.1:33376/mcp
Authorization: Bearer <token>
```

コマンドを起動する形 (stdio) のクライアントでは、`Deepmosaic.exe` を引数 `--mcp-stdio` だけで起動するように登録し、環境変数 `DEEPMOSAIC_DESKTOP_API_TOKEN` でトークンを渡します。

### stdio の入口の注意

- Deepmosaic が動いていて、「API・MCP を動かす」がオンのときだけつながります。
- `Deepmosaic.exe --mcp-stdio` は、MCP のクライアントが起動するための入口です。ターミナルから手で起動しても、何も表示されないことがあります。
- 同じ Windows ユーザーで動く別のプログラムからは、トークンを守れません。
- `Deepmosaic.exe` は、Microsoft Store 版が置く別名です。見つからないときや別の製品が開くときは、Windows のスタートから「アプリの実行エイリアスの管理」を開き、Deepmosaic がオンになっているかを確かめてください。

### つながったかを確かめる

- **REST**: 上の `GET /v1/state` が状態を返せば、つながっています。Read のトークンで足ります。
- **Claude Code**: `claude mcp list` と `claude mcp get deepmosaic` で登録を見ます。トークンのところは `${DEEPMOSAIC_DESKTOP_API_TOKEN}` のままで、値は出ません。Claude Code の中では `/mcp` で状態とツールを見られます。stdio で登録したときは、信頼していないフォルダでこの 2 つのコマンドを実行すると、`Not checked (folder not trusted…)` と出て、つながったかが分かりません。そのときは、Claude Code の中の `/mcp` で見ます。
- **ほかのクライアント**: クライアントの画面で、`deepmosaic` のツールが並ぶかを見ます。

Read のトークンでは、見るためのツールだけが並びます。操作するためのツールが見えないときは、トークンの範囲が Write になっているかを確かめてください。

## 5. 基本の流れ

検出や書き出しなど、変更を伴う操作には、Write のトークンが必要です。Read のトークンでできるのは、状態やジョブを見ることだけです。

動画を 1 本検出して書き出すまでの流れは、次の 5 つの手順です。PowerShell の例は上から順に実行します。後の例は、前の例で作った変数を使います。MCP では、それぞれの手順で同じ名前のツールを呼びます。

- パスは絶対パスで渡します。`%USERPROFILE%` のような環境変数の書き方は、API の側では展開されません。例では PowerShell が展開してから渡しています。
- 本文を送るときは、`-ContentType` に `application/json; charset=utf-8` を指定します。Windows PowerShell 5.1 では、`charset=utf-8` を付けないと日本語のファイル名が壊れます。

### 状態を見る

使う操作は `getState` です。

```powershell
$ErrorActionPreference = 'Stop'
$headers = @{ Authorization = "Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" }

$state = Invoke-RestMethod -Method Get -Uri 'http://127.0.0.1:33376/v1/state' -Headers $headers
$state.blocked_by
$state.busy
```

- `blocked_by` は、変更を伴う操作を今は受け付けられない理由の一覧です。空でない間は、検出や書き出しを始められません。
- `busy` は、検出や書き出しなどの処理が実行中か一時停止中のとき、または API の操作の実行中に `true` になります。

`blocked_by` が空でも、検出中なら次の手順は 409 `detection_running` で断られます。

### 検出を始める

使う操作は `startDetection` です。必須の項目は `video_path` だけです。`input.mp4` は、実際の動画の名前に置き換えてください。

```powershell
$detection = @{ video_path = (Join-Path $env:USERPROFILE 'Videos\input.mp4') } | ConvertTo-Json
$started = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:33376/v1/detections' -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $detection
$jobId = $started.job.id
```

受け付けると 202 が返ります。`job.id` が、終わりを待つときに使うジョブの ID です。

検出中でも受け付けてほしいときは、本文の `queue` を `true` にすると、キューに積まれます。このときの待ち方は「6. 長い処理と待ち方」にあります。

### 検出の終わりを待つ

使う操作は `getJob` です。

```powershell
$ErrorActionPreference = 'Stop'
$headers = @{ Authorization = "Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" }

do {
  Start-Sleep -Seconds 2
  $response = Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:33376/v1/jobs/$jobId" -Headers $headers
  $job = $response.job
} while ($job.status -notin 'succeeded', 'failed', 'cancelled')

if ($job.status -ne 'succeeded') { throw "Detection $($job.status): $($job.error.reason)" }
$projectId = $job.result.project_id
if (-not $projectId) { throw 'No project ID. Check listProjects.' }
```

- `succeeded` になったら、`result.project_id` がプロジェクトの ID です。
- `failed` か `cancelled` のときは、次の手順へ進まないでください。`failed` の理由は `job.error` にあります。
- まれに、`succeeded` でも `result.project_id` が `null` のことがあります。検出が終わってから 30 秒の間に、一覧に登録されなかった場合です。書き出しへ進まず、`listProjects` で確かめてください。

### 書き出す

使う操作は `startEncode` です。必須の項目は `output_path` だけです。

```powershell
$outputPath = Join-Path $env:USERPROFILE 'Videos\output.mp4'
$encode = @{ output_path = $outputPath } | ConvertTo-Json
$started = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:33376/v1/projects/$projectId/encodes" -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $encode
$jobId = $started.job.id
```

- 出力先のフォルダは、先に作っておきます。
- 形式を指定しないと `mp4_h264` になります。拡張子は形式に合わせます。`mp4_h264` なら `.mp4` です。
- 同じ名前のファイルがあると、409 `output_exists` で断られます。置き換えるときは、本文の `overwrite` を `true` にします。

### 結果を受け取る

使う操作は、検出の終わりを待つときと同じ `getJob` です。

```powershell
$ErrorActionPreference = 'Stop'
$headers = @{ Authorization = "Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" }

do {
  Start-Sleep -Seconds 2
  $response = Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:33376/v1/jobs/$jobId" -Headers $headers
  $job = $response.job
} while ($job.status -notin 'succeeded', 'failed', 'cancelled')

if ($job.status -ne 'succeeded') { throw "Export $($job.status): $($job.error.reason)" }
Get-Item -LiteralPath $outputPath
```

`succeeded` になったら、`result.output_path` が書き出したファイルのパスです。Windows PowerShell 5.1 では、応答の日本語が文字化けして見えることがあります。例のように、書き出しのときに渡した値を使ってください。

### Premiere Pro へ送る場合

`sendToPremiere` は、Premiere Pro を起動せず、プラグインも入れません。先に Premiere Pro を起動しておき、初回のプラグインの導入は、アプリの画面の「Premiere Pro へインポート」で行ってください。`getPremiereStatus` の `prep` が `ready` なら送れます。

## 6. 長い処理と待ち方

検出や書き出しなどの長い処理は、終わりを待たずに 202 を返します。応答の `Location` ヘッダは `/v1/jobs/{id}` で、同じ ID が本文の `job.id` にも入っています。

### ジョブの終わりを待つ

`getJob` を 1 秒以上の間隔で呼び、`status` が `succeeded`、`failed`、`cancelled` のどれかになったら終わりです。`paused` は一時停止中で、終わりではありません。

次の例は、`$jobId` のジョブが終わるまで待ちます。キューに積んだ検出にも使えます。

```powershell
$ErrorActionPreference = 'Stop'
$headers = @{ Authorization = "Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" }

# Set $jobId to the job.id of the 202 response first.
do {
  Start-Sleep -Seconds 1
  $response = Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:33376/v1/jobs/$jobId" -Headers $headers
  $job = $response.job
  # A queued detection continues as another job.
  if ($job.superseded_by) { $jobId = $job.superseded_by }
} while ($job.superseded_by -or $job.status -notin 'succeeded', 'failed', 'cancelled')

$job.status
```

- **キューに積んだ検出**: `queue` を `true` にして積まれた検出の ID は、`que_…` です。このジョブは、検出が始まったときに `succeeded` になります。検出の続きは、`superseded_by` に入る `det_…` を `getJob` で見ます。
- **検出の終わり**: 検出の `succeeded` は、プロジェクトが一覧に登録された後に返ります。検出の処理が終わってから登録されるまでの最長 30 秒は、`status` が `running`、`stage` が `done` です。その間は `getState` の `busy` も `true` のままです。
- **ジョブの保存**: 終わったジョブは、1 時間、100 件まで残ります。Deepmosaic を終了するとすべて消えます。再起動した後に前のジョブを `getJob` で見ると、404 `not_found` が返ります。

MCP では、サーバーから進み具合の通知は届きません。`getJob` のツールを呼んで待ちます。

### 断られたとき

- **409 `busy`**: ほかの API の操作の実行中です。`Retry-After` ヘッダの秒数 (2 秒) を待ってからやり直します。REST では、`http://127.0.0.1:33376/v1/detections?wait_seconds=30` のように URL に `wait_seconds` を付けると、その秒数まで順番を待ちます。値は 0〜60 の整数です。本文には書けません。MCP では、少し待ってから呼び直してください。
- **429 `rate_limited`**: 要求の回数が多すぎます。`Retry-After` ヘッダの秒数を待ってからやり直します。続けて送れるのはトークンごとに 60 回までで、1 秒に 10 回分ずつ戻ります。トークンの誤りなどで認証に失敗した要求は、全体で 10 回まで、1 秒に 1 回分ずつ戻ります。
- **504 `ui_timeout`**: 操作の結果が分からない状態です。アプリの側では操作が済んでいるかもしれないので、そのままやり直さないでください。`listJobs` と `getState` を読み直してから、次にすることを決めます。

## 7. 人の操作と重なったとき

API は、画面で操作している人を優先します。人の作業と重なる操作は、次の 409 で断られます。人の作業が終わってからやり直してください。

- **`project_open_in_editor`**: 人がそのプロジェクトを開いています。
- **`ui_dialog_open`**: 画面でダイアログが開いています。「組織の管理」を開いている間も含みます。
- **`ui_busy`**: 人の操作の途中です。

逆に、API の操作の間は、アプリの画面の入力が止まります。ふつうは数秒です。画面の帯には、次の文が出ます。

- 操作の実行中は「API の操作を実行中のため、入力を一時的に止めています」と出ます。
- 直近 5 分に API の要求があると「API で操作中」と出ます。この帯だけのときは、人は画面を操作できます。

検出や書き出しなどの長い処理では、ジョブに切り替わると、また画面に入力できるようになります。処理が終わるまで止まり続けるわけではありません。

- API が開く編集のウィンドウは、前面に出ません。
- API で始めた書き出しは、書き出しの履歴に残りません。

## 8. エラーコードの一覧

### エラーの形

断られた要求の応答は、どの経路でも同じ形です。

```json
{
  "error": {
    "code": "busy",
    "message": "Another operation is in progress.",
    "retry_after_seconds": 2,
    "job_id": null,
    "reason": null,
    "operation_id": "startEncode",
    "held_seconds": 5
  }
}
```

値がない欄も省略せず、`null` を入れて返します。`message` は固定の英語の文なので、判定は `code` と `reason` で行ってください。`retry_after_seconds` は `Retry-After` ヘッダと同じ秒数です。

### エラーコードの表

| code | HTTP | 意味 | 対処 |
|---|---|---|---|
| `invalid_request` | 400 | JSON が壊れている、型が違う、知らない項目がある | 要求を直す |
| `invalid_argument` | 400 | 値が使える範囲の外 | 要求の値を直す |
| `unauthorized` | 401 | トークンがない、合わない、取り消されている | トークンと `Authorization` ヘッダを確かめる。取り消した後やアカウントを替えた後は、発行し直す |
| `forbidden_origin` | 403 | ブラウザのページから呼んでいる (`Origin` ヘッダが付いている) | スクリプトか MCP のクライアントから呼ぶ |
| `insufficient_scope` | 403 | トークンの範囲が足りない | Write のトークンを使う |
| `not_signed_in` | 403 | Deepmosaic にサインインしていない | 人がアプリでサインインする |
| `not_enterprise` | 403 | Enterprise プランの組織のアカウントでない | サインインしているアカウントを確かめる |
| `org_suspended` | 403 | 組織の利用が止まっている | やり直しても通らない。組織の管理者に確かめる |
| `org_payment_pending` | 403 | 組織のお支払いを確認中。アプリのほかの機能は使える | やり直しても通らない。組織の管理者に確かめる |
| `quota_exceeded` | 403 | 組織の検出時間か、本人に決めた最大時間が足りない | やり直しても通らない。組織の管理者に確かめる |
| `not_found` | 404 | 指定した ID のものがない | 一覧を読み直して、ID を直す |
| `unknown_route` | 404 | URL の経路がない | URL を直す |
| `feature_unavailable` | 404 | この環境では使えない機能 | やり直しても通らない。この機能を使わずに進める |
| `method_not_allowed` | 405 | HTTP のメソッドが違う | メソッドを直す |
| `busy` | 409 | 別の API の操作を実行中 | `Retry-After` の秒だけ待って、そのままやり直す |
| `project_open_in_editor` | 409 | 人がそのプロジェクトを編集で開いている | 人が編集を閉じてからやり直す |
| `ui_dialog_open` | 409 | アプリの画面にダイアログが開いている | 人がダイアログを閉じてからやり直す |
| `ui_busy` | 409 | 人の操作が進行中 | 人の操作が終わってからやり直す |
| `detection_running` | 409 | 検出を実行中 | 検出が終わってからやり直す。検出の開始は、`queue` を `true` にするとキューに積める |
| `encode_running` | 409 | 同じプロジェクトを書き出し中 | 書き出しが終わってからやり直す |
| `project_busy` | 409 | プロジェクトが別の処理で使われている | `reason` を見て、その処理が終わってからやり直す |
| `output_exists` | 409 | 出力のファイルが既にあるか、同じ出力がキューにある | 出力の名前を変える。今あるファイルを置き換えてよいときだけ `overwrite` を `true` にする |
| `invalid_state` | 409 | 今の状態ではできない操作 | `reason` を見て、状態を読み直してから決める |
| `payload_too_large` | 413 | 本文が 1 MiB を超えている | 要求を小さく分ける |
| `unsupported_media_type` | 415 | 本文が JSON でない | `Content-Type: application/json` を付けて、JSON で送る |
| `misdirected_host` | 421 | `Host` ヘッダが違う | URL を `http://127.0.0.1:33376` にする |
| `path_rejected` | 422 | 使えないパス | `reason` を見て、パスを直す |
| `rate_limited` | 429 | 短い間の要求が多すぎる | `Retry-After` の秒だけ待って、そのままやり直す |
| `internal_error` | 500 | 想定外のエラー | 状態を読み直してから決める |
| `not_implemented` | 501 | この版では使えない操作 | やり直しても通らない。この操作を使わずに進める |
| `shutting_down` | 503 | アプリが終了の準備をしている | アプリを再起動してからやり直す |
| `ui_not_ready` | 503 | アプリの画面の準備ができていない | `Retry-After` の秒だけ待って、そのままやり直す |
| `blocked` | 503 | アプリが操作を受けられる状態でない | `reason` を見る。値の意味は次の表にある |
| `ui_timeout` | 504 | アプリの画面が時間内に返事をしなかった。操作は終わっているかもしれない | そのままやり直さない。状態を読み直してから決める |

`reason` は、`code` をさらに細かく分ける値です。この案内にはすべての値を載せていません。知らない値が返ったときは、`code` で判断してください。操作ごとの説明は、仕様書 `http://127.0.0.1:33376/docs` にあります。

### `blocked` の理由の一覧

アプリが操作を受けられない理由を示す値です。`getState` の `blocked_by` にも同じ値が入ります。`assets_missing` だけは `startDetection` の応答にだけ出ます。

| 値 | 返ってくる応答 | 対処 | `Retry-After` |
|---|---|---|---|
| `shutting_down` | 503 `shutting_down` (`reason` はない) | アプリを再起動してからやり直す | — |
| `sign_in_required` | ふつうは先に 403 `not_signed_in` で断られる | 人がアプリでサインインする | — |
| `not_enterprise` | ふつうは先に 403 `not_enterprise`・`org_suspended`・`org_payment_pending` で断られる | 上の表のそれぞれの行を見る | — |
| `legal_consent` | 503 `blocked` の `reason` | 人がアプリのウィンドウを開いて同意する | — |
| `downloading_assets` | 503 `blocked` の `reason` | 必要なファイルの取得が終わるまで待ってやり直す | `5` |
| `setup_check_running` | 503 `blocked` の `reason` | 動作確認が終わるまで待ってやり直す | `5` |
| `starting` | 503 `blocked` の `reason` | 起動が終わるまで待ってやり直す | `5` |
| `assets_missing` | 503 `blocked` の `reason` (`startDetection` だけ) | 人がアプリを開いて、検出に必要なファイルを取得する | — |

- 503 `blocked` で断られるのは、状態を変える操作だけです。`getState` などの読む操作と、ジョブの中止、一時停止、再開、キューの取り消しは通ります。
- 403 は `getState` を含むすべての操作で返ります。
- 503 `shutting_down` の間は、読む操作もジョブの中止も含めて、すべての操作が断られます。

### MCP での失敗

- ツールの失敗は `isError: true` で返り、REST と同じ `error` の本文が付きます。
- 知らないツールの名前は、コード -32602 のエラーになります。
- トークンが違う、組織が使えない、要求が多すぎるなどのときは、ツールに届く前に HTTP の 401・403・421・429 で断られます。本文の形は REST と同じです。

## 9. 無人で動かすときの注意

### 自動で動かす

- 「API・MCP を動かす」をオンにしておくと、次に Deepmosaic を起動したときも API が自動で動きます。
- PC を起動した後に人がアプリを開かなくても動くようにするには、「Windows にサインインしたときに Deepmosaic を起動する」もオンにします。別のスイッチなので、両方をオンにしてください。Microsoft Store から入れたアプリでだけ使えます。
- Windows の設定、タスク マネージャー、組織のポリシーで自動の起動が止められているときは、「API・MCP」のページにそのことが出ます。
- Windows にサインインするまでは動きません。
- 両方がオンのとき、Windows にサインインした後はアプリのウィンドウを出さず、通知領域のアイコンだけで動きます。API を動かせないときはウィンドウが出ます。アプリにサインインしていないときとポートが使えないときはすぐに出ます。それ以外のときは 1 分あまり後に出ます。
- 「API・MCP を動かす」がオフなら、ウィンドウはふつうに開きます。
- API が要求を受け付け始めるのは、アプリが組織のプランを確かめた後です。それまではつながらないので、少し待ってからやり直してください。

### ウィンドウを閉じても動き続ける

- API が動いている間は、アプリのウィンドウの × を押してもウィンドウが隠れるだけで、アプリは終わりません。
- ウィンドウを戻すには、通知領域のアイコンを右クリックして「Deepmosaic を開く」を選びます。
- アプリを終えるには、同じメニューの「終了」を選びます。
- 「API を止める」を選ぶと、「API・MCP を動かす」もオフになります。次に起動したときも API は動きません。

### アプリの更新

- アプリが動いている間は、Microsoft Store の更新が適用されないことがあります。更新するときは、「終了」でアプリを終えてください。
- 更新の後の最初の起動では、同意を待っている間と、必要なファイルの取得、動作確認、起動の途中は、状態を変える操作が 503 `blocked` で断られます。何を待っているかは、`getState` の `blocked_by` で見分けます。値の意味は「8. エラーコードの一覧」にあります。
- 同意 (`legal_consent`) には人の操作が要ります。通知領域のアイコンからウィンドウを開いて操作してください。

### サインインと組織の状態

- アプリのサインインの期限が切れたときと、同じアカウントで別の端末にサインインしたときは、API が止まります。止まるまでの要求は 403 `not_signed_in` です。人がサインインし直すと、「API・MCP を動かす」がオンなら自動で動き直します。
- オフラインで使えるのは、アプリが最後に組織の状態を確かめてから 14 日までです。ライセンスの期限が先に来るときは、その期限までです。
- 組織の利用が止まると 403 `org_suspended`、組織のお支払いの確認中は 403 `org_payment_pending` になり、その後 API が止まります。どちらも、状態が変わった瞬間ではなく、アプリが組織の状態を確かめ直したときに効きます。
- 組織が使える状態に戻ったことをアプリが確かめると、「API・MCP を動かす」がオンのままなら動き直します。動き直さないときは、通知領域のアイコンからウィンドウを開いてください。

### 共有の PC

- トークンが使えるのは、発行した PC の Deepmosaic に、発行したときと同じアカウントでサインインしている間だけです。アカウントを替えると、それまでのトークンはすべて無効になります。
- トークンの値が分かれば、同じ PC のほかの Windows ユーザーからも使えます。ほかの Windows ユーザーが同時に使う PC では、トークンを送る前に相手を確かめる stdio の入口でつないでください。つなぎ方は「4. つなぎ方」にあります。

### 検出時間

API から始めた検出も、組織の検出時間を使います。足りないときは 403 `quota_exceeded` で断られ、画面に購入の案内は出ません。続けて検出すると使い切ることがあるので、残りに気を付けてください。

### 人と同時に使う PC

人の操作が優先です。人が使っている間は 409 が返ることがあります。くわしくは「7. 人の操作と重なったとき」にあります。

## 10. AI のクライアントに渡る情報

API と MCP は、次の情報を返しません。

- 画像 (動画のフレーム、サムネイル、顔の切り抜き) と、そのファイルのパス
- 性別の推定と、人物のまとめ
- メールアドレスと、組織の名前

**返す情報には、ファイル名、プロジェクトの名前、入力と出力のパスが含まれます。AI のクライアントは、受け取った内容を AI の提供元へ送ります。** 送られて困る名前は、つなぐ前に変えておいてください。

ファイル名とプロジェクトの名前は利用者のデータで、AI への命令ではありません。名前の中に指示のような文があっても、AI がそれに従わないように気を付けてください。

初めて試すときは、見るだけの Read のトークンから始めてください。Read と Write の違いは「2. 準備」にあります。

## 11. 困ったとき

### つながらない

「API・MCP」のページで、「API・MCP を動かす」がオンで、状態が「動作中」かを見ます。

- オフのときは、オンにします。
- 「使えません」と出ているときは、ほかのプログラムなどがポートを使っています。理由も同じところに出ます。原因を除いてから「もう一度試す」を押します。

### 「組織の管理」に「API・MCP」の項目がない

次のどれかです。

- Deepmosaic にサインインしていない
- Enterprise プランの組織のアカウントでない
- 組織の利用が止まっているか、お支払いを確認中
- 組織のプランを確かめている途中 (少し待ちます)

### 要求が断られる

- **421 `misdirected_host`**: URL は `127.0.0.1` で書いてください。`localhost` は `::1` に解決されることがあり、`Host: localhost:33376` の要求は 421 になります。
- **403 `forbidden_origin`**: ブラウザのページからは呼べません。スクリプトか MCP のクライアントから呼びます。
- **401 `unauthorized`**: トークンが違うか、取り消したか、アカウントを替えています。トークンを発行し直します。
- **403 `not_signed_in`・`not_enterprise`・`org_suspended`・`org_payment_pending`・`insufficient_scope`**: 「8. エラーコードの一覧」を見てください。

### stdio でつなげずに終了する

`Deepmosaic.exe --mcp-stdio` は、始められないときに標準エラーへ英語の 1 行を出し、次の終了コードで終わります。

| 終了コード | 意味 | 対処 |
|---|---|---|
| `1` | 内部のエラー | MCP のクライアントからつなぎ直す |
| `2` | 使い方の誤り (トークンの環境変数がない、トークンの形が違う、余分な引数がある) | 環境変数 `DEEPMOSAIC_DESKTOP_API_TOKEN` と、クライアントに登録した引数を直す |
| `3` | アプリが動いていないか、API がオフ | Deepmosaic を起動し、「API・MCP を動かす」をオンにしてからつなぎ直す |
| `4` | つないだ先が、今の Windows ユーザーの Deepmosaic だと確かめられない。トークンは送っていない | ポートを使っているほかのプログラムか、ほかの Windows ユーザーの Deepmosaic を終了してからつなぎ直す |

終了コード 3 のときに出る文は、次のとおりです。

```text
Deepmosaic is not running or its desktop API is off. Start Deepmosaic, turn on the desktop API, and try again.
```

### stdio でつないでいる途中の失敗

動き始めた後の失敗は、MCP のエラーとして返ります。`data.code` で見分けます。

| `data.code` | 意味 | 対処 |
|---|---|---|
| `app_not_running` | アプリが終わったか、API がオフになった | アプリを起動して API をオンにする。操作の途中で切れたときは、状態を読み直してから決める |
| `peer_not_verified` | つないだ先が、今の Windows ユーザーの Deepmosaic だと確かめられない。トークンは送っていない | 終了コード 4 と同じ |
| `bad_response` | API の応答を読めない | 操作は終わっているかもしれないので、状態を読み直してから決める |
| `too_large` | 要求が 1 MiB を超えている | 要求を小さく分ける |
| `parse_error` | 要求が JSON として読めない | クライアントが送る内容を直す |

API が要求を断ったときは、`data` に「8. エラーコードの一覧」の `code` と、`reason`、`http_status`、`retry_after_seconds` が入ります。例えば、トークンを取り消した後は `unauthorized` です。

stdio の入口は、要求ごとに API へつなぎ直します。途中でアプリが終わっても、アプリを再起動して API が動けば、次の要求から通ります。
