import { useEffect, useState } from "react";
import apiClient from "../api/client";

const EMPTY_SUMMARY = {
  punctual: 0,
  late: 0,
  absent: 0,
  awaiting_clock_in: 0,
  evaluated: 0,
  total_labor_cost: 0,
  scheduled_labor_cost: 0,
  percentages: {
    punctual: 0,
    late: 0,
    absent: 0,
  },
};

export function useAttendance() {
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadAttendance() {
      try {
        setLoading(true);
        setError(null);

        const response = await apiClient.get("/attendance/all");
        if (!active) return;

        const data = response.data?.data || {};
        setSummary({
          ...EMPTY_SUMMARY,
          ...data,
          percentages: {
            ...EMPTY_SUMMARY.percentages,
            ...(data.percentages || {}),
          },
        });
        setRecords(Array.isArray(response.data?.records) ? response.data.records : []);
      } catch (requestError) {
        if (!active) return;

        setRecords([]);
        setError(
          requestError?.response?.data?.error ||
            requestError?.response?.data?.message ||
            requestError.message ||
            "Unable to load attendance data.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAttendance();

    return () => {
      active = false;
    };
  }, [reloadKey]);

  const refresh = () => setReloadKey((value) => value + 1);

  return { summary, records, loading, error, refresh };
}
