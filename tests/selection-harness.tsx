import { useState } from "react";
import { createRoot } from "react-dom/client";
import { SelectControl } from "../src/shared/ui/Select";
import "../src/presentation/style.css";
function Harness() {
  const [controlled, setControlled] = useState("a");
  const [result, setResult] = useState("");
  return (
    <main>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setResult(
            JSON.stringify(
              Object.fromEntries(new FormData(event.currentTarget)),
            ),
          );
        }}
      >
        <label>
          制御値
          <SelectControl
            name="controlled"
            value={controlled}
            onChange={(event) => setControlled(event.target.value)}
          >
            <option value="a">候補A</option>
            <optgroup label="グループ">
              <option value="blocked" disabled>
                無効な候補
              </option>
              <option value="b">候補B</option>
            </optgroup>
          </SelectControl>
        </label>
        <label>
          必須項目
          <SelectControl name="required" required defaultValue="">
            <option value="" disabled>
              未選択
            </option>
            <option value="yes">選択した値</option>
          </SelectControl>
        </label>
        <label>
          次の必須項目
          <SelectControl name="requiredSecond" required defaultValue="">
            <option value="" disabled>
              未選択
            </option>
            <option value="next">次を選択</option>
          </SelectControl>
        </label>
        <label>
          既定値
          <SelectControl name="default" defaultValue="second">
            <option value="first">最初</option>
            <option value="second">既定の値</option>
          </SelectControl>
        </label>
        <label>
          操作不可
          <SelectControl name="disabled" disabled>
            <option>操作できません</option>
          </SelectControl>
        </label>
        <label>
          エラー項目
          <SelectControl
            name="error"
            aria-invalid="true"
            aria-describedby="field-error"
          >
            <option>確認する値</option>
          </SelectControl>
        </label>
        <span id="field-error">検証用のエラー説明</span>
        <button type="submit">送信</button>
        <button type="reset">リセット</button>
        <output>{result}</output>
      </form>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Harness />);
