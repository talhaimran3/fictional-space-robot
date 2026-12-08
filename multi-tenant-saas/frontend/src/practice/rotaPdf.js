import {
  formatAllocatedHours,
  getEmployeeAllocatedHours,
  getRotaPeriodBounds,
  getRotaPeriodShifts,
  getShiftDurationHours,
} from "./shiftHours";

const PAGE_WIDTH = 1920;
const PAGE_HEIGHT = 1358;
const MARGIN = 60;
const ROWS_PER_PAGE = 13;

const dayKey = (value) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const formatTime = (value) =>
  new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));

const formatDay = (date) =>
  new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(date);

const formatPeriod = (view, currentDate) => {
  if (view === "month") {
    return new Intl.DateTimeFormat(undefined, {
      month: "long",
      year: "numeric",
    }).format(currentDate);
  }

  const { start, end } = getRotaPeriodBounds(view, currentDate);
  const lastDay = new Date(end);
  lastDay.setDate(lastDay.getDate() - 1);
  const sameMonth =
    start.getMonth() === lastDay.getMonth() &&
    start.getFullYear() === lastDay.getFullYear();

  if (sameMonth) {
    return `${new Intl.DateTimeFormat(undefined, { month: "long" }).format(start)} ${start.getDate()}–${lastDay.getDate()}, ${start.getFullYear()}`;
  }

  return `${new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(start)} – ${new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(lastDay)}`;
};

const drawText = (ctx, value, x, y, options = {}) => {
  const {
    font = "16px Arial, sans-serif",
    color = "#344861",
    maxWidth,
    align = "left",
  } = options;

  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  if (maxWidth) ctx.fillText(String(value ?? ""), x, y, maxWidth);
  else ctx.fillText(String(value ?? ""), x, y);
  ctx.textAlign = "left";
};

