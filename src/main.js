
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
const startdays = "令和8年1月1日";
const enddays = "令和8年12月31日";
// フォントデータをBase64に変換
function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";

  const chunkSize = 32768;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
}
function drawJustifiedText(doc, text, cell, fontSize = 9) {
  doc.setFont("NotoSerifJP", "normal");
  doc.setFontSize(fontSize);

  const chars = [...text];
  const padding = 2;

  const availableWidth = cell.width - padding * 2;
  const totalTextWidth = chars.reduce(
    (sum, char) => sum + doc.getTextWidth(char),
    0
  );

  const gap = (availableWidth - totalTextWidth) / (chars.length - 1);

  const y = cell.y + cell.height / 2 + fontSize * 0.12;

  let x = cell.x + padding;

  chars.forEach((char) => {
    doc.text(char, x, y);
    x += doc.getTextWidth(char) + gap;
  });
}
// セルの余白を取得
function getCellPadding(padding, side) {
  if (typeof padding === "number") {
    return padding;
  }

  if (Array.isArray(padding)) {
    const index = {
      top: 0,
      right: 1,
      bottom: 2,
      left: 3
    }[side];

    return padding[index] ?? 0;
  }

  if (padding && typeof padding === "object") {
    return Number(padding[side] ?? 0);
  }

  return 0;
}



// 文字列を、指定した幅に収まるように日本語の文字単位で折り返す。
// 明示的な改行は必ず保持し、空行も消さない。
function wrapTextLines(doc, text, maxWidth, gap) {
  return String(text)
    .split(/\r?\n/)
    .flatMap(paragraph => {
      const chars = Array.from(paragraph);
      if (chars.length === 0) return [""];

      const lines = [];
      let current = "";

      chars.forEach(char => {
        const candidate = current + char;
        const candidateChars = Array.from(candidate);
        const width = candidateChars.reduce(
          (sum, item) => sum + doc.getTextWidth(item),
          0
        ) + Math.max(0, candidateChars.length - 1) * gap;

        if (current && width > maxWidth) {
          lines.push(current);
          current = char;
        } else {
          current = candidate;
        }
      });

      if (current) lines.push(current);
      return lines;
    });
}

function getLineWidth(doc, line, gap) {
  const chars = Array.from(line);
  return chars.reduce(
    (sum, char) => sum + doc.getTextWidth(char),
    0
  ) + Math.max(0, chars.length - 1) * gap;
}

