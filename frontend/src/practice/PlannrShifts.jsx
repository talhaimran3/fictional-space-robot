import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Printer,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  ChevronDown,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../context/authContext";
import apiClient from "../api/client";
import { useOrganizations } from "../hooks/useOrganizations";
import { useShifts } from "../hooks/useShifts";
import ShiftCalendar from "./ShiftCalendar";
import ShiftModal from "./ShiftModal";
import {
  formatAllocatedHours,
  getEmployeeAllocatedHours,
  getRotaPeriodShifts,
  getShiftDurationHours,
} from "./shiftHours";
import { printRotaPreview } from "./rotaPdf.js";
import "./PlannrShifts.css";

const startOfWeek = (date) => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
};

const rangeLabel = (view, date) => {
  if (view === "month") {
    return new Intl.DateTimeFormat(undefined, {
      month: "long",
      year: "numeric",
    }).format(date);
  }
  const start = startOfWeek(date);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const sameMonth = start.getMonth() === end.getMonth();
  const sameYear = start.getFullYear() === end.getFullYear();
  const shortDate = (value, includeYear = false) =>
    new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      ...(includeYear ? { year: "numeric" } : {}),
    }).format(value);

  if (sameMonth) {
    return `${new Intl.DateTimeFormat(undefined, { month: "short" }).format(start)} ${start.getDate()}–${end.getDate()}`;
  }
  return sameYear
    ? `${shortDate(start)} – ${shortDate(end)}`
    : `${shortDate(start, true)} – ${shortDate(end, true)}`;
};