const drawPage = ({
  organizationName,
  periodLabel,
  view,
  pageNumber,
  pageCount,
  dates,
  rows,
  periodShifts,
  allStaffCount,
  totalHours,
  employeeHours,
  dailyHours,
  shiftMap,
}) => {
  const canvas = document.createElement("canvas");
  canvas.width = PAGE_WIDTH;
  canvas.height = PAGE_HEIGHT;
  const ctx = canvas.getContext("2d");

  if (!ctx) throw new Error("Your browser could not prepare the PDF.");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
  ctx.fillStyle = "#f3f7fe";
  ctx.fillRect(0, 0, PAGE_WIDTH, 275);

  drawText(ctx, "SHIFT ROTA  /  SCHEDULE EXPORT", MARGIN, 62, {
    font: "700 18px Arial, sans-serif",
    color: "#4779c8",
  });

  drawText(ctx, organizationName || "Organization", MARGIN, 125, {
    font: "700 42px Arial, sans-serif",
    color: "#1d3555",
    maxWidth: 1120,
  });

  drawText(ctx, periodLabel, PAGE_WIDTH - MARGIN, 83, {
    font: "700 25px Arial, sans-serif",
    color: "#2b4567",
    align: "right",
  });
  drawText(ctx, `${view === "month" ? "MONTHLY" : "WEEKLY"} ROTA`, PAGE_WIDTH - MARGIN, 118, {
    font: "600 15px Arial, sans-serif",
    color: "#7387a2",
    align: "right",
  });
  drawText(ctx, `Exported ${new Date().toLocaleString()}`, PAGE_WIDTH - MARGIN, 148, {
    font: "14px Arial, sans-serif",
    color: "#8a9bb0",
    align: "right",
  });

  const metricY = 177;
  const metricHeight = 76;
  const metricWidth = 560;
  const metricGap = 25;
  const metrics = [
    { label: "TOTAL ALLOCATED HOURS", value: formatAllocatedHours(totalHours) },
    { label: "STAFF INCLUDED", value: String(allStaffCount) },
    { label: "SHIFTS ON ROTA", value: String(periodShifts.length) },
  ];

  metrics.forEach((metric, index) => {
    const x = MARGIN + index * (metricWidth + metricGap);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#e1eaf5";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, metricY, metricWidth, metricHeight, 13);
    ctx.fill();
    ctx.stroke();

    drawText(ctx, metric.label, x + 20, metricY + 27, {
      font: "700 13px Arial, sans-serif",
      color: "#8192a8",
    });
    drawText(ctx, metric.value, x + 20, metricY + 59, {
      font: "700 26px Arial, sans-serif",
      color: "#244b7e",
    });
  });

  const tableX = MARGIN;
  const tableY = 305;
  const tableWidth = PAGE_WIDTH - MARGIN * 2;
  const headerHeight = 92;
  const staffWidth = 270;
  const totalWidth = 170;
  const dayWidth = Math.min(
    280,
    (tableWidth - staffWidth - totalWidth) / Math.max(dates.length, 1),
  );
  const usedWidth = staffWidth + totalWidth + dayWidth * dates.length;
  const tableHeight = headerHeight + rows.length * 64;

  ctx.fillStyle = "#f0f5fc";
  ctx.fillRect(tableX, tableY, usedWidth, headerHeight);

  drawText(ctx, "STAFF MEMBER", tableX + 18, tableY + 52, {
    font: "700 14px Arial, sans-serif",
    color: "#5d7390",
  });

  dates.forEach((date, index) => {
    const x = tableX + staffWidth + index * dayWidth;
    drawText(ctx, formatDay(date), x + 12, tableY + 36, {
      font: "700 17px Arial, sans-serif",
      color: "#2f4b6e",
      maxWidth: dayWidth - 22,
    });
    drawText(ctx, `${formatAllocatedHours(dailyHours[dayKey(date)] || 0)} allocated`, x + 12, tableY + 64, {
      font: "600 13px Arial, sans-serif",
      color: "#3975c8",
      maxWidth: dayWidth - 22,
    });
  });

  const totalX = tableX + staffWidth + dates.length * dayWidth;
  drawText(ctx, "PERIOD TOTAL", totalX + 12, tableY + 36, {
    font: "700 13px Arial, sans-serif",
    color: "#5d7390",
    maxWidth: totalWidth - 22,
  });
  drawText(ctx, view === "month" ? "Month" : "Week", totalX + 12, tableY + 64, {
    font: "600 13px Arial, sans-serif",
    color: "#3975c8",
  });

  ctx.strokeStyle = "#dfe7f1";
  ctx.lineWidth = 1;
  ctx.strokeRect(tableX, tableY, usedWidth, tableHeight);

  rows.forEach((row, rowIndex) => {
    const y = tableY + headerHeight + rowIndex * 64;
    ctx.fillStyle = rowIndex % 2 === 0 ? "#ffffff" : "#f9fbfe";
    ctx.fillRect(tableX, y, usedWidth, 64);
    ctx.strokeStyle = "#e7edf5";
    ctx.beginPath();
    ctx.moveTo(tableX, y + 64);
    ctx.lineTo(tableX + usedWidth, y + 64);
    ctx.stroke();

    drawText(ctx, row.name, tableX + 16, y + 27, {
      font: "700 15px Arial, sans-serif",
      color: "#304762",
      maxWidth: staffWidth - 28,
    });
    drawText(ctx, row.role || (row.isUnassigned ? "Needs an assignee" : "Team member"), tableX + 16, y + 48, {
      font: "12px Arial, sans-serif",
      color: "#8797aa",
      maxWidth: staffWidth - 28,
    });

    dates.forEach((date, dateIndex) => {
      const x = tableX + staffWidth + dateIndex * dayWidth;
      const key = `${row.id}|${dayKey(date)}`;
      const cellShifts = shiftMap.get(key) || [];

      if (cellShifts.length === 0) {
        drawText(ctx, "—", x + 12, y + 39, {
          font: "16px Arial, sans-serif",
          color: "#b0bdcc",
        });
      } else {
        const visibleShifts = cellShifts.slice(
          0,
          cellShifts.length > 3 ? 2 : 3,
        );
        visibleShifts.forEach((shift, shiftIndex) => {
          const shiftName = shift.name && shift.name !== "Scheduled Shift" ? ` · ${shift.name}` : "";
          const line = `${formatTime(shift.start_time)}–${formatTime(shift.end_time)} · ${formatAllocatedHours(getShiftDurationHours(shift))}${shiftName}`;
          drawText(ctx, line, x + 12, y + 23 + shiftIndex * 18, {
            font: "600 12px Arial, sans-serif",
            color: "#365b89",
            maxWidth: dayWidth - 20,
          });
        });

        if (cellShifts.length > 3) {
          drawText(ctx, `+ ${cellShifts.length - 2} more shifts`, x + 12, y + 59, {
            font: "11px Arial, sans-serif",
            color: "#8294aa",
            maxWidth: dayWidth - 20,
          });
        }
      }
    });

    const rowHours = row.isUnassigned
      ? periodShifts
          .filter((shift) => !shift.employee_id)
          .reduce((sum, shift) => sum + getShiftDurationHours(shift), 0)
      : employeeHours[row.id] || 0;

    drawText(ctx, formatAllocatedHours(rowHours), totalX + 12, y + 38, {
      font: "700 17px Arial, sans-serif",
      color: "#275b9c",
    });
  });

  let verticalX = tableX + staffWidth;
  ctx.strokeStyle = "#e1e9f3";
  ctx.beginPath();
  ctx.moveTo(verticalX, tableY);
  ctx.lineTo(verticalX, tableY + tableHeight);
  ctx.stroke();

  dates.forEach(() => {
    verticalX += dayWidth;
    ctx.beginPath();
    ctx.moveTo(verticalX, tableY);
    ctx.lineTo(verticalX, tableY + tableHeight);
    ctx.stroke();
  });

  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(MARGIN, PAGE_HEIGHT - 92, PAGE_WIDTH - MARGIN * 2, 1);
  drawText(ctx, "Shift hours are credited to the date on which the shift starts. Overnight shifts remain on their start date.", MARGIN, PAGE_HEIGHT - 57, {
    font: "13px Arial, sans-serif",
    color: "#7d8ea4",
    maxWidth: PAGE_WIDTH - MARGIN * 2 - 230,
  });
  drawText(ctx, `Page ${pageNumber} of ${pageCount}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 57, {
    font: "600 13px Arial, sans-serif",
    color: "#7387a2",
    align: "right",
  });

  return canvas;
};

const canvasToJpegBytes = (canvas) => {
  const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
};

const concatenateBytes = (chunks, totalLength) => {
  const output = new Uint8Array(totalLength);
  let offset = 0;

  chunks.forEach((chunk) => {
    output.set(chunk, offset);
    offset += chunk.length;
  });

  return output;
};

const buildPdf = (images) => {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let byteLength = 0;

  const append = (bytes) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const appendText = (value) => append(encoder.encode(value));

  const objectCount = 2 + images.length * 3;
  append(new Uint8Array([
    0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a,
    0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
  ]));

  offsets[1] = byteLength;
  appendText("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  const pageReferences = images.map((_, index) => `${3 + index * 3} 0 R`).join(" ");
  offsets[2] = byteLength;
  appendText(`2 0 obj\n<< /Type /Pages /Kids [${pageReferences}] /Count ${images.length} >>\nendobj\n`);

  images.forEach((image, index) => {
    const pageObject = 3 + index * 3;
    const imageObject = pageObject + 1;
    const contentObject = pageObject + 2;

    offsets[pageObject] = byteLength;
    appendText(
      `${pageObject} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Im0 ${imageObject} 0 R >> >> /Contents ${contentObject} 0 R >>\nendobj\n`,
    );

    offsets[imageObject] = byteLength;
    appendText(
      `${imageObject} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>\nstream\n`,
    );
    append(image.bytes);
    appendText("\nendstream\nendobj\n");

    const pageContent = "q\n842 0 0 595 0 0 cm\n/Im0 Do\nQ\n";
    const pageContentLength = encoder.encode(pageContent).length;
    offsets[contentObject] = byteLength;
    appendText(
      `${contentObject} 0 obj\n<< /Length ${pageContentLength} >>\nstream\n${pageContent}endstream\nendobj\n`,
    );
  });

  const xrefOffset = byteLength;
  appendText(`xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`);
  for (let objectNumber = 1; objectNumber <= objectCount; objectNumber += 1) {
    appendText(`${String(offsets[objectNumber]).padStart(10, "0")} 00000 n \n`);
  }
  appendText(
    `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  );

  return concatenateBytes(chunks, byteLength);
};