function drawAutoFitText(doc, cell, config) {
  const {
    text,
    font,
    fontStyle,
    maxFontSize,
    minFontSize,
    textColor,
    halign,
    valign,
    padding
  } = config;

  const left = getCellPadding(padding, "left");
  const right = getCellPadding(padding, "right");
  const top = getCellPadding(padding, "top");
  const bottom = getCellPadding(padding, "bottom");
  const availableWidth = cell.width - left - right;
  const availableHeight = cell.height - top - bottom;

  if (availableWidth <= 0 || availableHeight <= 0) return;

  const scaleFactor = doc.internal.scaleFactor || (72 / 25.4);
  // 文字同士の空白を最大0.6mmまで詰める。
  const maxCompression = 0.6;
  const compressionStep = 0.025;
  const normalLineHeightFactor = 1.15;
  // 文字同士が重ならないよう、行間を最低でも文字サイズの0.95倍確保する。
  const minimumLineHeightFactor = 0.95;

  let selectedSize = minFontSize;
  let selectedGap = -maxCompression;
  let selectedLines = wrapTextLines(doc, text, availableWidth, selectedGap);
  let selectedWidths = selectedLines.map(line => getLineWidth(doc, line, selectedGap));
  let selectedLineHeight = selectedSize * minimumLineHeightFactor / scaleFactor;
  let found = false;

  // まず最大の文字サイズを維持し、必要な場合だけ行間を詰める。
  // それでも収まらなければ、字間、最後に文字サイズを縮める。
  for (let size = maxFontSize; size >= minFontSize - 0.001 && !found; size -= 0.25) {
    doc.setFont(font, fontStyle);
    doc.setFontSize(size);

    for (let gap = 0; gap >= -maxCompression - 0.001; gap -= compressionStep) {
      const lines = wrapTextLines(doc, text, availableWidth, gap);
      const widths = lines.map(line => getLineWidth(doc, line, gap));
      const normalLineHeight = size * normalLineHeightFactor / scaleFactor;
      const minimumLineHeight = size * minimumLineHeightFactor / scaleFactor;
      const lineHeight = Math.min(
        normalLineHeight,
        availableHeight / Math.max(1, lines.length)
      );

      if (
        widths.every(width => width <= availableWidth + 0.001) &&
        lineHeight >= minimumLineHeight - 0.001
      ) {
        selectedSize = size;
        selectedGap = gap;
        selectedLines = lines;
        selectedWidths = widths;
        selectedLineHeight = lineHeight;
        found = true;
        break;
      }
    }
  }

  // 最小サイズでも高さに入らない場合も、最小行間で描画して横方向のはみ出しを防ぐ。
  if (!found) {
    doc.setFont(font, fontStyle);
    doc.setFontSize(selectedSize);
    selectedLines = wrapTextLines(doc, text, availableWidth, selectedGap);
    selectedWidths = selectedLines.map(line => getLineWidth(doc, line, selectedGap));
    selectedLineHeight = Math.min(
      selectedSize * normalLineHeightFactor / scaleFactor,
      availableHeight / Math.max(1, selectedLines.length)
    );
  }

  doc.setFont(font, fontStyle);
  doc.setFontSize(selectedSize);

  if (Array.isArray(textColor)) {
    doc.setTextColor(...textColor);
  } else {
    doc.setTextColor(textColor ?? 0);
  }

  const totalHeight = selectedLines.length * selectedLineHeight;
  const baselineOffset = selectedSize * 0.8 / scaleFactor;
  let firstY;

  if (valign === "top") {
    firstY = cell.y + top + baselineOffset;
  } else if (valign === "bottom") {
    firstY = cell.y + cell.height - bottom - totalHeight + baselineOffset;
  } else {
    firstY = cell.y + (cell.height - totalHeight) / 2 + baselineOffset;
  }

  selectedLines.forEach((line, lineIndex) => {
    const chars = Array.from(line);
    const widths = chars.map(char => doc.getTextWidth(char));
    const lineWidth = selectedWidths[lineIndex];
    let x = cell.x + left;

    if (halign === "center") {
      x += (availableWidth - lineWidth) / 2;
    } else if (halign === "right") {
      x += availableWidth - lineWidth;
    }

    const y = firstY + lineIndex * selectedLineHeight;
    chars.forEach((char, charIndex) => {
      doc.text(char, x, y);
      x += widths[charIndex] + selectedGap;
    });
  });
}


// ======================================
// AutoTable共通フック
// ======================================

