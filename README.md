# DeepMedia Downloader

Windows 本地運行的一頁式影音下載器，繁體中文 Bootstrap 介面，使用官方 [yt-dlp](https://github.com/yt-dlp/yt-dlp) + [FFmpeg](https://ffmpeg.org/) + Node.js。此專案不是 YouTube 官方工具，僅供下載自己擁有、公開授權或已得到許可的影音內容。

## 快速開始（Windows 10/11 x64）

1. GitHub 儲存庫按 **Code → Download ZIP**，解壓到可寫入的資料夾（不要在 ZIP 裡直接執行）。
2. 雙擊 **Start.bat**。首次啟動會透過官方下載來源取得 Node.js 24 LTS、yt-dlp、FFmpeg 和 FFprobe，以及依 lockfile 安裝 npm 套件。下載的執行檔及 ZIP 會檢查官方 SHA-256；不需要系統管理員權限，也不修改系統 PATH。第一次需要網路、可能數分鐘。
3. 瀏覽器自動開啟 http://127.0.0.1:17381 。不要關閉啟動視窗；離開時按 Ctrl+C 停止。日後再雙擊即可。
4. 貼上網址，解析影片（選用），設定畫質/容器及輸出資料夾，按加入下載佇列。預設輸出在使用者 Downloads/DeepMedia。

> Windows 啟動腳本可透過 GitHub Actions Windows runner 自動驗證 portable 安裝與真實合成影音下載，但尚未在實體使用者 Windows 機器完整實測。首次安裝失敗時保留錯誤訊息，依下方方式檢查。程式不需要 Git、Python、全域 npm 或其他影音下載服務。

## 功能說明

- **最高畫質**：預設 yt-dlp 的最佳影片與音訊串流，視來源提供的格式、授權、地區及平台狀態可到 4K / 8K / 60 FPS / HDR，並非把低畫質升頻。
- 不是創作者上傳前的母檔；下載的是平台提供、可能已被平台轉碼的串流。
- 畫質、FPS 上限、影片 / 音訊編碼、指定格式 ID，解析時顯示所有可用的串流規格及已知或估算大小（有些來源不提供）。
- 模式：影音合併、僅影片串流、僅音訊串流、字幕、縮圖，或另存字幕、縮圖、資訊 JSON。原串流模式不重新編碼；指定 MP3/WAV 等音訊格式可能會轉碼。MP4/WebM 不相容的編碼可能導致 FFmpeg 合併或 remux 失敗，請使用自動/MKV 或更改編碼。
- 僅影片/音訊模式需要來源提供相應的獨立串流。若沒有，可改用影音合併或官方 CLI 做後處理。
- 多網址（每批最多 30 筆）及播放清單；播放清單預覽上限 100 筆，實際下載可在進階設定指定範圍或下載完整清單。
- 序列任務佇列；進度顯示目前串流而非整播放清單總進度。暫停/取消終止子程序樹，保留可續傳暫存檔；重新開始會依 yt-dlp 與來源支援續傳，並避免覆蓋已完成檔案。
- 本地 JSON 紀錄、檔案命名、資料夾設定、開啟資料夾、清除歷史（不刪除影音）。
- 引擎更新僅針對程式自有的官方 yt-dlp 執行檔（閒置時）；系統安裝版本請用原安裝方式更新。
- 進階設定有受控的格式選擇、分段並行、限速、單一影音區段擷取（關鍵影格可能影響切點）與播放清單範圍。為保護本機，網頁 API 不開放任意 CLI 參數。

## 完整官方引擎 / CLI

正式使用官方 release executable，而非修改或重寫下載核心。Windows 首次啟動後，可另外開啟終端機，在專案根目錄使用：

```bat
Engine.bat --help
Engine.bat -F "https://example.com/authorized-video"
Engine.bat -f "bv+ba/b" -P "%USERPROFILE%\Downloads\DeepMedia" "https://example.com/authorized-video"
```

CLI 可使用官方提供的完整參數及進階功能，由本人自行決定。GUI 不覆蓋官方所有數百個旗標；不會透過本地 HTTP 端點允許任意執行或存取瀏覽器帳密。自訂 CLI 的行為不受 GUI 進度/歷史管理，亦不應同時對相同輸出檔運行。

上游原始碼透過 Git Submodule 固定在 `vendor/yt-dlp`：

```sh
git clone --recurse-submodules https://github.com/shinkureru/DeepMedia-Downloader.git
# 如果已 clone
git submodule update --init --recursive
```

GitHub 的 Download ZIP 不包含 submodule 內容，但一鍵啟動不需要該原始碼，使用的是獨立官方 release。

## 開發者 / 其他作業系統

安裝 Node.js >=22.12、官方 yt-dlp（含 yt-dlp-ejs）、FFmpeg、FFprobe；在 PATH 可找到所有工具。

```sh
npm ci
npm run check
npm start
# 或開發模式（Vite middleware）
npm run dev
```

可使用 `DEEPMEDIA_YTDLP`、`DEEPMEDIA_FFMPEG`、`DEEPMEDIA_FFPROBE` 指定執行檔路徑；若 FFmpeg 指定為絕對路徑，FFprobe 須位於同一目錄。預設埠 17381，可透過 `DEEPMEDIA_PORT` 設定（僅限 1024–65535）；`DEEPMEDIA_DATA_DIR` 可指定資料目錄。不要把服務暴露到網際網路。

```sh
npm test
npm run build
node tests/real-smoke.mjs
```

最後一個為選用的真實引擎測試：FFmpeg 產生合法合成 DASH 素材，yt-dlp 實際解析和下載，再 FFprobe 驗證影音合成結果。不存取第三方影音。另有選用瀏覽器測試 `tests/browser-smoke.py`（先安裝 Python Playwright、Chromium；先建置，並確保引擎在 PATH 或透過環境變數指定）。

## 排除問題

- 下載格式不存在：重新解析，改最高可用、自動編碼或降低限制（例如 HDR、60 FPS）。
- 平台要求驗證或回傳 403/429：檢查官方 yt-dlp 版本、來源公開性及存取權；平台可能調整規則，更新不保證一定能下載。勿使用本工具規避付費、DRM 或未獲授權限制。
- 下載完成卻無輸出：檢查任務引擎訊息；字幕/縮圖可能只在來源提供時可取得。
- 啟動錯誤：確認網路、Windows x64、資料夾可寫，以及官網下載來源可達；保留 console 訊息。若 npm 驗證失敗不要關閉 TLS 驗證。
- 埠被占用：關閉舊的 DeepMedia，或在命令列先設定 `DEEPMEDIA_PORT` 再執行 Start.bat。
- 設定與紀錄在 `.data/state.json`；主程式不會刪除下載完成的影片。資料損毀時先備份後手動修復，程式不會默默覆寫無法解析的紀錄。勿同時開兩個實例共用資料目錄。
- 網址、下載位置及紀錄保留於本機；不加密。需要保護隱私時使用獨立 OS 帳戶與磁碟加密。

## 授權與來源

- yt-dlp 原始碼依上游 [Unlicense](https://github.com/yt-dlp/yt-dlp/blob/master/LICENSE)；官方二進位可能包含其他授權依賴，詳見 [上游第三方元件說明](https://github.com/yt-dlp/yt-dlp#dependencies)。
- FFmpeg 執行檔由 [yt-dlp/FFmpeg-Builds](https://github.com/yt-dlp/FFmpeg-Builds) 直接下載 GPL build，非本 Repo 重新散布。FFmpeg [授權](https://ffmpeg.org/legal.html)。
- Node.js、React、Vite、TypeScript、Bootstrap、Bootstrap Icons、Express 授權依各自套件。由對應官方來源取得，不將套件或二進位提交本 Repo。
- 本專案自有程式碼未指定開源授權；由 Repo 所有者決定後續授權，公開儲存庫不等同額外授權。

版本：v1.0.0（首次可用版本；請見 PROJECT_STATE.md 的實測範圍）。
