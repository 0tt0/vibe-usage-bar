// 概览行（新版面板的「概览」灯 + 30pt 圆按钮 + 齿轮，ModernPanelChrome.swift:75-140）
// 高 34、左右 28、下边距 12；圆按钮 = 井 #121518 r15 + 进度弧 + 21pt 面渐变 + 厂商 mark，
// 额度用尽画 12 点红点，取不到数据画右上角白点（新版是白点，不是经典 tab 条的琥珀点）。

import { openInputsSettings } from "../host.js";
import { t } from "../i18n.js";
import { selectQuota } from "../store.js";
import { MARKS } from "./quota-brand.js";
import { buttonCommands } from "./quota-gauge.js";
import { Abs, C, Center, ICO, L, SvgIcon, TX, h } from "./theme.js";

// 井里的 21pt 面（选中态亮银 → 未选中炭黑），mark 压在面中央
function face(selected) {
  return h("Box", {
    width: 21,
    height: 21,
    radius: 11,
    tw: "absolute left-[4.5px] top-[4.5px]",
    linearGradient: {
      from: selected ? C.quotaFaceTopOn : C.quotaFaceTopOff,
      to: selected ? C.quotaFaceBottomOn : C.quotaFaceBottomOff,
      angle: 180,
    },
  });
}

function productButton(item) {
  const selected = !!item.selected;
  const mark = MARKS[item.id];
  const layers = [
    { type: "Canvas", key: `quota-arc-${item.id}`, props: { width: L.quotaButton, height: L.quotaButton, commands: buttonCommands({ arc: item.arc, selected }) } },
    face(selected),
    // 没有授权图形的产品不画 mark（不要拿别的产品图标兜底）
    mark ? Center("", SvgIcon({ svg: mark, size: 13, color: selected ? "#FFFFFF" : C.text })) : null,
  ];
  if (item.full) {
    // 额度用尽：12 点位置 2pt 红点
    layers.push(Abs("left-[14px] top-[1px] w-[2px] h-[2px] rounded-full", null, { background: C.red }));
  }
  if (item.whiteDot) {
    // 注意点：右上角 9pt 底 + 5pt 白点，中心约 (26, 4)
    layers.push(
      Abs("left-[21.5px] top-[-0.5px] w-[9px] h-[9px] rounded-full items-center justify-center", null, {
        background: C.quotaDot,
      }),
      Abs("left-[23.5px] top-[1.5px] w-[5px] h-[5px] rounded-full", null, { background: C.quotaDotOn }),
    );
  }
  return h(
    "Box",
    {
      key: item.id,
      width: L.quotaButton,
      height: L.quotaButton,
      radius: 15,
      tw: `relative items-center justify-center bg-[${C.quotaWell}]`,
      onClick: () => selectQuota(item.id),
    },
    layers,
  );
}

// 「概览」灯：井里一颗小圆点，概览态点亮
function overviewLamp(active) {
  // 规格：概览前是一个单选圆点（选中实心、未选空心），不是两点的胶囊
  return h("Row", { height: 16, gap: 6, alignItems: "center", onClick: () => selectQuota(null) }, [
    h("Box", {
      width: 7,
      height: 7,
      radius: 3.5,
      shrink: 0,
      ...(active ? { background: C.text } : { border: [1, C.menuLine] }),
    }),
    TX({ t: t("quota.overview"), size: 13, color: active ? C.text : C.secondary, hover: C.text }),
  ]);
}

function gearButton() {
  return h(
    "Row",
    {
      key: "quota-settings",
      width: 14,
      height: 14,
      tw: "items-center justify-center",
      onClick: () => openInputsSettings(),
    },
    [ICO({ name: "gear", size: 13, color: C.secondary })],
  );
}

export function QuotaRow(quota) {
  const items = (quota && quota.items) || [];
  return h(
    "Row",
    {
      height: L.overviewHeight,
      alignItems: "center",
      paddingX: L.textInset,
      tw: `mb-[${L.overviewGap}px]`,
    },
    [
      overviewLamp(!quota || !quota.selected),
      h("Box", { width: 12 }),
      { type: "Box", props: { width: 1, height: 16, tw: `bg-[${C.menuLine}]` } },
      h("Box", { width: 12 }),
      h("Row", { height: L.quotaButton, gap: L.quotaButtonGap, alignItems: "center" }, items.map(productButton)),
      { type: "Spacer" },
      gearButton(),
    ],
  );
}
