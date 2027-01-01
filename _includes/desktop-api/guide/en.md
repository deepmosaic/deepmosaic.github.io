# Getting started with the Deepmosaic desktop API and MCP

## 1. About this page

The Deepmosaic desktop API is an interface that lets scripts and AI clients on the same PC control Deepmosaic while it is running.

- It is available to users in an Enterprise organization with an active contract. Both admins and members can use it.
- It works with the Microsoft Store version of Deepmosaic.
- Only the same PC can connect. Other PCs and the internet can't connect.

There are two interfaces. Both run on the same server and use the same token.

- **REST**: Called from scripts and RPA tools with HTTP and JSON.
- **MCP**: Called as tools from AI clients such as Claude Code and Claude Desktop.

You can import videos, run detection, edit boxes, export, and more.

You can read the reference for every operation at the following URLs. They open only while the API is running.

- API reference: `http://127.0.0.1:33376/docs`
- OpenAPI definition: `http://127.0.0.1:33376/v1/openapi.json`

You can open this guide from **Open documentation** on the **API & MCP** page.

## 2. Getting ready

1. Sign in to Deepmosaic and choose **Organization** from the account menu. In **Organization management**, which opens, choose **API & MCP**.

   If **API & MCP** doesn't appear, check that you are signed in with an account in an Enterprise organization with an active contract. While the organization's payment is being confirmed or the organization is suspended, the item doesn't appear, and an API that was running also stops.

2. Turn on **Run API & MCP**. It is off at first.

   When you turn it on, the API starts right away, and it also starts automatically the next time you launch Deepmosaic. When you turn it off, the API stops, and it doesn't start the next time you launch the app either.

3. Press **Issue token**. Enter a token name, choose a scope, and press **Issue**. There are two scopes, and Read is selected at first.

   - **Read**: Can view lists and status. Can't change anything.
   - **Write**: Can do everything Read can, plus control the app, start processing, overwrite, and delete.

   Choose Write if you want to run detection or export.

   The token value is shown only once, when you issue it. Copy it right then. For where to keep it, see "3. Storing your token".

4. Close **Organization management**.

   While it is open, operations that go through the app's screen, such as starting a detection or changing settings, are rejected with 409 `ui_dialog_open`.

5. Call `GET /v1/state` to check that you can connect. For how to check, see "4. Connecting".

## 3. Storing your token

A token is a key for controlling Deepmosaic. Treat it the same way as a password.

### Where not to write it

- Don't paste it into repositories, shared folders, chats, or tickets.
- `--scope project` in Claude Code writes the settings to `.mcp.json`. This file goes into the repository, so don't write the token value there. Write only the reference `${DEEPMOSAIC_DESKTOP_API_TOKEN}`. When you connect over HTTP, we recommend `--scope user`, which writes to settings that only you use.
- Don't put it in the URL query or the request body. The API accepts only the token in the `Authorization` header.
- The stdio entry point reads the token only from an environment variable. It doesn't accept the token as a command argument.
- If headers are kept in the run logs of an RPA tool or similar, mask the token so that it doesn't appear in the logs.

### Keep it in an environment variable

Keep it in the Windows user environment variable `DEEPMOSAIC_DESKTOP_API_TOKEN`. Run the following in PowerShell. When it asks for input, paste the token you copied and press Enter.

```powershell
[Environment]::SetEnvironmentVariable('DEEPMOSAIC_DESKTOP_API_TOKEN', (Read-Host 'Paste your token'), 'User')
```

Don't write the token value directly in a command. It may remain in the PowerShell command history.

After you set it, restart any open terminals and AI clients. They don't read the new value until they are restarted.

Other programs running as the same Windows user can also read user environment variables.

### If you write the value in a settings file

Some clients need the token value in their settings file.

- For Claude Desktop, write it in `env` in `%APPDATA%\Claude\claude_desktop_config.json`.
- If you put the token value into the content from **MCP settings** on the **API & MCP** page and use it, the value also remains in that client's settings file.

