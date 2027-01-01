# 開始使用 Deepmosaic 桌面 API 與 MCP

## 1. 關於本頁

Deepmosaic 桌面 API 是一項功能，可讓在同一台電腦上執行的指令碼或 AI 客戶端操作執行中的 Deepmosaic。

- 可使用的對象為合約有效的 Enterprise 組織的使用者。管理員與成員皆可使用。
- 可在 Microsoft Store 版的 Deepmosaic 中使用。
- 只能從同一台電腦連線。無法從其他電腦或網際網路連線。

使用方式有 2 種。兩者都在同一個伺服器上執行，並使用相同的權杖。

- **REST**：從指令碼或 RPA 工具以 HTTP 與 JSON 呼叫。
- **MCP**：從 Claude Code、Claude Desktop 等 AI 客戶端以 tool 的形式呼叫。

可以操作影片匯入、偵測、框的編輯、匯出等功能。

所有操作的規格都可以在下列 URL 閱讀。只有在 API 執行時才能開啟。

- 規格書：`http://127.0.0.1:33376/docs`
- OpenAPI 定義：`http://127.0.0.1:33376/v1/openapi.json`

您可以在「API 與 MCP」頁面按一下「開啟說明文件」來開啟本指南。

## 2. 準備

1. 登入 Deepmosaic，然後在帳號選單中選擇「組織」。在開啟的「組織管理」中選擇「API 與 MCP」。

   如果沒有顯示「API 與 MCP」，請確認您是否以合約有效的 Enterprise 組織的帳號登入。正在確認組織的付款時，以及組織的使用已暫停時，不會顯示此項目，執行中的 API 也會停止。

2. 開啟「執行 API 與 MCP」。初始狀態為關閉。

   開啟後會立即執行，下次啟動 Deepmosaic 時也會自動執行。關閉後會停止，下次啟動時也不會執行。

3. 按一下「發行權杖」。輸入權杖的名稱並選擇範圍，然後按一下「發行」。範圍有下列 2 種，初始選取的是 Read。

   - **Read**：僅能檢視清單與狀態，無法進行變更。
   - **Write**：除了檢視之外，還可以執行操作、開始處理、覆寫與刪除。

   如果要執行偵測或匯出，請選擇 Write。

   權杖的值只會在發行時顯示 1 次。請當場複製。存放位置請參閱「3. 權杖的存放位置」。

4. 關閉「組織管理」。

   如果保持開啟，開始偵測、變更設定等需要透過應用程式畫面的操作，會以 409 `ui_dialog_open` 遭到拒絕。

5. 呼叫 `GET /v1/state`，確認可以連線。確認方式請參閱「4. 連線方式」。

## 3. 權杖的存放位置

權杖是用來操作 Deepmosaic 的金鑰。請以與密碼相同的方式妥善保管。

### 不可寫入的位置

- 請勿貼到儲存庫、共用資料夾、聊天或工單中。
- Claude Code 的 `--scope project` 會將設定寫入 `.mcp.json`。此檔案會納入儲存庫，因此請勿寫入權杖的值，只寫入 `${DEEPMOSAIC_DESKTOP_API_TOKEN}` 的參照。以 HTTP 連線時，建議使用 `--scope user`，設定只會寫入您自己的設定中。
- 請勿放入 URL 的查詢字串或本文中。API 只接受 `Authorization` 標頭中的權杖。
- stdio 入口只會從環境變數讀取權杖，不接受以命令的引數傳入。
- 如果 RPA 工具等的執行記錄會留下標頭，請加以遮蔽，避免出現在記錄中。

### 存放在環境變數中

請存放在 Windows 的使用者環境變數 `DEEPMOSAIC_DESKTOP_API_TOKEN` 中。在 PowerShell 中執行下列命令後，會要求您輸入，請貼上已複製的權杖並按 Enter。

```powershell
[Environment]::SetEnvironmentVariable('DEEPMOSAIC_DESKTOP_API_TOKEN', (Read-Host 'Paste your token'), 'User')
```

請勿將權杖的值直接寫在命令中。該值可能會留在 PowerShell 的命令歷程記錄中。

設定之後，請重新啟動已開啟的終端機與 AI 客戶端。在重新啟動之前，不會讀取新的值。

以同一個 Windows 使用者執行的其他程式，也可以讀取使用者環境變數。

### 將值寫入設定檔時

有些客戶端需要將權杖的值寫入設定檔。

- 在 Claude Desktop 中，請寫入 `%APPDATA%\Claude\claude_desktop_config.json` 的 `env`。
- 如果在「API 與 MCP」頁面的「MCP 設定」內容中填入權杖的值來使用，該值也會留在該客戶端的設定檔中。

