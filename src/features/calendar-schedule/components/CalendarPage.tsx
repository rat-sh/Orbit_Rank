'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { toLocalDateString } from '@/shared/utils/date.utils';
import type { CalendarEvent, ModalMode, ScheduleFormData } from '../types/calendar.types';
import {
  fetchTeacherCalendarEvents,
  createScheduleService,
  updateScheduleService,
  deleteScheduleService,
} from '../services/calendar.service';
import { useSupabaseRealtime } from '@/shared/hooks/useSupabaseRealtime';
import { useBatches } from '@/features/batch-manager/hooks/useBatches';
import { MonthCalendar } from './MonthCalendar';
import { ScheduleFormModal } from './ScheduleFormModal';

const BLANK_FORM: ScheduleFormData = {
  batch_id: '', batch_name: '', subject: '', schedule_date: '', start_time: '', duration: '',
};

export function CalendarPage() {
  const { user } = useAuth();
  const { batches, loading: batchesLoading, error: batchesError } = useBatches();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(toLocalDateString());
  const [view, setView] = useState<'week' | 'month'>('week');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('add');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ScheduleFormData>({ ...BLANK_FORM });
  const [saving, setSaving] = useState(false);
  const [activeEvent, setActiveEvent] = useState<CalendarEvent | null>(null);
  const [batchFilter, setBatchFilter] = useState<string[]>([]);

  const loadSchedules = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    if (!user) {
      setEvents([]);
      setLoading(false);
      return;
    }
    try {
      setEvents(await fetchTeacherCalendarEvents(user.id));
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const task = window.setTimeout(() => { void loadSchedules(); }, 0);
    return () => window.clearTimeout(task);
  }, [loadSchedules]);

  useSupabaseRealtime('calendar_schedules', { table: 'calendar_schedules' }, () => void loadSchedules());
  useSupabaseRealtime('teacher_calendar_exams', { table: 'exams' }, () => void loadSchedules());

  const visibleEvents = batchFilter.length
    ? events.filter((event) => event.batch_ids.some((id) => batchFilter.includes(id)))
    : events;
  const selectedEvents = visibleEvents
    .filter((event) => event.schedule_date === selectedDate)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const selectedDateLabel = new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  const movePeriod = (offset: number) => {
    const nextDate = new Date(currentDate);
    if (view === 'week') nextDate.setDate(nextDate.getDate() + offset * 7);
    else nextDate.setMonth(nextDate.getMonth() + offset);
    setCurrentDate(nextDate);
  };

  const openAddModal = () => {
    setModalMode('add');
    setEditingId(null);
    setForm({ ...BLANK_FORM, schedule_date: selectedDate });
    setShowModal(true);
  };

  const openEditModal = (schedule: CalendarEvent) => {
    if (schedule.source !== 'schedule' || !schedule.batch_id) return;
    setModalMode('edit');
    setEditingId(schedule.source_id);
    setForm({
      batch_id: schedule.batch_id,
      batch_name: schedule.batch_name,
      subject: schedule.subject,
      schedule_date: schedule.schedule_date,
      start_time: schedule.start_time.slice(0, 5),
      duration: schedule.duration,
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingId(null);
    setForm({ ...BLANK_FORM });
  };

  const handleDelete = async (schedule: CalendarEvent) => {
    if (schedule.source !== 'schedule') return;
    if (!window.confirm('Delete this schedule?')) return;
    try {
      await deleteScheduleService(schedule.source_id);
      setEvents((current) => current.filter((item) => item.id !== schedule.id));
      setActiveEvent(null);
      toast.success('Schedule deleted.');
    } catch (err) {
      toast.error('Failed to delete schedule: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const handleSave = async () => {
    if (!form.batch_id || !form.batch_name || !form.subject || !form.schedule_date || !form.start_time) {
      toast.error('Please fill in all required fields.');
      return;
    }
    if (!user) return;
    setSaving(true);
    try {
      if (modalMode === 'add') {
        await createScheduleService(user.id, form);
        toast.success('Schedule added!');
      } else if (editingId) {
        await updateScheduleService(editingId, form);
        toast.success('Schedule updated!');
      }
      await loadSchedules();
      closeModal();
    } catch (err) {
      toast.error('Failed to save schedule: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-[32px] font-semibold leading-tight tracking-tight text-orbit-ink">Calendar</h1>
          <p className="mt-1 text-sm text-orbit-muted">{view === 'month' ? currentDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : 'Week of ' + new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void loadSchedules()} loading={loading}>Refresh</Button>
          <Button onClick={openAddModal} icon={<Plus className="h-4 w-4" />} size="sm">Add schedule</Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          label="Calendar view"
          options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }]}
          value={view}
          onChange={setView}
        />
        <div className="flex flex-wrap items-center gap-3 text-xs text-orbit-muted" aria-label="Schedule types">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-orbit-pine" />Class</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-orbit-saf" />Test from exam schedule</span>
        </div>
      </div>

      {loadError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-orbit-saf-bg px-4 py-3 text-sm text-orbit-saf-ink"><span>Latest calendar data could not be loaded. Any displayed schedule is from the last successful read.</span><Button variant="secondary" size="sm" onClick={() => void loadSchedules()}>Retry</Button></div>}

      <div className="grid items-start gap-4 xl:grid-cols-[210px_minmax(0,1fr)]">
        <Card padding={false}>
          <CardHeader title="Batches" description="Filter calendar" />
          <div className="space-y-1 px-4 pb-4">
            {batchesError ? <p role="status" className="px-4 pb-4 text-sm text-orbit-saf-ink">Batch filters unavailable.</p> : batches.length ? batches.map((batch) => {
              const checked = batchFilter.length === 0 || batchFilter.includes(batch.id);
              return (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-orbit-ink hover:bg-orbit-bg" key={batch.id}>
                  <input type="checkbox" checked={checked} onChange={() => setBatchFilter((current) => {
                    if (current.length === 0) return batches.filter((item) => item.id !== batch.id).map((item) => item.id);
                    return checked ? current.filter((id) => id !== batch.id) : [...current, batch.id];
                  })} className="h-4 w-4 accent-orbit-pine" />
                  <span className="truncate">{batch.name}</span>
                </label>
              );
            }) : <p className="px-2 py-2 text-sm text-orbit-muted">Batches will appear here.</p>}
          </div>
        </Card>

        <div className="space-y-4">
          <MonthCalendar
            currentDate={currentDate}
            selectedDate={selectedDate}
            schedules={visibleEvents}
            view={view}
            onPrevious={() => movePeriod(-1)}
            onNext={() => movePeriod(1)}
            onToday={() => {
              const today = new Date();
              setCurrentDate(today);
              setSelectedDate(toLocalDateString(today));
            }}
            onSelectDate={(date) => {
              setSelectedDate(date);
              setCurrentDate(new Date(date + 'T12:00:00'));
              setActiveEvent(null);
            }}
            onSelectSchedule={(event) => {
              setSelectedDate(event.schedule_date);
              setCurrentDate(new Date(event.schedule_date + 'T12:00:00'));
              setActiveEvent(event);
            }}
          />

          <Card padding={false}>
            <CardHeader title={activeEvent?.subject || selectedDateLabel} description={activeEvent?.batch_name ?? (selectedEvents.length + ' scheduled item' + (selectedEvents.length === 1 ? '' : 's'))} />
            {activeEvent ? (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-5">
                <div>
                  <p className="text-sm text-orbit-muted">{activeEvent.type === 'exam' ? 'Test' : 'Class'} · {activeEvent.start_time.slice(0, 5)} · {activeEvent.duration}</p>
                  {activeEvent.type === 'exam' && <p className="mt-1 text-xs text-orbit-muted">{activeEvent.is_published ? 'Published' : 'Draft'} · {activeEvent.status}</p>}
                </div>
                {activeEvent.source === 'schedule' && <div className="flex gap-2">
                  <Button variant="danger" size="sm" onClick={() => void handleDelete(activeEvent)}>Delete</Button>
                  <Button variant="secondary" size="sm" onClick={() => openEditModal(activeEvent)}>Reschedule</Button>
                </div>}
              </div>
            ) : selectedEvents.length ? (
              <div className="divide-y divide-orbit-line">{selectedEvents.map((event) => (
                <button type="button" key={event.id} onClick={() => setActiveEvent(event)} className="flex w-full items-center gap-4 px-5 py-3 text-left transition hover:bg-orbit-bg">
                  <span className="w-16 shrink-0 text-sm text-orbit-muted">{event.start_time.slice(0, 5)}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-orbit-ink">{event.subject || event.batch_name}</span><span className="mt-0.5 block text-xs text-orbit-muted">{event.batch_name} · {event.duration}</span></span>
                  <Badge variant={event.type === 'exam' ? 'saf' : 'pine'} size="sm">{event.type === 'exam' ? 'Test' : 'Class'}</Badge>
                </button>
              ))}</div>
            ) : <p className="px-5 pb-5 text-sm text-orbit-muted">{loadError ? 'Schedule data unavailable.' : loading ? 'Loading schedule…' : 'Nothing scheduled for this date.'}</p>}
          </Card>
        </div>
      </div>

      {showModal && <ScheduleFormModal modalMode={modalMode} form={form} batches={batches} batchesLoading={batchesLoading} saving={saving} setForm={setForm} onSave={handleSave} onClose={closeModal} />}
    </div>
  );
}
