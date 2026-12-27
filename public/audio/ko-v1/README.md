# 韓文備用合成語音

站內 MP3 以 Supertone Supertonic 3 固定 F1 音色離線生成，來源為 [模型固定版本](https://huggingface.co/Supertone/supertonic-3/tree/724fb5abbf5502583fb520898d45929e62f02c0b) 與 [OpenRAIL-M 授權](https://huggingface.co/Supertone/supertonic-3/blob/724fb5abbf5502583fb520898d45929e62f02c0b/LICENSE)第 6 節。這些檔案為合成輸出，未散布模型、聲音權重或真人錄音。

輸入限公開韓文詞彙與測驗答案、字母讀音和通過技術檢查的書寫音節，再加上開場用的「안녕하세요」。瀏覽器只讀取本站固定檔名，不呼叫第三方語音 API。目前涵蓋 126 筆詞句、117 道可出題的拼字測驗，以及字母與可書寫音節，共 293 段。純子音縮寫、含 OOO 的文法樣板及尚未收錄備用音檔的新詞保留缺音提示。

更新詞庫後，需補發音時用 Python 執行 scripts/render-ko-speech.py，傳入已下載的上述模型目錄。離線渲染工具為 supertonic 1.3.1、其 Python 相依套件與 FFmpeg。現有 MP3 不重製，新檔和 data/ko-speech-clips.json 隨版本保存。建置與部署無需安裝語音工具或下載模型。