請勿將寫有該值的檔案放在共用資料夾、會同步的資料夾，或其他人也能讀取的備份位置。

### 分開發行，不再需要時撤回

- 權杖最多可發行 5 個。如果為每個客戶端分別發行並命名，就能逐一辨識並撤回。
- 範圍請只選擇必要的部分。如果只需要檢視，Read 就已足夠。
- 權杖外洩或疑似外洩時，請在「API 與 MCP」頁面撤回該權杖，然後重新發行。從撤回的那一刻起，使用該權杖的要求都會遭到拒絕。
- 在應用程式中複製的權杖不會留在剪貼簿的歷程記錄中，但會留在您貼上的位置。
- 如果有其他人登入 Deepmosaic，先前的權杖會全部失效。

## 4. 連線方式

### 如何選擇

| 要連線的項目 | 連線方式 |
|---|---|
| PowerShell | 以 HTTP 呼叫 REST |
| curl | 以 HTTP 呼叫 REST |
| Claude Code | MCP 的 HTTP（也可以選擇 stdio） |
| Claude Desktop | MCP 的 stdio |
| Cursor (Grok Build) | MCP 的 HTTP |
| Codex | MCP 的 HTTP（也可以選擇 stdio） |

**在有其他 Windows 使用者同時登入的電腦（共用電腦或遠端桌面）上，凡是可以選擇 stdio 的應用程式，請一律以 stdio 連線。** stdio 入口會先確認連線對象是否為真正的 Deepmosaic，然後才傳送權杖。以 HTTP 直接連線的方式與 mcp-remote，即使其他程式已搶先使用同一個連接埠也無法分辨，會將權杖傳送給該程式。

要貼到 MCP 客戶端的內容，也可以從「API 與 MCP」頁面的「MCP 設定」複製。請將複製的內容中寫著 `<已發行的權杖>` 的部分，替換為已發行的權杖的值。本節中的 `<token>` 也相同。剛發行權杖後的畫面中，可以複製已填入權杖的值的內容。

以下範例使用環境變數 `DEEPMOSAIC_DESKTOP_API_TOKEN`。存放方式請參閱「3. 權杖的存放位置」。

### PowerShell

這是在 Windows PowerShell 5.1 與 PowerShell 7 中都能執行的寫法。

```powershell
$r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:33376/v1/state' -Headers @{ Authorization = "Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" }
[Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) | ConvertFrom-Json
```

5.1 的 `Invoke-RestMethod` 無法正確讀取回應中的中文、日文等非 ASCII 字元。專案與檔案的名稱會變成亂碼，因此請如上所示以 UTF-8 讀取。如果只在 PowerShell 7 中使用，也可以使用 `Invoke-RestMethod`。

遭到拒絕時會擲回例外狀況。原因包含在回應的本文中，而 5.1 與 7 的讀取方式不同。下列寫法在兩者中都能執行。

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

請在 PowerShell 中執行。Windows PowerShell 5.1 的 `curl` 是另一個命令的別名，因此請寫成 `curl.exe`。

```powershell
curl.exe -sS -H "Authorization: Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" http://127.0.0.1:33376/v1/state
```

這是用來在畫面上檢視結果的範例。在 5.1 中，如果將結果傳給變數或 `ConvertFrom-Json`，中文、日文等非 ASCII 字元可能會變成亂碼。需要使用值時，請採用上方 PowerShell 的寫法。

### Claude Code

以 HTTP 連線。請在 PowerShell 中執行下列命令。

```powershell
claude mcp add --transport http --scope user deepmosaic http://127.0.0.1:33376/mcp --header 'Authorization: Bearer ${DEEPMOSAIC_DESKTOP_API_TOKEN}'
```

- `--header` 的值請務必以單引號括住。如果使用雙引號，PowerShell 會先將 `${…}` 當作自己的變數讀取，使其變成空值。
- 從「MCP 設定」複製的命令採用填入權杖值的形式。上方的命令只寫入環境變數的名稱，因此命令與設定檔中都不會留下該值。
- 設定環境變數之後，請重新啟動終端機與 Claude Code。

以 stdio 連線時，請改為執行下列命令。

```powershell
claude mcp add --scope user deepmosaic --env 'DEEPMOSAIC_DESKTOP_API_TOKEN=${DEEPMOSAIC_DESKTOP_API_TOKEN}' '--' Deepmosaic.exe --mcp-stdio
```

- `'--'` 請以引號括住。如果不括住，PowerShell 可能會將其移除，導致後方的 `--mcp-stdio` 被當作 Claude Code 的選項讀取。
- 無法以相同的名稱新增 2 個伺服器。從 HTTP 切換時，請先以 `claude mcp remove deepmosaic --scope user` 移除。

