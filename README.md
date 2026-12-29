# TRACE　跑步圖卡

跑完 5 公里，花了 26 分 40 秒。打開 TRACE，填入這兩個數字，就能把每公里 5 分 20 秒的配速做成一張圖卡。

**[開啟 TRACE](https://trace-run.pingchi-f.chatgpt.site/)**　·　免登入，點「試用範例」就能編輯一趟模擬的 5 公里跑步。

<p align="center">
  <img src="docs/images/entry.png" width="31%" alt="填寫 5 公里與 26 分 40 秒，立即算出配速" />
  <img src="docs/images/route.png" width="31%" alt="路線圖卡與起終點隱藏設定" />
  <img src="docs/images/splits.png" width="31%" alt="比較每公里配速的分段圖卡" />
</p>

## 在手機上完成一張圖卡

- **只有成績**　填距離和時間，選海報或照片版，換上自己的背景。
- **有手錶紀錄**　匯入單趟 FIT 或 GPX，依檔案內容顯示路線、心率與分段。單檔上限 12 MiB。
- **要分享**　下載 9:16、4:5 或 1:1 的 PNG，也可以複製透明貼圖，貼到自己的照片上。

## 資料留在哪裡？

檔案解析、照片處理和繪圖都在瀏覽器完成。首頁製圖與檔案預覽預設不儲存，重整後會清除草稿。主動儲存後，紀錄才會加入月曆和跑量統計。共用同一瀏覽器設定檔的人也能查看，裝置之間不會同步。

匯入後只保留相對路線，不保留原始經緯度。分享時預設隱藏頭尾各 300 公尺，短於 1.2 公里時改為各隱藏全程的四分之一。路線形狀仍可能透露地點，分享前可以關閉路線。

## 實作重點

| 功能 | 做法 |
| --- | --- |
| [讀取活動](src/lib/domain/activity-import.ts) | 解析 FIT 二進位資料與 GPX 軌跡，檢查時間、距離與紀錄點，再轉成相同的跑步資料格式。 |
| [製作圖卡](src/lib/share-card/studio/art.ts) | 用 Canvas 2D 畫出路線、文字和分段。預覽與匯出共用繪圖邏輯，輸出寬度為 1080 像素。 |
| [保留紀錄](src/lib/storage/db.ts) | 用 Dexie 操作 IndexedDB。儲存匯入紀錄時，同時寫入摘要和曲線，避免同一趟重複計入。 |
| [離線使用](src/service-worker.ts) | SvelteKit 預先產生靜態頁面。Service Worker 快取頁面、字型和內建素材，首次載入完成後可離線使用。 |

## 本機執行

使用 Node.js 24 和 npm，在專案目錄執行以下指令。無需 API 金鑰或環境變數。

```sh
npm ci
npm run dev
```

開啟終端機顯示的網址。執行 `npm run build` 會產生 `build/`，可用 `npm run preview` 預覽。自行部署時需使用 HTTPS、網域根目錄與支援省略 `.html` 的靜態主機。

### 測試

```sh
npm run check
npm test
npx playwright install chromium
npm run test:e2e
```

Vitest 驗證配速、檔案解析、路線裁切和本機儲存。Playwright 從手機尺寸的畫面操作，檢查手動製圖、範例、匯入、離線重開，以及未選擇儲存時是否留下紀錄。測試與截圖都使用模擬資料。

字型授權隨檔附於 [fonts](static/fonts) 和 [trace](static/trace)。
