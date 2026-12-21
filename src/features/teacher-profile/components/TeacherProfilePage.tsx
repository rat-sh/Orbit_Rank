'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BookOpen, Building2, Calendar, GraduationCap, Phone, UserRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar } from '@/shared/components/ui/Avatar';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card, CardHeader } from '@/shared/components/ui/Card';
import { Input } from '@/shared/components/ui/Input';
import { Spinner } from '@/shared/components/ui/Spinner';
import { Toggle } from '@/shared/components/ui/Toggle';
import {
  fetchTeacherNotificationPreferences,
  fetchTeacherProfileDetails,
  saveTeacherNotificationPreferences,
  saveTeacherProfileDetails,
  type TeacherNotificationPreferences,
} from '../services/teacher-profile.service';

type PreferenceKey = 'join_requests' | 'fee_claims' | 'live_exam_start' | 'student_phone_changes';

const PREFERENCE_ITEMS: { key: PreferenceKey; label: string; description: string }[] = [
  { key: 'join_requests', label: 'A student asks to join', description: 'Get notified when a student requests access to one of your batches.' },
  { key: 'fee_claims', label: 'A student sends a payment claim', description: 'Payment claim alerts are ready for the Fee Desk.' },
  { key: 'live_exam_start', label: 'A live test is about to start', description: 'Get a reminder before a scheduled live test begins.' },
  { key: 'student_phone_changes', label: 'A student changes phone', description: 'Keep up with contact detail changes in your batches.' },
];

export function TeacherProfilePage() {
  const { user, profile, refresh } = useAuth();
  const [institutionName, setInstitutionName] = useState('');
  const [subject, setSubject] = useState('');
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [preferences, setPreferences] = useState<TeacherNotificationPreferences | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPreference, setSavingPreference] = useState<PreferenceKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const loading = Boolean(user?.id && loadedFor !== user.id);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    void Promise.all([
      fetchTeacherProfileDetails(user.id),
      fetchTeacherNotificationPreferences(user.id),
    ]).then(([details, notificationPreferences]) => {
      if (!active) return;
      setInstitutionName(details.institution_name ?? '');
      setSubject(details.subject ?? '');
      setFullName(profile?.full_name ?? '');
      setPhone(profile?.phone ?? '');
      setPreferences(notificationPreferences);
      setError(null);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load your profile settings.');
    }).finally(() => {
      if (active) setLoadedFor(user.id);
    });
    return () => { active = false; };
  }, [profile?.full_name, profile?.phone, user?.id]);

  const handleSaveProfile = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user?.id) return;
    setSavingProfile(true);
    setError(null);
    setStatus(null);
    try {
      await saveTeacherProfileDetails({
        fullName: fullName.trim(),
        phone: phone.trim(),
        institutionName: institutionName.trim(),
        subject: subject.trim(),
      });
      await refresh();
      setStatus('Your profile details have been saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save your profile details.');
    } finally {
      setSavingProfile(false);
    }
  }, [fullName, institutionName, phone, refresh, subject, user?.id]);

  const handlePreferenceChange = useCallback(async (key: PreferenceKey, checked: boolean) => {
    if (!preferences) return;
    const previous = preferences;
    const updated = { ...preferences, [key]: checked };
    setPreferences(updated);
    setSavingPreference(key);
    setError(null);
    setStatus(null);
    try {
      const saved = await saveTeacherNotificationPreferences(updated);
      setPreferences(saved);
      setStatus('Notification preference saved.');
    } catch (saveError) {
      setPreferences(previous);
      setError(saveError instanceof Error ? saveError.message : 'Could not save that notification preference.');
    } finally {
      setSavingPreference(null);
    }
  }, [preferences]);

  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'Not available';

  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Profile</h1>
        <p className="mt-1 text-sm text-orbit-muted">Your account and notification preferences</p>
      </header>

      <Card padding={false}>
        <CardHeader title="Your account" description="The details students and families see in Orbit." />
        <div className="flex flex-wrap items-center gap-4 px-5 py-5">
          <Avatar name={fullName || 'Teacher'} size="lg" className="h-16 w-16 text-lg" />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-semibold text-orbit-ink">{fullName || 'Teacher'}</h2>
            <p className="mt-0.5 text-sm text-orbit-muted">{subject || 'Teacher'}{institutionName ? ` · ${institutionName}` : ''}</p>
          </div>
          <Badge variant="pine"><GraduationCap className="h-3.5 w-3.5" /> Teacher</Badge>
        </div>

        <form onSubmit={(event) => void handleSaveProfile(event)}>
          <div className="grid gap-4 border-t border-orbit-line p-5 sm:grid-cols-2">
            <Input
              label="Full name"
              name="fullName"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              maxLength={100}
              minLength={2}
              required
              disabled={loading || savingProfile}
            />
            <Input
              label="Institute"
              name="institutionName"
              autoComplete="organization"
              value={institutionName}
              onChange={(event) => setInstitutionName(event.target.value)}
              maxLength={120}
              disabled={loading || savingProfile}
            />
            <Input
              label="Subject"
              name="subject"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              maxLength={120}
              disabled={loading || savingProfile}
            />
            <Input
              label="Phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              maxLength={40}
              disabled={loading || savingProfile}
            />
            <Input
              label="Email"
              name="email"
              type="email"
              value={profile?.email ?? ''}
              hint="Email is managed by Clerk so account sign-in stays in sync."
              disabled
              className="disabled:cursor-not-allowed disabled:opacity-70"
            />
            <div className="flex items-end gap-2 text-sm text-orbit-muted">
              <Calendar className="mb-2 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="mb-1.5">Member since {memberSince}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-orbit-line px-5 py-4">
            <div aria-live="polite" className="min-h-5 text-sm">
              {loading && <span className="inline-flex items-center gap-2 text-orbit-muted"><Spinner size="sm" /> Loading profile…</span>}
              {!loading && error && <span role="alert" className="text-orbit-clay-ink">{error}</span>}
              {!loading && !error && status && <span role="status" className="text-orbit-pine">{status}</span>}
            </div>
            <Button type="submit" loading={savingProfile} disabled={loading || savingProfile}>
              {savingProfile ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Card>

      <Card padding={false}>
        <CardHeader title="Notify me when" description="Choose the account events you want to hear about." />
        <div className="divide-y divide-orbit-line px-5">
          {PREFERENCE_ITEMS.map(({ key, label, description }) => (
            <div key={key} className="flex items-center justify-between gap-4 py-4">
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-1 shrink-0 text-orbit-pine">
                  {key === 'join_requests' ? <UserRound className="h-4 w-4" />
                    : key === 'fee_claims' ? <Building2 className="h-4 w-4" />
                      : key === 'live_exam_start' ? <BookOpen className="h-4 w-4" />
                        : <Phone className="h-4 w-4" />}
                </span>
                <div>
                  <p className="text-sm font-medium text-orbit-ink">{label}</p>
                  <p className="mt-0.5 text-xs text-orbit-muted">{description}</p>
                </div>
              </div>
              {preferences ? (
                <Toggle
                  id={`teacher-notify-${key}`}
                  ariaLabel={label}
                  checked={preferences[key]}
                  disabled={savingPreference !== null || loading}
                  onChange={(checked) => void handlePreferenceChange(key, checked)}
                />
              ) : <Spinner size="sm" />}
            </div>
          ))}
        </div>
        <p aria-live="polite" className="min-h-5 px-5 pb-4 text-sm">
          {error ? <span role="alert" className="text-orbit-clay-ink">{error}</span>
            : status ? <span role="status" className="text-orbit-pine">{status}</span> : null}
        </p>
      </Card>
    </div>
  );
}
