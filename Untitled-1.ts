"use client";

import { useEffect, useMemo, useState } from "react";

type EventType = "バイト" | "部活" | "予定";

type Member = {
  id: string;
  name: string;
  workplace: string;
  hourlyWage: number;
  closingDay: number; // 1-31
  icon?: string;
  eventColors: {
    バイト: string;
    部活: string;
    予定: string;
  };
};

type CalendarEvent = {
  id: string;
  memberId: string;
  date: string; // YYYY-MM-DD
  type: EventType;
  title: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  memo?: string;
};

const STORAGE_KEYS = {
  members: "family-calendar-members-v8",
  events: "family-calendar-events-v8",
  currentMemberId: "family-calendar-current-member-v8",
};

const defaultMembers: Member[] = [
  {
    id: "m1",
    name: "たろう",
    workplace: "コンビニ",
    hourlyWage: 1100,
    closingDay: 25,
    icon: "",
    eventColors: {
      バイト: "#60a5fa",
      部活: "#34d399",
      予定: "#fbbf24",
    },
  },
  {
    id: "m2",
    name: "はなこ",
    workplace: "カフェ",
    hourlyWage: 1200,
    closingDay: 25,
    icon: "",
    eventColors: {
      バイト: "#60a5fa",
      部活: "#34d399",
      予定: "#fbbf24",
    },
  },
  {
    id: "m3",
    name: "じろう",
    workplace: "塾",
    hourlyWage: 1300,
    closingDay: 25,
    icon: "",
    eventColors: {
      バイト: "#60a5fa",
      部活: "#34d399",
      予定: "#fbbf24",
    },
  },
];

const eventTypeOptions: EventType[] = ["バイト", "部活", "予定"];

const timeOptions = generateTimeOptions15();

function generateTimeOptions15() {
  const result: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 15) {
      result.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    }
  }
  result.push("24:00");
  return result;
}

function formatDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateJP(date: Date) {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return `${y}/${m}/${d}`;
}

function parseDateLocal(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function getMonthMatrix(baseDate: Date) {
  const year = baseDate.getFullYear();
  const month = baseDate.getMonth();

  const firstDay = new Date(year, month, 1);
  const start = new Date(firstDay);
  start.setDate(firstDay.getDate() - firstDay.getDay());

  const days: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    days.push(day);
  }

  const weeks: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7));
  }
  return weeks;
}