export default function PlannrShifts() {
  const { user } = useAuth();
  const {
    organizations,
    loading: organizationsLoading,
    error: organizationsError,
  } = useOrganizations();
  const [searchParams, setSearchParams] = useSearchParams();
  const organizationId = searchParams.get("organizationId") || "";
  const selectedOrganization = organizations.find(
    (organization) => organization.id === organizationId,
  );
  const {
    shifts,
    loading: shiftsLoading,
    error: shiftsError,
    refetch,
    updateShifts,
  } = useShifts(organizationId);
  const [view, setView] = useState("week");
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const calendarPickerRef = useRef(null);
  const [pickerMonth, setPickerMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const calendarDays = useMemo(() => {
    const firstDay = new Date(
      pickerMonth.getFullYear(),
      pickerMonth.getMonth(),
      1,
    );
    const gridStart = new Date(firstDay);
    gridStart.setDate(firstDay.getDate() - ((firstDay.getDay() + 6) % 7));

    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(gridStart);
      day.setDate(gridStart.getDate() + index);
      return day;
    });
  }, [pickerMonth]);
  const dateKey = (date) =>
    `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  const changePickerMonth = (direction) => {
    setPickerMonth((current) =>
      new Date(current.getFullYear(), current.getMonth() + direction, 1),
    );
  };
  const selectCalendarDate = (date) => {
    setCurrentDate(new Date(date.getFullYear(), date.getMonth(), date.getDate()));
    setPickerMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    setCalendarOpen(false);
  };

  useEffect(() => {
    if (!calendarOpen) return;

    const closeOnOutsideClick = (event) => {
      if (!calendarPickerRef.current?.contains(event.target)) {
        setCalendarOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setCalendarOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [calendarOpen]);
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [openingPrintPreview, setOpeningPrintPreview] = useState(false);
  const [exportError, setExportError] = useState("");
  const isDeveloper = user?.role === "developer";
  const canManage = ["developer", "admin", "manager"].includes(user?.role);

  useEffect(() => {
    if (organizationsLoading || organizations.length === 0) return;
    if (
      organizations.some((organization) => organization.id === organizationId)
    )
      return;

    const userOrganizationId = user?.organization_id || user?.organizationId;
    const fallback =
      organizations.find(
        (organization) => organization.id === userOrganizationId,
      ) || organizations[0];
    if (!fallback) return;

    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("organizationId", fallback.id);
        return next;
      },
      { replace: true },
    );
  }, [
    organizations,
    organizationsLoading,
    organizationId,
    setSearchParams,
    user,
  ]);

  const employees = useMemo(
    () =>
      [...(selectedOrganization?.members || [])].sort((a, b) =>
        String(a.full_name || a.name || a.email || "").localeCompare(
          String(b.full_name || b.name || b.email || ""),
          undefined,
          { sensitivity: "base", numeric: true },
        ),
      ),
    [selectedOrganization],
  );
  const periodShifts = useMemo(
    () => getRotaPeriodShifts(shifts, view, currentDate),
    [shifts, view, currentDate],
  );
  const employeeHours = useMemo(
    () => getEmployeeAllocatedHours(periodShifts),
    [periodShifts],
  );
  const periodHours = useMemo(
    () => periodShifts.reduce((total, shift) => total + getShiftDurationHours(shift), 0),
    [periodShifts],
  );
  const allocationPeriodLabel = view === "month" ? "this month" : "this week";

  const navigateDate = (direction) => {
    setCurrentDate((current) => {
      const next = new Date(current);
      if (view === "month") {
        next.setDate(1);
        next.setMonth(next.getMonth() + direction);
      }
      else next.setDate(next.getDate() + direction * 7);
      return next;
    });
  };

  const openNewShift = ({ date = currentDate, employeeId = "", anchorElement = null } = {}) => {
    const start = new Date(date);
    start.setHours(9, 0, 0, 0);
    const end = new Date(date);
    end.setHours(17, 0, 0, 0);
    setModal({
      shift: null,
      anchorElement,
      initialValues: {
        employee_id: employeeId,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        name: "Scheduled Shift",
        status: "scheduled",
      },
    });
  };

  const openEditShift = (shift, anchorElement) => {
    setModal({ shift, anchorElement, initialValues: {}, readOnly: !canManage });
  };

  const saveShift = async (payload) => {
    if (!canManage) throw new Error("You do not have permission to manage shifts.");
    if (!organizationId) throw new Error("Select an organization first.");

    setSaving(true);
    try {
      const headers = {
        Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
      };
      const response = modal.shift
        ? await apiClient.put(
            `/organizations/${encodeURIComponent(organizationId)}/edit-shift/${encodeURIComponent(modal.shift.id)}`,
            payload,
            { headers },
          )
        : await apiClient.post(
            `/organizations/${encodeURIComponent(organizationId)}/add-shift`,
            payload,
            { headers },
          );

      const savedShift = response.data?.data;
      if (!savedShift?.id) {
        throw new Error("The server did not return the saved shift.");
      }

      const employee = employees.find(
        (item) => String(item.id) === String(savedShift.employee_id)
      );
      const shiftWithEmployee = {
        ...savedShift,
        employee_name:
          employee?.full_name || employee?.name || employee?.email || null,
        employee_role: employee?.role || null,
      };

      updateShifts((current) => {
        const exists = current.some(
          (item) => String(item.id) === String(shiftWithEmployee.id)
        );
        return exists
          ? current.map((item) =>
              String(item.id) === String(shiftWithEmployee.id)
                ? { ...item, ...shiftWithEmployee }
                : item
            )
          : [...current, shiftWithEmployee];
      });

      setModal(null);
    } catch (error) {
      throw new Error(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          error.message ||
          "Unable to save shift.",
      );
    } finally {
      setSaving(false);
    }
  };

  const moveShift = async (shift, employeeId, dateKey) => {
    if (!canManage || !organizationId || !shift) return;

    const previousShift =
      shifts.find((item) => String(item.id) === String(shift.id)) || shift;
    const originalStart = new Date(previousShift.start_time);
    const originalEnd = new Date(previousShift.end_time);
    const [year, month, day] = String(dateKey).split("-").map(Number);
    const targetDate = new Date(year, month - 1, day);
    const sourceDate = new Date(
      originalStart.getFullYear(),
      originalStart.getMonth(),
      originalStart.getDate()
    );

    if (
      !Number.isFinite(originalStart.getTime()) ||
      !Number.isFinite(originalEnd.getTime()) ||
      !Number.isFinite(targetDate.getTime())
    ) {
      return;
    }

    const dayOffset = Math.round((targetDate - sourceDate) / 86400000);
    const sameEmployee =
      String(previousShift.employee_id || "") === String(employeeId || "");

    if (sameEmployee && dayOffset === 0) return;

    const movedStart = new Date(originalStart);
    const movedEnd = new Date(originalEnd);
    movedStart.setDate(movedStart.getDate() + dayOffset);
    movedEnd.setDate(movedEnd.getDate() + dayOffset);

    const movedStartTime = movedStart.toISOString();
    const movedEndTime = movedEnd.toISOString();

    const targetEmployee = employees.find(
      (item) => String(item.id) === String(employeeId)
    );
    const optimisticShift = {
      ...previousShift,
      employee_id: employeeId || null,
      start_time: movedStartTime,
      end_time: movedEndTime,
      employee_name:
        targetEmployee?.full_name ||
        targetEmployee?.name ||
        targetEmployee?.email ||
        null,
      employee_role: targetEmployee?.role || null,
    };

    updateShifts((current) =>
      current.map((item) =>
        String(item.id) === String(shift.id) ? optimisticShift : item
      )
    );
    setSaving(true);

    try {
      const response = await apiClient.put(
        `/organizations/${encodeURIComponent(organizationId)}/edit-shift/${encodeURIComponent(shift.id)}`,
        {
          employee_id: employeeId || null,
          name: shift.name || "Scheduled Shift",
          start_time: movedStartTime,
          end_time: movedEndTime,
          status: shift.status || "scheduled",
          notes: shift.notes || null,
        },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
          },
        },
      );

      const savedShift = response.data?.data;
      if (!savedShift?.id) {
        throw new Error("The server did not confirm the shift move.");
      }

      updateShifts((current) =>
        current.map((item) =>
          String(item.id) === String(shift.id)
            ? { ...optimisticShift, ...savedShift }
            : item
        )
      );
    } catch (error) {
      updateShifts((current) =>
        current.map((item) =>
          String(item.id) === String(shift.id) ? previousShift : item
        )
      );
      window.alert(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          error.message ||
          "Unable to move this shift.",
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteShift = async () => {
    if (!canManage || !modal?.shift || !organizationId) return;
    if (!window.confirm("Delete this shift permanently?")) return;

    setSaving(true);
    try {
      await apiClient.delete(
        `/organizations/${encodeURIComponent(organizationId)}/delete-shift/${encodeURIComponent(modal.shift.id)}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
          },
        },
      );
      updateShifts((current) =>
        current.filter((item) => String(item.id) !== String(modal.shift.id))
      );
      setModal(null);
    } catch (error) {
      throw new Error(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          error.message ||
          "Unable to delete shift.",
      );
    } finally {
      setSaving(false);
    }
  };

  const exportRota = async () => {
    setExportError("");
    setOpeningPrintPreview(true);
    try {
      await printRotaPreview({
        organizationName: selectedOrganization?.name || "Organization",
        employees,
        shifts,
        currentDate,
        view,
      });
    } catch (error) {
      setExportError(error?.message || "Could not open the rota print preview.");
    } finally {
      setOpeningPrintPreview(false);
    }
  };

  const shiftError = organizationsError || shiftsError;

  return (
    <section className="pln-shifts">
      <header className="pln-shifts__heading">
        <div className="pln-shifts__heading-copy">
          <h1>Shifts</h1>
          <p className="pln-shifts__heading-subtitle">Manage your team's schedule</p>
        </div>
        <div className="pln-shifts__heading-meta">
          <span className={`pln-shifts__access ${isDeveloper ? "is-developer" : ""}`}>
            <span className="pln-shifts__status-dot" />
            {canManage ? (isDeveloper ? "Developer access" : "Schedule manager") : "Read-only access"}
          </span>
          <span className="pln-shifts__count">
            <strong>{periodShifts.length}</strong> {periodShifts.length === 1 ? "shift" : "shifts"}
            <span aria-hidden="true"> · </span>
            <strong>{formatAllocatedHours(periodHours)}</strong> {allocationPeriodLabel}
          </span>
        </div>
      </header>

      <div className="pln-shifts__toolbar">
        <div className="pln-shifts__toolbar-row pln-shifts__toolbar-row--schedule">
        <div className="pln-shifts__date-controls">
          <button
            type="button"
            className="pln-shifts__icon-button"
            onClick={() => navigateDate(-1)}
            aria-label={view === "week" ? "Previous week" : "Previous month"}
          >
            <ChevronLeft size={18} />
          </button>

          <div className="pln-shifts__date-picker" ref={calendarPickerRef}>
            <button
              type="button"
              className="pln-shifts__date-label"
              aria-expanded={calendarOpen}
              aria-haspopup="dialog"
              onClick={() => {
                setPickerMonth(
                  new Date(currentDate.getFullYear(), currentDate.getMonth(), 1),
                );
                setCalendarOpen((open) => !open);
              }}
            >
              <CalendarDays size={16} />
              <strong>{rangeLabel(view, currentDate)}</strong>
              <ChevronDown size={14} />
            </button>

            {calendarOpen && (
              <div className="pln-shifts__calendar-picker" role="dialog" aria-label="Choose a date">
                <div className="pln-shifts__calendar-picker-header">
                  <button
                    type="button"
                    className="pln-shifts__calendar-month-button"
                    onClick={() => changePickerMonth(-1)}
                    aria-label="Previous month"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <strong>
                    {new Intl.DateTimeFormat(undefined, {
                      month: "long",
                      year: "numeric",
                    }).format(pickerMonth)}
                  </strong>
                  <button
                    type="button"
                    className="pln-shifts__calendar-month-button"
                    onClick={() => changePickerMonth(1)}
                    aria-label="Next month"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
                <div className="pln-shifts__calendar-grid">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                    <span className="pln-shifts__calendar-weekday" key={day}>{day}</span>
                  ))}
                  {calendarDays.map((day) => {
                    const isSelected = dateKey(day) === dateKey(currentDate);
                    const isToday = dateKey(day) === dateKey(new Date());
                    const isCurrentMonth = day.getMonth() === pickerMonth.getMonth();
                    return (
                      <button
                        type="button"
                        key={dateKey(day)}
                        className={[
                          "pln-shifts__calendar-day",
                          isSelected ? "is-selected" : "",
                          isToday ? "is-today" : "",
                          !isCurrentMonth ? "is-outside-month" : "",
                        ].filter(Boolean).join(" ")}
                        onClick={() => selectCalendarDate(day)}
                        aria-pressed={isSelected}
                      >
                        {day.getDate()}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className="pln-shifts__icon-button"
            onClick={() => navigateDate(1)}
            aria-label={view === "week" ? "Next week" : "Next month"}
          >
            <ChevronRight size={18} />
          </button>

          <button
            type="button"
            className="pln-shifts__today-button"
            onClick={() => {
              setCurrentDate(new Date());
              setCalendarOpen(false);
            }}
          >
            Today
          </button>

          {canManage && (
            <button
              type="button"
              className="pln-shifts__button pln-shifts__button--primary pln-shifts__new-shift-button pln-shifts__new-shift-button--mobile"
              onClick={(event) => openNewShift({ anchorElement: event.currentTarget })}
              disabled={!organizationId || organizationsLoading}
            >
              <Plus size={16} /> New shift
            </button>
          )}
        </div>

        {canManage && (
          <button
            type="button"
            className="pln-shifts__button pln-shifts__button--primary pln-shifts__new-shift-button pln-shifts__new-shift-button--desktop"
            onClick={(event) => openNewShift({ anchorElement: event.currentTarget })}
            disabled={!organizationId || organizationsLoading}
          >
            <Plus size={16} /> New shift
          </button>
        )}
        </div>

        <div className="pln-shifts__toolbar-row pln-shifts__toolbar-row--options">
        <div className="pln-shifts__toolbar-actions">
        <label className="pln-shifts__organization-field">
          <span>Organization</span>
          <select
            value={organizationId}
            onChange={(event) => {
              const nextId = event.target.value;
              setSearchParams((current) => {
                const next = new URLSearchParams(current);
                if (nextId) next.set("organizationId", nextId);
                else next.delete("organizationId");
                return next;
              });
            }}
            disabled={organizationsLoading || organizations.length === 0}
            aria-label="Select organization"
          >
            {organizations.length === 0 && (
              <option value="">No organizations available</option>
            )}
            {organizations.map((organization) => (
              <option key={organization.id} value={organization.id}>
                {organization.name}{organization.status === "inactive" ? " (Inactive)" : ""}{organization.id === organizationId ? ` · ${periodShifts.length} ${periodShifts.length === 1 ? "shift" : "shifts"}` : ""}
              </option>
            ))}
          </select>
        </label>

          <div
            className="pln-shifts__view-toggle"
            role="group"
            aria-label="Calendar view"
          >
            <button
              type="button"
              className={view === "week" ? "is-active" : ""}
              aria-pressed={view === "week"}
              onClick={() => setView("week")}
            >
              Week
            </button>
            <button
              type="button"
              className={view === "month" ? "is-active" : ""}
              aria-pressed={view === "month"}
              onClick={() => setView("month")}
            >
              Month
            </button>
          </div>
          <button
            type="button"
            className="pln-shifts__button pln-shifts__button--quiet pln-shifts__export-button"
            onClick={exportRota}
            disabled={!selectedOrganization || shiftsLoading || openingPrintPreview}
          >
            <Printer size={16} />
            <span className="pln-shifts__export-label">{openingPrintPreview ? "Preparing preview…" : "Print "}</span>
          </button>
          <button
            type="button"
            className="pln-shifts__icon-button pln-shifts__refresh"
            onClick={refetch}
            disabled={!organizationId || shiftsLoading}
            aria-label="Refresh shifts"
            title="Refresh shifts"
          >
            <RefreshCw size={17} />
          </button>
        </div>
        </div>
      </div>

      {(shiftError || exportError) && (
        <div className="pln-shifts__error" role="alert">
          {shiftError || exportError}
        </div>
      )}
      {!organizationsLoading &&
        organizations.length === 0 &&
        !organizationsError && (
          <div className="pln-shifts__message">
            No organizations are available for this account.
          </div>
        )}
      {selectedOrganization && (
        <ShiftCalendar
          view={view}
          currentDate={currentDate}
          shifts={shifts}
          employees={employees}
          loading={shiftsLoading}
          canManage={canManage}
          onSelectShift={openEditShift}
          onAddShift={openNewShift}
          onMoveShift={moveShift}
        />
      )}
      {!organizationsLoading &&
        organizations.length > 0 &&
        !selectedOrganization && (
          <div className="pln-shifts__message">
            Select an organization to continue.
          </div>
        )}


      {modal && (canManage || modal.readOnly) && (
        <ShiftModal
          organizationName={selectedOrganization?.name}
          employees={employees}
          employeeHours={employeeHours}
          allocationPeriodLabel={allocationPeriodLabel}
          shift={modal.shift}
          initialValues={modal.initialValues}
          anchorElement={modal.anchorElement}
          saving={saving}
          onClose={() => !saving && setModal(null)}
          onSave={saveShift}
          onDelete={deleteShift}
          readOnly={modal.readOnly}
        />
      )}
    </section>
  );
}
