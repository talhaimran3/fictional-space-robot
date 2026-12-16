import {
  formatAllocatedHours,
  getEmployeeAllocatedHours,
  getRotaPeriodBounds,
  getRotaPeriodShifts,
  getShiftDurationHours,
} from "./shiftHours";

const ROWS_PER_PAGE = 10;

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

const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );

const renderShiftCell = (shifts) => {
  if (!shifts.length) return '<span class="empty">—</span>';

  return shifts
    .map((shift) => {
      const name =
        shift.name && shift.name !== "Scheduled Shift"
          ? `<span class="shift-name">${escapeHtml(shift.name)}</span>`
          : "";
      return `<div class="shift"><strong>${escapeHtml(formatTime(shift.start_time))}–${escapeHtml(formatTime(shift.end_time))}</strong><span class="shift-hours">${escapeHtml(formatAllocatedHours(getShiftDurationHours(shift)))}</span>${name}</div>`;
    })
    .join("");
};

export const printRotaPreview = async ({
  organizationName,
  employees = [],
  shifts = [],
  currentDate = new Date(),
  view = "week",
}) => {
  if (typeof document === "undefined" || typeof window === "undefined") {
    throw new Error("Rota printing is only available in the browser.");
  }

  // Open during the click event so popup blockers allow the preview window.
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    throw new Error(
      "Your browser blocked the print preview. Allow pop-ups for this site and try again.",
    );
  }

  try {
    if (document.fonts?.ready) await document.fonts.ready;

    const periodShifts = getRotaPeriodShifts(shifts, view, currentDate);
    const { start, end } = getRotaPeriodBounds(view, currentDate);
    const dates = [];
    for (
      const date = new Date(start);
      date < end;
      date.setDate(date.getDate() + 1)
    ) {
      dates.push(new Date(date));
    }

    const rows = employees.map((employee) => ({
      id: String(employee.id),
      name:
        employee.full_name || employee.name || employee.email || "Staff member",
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
      dailyHours[date] = (dailyHours[date] || 0) + getShiftDurationHours(shift);

      const employeeId = shift.employee_id
        ? String(shift.employee_id)
        : "__unassigned__";
      const key = `${employeeId}|${date}`;
      const current = shiftMap.get(key) || [];
      current.push(shift);
      shiftMap.set(key, current);
    });

    shiftMap.forEach((items) =>
      items.sort((a, b) => new Date(a.start_time) - new Date(b.start_time)),
    );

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
    if (!rowGroups.length) rowGroups.push([]);

    const pageSpecs = [];
    dayGroups.forEach((dayGroup) =>
      rowGroups.forEach((rowGroup) =>
        pageSpecs.push({ dates: dayGroup, rows: rowGroup }),
      ),
    );

    const staffCount = rows.filter((row) => !row.isUnassigned).length;
    const title = `${organizationName || "Organization"} — ${view === "month" ? "Monthly" : "Weekly"} rota — ${periodLabel}`;

    const pagesMarkup = pageSpecs
      .map(({ dates: pageDates, rows: pageRows }, pageIndex) => {
        const headerCells = pageDates
          .map(
            (date) => `<th><span class="day-name">${escapeHtml(formatDay(date))}</span><span class="day-hours">${escapeHtml(formatAllocatedHours(dailyHours[dayKey(date)] || 0))} allocated</span></th>`,
          )
          .join("");

        const bodyRows = pageRows
          .map((row, rowIndex) => {
            const cells = pageDates
              .map((date) => {
                const key = `${row.id}|${dayKey(date)}`;
                return `<td>${renderShiftCell(shiftMap.get(key) || [])}</td>`;
              })
              .join("");

            const rowHours = row.isUnassigned
              ? periodShifts
                  .filter((shift) => !shift.employee_id)
                  .reduce(
                    (sum, shift) => sum + getShiftDurationHours(shift),
                    0,
                  )
              : employeeHours[row.id] || 0;

            return `<tr class="${rowIndex % 2 ? "alternate" : ""}"><td class="staff"><strong>${escapeHtml(row.name)}</strong><span>${escapeHtml(row.role || (row.isUnassigned ? "Needs an assignee" : "Team member"))}</span></td>${cells}<td class="total">${escapeHtml(formatAllocatedHours(rowHours))}</td></tr>`;
          })
          .join("");

        return `<section class="print-page">
          <header class="page-header">
            <div><div class="eyebrow">SHIFT ROTA / SCHEDULE EXPORT</div><h1>${escapeHtml(organizationName || "Organization")}</h1><div class="period">${escapeHtml(periodLabel)} · ${view === "month" ? "Monthly" : "Weekly"} rota</div></div>
            <div class="exported">Exported ${escapeHtml(new Date().toLocaleString())}</div>
          </header>
          <div class="summary">
            <div><span>Total allocated hours</span><strong>${escapeHtml(formatAllocatedHours(totalHours))}</strong></div>
            <div><span>Staff included</span><strong>${staffCount}</strong></div>
            <div><span>Shifts on rota</span><strong>${periodShifts.length}</strong></div>
          </div>
          <table>
            <colgroup><col class="staff-col" />${pageDates.map(() => '<col class="day-col" />').join("")}<col class="total-col" /></colgroup>
            <thead><tr><th class="staff-heading">STAFF MEMBER</th>${headerCells}<th class="total-heading">PERIOD TOTAL<span>${view === "month" ? "Month" : "Week"}</span></th></tr></thead>
            <tbody>${bodyRows}</tbody>
          </table>
          <footer><span>Shift hours are credited to the date on which the shift starts. Overnight shifts remain on their start date.</span><span>Page ${pageIndex + 1} of ${pageSpecs.length}</span></footer>
        </section>`;
      })
      .join("");

    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#eef2f7;color:#304762;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.print-toolbar{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 22px;background:#fff;border-bottom:1px solid #dce4ef;box-shadow:0 2px 8px rgba(20,40,70,.08)}
.print-toolbar strong{color:#243b59;font-size:14px}.print-toolbar span{color:#718198;font-size:12px}
.print-toolbar button{border:0;border-radius:8px;padding:10px 16px;background:#2874ef;color:white;font-size:13px;font-weight:700;cursor:pointer}
.print-page{width:min(100%,1200px);min-height:820px;margin:24px auto;padding:26px 30px;background:#fff;box-shadow:0 4px 22px rgba(20,40,70,.12);break-after:page;page-break-after:always;display:flex;flex-direction:column}
.print-page:last-child{break-after:auto;page-break-after:auto}
.page-header{display:flex;justify-content:space-between;align-items:flex-end;padding:0 0 16px;border-bottom:2px solid #e5edf7}
.eyebrow{font-size:10px;font-weight:700;letter-spacing:1.2px;color:#4779c8}
h1{margin:8px 0 4px;font-size:27px;line-height:1.15;color:#1d3555}
.period{font-size:13px;font-weight:700;color:#55708f}
.exported{font-size:10px;color:#8a9bb0}
.summary{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:14px 0}
.summary div{padding:10px 13px;border:1px solid #e1eaf5;border-radius:7px;background:#f8faff}
.summary span{display:block;margin-bottom:4px;font-size:9px;font-weight:700;letter-spacing:.5px;color:#8192a8;text-transform:uppercase}
.summary strong{font-size:19px;color:#244b7e}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:10px}
.staff-col{width:19%}.total-col{width:10%}
.day-col{width:auto}
thead{display:table-header-group}
thead th{padding:9px 7px;text-align:left;vertical-align:middle;background:#f0f5fc;border:1px solid #dfe7f1;color:#5d7390;font-size:9px}
.day-name{display:block;font-size:11px;font-weight:700;color:#2f4b6e}
.day-hours{display:block;margin-top:4px;font-size:9px;font-weight:600;color:#3975c8}
.total-heading span{display:block;margin-top:4px;color:#3975c8;font-weight:600}
tbody tr{break-inside:avoid;page-break-inside:avoid}
tbody td{padding:7px;border:1px solid #e7edf5;vertical-align:top;overflow-wrap:anywhere}
tbody tr.alternate{background:#f9fbfe}
.staff strong{display:block;font-size:11px;color:#304762}
.staff span{display:block;margin-top:3px;font-size:9px;color:#8797aa}
.shift{margin:0 0 5px;padding:4px 5px;border-left:2px solid #6d9fe4;background:#f2f7ff;border-radius:2px;line-height:1.25}
.shift:last-child{margin-bottom:0}
.shift strong{display:block;font-size:9px;color:#365b89;white-space:nowrap}
.shift-hours{display:inline-block;margin-top:2px;font-size:9px;font-weight:700;color:#3975c8}
.shift-name{display:block;margin-top:2px;font-size:8px;color:#6e829d}
.empty{color:#b0bdcc;font-size:13px}
.total{font-size:12px;font-weight:700;color:#275b9c;white-space:nowrap}
footer{display:flex;justify-content:space-between;gap:20px;margin-top:auto;padding-top:12px;border-top:1px solid #e7edf5;color:#7d8ea4;font-size:9px}
@page{size:A4 landscape;margin:8mm}
@media print{
  html,body{background:#fff}
  .print-toolbar{display:none!important}
  .print-page{width:100%;min-height:0;height:190mm;margin:0;padding:0;box-shadow:none}
  .summary{margin:10px 0}
  tbody td{padding:5px}
}
</style></head><body>
<div class="print-toolbar"><div><strong>Rota print preview</strong><br /><span>Text-based print layout · Choose Save as PDF or select a printer.</span></div><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
${pagesMarkup}
<script>window.addEventListener("load",()=>setTimeout(()=>window.print(),250));<\/script>
</body></html>`);
    printWindow.document.close();
  } catch (error) {
    printWindow.close();
    throw error;
  }
};