const safeFilename = (value) =>
  String(value || "organization")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "organization";

export const downloadRotaPdf = async ({
  organizationName,
  employees = [],
  shifts = [],
  currentDate = new Date(),
  view = "week",
}) => {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    throw new Error("PDF export is only available in the browser.");
  }

  if (document.fonts?.ready) await document.fonts.ready;

  const periodShifts = getRotaPeriodShifts(shifts, view, currentDate);
  const { start, end } = getRotaPeriodBounds(view, currentDate);
  const dates = [];

  for (const date = new Date(start); date < end; date.setDate(date.getDate() + 1)) {
    dates.push(new Date(date));
  }

  const rows = employees.map((employee) => ({
    id: String(employee.id),
    name: employee.full_name || employee.name || employee.email || "Staff member",
    role: employee.role || "",
    isUnassigned: false,
  }));
  const knownIds = new Set(rows.map((row) => row.id));

  periodShifts.forEach((shift) => {
    if (shift.employee_id && !knownIds.has(String(shift.employee_id))) {
      rows.push({
        id: String(shift.employee_id),
        name: shift.employee_name || "Staff member",
        role: shift.employee_role || "",
        isUnassigned: false,
      });
      knownIds.add(String(shift.employee_id));
    }
  });

  if (periodShifts.some((shift) => !shift.employee_id)) {
    rows.push({
      id: "__unassigned__",
      name: "Unassigned shifts",
      role: "Needs an assignee",
      isUnassigned: true,
    });
  }

  const employeeHours = getEmployeeAllocatedHours(periodShifts);
  const dailyHours = {};
  const shiftMap = new Map();

  periodShifts.forEach((shift) => {
    const date = dayKey(shift.start_time);
    dailyHours[date] =
      (dailyHours[date] || 0) + getShiftDurationHours(shift);

    const employeeId = shift.employee_id
      ? String(shift.employee_id)
      : "__unassigned__";
    const key = `${employeeId}|${date}`;
    const current = shiftMap.get(key) || [];
    current.push(shift);
    shiftMap.set(key, current);
  });

  shiftMap.forEach((cellShifts) => {
    cellShifts.sort(
      (a, b) => new Date(a.start_time) - new Date(b.start_time),
    );
  });

  const totalHours = periodShifts.reduce(
    (sum, shift) => sum + getShiftDurationHours(shift),
    0,
  );
  const periodLabel = formatPeriod(view, currentDate);
  const dayGroups = [];

  for (let index = 0; index < dates.length; index += 7) {
    dayGroups.push(dates.slice(index, index + 7));
  }

  const rowGroups = [];
  for (let index = 0; index < rows.length; index += ROWS_PER_PAGE) {
    rowGroups.push(rows.slice(index, index + ROWS_PER_PAGE));
  }
  if (rowGroups.length === 0) rowGroups.push([]);

  const pageSpecs = [];
  dayGroups.forEach((dayGroup) => {
    rowGroups.forEach((rowGroup) => pageSpecs.push({ dates: dayGroup, rows: rowGroup }));
  });

  const images = pageSpecs.map((page, index) => {
    const canvas = drawPage({
      organizationName,
      periodLabel,
      view,
      pageNumber: index + 1,
      pageCount: pageSpecs.length,
      dates: page.dates,
      rows: page.rows,
      periodShifts,
      allStaffCount: rows.filter((row) => !row.isUnassigned).length,
      totalHours,
      employeeHours,
      dailyHours,
      shiftMap,
    });

    return {
      width: canvas.width,
      height: canvas.height,
      bytes: canvasToJpegBytes(canvas),
    };
  });

  const pdfBytes = buildPdf(images);
  const pdfBlob = new Blob([pdfBytes], { type: "application/pdf" });
  const url = URL.createObjectURL(pdfBlob);
  const anchor = document.createElement("a");
  const periodSlug = view === "month"
    ? `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}`
    : `${dayKey(start)}-to-${dayKey(new Date(end.getTime() - 86400000))}`;

  anchor.href = url;
  anchor.download = `${safeFilename(organizationName)}-${view}-rota-${periodSlug}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
};