詳細資訊請參閱 [Claude Code 的 MCP 說明文件](https://code.claude.com/docs/en/mcp)（英文）。

### Claude Desktop

1. 在 Claude Desktop 中選擇「設定」→「開發人員」→「編輯設定」（英文畫面為 Settings → Developer → Edit Config），然後開啟 `%APPDATA%\Claude\claude_desktop_config.json`。
2. 貼上下方的內容並儲存。
3. 完全結束 Claude Desktop，然後重新啟動。只關閉視窗並不會結束。請從通知區域（系統匣）的圖示結束。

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

此檔案中會留下權杖的值。請依照「3. 權杖的存放位置」的說明，不要共用或同步此檔案。

若使用上方的內容無法連線，請改為貼上以下內容。此方式透過 mcp-remote 轉接，因此需要 Node.js。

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

請勿在 `Authorization:` 後方加入空格。在 Windows 的 Claude Desktop 中，含有空格的引數無法正確傳遞。

無法連線時的記錄位於 `%APPDATA%\Claude\logs` 的 `mcp.log` 與 `mcp-server-deepmosaic.log`。

詳細資訊請參閱 [連線至本機 MCP 伺服器的說明文件](https://modelcontextprotocol.io/docs/develop/connect-local-servers)（英文）。

### Cursor (Grok Build)

請將下列內容貼到 `%USERPROFILE%\.cursor\mcp.json`。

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

此檔案中也會留下權杖的值。請勿共用或同步此檔案。

在共用電腦上，請改為貼上 Claude Desktop 的第 1 個內容（stdio）。

### Codex

請在 `%USERPROFILE%\.codex\config.toml` 中，只寫入下列 2 個內容的其中 1 個。兩者會以相同的名稱新增，因此如果兩個都寫入，Codex 會無法讀取設定檔。「MCP 設定」中沒有 Codex 用的內容，請從這裡複製。

以 HTTP 連線時，請使用下列內容。

```toml
[mcp_servers.deepmosaic]
url = "http://127.0.0.1:33376/mcp"
bearer_token_env_var = "DEEPMOSAIC_DESKTOP_API_TOKEN"
```

以 stdio 連線時，請使用下列內容。在共用電腦上，請使用這個內容。

```toml
[mcp_servers.deepmosaic]
command = "Deepmosaic.exe"
args = ["--mcp-stdio"]
env_vars = ["DEEPMOSAIC_DESKTOP_API_TOKEN"]
```

- 兩者都會從環境變數讀取權杖。設定檔中不會留下權杖的值。設定環境變數之後，請重新啟動終端機與 Codex。
- 使用 stdio 時，只設定環境變數並不會傳遞權杖。請如上所示，在 `env_vars` 中寫入環境變數的名稱。
- `codex mcp list` 只會顯示已新增的設定，無法得知是否已連線。
- 權杖錯誤時，Codex 可能會建議執行 `codex mcp login deepmosaic`。不需要執行。請修正環境變數中的權杖。

### 已有設定檔時

如果 Claude Desktop 與 Cursor (Grok Build) 的設定檔中已寫有其他伺服器，請只將 `deepmosaic` 的部分加入 `mcpServers` 中。如果取代整個檔案，其他伺服器的設定會消失。

如果 Codex 的設定檔中已寫有其他設定，請將內容加到檔案的結尾。

### 其他 MCP 客戶端

在可以新增 HTTP MCP 伺服器的客戶端中，請新增下列 URL 與標頭。

```text
URL: http://127.0.0.1:33376/mcp
Authorization: Bearer <token>
```

在以啟動命令的方式（stdio）連線的客戶端中，請設定為只以引數 `--mcp-stdio` 啟動 `Deepmosaic.exe`，並透過環境變數 `DEEPMOSAIC_DESKTOP_API_TOKEN` 傳遞權杖。

### stdio 入口的注意事項

- 只有在 Deepmosaic 執行中，且「執行 API 與 MCP」已開啟時才能連線。
- `Deepmosaic.exe --mcp-stdio` 是供 MCP 客戶端啟動的入口。即使從終端機手動啟動，也可能不會顯示任何內容。
- 對於以同一個 Windows 使用者執行的其他程式，無法保護權杖。
- `Deepmosaic.exe` 是 Microsoft Store 版所設定的別名。如果找不到，或開啟了其他產品，請從 Windows 的「開始」開啟「管理應用程式執行別名」，確認 Deepmosaic 是否已開啟。

### 確認是否已連線

- **REST**：如果上方的 `GET /v1/state` 傳回狀態，就已連線。使用 Read 的權杖即可。
- **Claude Code**：以 `claude mcp list` 與 `claude mcp get deepmosaic` 檢視已新增的設定。權杖的部分會維持 `${DEEPMOSAIC_DESKTOP_API_TOKEN}`，不會顯示其值。在 Claude Code 中，可以使用 `/mcp` 檢視狀態與 tool。以 stdio 新增時，如果在尚未信任的資料夾中執行這 2 個命令，會顯示 `Not checked (folder not trusted…)`，無法得知是否已連線。此時請在 Claude Code 中以 `/mcp` 檢視。
- **其他客戶端**：在客戶端的畫面中，檢視是否列出 `deepmosaic` 的 tool。

使用 Read 的權杖時，只會列出僅供讀取的 tool。如果看不到用來操作的 tool，請確認權杖的範圍是否為 Write。

## 5. 基本流程

偵測、匯出等變更操作需要 Write 的權杖。使用 Read 的權杖只能檢視狀態與工作等資訊。

從偵測 1 部影片到匯出的流程，分為下列 5 個階段。PowerShell 的範例請由上而下依序執行。後面的範例會使用前面範例中建立的變數。在 MCP 中，請於各階段呼叫同名的 tool。

- 路徑請以絕對路徑傳遞。`%USERPROFILE%` 這類環境變數的寫法，在 API 端不會展開。範例中是由 PowerShell 展開後再傳遞。
- 傳送本文時，請在 `-ContentType` 指定 `application/json; charset=utf-8`。在 Windows PowerShell 5.1 中，如果沒有加上 `charset=utf-8`，含有中文、日文等非 ASCII 字元的檔案名稱會損毀。

### 檢視狀態

操作為 `getState`。

```powershell
$ErrorActionPreference = 'Stop'
$headers = @{ Authorization = "Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" }

$state = Invoke-RestMethod -Method Get -Uri 'http://127.0.0.1:33376/v1/state' -Headers $headers
$state.blocked_by
$state.busy
```

- `blocked_by` 是目前無法接受變更操作的原因清單。只要不是空的，就無法開始偵測或匯出。
- `busy` 會在偵測、匯出等處理正在執行或暫停時，或 API 操作執行中時變為 `true`。

即使 `blocked_by` 是空的，如果正在偵測，下一個階段仍會以 409 `detection_running` 遭到拒絕。

### 開始偵測

操作為 `startDetection`。必要的項目只有 `video_path`。請將 `input.mp4` 替換為實際的影片名稱。

```powershell
$detection = @{ video_path = (Join-Path $env:USERPROFILE 'Videos\input.mp4') } | ConvertTo-Json
$started = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:33376/v1/detections' -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $detection
$jobId = $started.job.id
```

接受後會傳回 202。`job.id` 是等待完成時所使用的工作 ID。

如果希望在偵測期間也能接受，請將本文的 `queue` 設為 `true`，就會加入佇列。此時的等待方式請參閱「6. 長時間處理與等待方式」。

### 等待偵測完成

操作為 `getJob`。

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

- 變為 `succeeded` 後，`result.project_id` 就是專案的 ID。
- 如果是 `failed` 或 `cancelled`，請勿進入下一個階段。`failed` 的原因位於 `job.error`。
- 在極少數情況下，即使是 `succeeded`，`result.project_id` 也可能是 `null`。這是偵測結束後 30 秒內未加入清單的情況。請勿繼續匯出，並以 `listProjects` 確認。

### 匯出

操作為 `startEncode`。必要的項目只有 `output_path`。

```powershell
$outputPath = Join-Path $env:USERPROFILE 'Videos\output.mp4'
$encode = @{ output_path = $outputPath } | ConvertTo-Json
$started = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:33376/v1/projects/$projectId/encodes" -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $encode
$jobId = $started.job.id
```

- 請先建立輸出位置的資料夾。
- 如果未指定格式，會使用 `mp4_h264`。副檔名須與格式相符。`mp4_h264` 對應 `.mp4`。
- 如果已有同名的檔案，會以 409 `output_exists` 遭到拒絕。要取代時，請將本文的 `overwrite` 設為 `true`。

### 取得結果

操作與等待偵測完成時相同，為 `getJob`。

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

變為 `succeeded` 後，`result.output_path` 就是已匯出檔案的路徑。在 Windows PowerShell 5.1 中，回應中的中文、日文等非 ASCII 字元可能會顯示為亂碼。請如範例所示，使用匯出時傳遞的值。

### 傳送至 Premiere Pro 時

`sendToPremiere` 不會啟動 Premiere Pro，也不會安裝增效模組。請先啟動 Premiere Pro，並在應用程式畫面的「匯入至 Premiere Pro」完成首次的增效模組安裝。如果 `getPremiereStatus` 的 `prep` 為 `ready`，就可以傳送。

## 6. 長時間處理與等待方式

偵測、匯出等長時間處理會傳回 202，而不等待處理完成。回應的 `Location` 標頭為 `/v1/jobs/{id}`，本文的 `job.id` 中也包含相同的 ID。

### 等待工作完成

請以 1 秒以上的間隔呼叫 `getJob`，當 `status` 變為 `succeeded`、`failed`、`cancelled` 其中之一時，就已結束。`paused` 是暫停中，並不是結束。

下列範例會等待到 `$jobId` 的工作結束為止。也可以用於已加入佇列的偵測。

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

- **已加入佇列的偵測**：將 `queue` 設為 `true` 而加入佇列的偵測，其 ID 為 `que_…`。此工作會在偵測開始時變為 `succeeded`。偵測的後續情況，請以 `getJob` 檢視 `superseded_by` 中的 `det_…`。
- **偵測的完成**：偵測的 `succeeded` 會在專案加入清單之後傳回。從執行結束到加入清單為止的最長 30 秒內，`status` 為 `running`，`stage` 為 `done`。在此期間，`getState` 的 `busy` 也會維持 `true`。
- **工作的保留**：已結束的工作最多保留 1 小時、100 筆。結束 Deepmosaic 後會全部消失。重新啟動後，如果以 `getJob` 檢視先前的工作，會傳回 404 `not_found`。

在 MCP 中，伺服器不會傳送進度通知。請呼叫 `getJob` 的 tool 來等待。

### 遭到拒絕時

- **409 `busy`**：其他 API 操作正在執行中。請等待 `Retry-After` 標頭的秒數（2 秒）後再重試。在 REST 中，如果像 `http://127.0.0.1:33376/v1/detections?wait_seconds=30` 這樣在 URL 加上 `wait_seconds`，最多會排隊等待該秒數。值為 0 至 60 的整數。無法寫在本文中。在 MCP 中，請稍候再重新呼叫。
- **429 `rate_limited`**：要求的次數過多。請等待 `Retry-After` 標頭的秒數後再重試。每個權杖最多可連續傳送 60 次，之後每 1 秒恢復 10 次。因權杖錯誤等原因而驗證失敗的要求，整體最多 10 次，之後每 1 秒恢復 1 次。
- **504 `ui_timeout`**：這是無法得知操作結果的狀態。操作可能已在應用程式端完成，因此請勿直接重試。請先重新讀取 `listJobs` 與 `getState`，再決定下一步。

## 7. 與使用者操作重疊時

API 會以正在畫面上操作的使用者為優先。與使用者的操作重疊的操作，會以下列 409 遭到拒絕。請在使用者的操作結束後再重試。

- **`project_open_in_editor`**：有人正開啟該專案。
- **`ui_dialog_open`**：畫面上開啟了對話方塊。也包括開啟「組織管理」的期間。
- **`ui_busy`**：使用者的操作正在進行中。

相反地，在 API 操作期間，應用程式畫面的輸入會停止。通常為數秒。畫面的橫條會顯示下列文字。

- 操作執行中，橫條上會出現「API 操作執行中，暫時停止輸入。」的文字。
- 如果最近 5 分鐘內有 API 的要求，會顯示「正透過 API 操作」。只顯示此橫條時，使用者可以操作畫面。

偵測、匯出等長時間處理，在切換為工作後就會恢復輸入。輸入並不會一直停止到處理結束為止。

- API 開啟的編輯視窗不會顯示在最上層。
- 以 API 開始的匯出不會留在匯出記錄中。

## 8. 錯誤 code 對照表

### 錯誤的格式

遭到拒絕的要求，無論使用哪個路由，回應的格式都相同。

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

欄位不會省略。沒有值的欄位為 `null`。`message` 是固定的英文句子，因此請以 `code` 與 `reason` 進行判斷。`retry_after_seconds` 與 `Retry-After` 標頭的秒數相同。

### code 對照表

| code | HTTP | 意義 | 呼叫端應採取的動作 |
|---|---|---|---|
| `invalid_request` | 400 | JSON 已損毀、型別不符，或含有未知的項目 | 修正要求 |
| `invalid_argument` | 400 | 值超出可用範圍 | 修正要求的值 |
| `unauthorized` | 401 | 沒有權杖、權杖不符，或權杖已撤回 | 確認權杖與 `Authorization` 標頭。撤回權杖或更換帳號之後，請重新發行 |
| `forbidden_origin` | 403 | 從瀏覽器的網頁呼叫（附有 `Origin` 標頭） | 從指令碼或 MCP 客戶端呼叫 |
| `insufficient_scope` | 403 | 權杖的範圍不足 | 使用 Write 的權杖 |
| `not_signed_in` | 403 | 未登入 Deepmosaic | 由使用者在應用程式中登入 |
| `not_enterprise` | 403 | 不是 Enterprise 組織的帳號 | 確認目前登入的帳號 |
| `org_suspended` | 403 | 組織的使用已暫停 | 重試也不會成功。請向組織的管理員確認 |
| `org_payment_pending` | 403 | 正在確認組織的付款。應用程式的其他功能可以使用 | 重試也不會成功。請向組織的管理員確認 |
| `quota_exceeded` | 403 | 組織的偵測時間，或為本人設定的時間上限不足 | 重試也不會成功。請向組織的管理員確認 |
| `not_found` | 404 | 找不到指定 ID 的項目 | 重新讀取清單，並修正 ID |
| `unknown_route` | 404 | 沒有此 URL 的路由 | 修正 URL |
| `feature_unavailable` | 404 | 在此環境中無法使用的功能 | 重試也不會成功。請不使用此功能繼續進行 |
| `method_not_allowed` | 405 | HTTP 方法不正確 | 修正方法 |
| `busy` | 409 | 其他 API 操作正在執行中 | 等待 `Retry-After` 的秒數後，直接重試 |
| `project_open_in_editor` | 409 | 有人正在編輯中開啟該專案 | 等使用者關閉編輯後再重試 |
| `ui_dialog_open` | 409 | 應用程式畫面上開啟了對話方塊 | 等使用者關閉對話方塊後再重試 |
| `ui_busy` | 409 | 使用者的操作正在進行中 | 等使用者的操作結束後再重試 |
| `detection_running` | 409 | 正在執行偵測 | 等偵測結束後再重試。開始偵測時，如果將 `queue` 設為 `true`，就可以加入佇列 |
| `encode_running` | 409 | 正在匯出同一個專案 | 等匯出結束後再重試 |
| `project_busy` | 409 | 專案正由其他處理使用 | 查看 `reason`，等該處理結束後再重試 |
| `output_exists` | 409 | 輸出檔案已存在，或佇列中有相同的輸出 | 變更輸出的名稱。只有在可以取代現有檔案時，才將 `overwrite` 設為 `true` |
| `invalid_state` | 409 | 在目前的狀態下無法執行的操作 | 查看 `reason`，重新讀取狀態後再決定 |
| `payload_too_large` | 413 | 本文超過 1 MiB | 將要求分割成較小的部分 |
| `unsupported_media_type` | 415 | 本文不是 JSON | 加上 `Content-Type: application/json`，並以 JSON 傳送 |
| `misdirected_host` | 421 | `Host` 標頭不正確 | 將 URL 改為 `http://127.0.0.1:33376` |
| `path_rejected` | 422 | 無法使用的路徑 | 查看 `reason`，並修正路徑 |
| `rate_limited` | 429 | 短時間內的要求過多 | 等待 `Retry-After` 的秒數後，直接重試 |
| `internal_error` | 500 | 未預期的錯誤 | 重新讀取狀態後再決定 |
| `not_implemented` | 501 | 在此版本中無法使用的操作 | 重試也不會成功。請不使用此操作繼續進行 |
| `shutting_down` | 503 | 應用程式正在準備結束 | 重新啟動應用程式後再重試 |
| `ui_not_ready` | 503 | 應用程式畫面尚未準備完成 | 等待 `Retry-After` 的秒數後，直接重試 |
| `blocked` | 503 | 應用程式處於無法接受操作的狀態 | 查看 `reason`。各個值的意義請參閱下一個表格 |
| `ui_timeout` | 504 | 應用程式畫面未在時限內回應。操作可能已經完成 | 請勿直接重試。重新讀取狀態後再決定 |

`reason` 是將 `code` 進一步細分的值。本指南並未列出所有的值。如果傳回未知的值，請以 `code` 判斷。各操作的說明請參閱規格書 `http://127.0.0.1:33376/docs`。

### `blocked` 的值

這些值說明應用程式無法接受操作的原因。`getState` 的 `blocked_by` 中也會包含相同的值。只有 `assets_missing` 僅出現在 `startDetection` 的回應中。

| 值 | 傳回方式 | 應採取的動作 | `Retry-After` |
|---|---|---|---|
| `shutting_down` | 503 `shutting_down`（沒有 `reason`） | 重新啟動應用程式後再重試 | — |
| `sign_in_required` | 通常會先以 403 `not_signed_in` 遭到拒絕 | 由使用者在應用程式中登入 | — |
| `not_enterprise` | 通常會先以 403 `not_enterprise`、`org_suspended`、`org_payment_pending` 遭到拒絕 | 參閱上表中各自的資料列 | — |
| `legal_consent` | 503 `blocked` 的 `reason` | 由使用者開啟應用程式的視窗並同意 | — |
| `downloading_assets` | 503 `blocked` 的 `reason` | 等待必要的檔案取得完成後再重試 | `5` |
| `setup_check_running` | 503 `blocked` 的 `reason` | 等待運作測試結束後再重試 | `5` |
| `starting` | 503 `blocked` 的 `reason` | 等待啟動完成後再重試 | `5` |
| `assets_missing` | 503 `blocked` 的 `reason`（僅限 `startDetection`） | 由使用者開啟應用程式，取得偵測所需的檔案 | — |

- 以 503 `blocked` 遭到拒絕的，只有會變更狀態的操作。`getState` 等讀取操作，以及工作的中止、暫停、繼續與佇列的取消，都可以執行。
- 403 會在包括 `getState` 在內的所有操作中傳回。
- 在 503 `shutting_down` 期間，包括讀取操作與工作的中止在內，所有操作都會遭到拒絕。

### MCP 中的失敗

- tool 的失敗會以 `isError: true` 傳回，並附上與 REST 相同的 `error` 本文。
- 未知的 tool 名稱會傳回 code 為 -32602 的錯誤。
- 權杖不正確、組織無法使用、要求過多等情況，會在到達 tool 之前以 HTTP 的 401、403、421、429 遭到拒絕。本文的格式與 REST 相同。

## 9. 無人操作執行時的注意事項

### 自動執行

- 如果開啟「執行 API 與 MCP」，下次啟動 Deepmosaic 時，API 也會自動執行。
- 如果希望在電腦啟動後，即使沒有人開啟應用程式也能執行，請一併開啟「登入 Windows 時啟動 Deepmosaic」。這是另一個開關，因此請將兩者都開啟。只有從 Microsoft Store 安裝的應用程式才能使用。
- 如果 Windows 的設定、工作管理員或組織的原則停止了自動啟動，「API 與 MCP」頁面會顯示該情況。
- 在登入 Windows 之前不會執行。
- 兩者都開啟時，登入 Windows 後不會顯示應用程式的視窗，只會以通知區域的圖示執行。無法執行 API 時會顯示視窗。未登入應用程式時與無法使用連接埠時會立即顯示，其他情況則在 1 分多鐘後顯示。
- 如果「執行 API 與 MCP」已關閉，視窗會照常開啟。
- API 會在應用程式確認組織的方案之後，才開始接受要求。在此之前無法連線，因此請稍候再重試。

### 關閉視窗後仍會繼續執行

- API 執行期間，即使按下應用程式視窗的 ×，也只會隱藏視窗，應用程式不會結束。
- 若要重新顯示視窗，請在通知區域的圖示上按右鍵，然後選擇「開啟 Deepmosaic」。
- 若要結束應用程式，請在同一個選單中選擇「結束」。
- 如果選擇「停止 API」，「執行 API 與 MCP」也會關閉。下次啟動時，API 也不會執行。

### 應用程式的更新

- 應用程式執行期間，可能不會套用 Microsoft Store 的更新。要更新時，請以「結束」來結束應用程式。
- 更新後首次啟動時，在同意、取得必要的檔案、運作測試與啟動的過程中，會變更狀態的操作會以 503 `blocked` 遭到拒絕。正在等待什麼，可以從 `getState` 的 `blocked_by` 分辨。各個值的意義請參閱「8. 錯誤 code 對照表」。
- 同意（`legal_consent`）需要由使用者操作。請從通知區域的圖示開啟視窗並進行操作。

### 登入與組織的狀態

- 應用程式的登入已過期時，以及以同一個帳號在其他裝置上登入時，API 會停止。在停止之前的要求會傳回 403 `not_signed_in`。有人重新登入後，如果「執行 API 與 MCP」已開啟，就會自動重新執行。
- 可以離線使用的期間，是從應用程式最後一次確認組織的狀態起 14 天內。如果授權的期限較早，則到該期限為止。
- 組織的使用暫停時會傳回 403 `org_suspended`，正在確認組織的付款時會傳回 403 `org_payment_pending`，之後 API 會停止。兩者都不是在狀態變更的瞬間生效，而是在應用程式重新確認組織的狀態時生效。
- 應用程式確認組織已恢復為可使用的狀態後，如果「執行 API 與 MCP」仍為開啟，就會重新執行。如果沒有重新執行，請從通知區域的圖示開啟視窗。

### 共用電腦

- 權杖只能用於發行時的電腦上的 Deepmosaic，且只有在以與發行時相同的帳號登入的期間才能使用。更換帳號後，先前的權杖會全部失效。
- 只要知道權杖的值，同一台電腦上的其他 Windows 使用者也能使用。在有其他 Windows 使用者同時使用的電腦上，請以 stdio 入口連線，此入口會在傳送權杖前先確認連線對象。連線方式請參閱「4. 連線方式」。

### 偵測時間

從 API 開始的偵測也會使用組織的偵測時間。不足時會以 403 `quota_exceeded` 遭到拒絕，畫面上不會顯示購買的說明。連續執行可能會將時間用盡，因此請留意剩餘時間。

### 與使用者同時使用的電腦

以使用者的操作為優先。有人使用期間，可能會傳回 409。詳細資訊請參閱「7. 與使用者操作重疊時」。

## 10. 提供給 AI 客戶端的內容

API 與 MCP 不會傳回下列內容。

- 圖片（影片的影格、縮圖、臉部的裁切圖片）及其檔案的路徑
- 性別的推估，以及人物的彙整
- 電子郵件地址與組織的名稱

**傳回的內容包含檔案名稱、專案的名稱，以及輸入與輸出的路徑。AI 客戶端會將收到的內容傳送給 AI 的供應商。** 如果有不希望傳送的名稱，請在連線之前先變更。

檔案名稱與專案的名稱是使用者的資料，不是給 AI 的命令。即使名稱中含有類似指示的文字，也請留意不要讓 AI 依照該文字執行。

初次試用時，請從僅能檢視的 Read 權杖開始。Read 與 Write 的差異請參閱「2. 準備」。

## 11. 疑難排解

### 無法連線

請在「API 與 MCP」頁面確認「執行 API 與 MCP」已開啟，且狀態為「執行中」。

- 如果已關閉，請將其開啟。
- 如果顯示「無法使用」，則是其他程式等正在使用連接埠。原因也會顯示在同一個位置。請排除原因後，再按一下「再試一次」。

### 組織管理中沒有「API 與 MCP」項目

原因為下列其中之一。

- 未登入 Deepmosaic
- 不是 Enterprise 組織的帳號
- 組織的使用已暫停，或正在確認付款
- 正在確認組織的方案（請稍候）

### 要求遭到拒絕

- **421 `misdirected_host`**：URL 請使用 `127.0.0.1`。`localhost` 可能會解析為 `::1`，而 `Host: localhost:33376` 的要求會傳回 421。
- **403 `forbidden_origin`**：無法從瀏覽器的網頁呼叫。請從指令碼或 MCP 客戶端呼叫。
- **401 `unauthorized`**：權杖不正確、已撤回，或已更換帳號。請重新發行權杖。
- **403 `not_signed_in`、`not_enterprise`、`org_suspended`、`org_payment_pending`、`insufficient_scope`**：請參閱「8. 錯誤 code 對照表」。

### stdio 入口結束

`Deepmosaic.exe --mcp-stdio` 無法開始時，會在標準錯誤輸出 1 行英文，並以下列結束代碼結束。

| 結束代碼 | 意義 | 應採取的動作 |
|---|---|---|
| `1` | 內部錯誤 | 從 MCP 客戶端重新連線 |
| `2` | 使用方式錯誤（沒有權杖的環境變數、權杖的格式不正確，或有多餘的引數） | 修正環境變數 `DEEPMOSAIC_DESKTOP_API_TOKEN`，以及在客戶端中設定的引數 |
| `3` | 應用程式未執行，或 API 已關閉 | 啟動 Deepmosaic，開啟「執行 API 與 MCP」後再重新連線 |
| `4` | 無法確認連線對象是目前 Windows 使用者的 Deepmosaic。權杖並未傳送 | 結束正在使用連接埠的其他程式，或其他 Windows 使用者的 Deepmosaic，然後重新連線 |

結束代碼為 3 時顯示的文字如下。

```text
Deepmosaic is not running or its desktop API is off. Start Deepmosaic, turn on the desktop API, and try again.
```

### 以 stdio 連線期間的失敗

開始執行後的失敗會以 MCP 錯誤傳回。請以 `data.code` 分辨。

| `data.code` | 意義 | 應採取的動作 |
|---|---|---|
| `app_not_running` | 應用程式已結束，或 API 已關閉 | 啟動應用程式並開啟 API。如果在操作途中中斷，請重新讀取狀態後再決定 |
| `peer_not_verified` | 無法確認連線對象是目前 Windows 使用者的 Deepmosaic。權杖並未傳送 | 與結束代碼 4 相同 |
| `bad_response` | 無法讀取 API 的回應 | 操作可能已經完成，因此請重新讀取狀態後再決定 |
| `too_large` | 要求超過 1 MiB | 將要求分割成較小的部分 |
| `parse_error` | 無法將要求讀取為 JSON | 修正客戶端傳送的內容 |

API 拒絕要求時，`data` 中會包含「8. 錯誤 code 對照表」中的 `code`，以及 `reason`、`http_status`、`retry_after_seconds`。例如，撤回權杖之後會是 `unauthorized`。

stdio 入口會在每次要求時重新連線至 API。即使應用程式在途中結束，只要重新啟動應用程式且 API 已執行，就會從下一個要求開始恢復正常。
