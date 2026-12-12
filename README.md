# 駕照練習

使用交通部公路局提供的中文版汽車筆試題庫。收錄 1,090 題與 206 張原題圖片，包含以圖片作為選項的題目。來源版本為公路局網站 2026 年 12 月 2 日更新的 PDF。[公路局汽車題庫](https://www.thb.gov.tw/News_Download.aspx?n=284&sms=1282) · [公路局政府網站資料開放宣告](https://www.thb.gov.tw/cp.aspx?n=439)

每輪抽最多 20 道不重複的題目。答對一次後，該題的抽選權重從 4 降為 1。累計答對兩次後停止抽到該題。作答時可標記不確定的題目，之後在「待複習」查看答案與原題頁碼。作答紀錄及標記儲存在同一瀏覽器的網站資料中。

## 開啟網站

直接用瀏覽器開啟 `index.html` 即可作答。要讓練習進度穩定保留，可在本目錄執行以下指令，之後固定用 `http://127.0.0.1:8640/` 開啟。

```sh
python3 -m http.server 8640 --bind 127.0.0.1
```

部署時可直接把本目錄作為 GitHub Pages 的發佈根目錄。HTML、程式與題圖均使用相對路徑，無須建置步驟。

## 重建題庫資料

若需從原始 PDF 重新產生題庫，執行下列指令。匯入程式依這一版 PDF 的表格格式擷取資料。

```sh
python3 -m pip install pymupdf
python3 scripts/import_questions.py /path/to/official-questions.pdf
```
