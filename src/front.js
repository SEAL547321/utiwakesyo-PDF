import { main } from "./main.js";

const create_btn = document.getElementById("create-btn");
const container = document.getElementById("form-container1");
const add_btn = document.getElementById("add-btn");
const input_group_1 = document.getElementById("input-group-1");
let grids = 1;
let currentPreviewUrl = null;

add_btn?.addEventListener("click", () => {
  grids += 1;
  const elclone = input_group_1.cloneNode(true);

  elclone.id = `input-group-${grids}`;

  elclone.querySelectorAll('input[type="radio"]').forEach((el) => {
    if (el.name) {
      el.name = el.name.replace(/_\d+$/, `_${grids}`);
    }
    el.checked = false;
  });

  elclone.querySelectorAll('input.kind-radio-none[type="radio"]').forEach((el) => {
    el.checked = true;
  });

  elclone.querySelectorAll('input[type="text"]').forEach((el2) => {
    el2.value = "";
  });

  elclone.querySelectorAll("select").forEach((el3) => {
    el3.value = el3.classList.contains("multiplier") ? "1" : "";
  });

  container?.appendChild(elclone);
});

container?.addEventListener("click", (event) => {
  const addPayBtn = event.target.closest(".add-pay-btn");
  if (!addPayBtn) return;

  const group = addPayBtn.closest(".input-group");
  const payList = group?.querySelector(".pay-list");
  const firstItem = payList?.querySelector(".pay-item");
  if (!payList || !firstItem) return;

  const payClone = firstItem.cloneNode(true);

  const monthInput = payClone.querySelector(".month-pay");
  if (monthInput) monthInput.value = "";

  const multSelect = payClone.querySelector(".multiplier");
  if (multSelect) multSelect.value = "1";

  payList.appendChild(payClone);
});
function formatMonthPay(group) {
  if (!group) return "";

  return Array.from(group.querySelectorAll(".pay-item"))
    .map((item) => {
      const month = (item.querySelector(".month-pay")?.value ?? "").trim();
      if (!month) return "";

      const mult = (item.querySelector(".multiplier")?.value ?? "1").trim() || "1";
      return `${month}×${mult}`;
    })
    .filter((line) => line !== "")
    .join("\n");
};
function formatMonthPart(box, isRange, singleSelector, fromSelector, toSelector) {
  if (!box) return "";

  if (isRange) {
    const fromVal = box.querySelector(fromSelector)?.value ?? "";
    const toVal = box.querySelector(toSelector)?.value ?? "";
    if (fromVal && toVal) return `${fromVal}月～${toVal}月`;
    if (fromVal) return `${fromVal}月`;
    if (toVal) return `${toVal}月`;
    return "";
  }

  const singleVal = box.querySelector(singleSelector)?.value ?? "";
  return singleVal ? `${singleVal}月` : "";
};
function parseNumber(value) {
  const cleaned = String(value ?? "").replace(/,/g, "").trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function calcTotalMonthPay(containerSelector = "#form-container1") {
  let total = 0;

  document.querySelectorAll(`${containerSelector} .input-group`).forEach((group) => {
    group.querySelectorAll(".pay-item").forEach((item) => {
      const month = parseNumber(item.querySelector(".month-pay")?.value);
      const multSelect = item.querySelector(".multiplier");
      const mult = multSelect ? parseNumber(multSelect.value) : 1;

      total += month * (mult || 1);
    });
  });

  return total;
}
function collectFormData() {
  const baseForm = document.getElementById("baseForm");

  const baseInfo = {
    address: (baseForm?.querySelector('[name="base_address"]')?.value ?? "").trim(),
    name: (baseForm?.querySelector('[name="base_name"]')?.value ?? "").trim(),
    number: (baseForm?.querySelector('[name="base_number"]')?.value ?? "").trim(),
    startDays: (baseForm?.querySelector('[name="start_days"]')?.value ?? "").trim(),
    endDays: (baseForm?.querySelector('[name="end_days"]')?.value ?? "").trim()
  };

  const rows = [];
  document.querySelectorAll("#form-container1 .input-group").forEach((group) => {
    const homeOther = (group.querySelector(".home-other")?.value ?? "").trim();
    const howUse = (group.querySelector(".how-use")?.value ?? "").trim();
    const whereAddress = (group.querySelector(".where-address")?.value ?? "").trim();
    const yourAddress = (group.querySelector(".your-address")?.value ?? "").trim();
    const monthPay = formatMonthPay(group);
    const yearsPay = (group.querySelector(".years-pay")?.value ?? "").trim();

    const startBox = group.querySelector(".select-kinds-start");
    const startIsRange = Boolean(startBox?.querySelector(".kind-radio-range")?.checked);
    const startText = formatMonthPart(
      startBox,
      startIsRange,
      ".start-month-single",
      ".start-month-range-from",
      ".start-month-range-to"
    );

    const endBox = group.querySelector(".select-kinds-end");
    const endIsRange = Boolean(endBox?.querySelector(".kind-radio-range")?.checked);
    const endText = formatMonthPart(
      endBox,
      endIsRange,
      ".end-month-single",
      ".end-month-range-from",
      ".end-month-range-to"
    );

    const periodText =
      startText && endText ? `${startText}～${endText}` : (startText || endText || "");

    rows.push([
      homeOther,
      howUse,
      whereAddress,
      yourAddress,
      periodText,
      monthPay,
      yearsPay
    ]);
  });

  // すべてのグループ行を追加したあとに、最後の行（4行目など）として合計行を追加する
  const totalMonthPay = calcTotalMonthPay("#form-container1");
  if (rows.length > 0 && totalMonthPay > 0) {
    rows.push([
      "",
      "",
      "",
      "",
      "",
      "",
      `${totalMonthPay.toLocaleString()}円`
    ]);
  }

  return { baseInfo, rows };
}

create_btn?.addEventListener("click", async () => {
  const previewFrame = document.getElementById("preview");
  if (!previewFrame) return;

  const formData = collectFormData();
  const doc = await main(formData);
  const blob = doc.output("blob");
  const nextUrl = URL.createObjectURL(blob);

  if (currentPreviewUrl) {
    URL.revokeObjectURL(currentPreviewUrl);
  }
  currentPreviewUrl = nextUrl;
  previewFrame.src = nextUrl;
});
const editorView = document.getElementById("editor-view");
const printView = document.getElementById("print-view");
const previewFrame = document.getElementById("preview");
const openPdfTab = document.getElementById("open-pdf-tab");
const printPdfBtn = document.getElementById("print-pdf-btn");
const backToEditBtn = document.getElementById("back-to-edit-btn");

function showPrintView() {
  if (editorView) editorView.style.display = "none";
  if (printView) printView.style.display = "block";
}

function showEditorView() {
  if (printView) printView.style.display = "none";
  if (editorView) editorView.style.display = "block";
}

create_btn?.addEventListener("click", async () => {
  if (!previewFrame) return;

  const formData = collectFormData();
  const doc = await main(formData);
  const blob = doc.output("blob");
  const nextUrl = URL.createObjectURL(blob);

  if (currentPreviewUrl) {
    URL.revokeObjectURL(currentPreviewUrl);
  }
  currentPreviewUrl = nextUrl;

  previewFrame.src = nextUrl;
  if (openPdfTab) openPdfTab.href = nextUrl;

  showPrintView();
});

printPdfBtn?.addEventListener("click", () => {
  try {
    previewFrame?.contentWindow?.focus();
    previewFrame?.contentWindow?.print();
  } catch (err) {
    // ブラウザやPDFビューア側で直接印刷できない場合の保険として別タブで開く
    if (currentPreviewUrl) {
      window.open(currentPreviewUrl, "_blank", "noopener");
    }
    console.error(err);
  }
});

backToEditBtn?.addEventListener("click", () => {
  showEditorView();
});
