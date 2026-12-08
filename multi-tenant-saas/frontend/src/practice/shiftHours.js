export const getShiftDurationHours = (shift) => {
  const start = new Date(shift?.start_time).getTime();
  const end = new Date(shift?.end_time).getTime();

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 0;
  }

  return (end - start) / 3600000;
};

export const formatAllocatedHours = (value) => {
  const hours = Math.round((Number(value) || 0) * 100) / 100;
  const formatted = Number.isInteger(hours)
    ? String(hours)
    : hours.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");

  return `${formatted}h`;
};

export const getRotaPeriodBounds = (view, currentDate) => {
  const start = new Date(currentDate);
  start.setHours(0, 0, 0, 0);

  if (view === "month") {
    start.setDate(1);
  } else {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  }

  const end = new Date(start);
  if (view === "month") end.setMonth(end.getMonth() + 1);
  else end.setDate(end.getDate() + 7);

  return { start, end };
};

export const getRotaPeriodShifts = (shifts = [], view, currentDate) => {
  const { start, end } = getRotaPeriodBounds(view, currentDate);

  return shifts.filter((shift) => {
    const shiftStart = new Date(shift.start_time);
    return (
      Number.isFinite(shiftStart.getTime()) &&
      shiftStart >= start &&
      shiftStart < end
    );
  });
};

export const getEmployeeAllocatedHours = (shifts = []) => {
  const totals = {};

  shifts.forEach((shift) => {
    if (!shift.employee_id) return;

    const employeeId = String(shift.employee_id);
    totals[employeeId] =
      (totals[employeeId] || 0) + getShiftDurationHours(shift);
  });

  return totals;
};