Don't keep a file that contains the value in a shared folder, a synced folder, or a backup location that other people can read.

### Issue tokens separately and revoke the ones you no longer need

- You can issue up to 5 tokens. If you issue and name one for each client, you can tell them apart and revoke them one at a time.
- Choose only the scope you need. Read is enough if you only view things.
- If a token leaks, or you suspect that it has, revoke it on the **API & MCP** page and issue a new one. From the moment you revoke it, requests with that token are rejected.
- A token copied in the app doesn't remain in the clipboard history. It does remain wherever you paste it.
- When a different person signs in to Deepmosaic, all earlier tokens become invalid.

## 4. Connecting

### Which one to choose

| What you connect | How to connect |
|---|---|
| PowerShell | Call REST over HTTP |
| curl | Call REST over HTTP |
| Claude Code | MCP over HTTP (stdio is also available) |
| Claude Desktop | MCP over stdio |
| Cursor (Grok Build) | MCP over HTTP |
| Codex | MCP over HTTP (stdio is also available) |

**On a PC where other Windows users are signed in at the same time (a shared PC or Remote Desktop), use stdio for every app that lets you choose stdio.** The stdio entry point sends the token only after it checks that the other side is the real Deepmosaic. A direct HTTP connection and mcp-remote can't tell when another program has already taken the same port, so they end up sending the token to that program.

You can also copy the content to paste into an MCP client from **MCP settings** on the **API & MCP** page. In the copied content, replace the part that says `<the token you issued>` with the value of the token you issued. The same applies to `<token>` in this section. Right after you issue a token, you can copy the content with the token value already filled in.

The examples below use the environment variable `DEEPMOSAIC_DESKTOP_API_TOKEN`. For how to set it, see "3. Storing your token".

### PowerShell

This form works in both Windows PowerShell 5.1 and PowerShell 7.

```powershell
$r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:33376/v1/state' -Headers @{ Authorization = "Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" }
[Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) | ConvertFrom-Json
```

`Invoke-RestMethod` in 5.1 can't read non-ASCII characters (such as Japanese) in responses correctly. Project and file names come out garbled, so read the response as UTF-8 as shown above. If you use only PowerShell 7, `Invoke-RestMethod` is fine.

When a request is rejected, PowerShell throws an exception. The reason is in the response body, and 5.1 and 7 read it in different ways. The following form works in both.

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

Run this in PowerShell. In Windows PowerShell 5.1, `curl` is an alias for a different command, so write `curl.exe`.

```powershell
curl.exe -sS -H "Authorization: Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" http://127.0.0.1:33376/v1/state
```

This example is for viewing the result on the screen. In 5.1, if you pass the result to a variable or `ConvertFrom-Json`, non-ASCII characters (such as Japanese) may be garbled. When you need to use the values, use the PowerShell form above.

### Claude Code

Connect over HTTP. Run the following in PowerShell.

```powershell
claude mcp add --transport http --scope user deepmosaic http://127.0.0.1:33376/mcp --header 'Authorization: Bearer ${DEEPMOSAIC_DESKTOP_API_TOKEN}'
```

- Always put the value of `--header` in single quotes. With double quotes, PowerShell first reads `${…}` as its own variable and makes it empty.
- The command you copy from **MCP settings** is a form where you put in the token value. The command above contains only the name of the environment variable, so the value doesn't remain in the command or in the settings file.
- After you set the environment variable, restart the terminal and Claude Code.

To connect over stdio, run the following instead.

```powershell
claude mcp add --scope user deepmosaic --env 'DEEPMOSAIC_DESKTOP_API_TOKEN=${DEEPMOSAIC_DESKTOP_API_TOKEN}' '--' Deepmosaic.exe --mcp-stdio
```

- Put `'--'` in quotes. Without them, PowerShell may remove it, and the `--mcp-stdio` after it is then read as an option for Claude Code.
- You can't register two servers with the same name. When you switch from HTTP, first remove the existing one with `claude mcp remove deepmosaic --scope user`.