const autoFitHooks = {
  // 描画前に元の文字と設定を保存
  didParseCell(data) {
    const cell = data.cell;

    const text = Array.isArray(cell.text)
      ? cell.text.map(String).join("\n")
      : String(cell.text ?? "");

    if (!text.trim()) return;

    const baseFontSize = Number(cell.styles.fontSize) || 9;
    const isLongText = text.length >= 12 || text.includes("\n");
    const autoFitFontSize = isLongText
      ? Math.min(baseFontSize, 7)
      : baseFontSize;

    // AutoTableが行高を計算する前に、実際に使う文字サイズを反映する。
    // これをしないと、文字だけ小さくなり、セルの高さは元のサイズのままになる。
    cell.styles.fontSize = autoFitFontSize;
    cell.styles.overflow = "linebreak";

    cell._autoFitData = {
      text,
      font: cell.styles.font || "NotoSerifJP",
      fontStyle: cell.styles.fontStyle || "normal",
      // 長文・複数行は通常文字より小さくして、セル内に余裕を作る。
      maxFontSize: autoFitFontSize,
      minFontSize: isLongText ? 3.5 : 4.5,
      textColor: cell.styles.textColor ?? [0, 0, 0],
      halign: cell.styles.halign || "left",
      valign: cell.styles.valign || "middle",
      padding: cell.styles.cellPadding ?? 2
    };
  },

  // 元の文字描画を止める
  // セルの大きさや罫線には影響させない
  willDrawCell(data) {
    if (!data.cell._autoFitData) return;

    data.cell.text = [];
  },

  // 自動調整した文字を描画
  didDrawCell(data) {
    const config = data.cell._autoFitData;

    if (!config) return;

    drawAutoFitText(
      data.doc,
      data.cell,
      config
    );
  }
};
// PDF生成処理
async function main(formData = {}) {
  const baseInfo = formData.baseInfo ?? {};
  const displayStartDays = baseInfo.startDays || startdays;
  const displayEndDays = baseInfo.endDays || enddays;
  const rows = Array.isArray(formData.rows) ? formData.rows : [];

  const fontUrl = new URL("../public/fonts/NotoSerifJP-VariableFont_wght.ttf", import.meta.url).href;
  const response = await fetch(fontUrl);
  if (!response.ok) {
    throw new Error(`フォントの読み込みに失敗しました: ${response.status}`);
  }

  const fontBuffer = await response.arrayBuffer();
  const fontBase64 = toBase64(fontBuffer);

  // ② PDFを初期化
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4"
  });

  // ③ フォントを登録
  doc.addFileToVFS("NotoSerifJP-VariableFont_wght.ttf", fontBase64);

  doc.addFont(
    "NotoSerifJP-VariableFont_wght.ttf",
    "NotoSerifJP",
    "normal"
  );

  doc.setFont("NotoSerifJP", "normal");
  // lineHeightFactorはAutoTableのStyleDefではなくjsPDF側の設定。
  // AutoTableが計算するセル行高と、実際の描画の行間をそろえる。
  doc.setLineHeightFactor(0.95);

  // ④ タイトル
  doc.setFontSize(12);

  doc.text("不動産所得の収入の内訳書", 51, 15, {
    align: "center",
  });
  doc.setFontSize(9);
  // doc.text(`(自　${startdays}　　至　${enddays})`)
  doc.text(`(自　${displayStartDays}　　至　${displayEndDays})`, 53, 20)

  // ⑤ 表の作成
  autoTable(doc, {
    startY: 7,

    body: [
      [
        { content: "住所", rowSpan: 2 },
        { content: baseInfo.address ?? "", rowSpan: 2 },
        { content: "" },
        { content: baseInfo.name ?? "" }
      ],
      [
        { content: "" },
        { content: baseInfo.number ?? "" }
      ]
    ],

    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 70 },
      2: { cellWidth: 20 },
      3: { cellWidth: 30 }
    },

    styles: {
      font: "NotoSerifJP",
      fontSize: 10,
      cellPadding: 2,
      // AutoTableに先に折り返し後の行高を計算させる。
      // 実際の文字はdidDrawCellで自動調整して描画する。
      overflow: "linebreak",
      minCellHeight: 5,
      halign: "left",
      valign: "middle",
      fillColor: [255, 255, 255],
      lineColor: [0, 0, 0],
      lineWidth: 0.2
    },
    didParseCell: autoFitHooks.didParseCell,
    willDrawCell: autoFitHooks.willDrawCell,
    didDrawCell: function (data) {
      autoFitHooks.didDrawCell(data);
      if (data.section !== "body") return;

      // 氏名：1行目・3列目
      if (data.row.index === 0 && data.column.index === 2) {
        drawJustifiedText(data.doc, "氏名", data.cell, 9);
      }

      // 番号：2行目・3列目
      if (data.row.index === 1 && data.column.index === 2) {
        drawJustifiedText(data.doc, "番号", data.cell, 9);
      }
    },
    margin: {
      left: 130,
      right: 15,
    }
  });
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 0,

    head: [
      [
        { content: "", rowSpan: 3},
        { content: "" , rowSpan: 3},
        { content: "不動産の所在地", rowSpan: 3},
        { content: "貸借人の住所・氏名", rowSpan: 3},
        { content: "", rowSpan: 3},
        { content: "", colSpan: 3 }
      ],
      [
        { content: "", colSpan: 2 },
        { content: "礼金", rowSpan: 2 }
      ],
      [
        "",
        ""
      ]
    ],

    body: rows,

    theme: "grid",

    styles: {
      font: "NotoSerifJP",
      fontStyle: "normal",
      fontSize: 9,
      cellPadding: 1.5,
      // 長文や明示的な改行に合わせて、AutoTableの行高を確保する。
      overflow: "linebreak",
      halign: "center",
      valign: "middle",
      lineWidth: 0.2,
      lineColor: [0, 0, 0]
    },

    headStyles: {
      font: "NotoSerifJP",
      fontStyle: "normal",
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0]
    },

    columnStyles: {
      0: { cellWidth: 15 },
      1: { cellWidth: 15 },
      2: { cellWidth: 70 },
      3: { cellWidth: 38 },
      4: { cellWidth: 27 },
      5: { cellWidth: 35 },
      6: { cellWidth: 35 },
      7: { cellWidth: 10 },
    },
    didParseCell: autoFitHooks.didParseCell,
    willDrawCell: autoFitHooks.willDrawCell,
    didDrawCell: function (data) {
      autoFitHooks.didDrawCell(data);
      if (data.section !== "head") return;
      // 貸家貸地等の別
      if (data.row.index === 0 && data.column.index === 0) {
        const doc = data.doc;
        doc.setFont("NotoSerifJP", "normal");
        doc.setFontSize(9);

        const x = data.cell.x + data.cell.width / 2;
        const y = data.cell.y + data.cell.height / 2;

        doc.text("賃　家", x, y - 5, { align: "center" });
        doc.text("賃　地", x, y, { align: "center" });
        doc.text("等の別", x, y + 5, { align: "center" });
      };
      // 賃貸契約期間
      if (data.row.index === 0 && data.column.index === 4) {
        const doc = data.doc;

        doc.setFont("NotoSerifJP", "normal");
        doc.setFontSize(9);

        const x = data.cell.x + data.cell.width / 2;
        const y = data.cell.y + data.cell.height / 2;

        doc.text("賃貸契約", x, y - 2.5, {
          align: "center"
        });

        doc.text("期　　間", x, y + 3.5, {
          align: "center"
        });
      }
      const labels = {
        "0-5": "本年中の収入金額",
        "1-5": "賃貸料",
        "2-5": "月額",
        "2-6": "年額"
      };

      const key = `${data.row.index}-${data.column.index}`;
      const text = labels[key];

      if (text) {
        drawJustifiedText(data.doc, text, data.cell, 9);
      }

      // 用途
      if (data.column.index === 1 && data.row.index === 0) {
        const doc = data.doc;

        doc.setFontSize(9);
        doc.text(
          "用途",
          data.cell.x + data.cell.width / 2,
          data.cell.y + 8,
          { align: "center" }
        );

        doc.setFontSize(9);
        doc.text("（", data.cell.x , data.cell.y + 15);

        doc.setFontSize(4);
        doc.text(
          "住宅用 住宅\n以外等の別",
          data.cell.x + 4,
          data.cell.y + 14
        );

        doc.setFontSize(9);
        doc.text(
          "）",
          data.cell.x + data.cell.width - 2,
          data.cell.y + 15
        );
      }
    },
    margin: {
      left: 25,
    }

  });

  // PDF生成本体だけを担当し、表示はfront.jsに任せる。
  return doc;
}

export { main };