function hexToRgba(hex: string, alpha: number) {
  const normalized = hex.replace("#", "");
  const fullHex =
    normalized.length === 3
      ? normalized
          .split("")
          .map((c) => c + c)
          .join("")
      : normalized;

  const r = parseInt(fullHex.slice(0, 2), 16);
  const g = parseInt(fullHex.slice(2, 4), 16);
  const b = parseInt(fullHex.slice(4, 6), 16);

  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function timeToMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function calcWorkHours(startTime: string, endTime: string) {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
  return Math.max(diff, 0) / 60;
}

function formatYen(value: number) {
  return `¥${Math.round(value).toLocaleString()}`;
}

function getLastDayOfMonth(year: number, monthIndex: number) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function clampClosingDay(year: number, monthIndex: number, closingDay: number) {
  return Math.min(closingDay, getLastDayOfMonth(year, monthIndex));
}

/**
 * 今日が属する給与期間を返す
 * 例: 25日締め, 今日=5/10 => 4/26〜5/25
 * 例: 25日締め, 今日=5/28 => 5/26〜6/25
 */
function getPayrollPeriod(today: Date, closingDay: number) {
  const y = today.getFullYear();
  const m = today.getMonth();

  const currentMonthClosing = new Date(y, m, clampClosingDay(y, m, closingDay));

  let start: Date;
  let end: Date;

  if (today <= currentMonthClosing) {
    // 前月締め翌日〜今月締め
    const prevMonth = new Date(y, m - 1, 1);
    const py = prevMonth.getFullYear();
    const pm = prevMonth.getMonth();
    const prevClosing = new Date(py, pm, clampClosingDay(py, pm, closingDay));

    start = new Date(prevClosing);
    start.setDate(prevClosing.getDate() + 1);

    end = currentMonthClosing;
  } else {
    // 今月締め翌日〜翌月締め
    const nextMonth = new Date(y, m + 1, 1);
    const ny = nextMonth.getFullYear();
    const nm = nextMonth.getMonth();
    const nextClosing = new Date(ny, nm, clampClosingDay(ny, nm, closingDay));

    start = new Date(currentMonthClosing);
    start.setDate(currentMonthClosing.getDate() + 1);

    end = nextClosing;
  }

  return { start, end };
}

function isDateInRange(target: Date, start: Date, end: Date) {
  const t = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const s = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const e = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
  return t >= s && t <= e;
}

function sameDate(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getInitialEvent(dateStr: string, memberId: string): CalendarEvent {
  return {
    id: "",
    memberId,
    date: dateStr,
    type: "予定",
    title: "予定",
    startTime: "09:00",
    endTime: "10:00",
    memo: "",
  };
}

export default function Page() {
  const today = new Date();

  const [mounted, setMounted] = useState(false);
  const [members, setMembers] = useState<Member[]>(defaultMembers);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [currentMemberId, setCurrentMemberId] = useState<string>(defaultMembers[0].id);

  const [currentMonth, setCurrentMonth] = useState<Date>(
    new Date(today.getFullYear(), today.getMonth(), 1)
  );

  const [selectedDate, setSelectedDate] = useState<string>(formatDate(today));

  const [showMemberListModal, setShowMemberListModal] = useState(false);
  const [showEditMemberModal, setShowEditMemberModal] = useState(false);
  const [showDayModal, setShowDayModal] = useState(false);
  const [showEventModal, setShowEventModal] = useState(false);

  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [isEditingEvent, setIsEditingEvent] = useState(false);

  const [typeFilter, setTypeFilter] = useState<"すべて" | EventType>("すべて");
  const [memberFilter, setMemberFilter] = useState<"all" | string>("all");

  const [holidays, setHolidays] = useState<Record<string, string>>({});

  // 初回ロード
  useEffect(() => {
    setMounted(true);

    const savedMembers = localStorage.getItem(STORAGE_KEYS.members);
    const savedEvents = localStorage.getItem(STORAGE_KEYS.events);
    const savedCurrentMemberId = localStorage.getItem(STORAGE_KEYS.currentMemberId);

    if (savedMembers) {
      try {
        const parsed = JSON.parse(savedMembers) as Member[];
        const normalized = parsed.map((m) => ({
          ...m,
          closingDay: m.closingDay ?? 25,
          eventColors: m.eventColors ?? {
            バイト: "#60a5fa",
            部活: "#34d399",
            予定: "#fbbf24",
          },
        }));
        setMembers(normalized);
      } catch {}
    }

    if (savedEvents) {
      try {
        setEvents(JSON.parse(savedEvents));
      } catch {}
    }

    if (savedCurrentMemberId) {
      setCurrentMemberId(savedCurrentMemberId);
    }
  }, []);

  // 保存
  useEffect(() => {
    if (!mounted) return;
    localStorage.setItem(STORAGE_KEYS.members, JSON.stringify(members));
  }, [members, mounted]);

  useEffect(() => {
    if (!mounted) return;
    localStorage.setItem(STORAGE_KEYS.events, JSON.stringify(events));
  }, [events, mounted]);

  useEffect(() => {
    if (!mounted) return;
    localStorage.setItem(STORAGE_KEYS.currentMemberId, currentMemberId);
  }, [currentMemberId, mounted]);

  // 祝日取得（インストール不要）
  useEffect(() => {
    let cancelled = false;

    async function loadHolidays() {
      try {
        const res = await fetch("https://holidays-jp.github.io/api/v1/date.json");
        const data = (await res.json()) as Record<string, string>;
        if (!cancelled) {
          setHolidays(data);
        }
      } catch (e) {
        console.error("祝日取得失敗", e);
      }
    }

    loadHolidays();

    return () => {
      cancelled = true;
    };
  }, []);

  const currentMember = useMemo(
    () => members.find((m) => m.id === currentMemberId) ?? members[0],
    [members, currentMemberId]
  );

  const monthWeeks = useMemo(() => getMonthMatrix(currentMonth), [currentMonth]);

  const visibleEvents = useMemo(() => {
    return events.filter((event) => {
      if (typeFilter !== "すべて" && event.type !== typeFilter) return false;
      if (memberFilter !== "all" && event.memberId !== memberFilter) return false;
      return true;
    });
  }, [events, typeFilter, memberFilter]);

  const selectedDateEvents = useMemo(() => {
    return visibleEvents
      .filter((event) => event.date === selectedDate)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  }, [visibleEvents, selectedDate]);

  const payrollSummary = useMemo(() => {
    if (!currentMember) return null;

    const period = getPayrollPeriod(new Date(), currentMember.closingDay);
    const todayOnly = new Date();
    const tomorrow = new Date(todayOnly);
    tomorrow.setDate(todayOnly.getDate() + 1);

    const targetEvents = events.filter(
      (e) => e.memberId === currentMember.id && e.type === "バイト"
    );

    let confirmed = 0;
    let forecast = 0;

    for (const event of targetEvents) {
      const eventDate = parseDateLocal(event.date);
      if (!isDateInRange(eventDate, period.start, period.end)) continue;

      const amount = calcWorkHours(event.startTime, event.endTime) * currentMember.hourlyWage;

      if (eventDate <= todayOnly) {
        confirmed += amount;
      } else if (eventDate >= tomorrow) {
        forecast += amount;
      }
    }

    return {
      periodStart: period.start,
      periodEnd: period.end,
      confirmed,
      forecast,
      total: confirmed + forecast,
    };
  }, [events, currentMember]);

  function openDayModal(dateStr: string) {
    setSelectedDate(dateStr);
    setShowDayModal(true);
  }

  function openCreateEventModal(dateStr: string) {
    if (!currentMember) return;
    setEditingEvent(getInitialEvent(dateStr, currentMember.id));
    setIsEditingEvent(false);
    setShowEventModal(true);
  }

  function openEditEventModal(event: CalendarEvent) {
    if (event.memberId !== currentMemberId) return;
    setEditingEvent({ ...event });
    setIsEditingEvent(true);
    setShowEventModal(true);
  }

  function handleSaveEvent() {
    if (!editingEvent || !currentMember) return;

    const start = timeToMinutes(editingEvent.startTime);
    const end = timeToMinutes(editingEvent.endTime);

    if (end <= start) {
      alert("終了時間は開始時間より後にしてください。");
      return;
    }

    const payload: CalendarEvent = {
      ...editingEvent,
      memberId: currentMember.id, // 常に自分固定
      title: editingEvent.type, // タイトルは種別反映
    };

    if (isEditingEvent && payload.id) {
      setEvents((prev) => prev.map((e) => (e.id === payload.id ? payload : e)));
    } else {
      payload.id = crypto.randomUUID();
      setEvents((prev) => [...prev, payload]);
    }

    setShowEventModal(false);
    setEditingEvent(null);
  }

  function handleDeleteEvent(eventId: string) {
    const target = events.find((e) => e.id === eventId);
    if (!target) return;
    if (target.memberId !== currentMemberId) return;

    if (!confirm("この予定を削除しますか？")) return;

    setEvents((prev) => prev.filter((e) => e.id !== eventId));
  }

  function openEditMemberModal() {
    if (!currentMember) return;
    setEditingMember({ ...currentMember });
    setShowEditMemberModal(true);
  }

  function handleSaveMember() {
    if (!editingMember) return;

    const normalizedClosingDay = Math.max(1, Math.min(31, Number(editingMember.closingDay) || 25));

    setMembers((prev) =>
      prev.map((m) =>
        m.id === editingMember.id
          ? {
              ...editingMember,
              closingDay: normalizedClosingDay,
            }
          : m
      )
    );

    setShowEditMemberModal(false);
    setEditingMember(null);
  }

  function handleIconUpload(file: File) {
    if (!editingMember) return;

    const reader = new FileReader();
    reader.onload = () => {
      setEditingMember((prev) =>
        prev
          ? {
              ...prev,
              icon: String(reader.result || ""),
            }
          : prev
      );
    };
    reader.readAsDataURL(file);
  }

  function getEventsForDate(dateStr: string) {
    return visibleEvents
      .filter((e) => e.date === dateStr)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  }

  function getMemberById(id: string) {
    return members.find((m) => m.id === id);
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <div className="mx-auto max-w-7xl p-4 md:p-6">
        {/* ヘッダー */}
        <div className="mb-4 rounded-3xl bg-white p-4 shadow-sm md:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-2xl font-bold md:text-3xl">家族共有カレンダー</h1>
              <p className="mt-1 text-sm text-slate-500">
                月表示・予定管理・バイト代見込み（締め日対応）
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                利用者：
                <span className="ml-2 font-semibold">{currentMember?.name}</span>
              </div>

              <select
                value={currentMemberId}
                onChange={(e) => setCurrentMemberId(e.target.value)}
                className="rounded-2xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>

              <button
                onClick={() => setShowMemberListModal(true)}
                className="rounded-2xl bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
              >
                メンバー一覧
              </button>

              <button
                onClick={openEditMemberModal}
                className="rounded-2xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
              >
                自分のアカウント編集
              </button>
            </div>
          </div>
        </div>

        {/* バイト代サマリー */}
        {currentMember && payrollSummary && (
          <div className="mb-4 rounded-3xl bg-white p-4 shadow-sm md:p-6">
            <div className="mb-3 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-lg font-bold">バイト代見込み（{currentMember.name}）</h2>
                <p className="text-sm text-slate-500">
                  締め日：毎月 {currentMember.closingDay} 日
                </p>
                <p className="text-sm text-slate-500">
                  集計期間：{formatDateJP(payrollSummary.periodStart)} 〜{" "}
                  {formatDateJP(payrollSummary.periodEnd)}
                </p>
              </div>
              <div className="text-sm text-slate-500">
                時給：{formatYen(currentMember.hourlyWage)}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm text-slate-500">確定分（締め日から今日まで）</div>
                <div className="mt-2 text-2xl font-bold text-slate-900">
                  {formatYen(payrollSummary.confirmed)}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm text-slate-500">見込み分（今日より先〜締め日）</div>
                <div className="mt-2 text-2xl font-bold text-blue-700">
                  {formatYen(payrollSummary.forecast)}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm text-slate-500">今回合計見込み</div>
                <div className="mt-2 text-2xl font-bold text-emerald-700">
                  {formatYen(payrollSummary.total)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* フィルタ */}
        <div className="mb-4 rounded-3xl bg-white p-4 shadow-sm md:p-6">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <div className="mb-2 text-sm font-semibold text-slate-700">種別フィルタ</div>
              <div className="flex flex-wrap gap-2">
                {(["すべて", "バイト", "部活", "予定"] as const).map((type) => (
                  <button
                    key={type}
                    onClick={() => setTypeFilter(type)}
                    className={`rounded-2xl px-4 py-2 text-sm font-medium transition ${
                      typeFilter === type
                        ? "bg-slate-800 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-sm font-semibold text-slate-700">メンバーフィルタ</div>
              <select
                value={memberFilter}
                onChange={(e) => setMemberFilter(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="all">全員表示</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* カレンダー */}
        <div className="rounded-3xl bg-white p-4 shadow-sm md:p-6">
          {/* 月移動 */}
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="text-xl font-bold">
              {currentMonth.getFullYear()}年 {currentMonth.getMonth() + 1}月
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  setCurrentMonth(
                    new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1)
                  )
                }
                className="rounded-2xl bg-slate-100 px-4 py-2 text-sm font-medium hover:bg-slate-200"
              >
                ← 前月
              </button>

              <button
                onClick={() => setCurrentMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
                className="rounded-2xl bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
              >
                今月
              </button>

              <button
                onClick={() =>
                  setCurrentMonth(
                    new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)
                  )
                }
                className="rounded-2xl bg-slate-100 px-4 py-2 text-sm font-medium hover:bg-slate-200"
              >
                次月 →
              </button>
            </div>
          </div>

          {/* 曜日 */}
          <div className="grid grid-cols-7 gap-2">
            {["日", "月", "火", "水", "木", "金", "土"].map((day, idx) => (
              <div
                key={day}
                className={`rounded-2xl py-2 text-center text-sm font-bold ${
                  idx === 0
                    ? "bg-red-50 text-red-600"
                    : idx === 6
                    ? "bg-blue-50 text-blue-600"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          {/* 月マス */}
          <div className="mt-2 grid gap-2">
            {monthWeeks.map((week, weekIndex) => (
              <div key={weekIndex} className="grid grid-cols-7 gap-2">
                {week.map((date) => {
                  const dateStr = formatDate(date);
                  const isCurrentMonth = date.getMonth() === currentMonth.getMonth();
                  const isToday = sameDate(date, today);
                  const dayEvents = getEventsForDate(dateStr);
                  const holidayName = holidays[dateStr];
                  const dayOfWeek = date.getDay();

                  return (
                    <button
                      key={dateStr}
                      onClick={() => openDayModal(dateStr)}
                      className={`min-h-[120px] rounded-2xl border p-2 text-left transition md:min-h-[140px] ${
                        isCurrentMonth
                          ? "border-slate-200 bg-white hover:bg-slate-50"
                          : "border-slate-100 bg-slate-50 text-slate-400 hover:bg-slate-100"
                      } ${isToday ? "ring-2 ring-blue-400" : ""}`}
                    >
                      <div className="mb-1 flex items-start justify-between">
                        <div
                          className={`text-sm font-bold ${
                            dayOfWeek === 0 || holidayName
                              ? "text-red-600"
                              : dayOfWeek === 6
                              ? "text-blue-600"
                              : "text-slate-700"
                          }`}
                        >
                          {date.getDate()}
                        </div>
                        {holidayName && (
                          <div className="max-w-[70%] truncate text-[10px] font-medium text-red-500 md:text-xs">
                            {holidayName}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        {dayEvents.slice(0, 4).map((event) => {
                          const member = getMemberById(event.memberId);
                          const eventColor =
                            member?.eventColors?.[event.type] ?? "#94a3b8";

                          return (
                            <div
                              key={event.id}
                              className="rounded-lg px-2 py-1 text-[10px] md:text-xs"
                              style={{
                                backgroundColor: hexToRgba(eventColor, 0.18),
                                borderLeft: `4px solid ${eventColor}`,
                                color: "#334155",
                              }}
                            >
                              <div className="flex items-center gap-1">
                                {member?.icon ? (
                                  <img
                                    src={member.icon}
                                    alt={member.name}
                                    className="h-4 w-4 rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="h-4 w-4 rounded-full bg-slate-300" />
                                )}

                                <span className="truncate font-medium">{event.title}</span>
                              </div>

                              <div className="mt-0.5 truncate text-[10px] text-slate-600 md:text-xs">
                                {event.startTime} - {event.endTime}
                              </div>
                            </div>
                          );
                        })}

                        {dayEvents.length > 4 && (
                          <div className="text-[10px] text-slate-500 md:text-xs">
                            +{dayEvents.length - 4}件
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 日別ポップアップ */}
      {showDayModal && (
        <Modal onClose={() => setShowDayModal(false)}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">その日の予定</h2>
              <p className="mt-1 text-sm text-slate-500">
                {formatDateJP(parseDateLocal(selectedDate))}
                {holidays[selectedDate] ? `（祝日: ${holidays[selectedDate]}）` : ""}
              </p>
            </div>

            <button
              onClick={() => openCreateEventModal(selectedDate)}
              className="rounded-2xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
            >
              + 予定追加
            </button>
          </div>

          <div className="space-y-3">
            {selectedDateEvents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-slate-500">
                この日の予定はありません
              </div>
            ) : (
              selectedDateEvents.map((event) => {
                const member = getMemberById(event.memberId);
                const eventColor = member?.eventColors?.[event.type] ?? "#94a3b8";
                const canEdit = event.memberId === currentMemberId;

                return (
                  <div
                    key={event.id}
                    className="rounded-2xl border border-slate-200 p-4"
                    style={{
                      backgroundColor: hexToRgba(eventColor, 0.12),
                    }}
                  >
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          {member?.icon ? (
                            <img
                              src={member.icon}
                              alt={member.name}
                              className="h-8 w-8 rounded-full object-cover"
                            />
                          ) : (
                            <div className="h-8 w-8 rounded-full bg-slate-300" />
                          )}

                          <div>
                            <div className="font-bold">{event.title}</div>
                            <div className="text-sm text-slate-500">
                              {member?.name} / {event.startTime} - {event.endTime}
                            </div>
                          </div>
                        </div>

                        {event.memo ? (
                          <div className="mt-2 text-sm text-slate-700">{event.memo}</div>
                        ) : null}
                      </div>

                      <div className="flex gap-2">
                        {canEdit ? (
                          <>
                            <button
                              onClick={() => openEditEventModal(event)}
                              className="rounded-2xl bg-amber-500 px-4 py-2 text-sm font-medium text-white hover:bg-amber-400"
                            >
                              編集
                            </button>
                            <button
                              onClick={() => handleDeleteEvent(event.id)}
                              className="rounded-2xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500"
                            >
                              削除
                            </button>
                          </>
                        ) : (
                          <div className="rounded-2xl bg-slate-100 px-4 py-2 text-sm text-slate-500">
                            他メンバーの予定（閲覧のみ）
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Modal>
      )}

      {/* 予定追加/編集ポップアップ */}
      {showEventModal && editingEvent && (
        <Modal onClose={() => setShowEventModal(false)}>
          <h2 className="mb-4 text-xl font-bold">{isEditingEvent ? "予定を編集" : "予定を追加"}</h2>

          <div className="grid gap-4">
            <label>
              <div className="mb-1 text-sm font-semibold text-slate-700">日付</div>
              <input
                type="date"
                value={editingEvent.date}
                onChange={(e) =>
                  setEditingEvent((prev) => (prev ? { ...prev, date: e.target.value } : prev))
                }
                className="w-full rounded-2xl border border-slate-300 px-3 py-2"
              />
            </label>

            <label>
              <div className="mb-1 text-sm font-semibold text-slate-700">種別</div>
              <select
                value={editingEvent.type}
                onChange={(e) => {
                  const type = e.target.value as EventType;
                  setEditingEvent((prev) =>
                    prev
                      ? {
                          ...prev,
                          type,
                          title: type,
                        }
                      : prev
                  );
                }}
                className="w-full rounded-2xl border border-slate-300 px-3 py-2"
              >
                {eventTypeOptions.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-4 md:grid-cols-2">
              <label>
                <div className="mb-1 text-sm font-semibold text-slate-700">開始</div>
                <select
                  value={editingEvent.startTime}
                  onChange={(e) =>
                    setEditingEvent((prev) =>
                      prev ? { ...prev, startTime: e.target.value } : prev
                    )
                  }
                  className="w-full rounded-2xl border border-slate-300 px-3 py-2"
                >
                  {timeOptions
                    .filter((t) => t !== "24:00")
                    .map((time) => (
                      <option key={time} value={time}>
                        {time}
                      </option>
                    ))}
                </select>
              </label>

              <label>
                <div className="mb-1 text-sm font-semibold text-slate-700">終了</div>
                <select
                  value={editingEvent.endTime}
                  onChange={(e) =>
                    setEditingEvent((prev) =>
                      prev ? { ...prev, endTime: e.target.value } : prev
                    )
                  }
                  className="w-full rounded-2xl border border-slate-300 px-3 py-2"
                >
                  {timeOptions.slice(1).map((time) => (
                    <option key={time} value={time}>
                      {time}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label>
              <div className="mb-1 text-sm font-semibold text-slate-700">メモ</div>
              <textarea
                value={editingEvent.memo ?? ""}
                onChange={(e) =>
                  setEditingEvent((prev) => (prev ? { ...prev, memo: e.target.value } : prev))
                }
                rows={3}
                className="w-full rounded-2xl border border-slate-300 px-3 py-2"
                placeholder="メモ（任意）"
              />
            </label>

            {editingEvent.type === "バイト" && currentMember && (
              <div className="rounded-2xl bg-blue-50 p-4 text-sm text-blue-800">
                この予定の見込み：
                <span className="ml-2 font-bold">
                  {formatYen(
                    calcWorkHours(editingEvent.startTime, editingEvent.endTime) *
                      currentMember.hourlyWage
                  )}
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowEventModal(false)}
                className="rounded-2xl bg-slate-100 px-4 py-2 text-sm font-medium hover:bg-slate-200"
              >
                キャンセル
              </button>
              <button
                onClick={handleSaveEvent}
                className="rounded-2xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
              >
                保存
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* メンバー一覧 */}
      {showMemberListModal && (
        <Modal onClose={() => setShowMemberListModal(false)}>
          <h2 className="mb-4 text-xl font-bold">メンバー一覧</h2>

          <div className="grid gap-3">
            {members.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 p-4"
              >
                <div className="flex items-center gap-3">
                  {member.icon ? (
                    <img
                      src={member.icon}
                      alt={member.name}
                      className="h-12 w-12 rounded-full object-cover"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-full bg-slate-300" />
                  )}

                  <div>
                    <div className="font-bold">{member.name}</div>
                    <div className="text-sm text-slate-500">詳細は非表示</div>
                  </div>
                </div>

                {member.id === currentMemberId ? (
                  <button
                    onClick={() => {
                      setShowMemberListModal(false);
                      openEditMemberModal();
                    }}
                    className="rounded-2xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
                  >
                    自分を編集
                  </button>
                ) : (
                  <div className="rounded-2xl bg-slate-100 px-4 py-2 text-sm text-slate-500">
                    閲覧のみ
                  </div>
                )}
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* 自分のアカウント編集 */}
      {showEditMemberModal && editingMember && (
        <Modal onClose={() => setShowEditMemberModal(false)}>
          <h2 className="mb-4 text-xl font-bold">自分のアカウント編集</h2>

          <div className="grid gap-4">
            <div className="flex items-center gap-4">
              {editingMember.icon ? (
                <img
                  src={editingMember.icon}
                  alt={editingMember.name}
                  className="h-20 w-20 rounded-full object-cover"
                />
              ) : (
                <div className="h-20 w-20 rounded-full bg-slate-300" />
              )}

              <label className="rounded-2xl bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200">
                アイコン画像を選ぶ
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleIconUpload(file);
                  }}
                />
              </label>
            </div>

            <label>
              <div className="mb-1 text-sm font-semibold text-slate-700">名前</div>
              <input
                type="text"
                value={editingMember.name}
                onChange={(e) =>
                  setEditingMember((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                }
                className="w-full rounded-2xl border border-slate-300 px-3 py-2"
              />
            </label>

            <label>
              <div className="mb-1 text-sm font-semibold text-slate-700">バイト先</div>
              <input
                type="text"
                value={editingMember.workplace}
                onChange={(e) =>
                  setEditingMember((prev) =>
                    prev ? { ...prev, workplace: e.target.value } : prev
                  )
                }
                className="w-full rounded-2xl border border-slate-300 px-3 py-2"
              />
            </label>

            <div className="grid gap-4 md:grid-cols-2">
              <label>
                <div className="mb-1 text-sm font-semibold text-slate-700">時給（円）</div>
                <input
                  type="number"
                  min={0}
                  value={editingMember.hourlyWage}
                  onChange={(e) =>
                    setEditingMember((prev) =>
                      prev
                        ? {
                            ...prev,
                            hourlyWage: Number(e.target.value || 0),
                          }
                        : prev
                    )
                  }
                  className="w-full rounded-2xl border border-slate-300 px-3 py-2"
                />
              </label>

              <label>
                <div className="mb-1 text-sm font-semibold text-slate-700">締め日（1〜31）</div>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={editingMember.closingDay}
                  onChange={(e) =>
                    setEditingMember((prev) =>
                      prev
                        ? {
                            ...prev,
                            closingDay: Number(e.target.value || 25),
                          }
                        : prev
                    )
                  }
                  className="w-full rounded-2xl border border-slate-300 px-3 py-2"
                />
              </label>
            </div>

            <div>
              <div className="mb-2 text-sm font-semibold text-slate-700">予定種別カラー</div>

              <div className="grid gap-3 md:grid-cols-3">
                <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-3 py-2">
                  <span className="text-sm text-slate-700">バイト</span>
                  <input
                    type="color"
                    value={editingMember.eventColors["バイト"]}
                    onChange={(e) =>
                      setEditingMember((prev) =>
                        prev
                          ? {
                              ...prev,
                              eventColors: {
                                ...prev.eventColors,
                                バイト: e.target.value,
                              },
                            }
                          : prev
                      )
                    }
                    className="h-10 w-14 cursor-pointer border-0 bg-transparent"
                  />
                </label>

                <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-3 py-2">
                  <span className="text-sm text-slate-700">部活</span>
                  <input
                    type="color"
                    value={editingMember.eventColors["部活"]}
                    onChange={(e) =>
                      setEditingMember((prev) =>
                        prev
                          ? {
                              ...prev,
                              eventColors: {
                                ...prev.eventColors,
                                部活: e.target.value,
                              },
                            }
                          : prev
                      )
                    }
                    className="h-10 w-14 cursor-pointer border-0 bg-transparent"
                  />
                </label>

                <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-3 py-2">
                  <span className="text-sm text-slate-700">予定</span>
                  <input
                    type="color"
                    value={editingMember.eventColors["予定"]}
                    onChange={(e) =>
                      setEditingMember((prev) =>
                        prev
                          ? {
                              ...prev,
                              eventColors: {
                                ...prev.eventColors,
                                予定: e.target.value,
                              },
                            }
                          : prev
                      )
                    }
                    className="h-10 w-14 cursor-pointer border-0 bg-transparent"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowEditMemberModal(false)}
                className="rounded-2xl bg-slate-100 px-4 py-2 text-sm font-medium hover:bg-slate-200"
              >
                キャンセル
              </button>
              <button
                onClick={handleSaveMember}
                className="rounded-2xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
              >
                保存
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-4 shadow-2xl md:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex justify-end">
          <button
            onClick={onClose}
            className="rounded-2xl bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-200"
          >
            閉じる
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}