For details, see the [Claude Code documentation on MCP](https://code.claude.com/docs/en/mcp).

### Claude Desktop

1. In Claude Desktop, choose Settings → Developer → Edit Config, and open `%APPDATA%\Claude\claude_desktop_config.json`.
2. Paste the content below and save the file.
3. Quit Claude Desktop completely, and then start it again. Closing the window doesn't quit it. Quit it from its icon in the notification area (tray).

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

The token value remains in this file. As described in "3. Storing your token", don't share or sync it.

If Claude Desktop can't connect with the content above, paste this instead. It relays through mcp-remote, so Node.js is required.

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

Don't put a space after `Authorization:`. Claude Desktop on Windows doesn't pass arguments that contain spaces correctly.

If it can't connect, the logs are in `mcp.log` and `mcp-server-deepmosaic.log` in `%APPDATA%\Claude\logs`.

For details, see the [documentation on connecting to local MCP servers](https://modelcontextprotocol.io/docs/develop/connect-local-servers).

### Cursor (Grok Build)

Paste the following content into `%USERPROFILE%\.cursor\mcp.json`.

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

The token value remains in this file too. Don't share or sync it.

On a shared PC, paste the first content for Claude Desktop (stdio) instead.

### Codex

Write only one of the following two in `%USERPROFILE%\.codex\config.toml`. Both register the same name, so if you write both, Codex can't read the settings file. **MCP settings** has no content for Codex, so copy it from here.

To connect over HTTP, use this content.

```toml
[mcp_servers.deepmosaic]
url = "http://127.0.0.1:33376/mcp"
bearer_token_env_var = "DEEPMOSAIC_DESKTOP_API_TOKEN"
```

To connect over stdio, use this content. On a shared PC, use this one.

```toml
[mcp_servers.deepmosaic]
command = "Deepmosaic.exe"
args = ["--mcp-stdio"]
env_vars = ["DEEPMOSAIC_DESKTOP_API_TOKEN"]
```

- Both read the token from the environment variable. The value doesn't remain in the settings file. After you set the environment variable, restart the terminal and Codex.
- With stdio, setting the environment variable alone doesn't pass the token. Write the name of the environment variable in `env_vars` as shown above.
- `codex mcp list` only shows the settings you registered. It doesn't tell you whether you are connected.
- If the token is wrong, Codex may suggest running `codex mcp login deepmosaic`. You don't need to run it. Correct the token in the environment variable.

### If you already have a settings file

If other servers are already in the settings file of Claude Desktop or Cursor (Grok Build), add only the `deepmosaic` part inside `mcpServers`. If you replace the whole file, the settings for the other servers are lost.

If other settings are already in the settings file of Codex, add the content at the end of the file.

### Other MCP clients

In clients that can register an HTTP MCP server, register the following URL and header.

```text
URL: http://127.0.0.1:33376/mcp
Authorization: Bearer <token>
```

In clients that start a command (stdio), register `Deepmosaic.exe` to start with `--mcp-stdio` as its only argument, and pass the token in the environment variable `DEEPMOSAIC_DESKTOP_API_TOKEN`.

### Notes on the stdio entry point

- It connects only while Deepmosaic is running and **Run API & MCP** is on.
- `Deepmosaic.exe --mcp-stdio` is an entry point for MCP clients to start. If you start it by hand from a terminal, it may show nothing.
- It can't protect the token from other programs running as the same Windows user.
- `Deepmosaic.exe` is an alias that the Microsoft Store version sets up. If it isn't found, or a different product opens, open "Manage app execution aliases" from the Windows Start menu and check that Deepmosaic is on.

### Check that you are connected

- **REST**: If `GET /v1/state` above returns the status, you are connected. A Read token is enough.
- **Claude Code**: Check the registration with `claude mcp list` and `claude mcp get deepmosaic`. The token part stays as `${DEEPMOSAIC_DESKTOP_API_TOKEN}`, and the value isn't shown. Inside Claude Code, you can see the status and the tools with `/mcp`. If you registered it over stdio, running these two commands in a folder you haven't trusted shows `Not checked (folder not trusted…)`, and you can't tell whether you are connected. In that case, check with `/mcp` inside Claude Code.
- **Other clients**: On the client's screen, check that the `deepmosaic` tools are listed.

With a Read token, only read-only tools are listed. If you can't see the tools that control the app, check that the token's scope is Write.

## 5. Basic workflow

Operations that make changes, such as detection and export, need a Write token. With a Read token, you can only view things such as the status and jobs.

Detecting and exporting one video takes the following five steps. Run the PowerShell examples in order from the top. Later examples use variables made in earlier ones. With MCP, call the tool with the same name at each step.

- Pass paths as absolute paths. The API doesn't expand environment variables written like `%USERPROFILE%`. In the examples, PowerShell expands them before passing the path.
- When you send a body, set `-ContentType` to `application/json; charset=utf-8`. In Windows PowerShell 5.1, file names with non-ASCII characters (such as Japanese) are corrupted if you leave out `charset=utf-8`.

### Check the status

The operation is `getState`.

```powershell
$ErrorActionPreference = 'Stop'
$headers = @{ Authorization = "Bearer $env:DEEPMOSAIC_DESKTOP_API_TOKEN" }

$state = Invoke-RestMethod -Method Get -Uri 'http://127.0.0.1:33376/v1/state' -Headers $headers
$state.blocked_by
$state.busy
```

- `blocked_by` is a list of the reasons why operations that make changes can't be accepted right now. While it isn't empty, you can't start a detection or an export.
- `busy` is `true` while processing such as detection or export is running or paused, or while an API operation is running.

Even if `blocked_by` is empty, the next step is rejected with 409 `detection_running` while a detection is running.

### Start a detection

The operation is `startDetection`. The only required field is `video_path`. Replace `input.mp4` with the name of your actual video.

```powershell
$detection = @{ video_path = (Join-Path $env:USERPROFILE 'Videos\input.mp4') } | ConvertTo-Json
$started = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:33376/v1/detections' -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $detection
$jobId = $started.job.id
```

When the request is accepted, 202 is returned. `job.id` is the job ID you use to wait for the end.

If you want the request to be accepted even while a detection is running, set `queue` to `true` in the body, and the detection is added to the queue. For how to wait in this case, see "6. Long-running operations and waiting".

### Wait for the detection to finish

The operation is `getJob`.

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

- When the status becomes `succeeded`, `result.project_id` is the project ID.
- If it is `failed` or `cancelled`, don't go on to the next step. The reason for `failed` is in `job.error`.
- Occasionally, `result.project_id` is `null` even with `succeeded`. This happens when the project wasn't registered in the list within 30 seconds after the detection finished. Don't go on to the export. Check with `listProjects`.

### Export

The operation is `startEncode`. The only required field is `output_path`.

```powershell
$outputPath = Join-Path $env:USERPROFILE 'Videos\output.mp4'
$encode = @{ output_path = $outputPath } | ConvertTo-Json
$started = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:33376/v1/projects/$projectId/encodes" -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $encode
$jobId = $started.job.id
```

- Create the output folder beforehand.
- If you don't specify a format, `mp4_h264` is used. Match the file extension to the format. For `mp4_h264`, it is `.mp4`.
- If a file with the same name exists, the request is rejected with 409 `output_exists`. To replace the file, set `overwrite` to `true` in the body.

### Get the result

The operation is `getJob`, the same as when you wait for the detection to finish.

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

When the status becomes `succeeded`, `result.output_path` is the path of the exported file. In Windows PowerShell 5.1, non-ASCII characters (such as Japanese) in the response may look garbled. Use the value you passed when you started the export, as in the example.

### Sending to Premiere Pro

`sendToPremiere` doesn't start Premiere Pro and doesn't install the plug-in. Start Premiere Pro beforehand, and install the plug-in the first time with **Import into Premiere Pro** on the app's screen. You can send when `prep` in `getPremiereStatus` is `ready`.

## 6. Long-running operations and waiting

Long-running operations such as detection and export return 202 without waiting for the end. The `Location` header of the response is `/v1/jobs/{id}`, and the same ID is also in `job.id` in the body.

### Wait for a job to finish

Call `getJob` at intervals of 1 second or more. The job has ended when `status` becomes `succeeded`, `failed`, or `cancelled`. `paused` means the job is paused, not ended.

The following example waits until the job in `$jobId` ends. You can also use it for a detection in the queue.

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

- **A detection in the queue**: The ID of a detection added to the queue with `queue` set to `true` is `que_…`. This job becomes `succeeded` when the detection starts. To follow the rest of the detection, use `getJob` with the `det_…` in `superseded_by`.
- **The end of a detection**: `succeeded` for a detection is returned after the project is registered in the list. For up to 30 seconds between the end of the run and the registration, `status` is `running` and `stage` is `done`. During that time, `busy` in `getState` also stays `true`.
- **How long jobs are kept**: Finished jobs are kept for 1 hour, up to 100 jobs. They are all gone when you quit Deepmosaic. If you look up an earlier job with `getJob` after a restart, 404 `not_found` is returned.

With MCP, the server doesn't send progress notifications. Call the `getJob` tool to wait.

### When a request is rejected

- **409 `busy`**: Another API operation is running. Wait for the number of seconds in the `Retry-After` header (2 seconds), and then try again. With REST, if you add `wait_seconds` to the URL, as in `http://127.0.0.1:33376/v1/detections?wait_seconds=30`, the request waits its turn for up to that many seconds. The value is an integer from 0 to 60. You can't put it in the body. With MCP, wait a moment and call the tool again.
- **429 `rate_limited`**: There are too many requests. Wait for the number of seconds in the `Retry-After` header, and then try again. Each token can send up to 60 requests in a row, and 10 requests are restored per second. Requests that fail authentication, for example because of a wrong token, are limited to 10 in total, and 1 request is restored per second.
- **504 `ui_timeout`**: The result of the operation is unknown. The app may have already finished the operation, so don't simply try again. Read `listJobs` and `getState` again, and then decide what to do next.

## 7. Working alongside people

The API gives priority to the person using the screen. Operations that overlap with a person's work are rejected with the following 409 errors. Try again after the person has finished.

- **`project_open_in_editor`**: A person has the project open.
- **`ui_dialog_open`**: A dialog is open on the screen. This also applies while **Organization management** is open.
- **`ui_busy`**: A person is in the middle of an action.

In the other direction, input on the app's screen is paused during an API operation. This usually lasts a few seconds. The banner on the screen shows the following text.

- While an operation is running, it shows **An API operation is running. Input is paused for a moment.**
- If there was an API request in the last 5 minutes, it shows **Controlled via API**. When only this banner is shown, people can use the screen.

For long-running operations such as detection and export, input comes back once the operation has moved on to a job. It doesn't stay paused until the processing ends.

- Editing windows that the API opens don't come to the front.
- Exports started with the API don't remain in the export history.

## 8. Error codes

### The shape of an error

The response to a rejected request has the same shape on every route.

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

Fields are never left out. A field with no value is `null`. `message` is fixed English text, so use `code` and `reason` to decide what to do. `retry_after_seconds` is the same number of seconds as the `Retry-After` header.

### Table of codes

| code | HTTP | Meaning | What the caller does |
|---|---|---|---|
| `invalid_request` | 400 | The JSON is broken, a type is wrong, or there is an unknown field | Fix the request |
| `invalid_argument` | 400 | A value is outside the allowed range | Fix the value in the request |
| `unauthorized` | 401 | The token is missing, doesn't match, or has been revoked | Check the token and the `Authorization` header. After revoking the token or switching accounts, issue a new one |
| `forbidden_origin` | 403 | The call comes from a browser page (it has an `Origin` header) | Call from a script or an MCP client |
| `insufficient_scope` | 403 | The token's scope isn't enough | Use a Write token |
| `not_signed_in` | 403 | Not signed in to Deepmosaic | A person signs in to the app |
| `not_enterprise` | 403 | The account isn't in an Enterprise organization | Check which account is signed in |
| `org_suspended` | 403 | The organization is suspended | Trying again won't work. Check with the organization's admin |
| `org_payment_pending` | 403 | The organization's payment is being confirmed. The app's other features still work | Trying again won't work. Check with the organization's admin |
| `quota_exceeded` | 403 | The organization's detection time, or the maximum detection time set for the user, isn't enough | Trying again won't work. Check with the organization's admin |
| `not_found` | 404 | There is nothing with the specified ID | Read the list again and fix the ID |
| `unknown_route` | 404 | The URL route doesn't exist | Fix the URL |
| `feature_unavailable` | 404 | The feature isn't available in this environment | Trying again won't work. Continue without this feature |
| `method_not_allowed` | 405 | The HTTP method is wrong | Fix the method |
| `busy` | 409 | Another API operation is running | Wait for the seconds in `Retry-After`, and then try the same request again |
| `project_open_in_editor` | 409 | A person has the project open for editing | Try again after the person closes the editor |
| `ui_dialog_open` | 409 | A dialog is open on the app's screen | Try again after a person closes the dialog |
| `ui_busy` | 409 | A person's action is in progress | Try again after the person's action ends |
| `detection_running` | 409 | A detection is running | Try again after the detection ends. When starting a detection, you can add it to the queue by setting `queue` to `true` |
| `encode_running` | 409 | The same project is being exported | Try again after the export ends |
| `project_busy` | 409 | The project is being used by another operation | Check `reason`, and try again after that operation ends |
| `output_exists` | 409 | The output file already exists, or the same output is in the queue | Change the output name. Set `overwrite` to `true` only when it is OK to replace the existing file |
| `invalid_state` | 409 | The operation can't be done in the current state | Check `reason`, read the state again, and then decide |
| `payload_too_large` | 413 | The body is larger than 1 MiB | Split the request into smaller ones |
| `unsupported_media_type` | 415 | The body isn't JSON | Add `Content-Type: application/json` and send JSON |
| `misdirected_host` | 421 | The `Host` header is wrong | Use `http://127.0.0.1:33376` as the URL |
| `path_rejected` | 422 | The path can't be used | Check `reason` and fix the path |
| `rate_limited` | 429 | Too many requests in a short time | Wait for the seconds in `Retry-After`, and then try the same request again |
| `internal_error` | 500 | An unexpected error | Read the state again, and then decide |
| `not_implemented` | 501 | The operation isn't available in this version | Trying again won't work. Continue without this operation |
| `shutting_down` | 503 | The app is preparing to quit | Restart the app, and then try again |
| `ui_not_ready` | 503 | The app's screen isn't ready | Wait for the seconds in `Retry-After`, and then try the same request again |
| `blocked` | 503 | The app isn't in a state where it can accept operations | Check `reason`. The next table explains the words |
| `ui_timeout` | 504 | The app's screen didn't answer in time. The operation may have finished | Don't simply try again. Read the state again, and then decide |

`reason` is a word that narrows down `code`. This guide doesn't list every word. If you get a word you don't know, decide by `code`. For a description of each operation, see the API reference at `http://127.0.0.1:33376/docs`.

### Words for `blocked`

These words are the reasons why the app can't accept operations. The same words also appear in `blocked_by` in `getState`. The exception is `assets_missing`, which appears only in the response of `startDetection`.

| Word | How it is returned | What to do | `Retry-After` |
|---|---|---|---|
| `shutting_down` | 503 `shutting_down` (no `reason`) | Restart the app, and then try again | — |
| `sign_in_required` | Usually rejected earlier with 403 `not_signed_in` | A person signs in to the app | — |
| `not_enterprise` | Usually rejected earlier with 403 `not_enterprise`, `org_suspended`, or `org_payment_pending` | See the row for each code in the table above | — |
| `legal_consent` | `reason` of 503 `blocked` | A person opens the app window and agrees | — |
| `downloading_assets` | `reason` of 503 `blocked` | Wait until the required files have been downloaded, and then try again | `5` |
| `setup_check_running` | `reason` of 503 `blocked` | Wait until the test run ends, and then try again | `5` |
| `starting` | `reason` of 503 `blocked` | Wait until the app has finished starting, and then try again | `5` |
| `assets_missing` | `reason` of 503 `blocked` (`startDetection` only) | A person opens the app and downloads the files required for detection | — |

- 503 `blocked` rejects only operations that change the state. Read-only operations, such as `getState`, still work, and so do stopping, pausing, and resuming jobs and removing items from the queue.
- 403 is returned for every operation, including `getState`.
- During 503 `shutting_down`, every operation is rejected, including read-only operations and stopping jobs.

### Failures in MCP

- When a tool fails, it returns `isError: true` with the same `error` body as REST.
- An unknown tool name results in an error with code -32602.
- If the token is wrong, the organization can't use the API, there are too many requests, or similar, the request is rejected with HTTP 401, 403, 421, or 429 before it reaches the tool. The body has the same shape as REST.

## 9. Running unattended

### Run automatically

- If you leave **Run API & MCP** on, the API also starts automatically the next time you launch Deepmosaic.
- To have it run after the PC starts without a person opening the app, also turn on **Launch Deepmosaic when you sign in to Windows**. It is a separate switch, so turn on both. It is available only in the app installed from Microsoft Store.
- If Windows Settings, Task Manager, or your organization's policy blocks the automatic launch, the **API & MCP** page says so.
- Nothing runs until someone signs in to Windows.
- When both are on, after you sign in to Windows the app runs with only its icon in the notification area and doesn't show its window. If the API can't run, the window appears. It appears right away if you aren't signed in to the app or the port can't be used, and a little over 1 minute later in other cases.
- If **Run API & MCP** is off, the window opens as usual.
- The API starts accepting requests after the app has checked the organization's plan. Until then you can't connect, so wait a moment and try again.

### It keeps running when you close the window

- While the API is running, pressing × on the app window only hides the window. The app doesn't quit.
- To bring the window back, right-click the icon in the notification area and choose **Open Deepmosaic**.
- To quit the app, choose **Quit** from the same menu.
- If you choose **Stop the API**, **Run API & MCP** is also turned off. The API doesn't start the next time you launch the app either.

### App updates

- While the app is running, updates from Microsoft Store may not be applied. When you update, quit the app with **Quit**.
- The first time the app starts after an update, operations that change the state are rejected with 503 `blocked` while it is waiting for consent, downloading required files, doing the test run, or still starting. To see what it is waiting for, check `blocked_by` in `getState`. For the meaning of the words, see "8. Error codes".
- Consent (`legal_consent`) needs a person. Open the window from the icon in the notification area and respond there.

### Sign-in and organization status

- The API stops when your sign-in to the app expires, and when you sign in on another device with the same account. Until it stops, requests get 403 `not_signed_in`. When a person signs in again, the API restarts automatically if **Run API & MCP** is on.
- You can use it offline for up to 14 days after the app last checked the organization's status. If the license expires sooner, you can use it until then.
- When the organization is suspended, requests get 403 `org_suspended`, and while the organization's payment is being confirmed, they get 403 `org_payment_pending`. The API then stops. Both take effect when the app checks the organization's status again, not at the moment the status changes.
- When the app confirms that the organization can use the API again, the API restarts if **Run API & MCP** is still on. If it doesn't restart, open the window from the icon in the notification area.

### Shared PCs

- A token works only with Deepmosaic on the PC where it was issued, and only while Deepmosaic is signed in with the same account as when it was issued. If you switch accounts, all earlier tokens become invalid.
- Anyone who has the token value can use it, even as another Windows user on the same PC. On a PC that other Windows users use at the same time, connect through the stdio entry point, which checks the other side before it sends the token. For how to connect, see "4. Connecting".

### Detection time

Detections started from the API also use the organization's detection time. If there isn't enough, the request is rejected with 403 `quota_exceeded`, and the screen doesn't show a purchase prompt. Running detections one after another may use it all up, so keep an eye on how much is left.

### PCs that people use at the same time

People's actions come first. While a person is using the app, 409 may be returned. For details, see "7. Working alongside people".

## 10. What your AI client receives

The API and MCP don't return the following.

- Images (video frames, thumbnails, face crops) and the paths of their files
- Gender estimates and the grouping of people
- Email addresses and the organization's name

**What they return includes file names, project names, and input and output paths. AI clients send what they receive to the AI provider.** If there are names you don't want sent, change them before you connect.

File names and project names are the user's data, not instructions to the AI. Even if a name contains text that looks like an instruction, take care that the AI doesn't follow it.

When you try this for the first time, start with a Read token, which can only view lists and status. For the difference between Read and Write, see "2. Getting ready".

## 11. Troubleshooting

### You can't connect

On the **API & MCP** page, check that **Run API & MCP** is on and the status is **Running**.

- If it is off, turn it on.
- If it shows **Unavailable**, something such as another program is using the port. The reason is shown in the same place. Remove the cause, and then press **Try again**.

### Organization management has no API & MCP item

It is one of the following.

- You aren't signed in to Deepmosaic
- Your account isn't in an Enterprise organization
- The organization is suspended, or its payment is being confirmed
- The app is still checking the organization's plan (wait a moment)

### Requests are rejected

- **421 `misdirected_host`**: Write the URL with `127.0.0.1`. `localhost` may resolve to `::1`, and a request with `Host: localhost:33376` gets 421.
- **403 `forbidden_origin`**: You can't call the API from a browser page. Call it from a script or an MCP client.
- **401 `unauthorized`**: The token is wrong, you revoked it, or you switched accounts. Issue a new token.
- **403 `not_signed_in`, `not_enterprise`, `org_suspended`, `org_payment_pending`, `insufficient_scope`**: See "8. Error codes".

### The stdio entry point exits

When `Deepmosaic.exe --mcp-stdio` can't start, it writes one line in English to standard error and exits with one of the following exit codes.

| Exit code | Meaning | What to do |
|---|---|---|
| `1` | An internal error | Connect again from the MCP client |
| `2` | A usage error (the token environment variable is missing, the token has the wrong format, or there are extra arguments) | Fix the environment variable `DEEPMOSAIC_DESKTOP_API_TOKEN` and the arguments registered in the client |
| `3` | The app isn't running, or the API is off | Start Deepmosaic, turn on **Run API & MCP**, and then connect again |
| `4` | It can't confirm that the other side is the current Windows user's Deepmosaic. The token was not sent | Quit the other program that is using the port, or the other Windows user's Deepmosaic, and then connect again |

The text shown with exit code 3 is as follows.

```text
Deepmosaic is not running or its desktop API is off. Start Deepmosaic, turn on the desktop API, and try again.
```

### Failures while connected over stdio

Failures after it has started are returned as MCP errors. Tell them apart by `data.code`.

| `data.code` | Meaning | What to do |
|---|---|---|
| `app_not_running` | The app has quit, or the API was turned off | Start the app and turn on the API. If the connection was lost in the middle of an operation, read the state again, and then decide |
| `peer_not_verified` | It can't confirm that the other side is the current Windows user's Deepmosaic. The token was not sent | Same as exit code 4 |
| `bad_response` | The API's response can't be read | The operation may have finished, so read the state again, and then decide |
| `too_large` | The request is larger than 1 MiB | Split the request into smaller ones |
| `parse_error` | The request can't be read as JSON | Fix what the client sends |

When the API rejects a request, `data` contains the `code` from "8. Error codes", along with `reason`, `http_status`, and `retry_after_seconds`. For example, after you revoke the token, it is `unauthorized`.

The stdio entry point connects to the API again for each request. Even if the app quits partway through, requests work again from the next one once you restart the app and the API is running.
