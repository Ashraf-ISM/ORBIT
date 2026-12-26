'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { updateNotificationPrefsAction } from '@/features/settings/server/actions';
import type { UpdateNotificationPrefsInput } from '@/features/settings/schemas';

export function NotificationPrefsForm({
  initialValues,
}: {
  initialValues: UpdateNotificationPrefsInput;
}) {
  const [values, setValues] = React.useState(initialValues);
  const [saving, setSaving] = React.useState(false);

  const toggle = (key: keyof UpdateNotificationPrefsInput) => {
    setValues((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateNotificationPrefsAction(values);
    setSaving(false);
    if (res.ok) {
      toast.success('Notification preferences saved.');
    } else {
      toast.error(res.error.message);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Delivery Channels</CardTitle>
          <CardDescription>
            Choose how ORBIT delivers reminders and workspace alerts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Switch
            id="pref-in-app"
            label="In-app notifications"
            description="Show reminders and habit nudges in the top bar bell and /notifications."
            checked={values.inApp}
            onCheckedChange={() => toggle('inApp')}
          />
          <Switch
            id="pref-push"
            label="Web push notifications (Phase 7b)"
            description="Save preference for future browser push alerts when supported."
            checked={values.push}
            onCheckedChange={() => toggle('push')}
          />
          <Switch
            id="pref-email"
            label="Email reminders (Phase 7a)"
            description="Save preference for optional email digests once custom SMTP is active."
            checked={values.email}
            onCheckedChange={() => toggle('email')}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reminder Types</CardTitle>
          <CardDescription>Control which modules may generate notifications.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Switch
            id="pref-tasks"
            label="Task reminders"
            description="Notify when a task's scheduled reminder timestamp arrives."
            checked={values.taskReminders}
            onCheckedChange={() => toggle('taskReminders')}
          />
          <Switch
            id="pref-events"
            label="Calendar event reminders"
            description="Notify before upcoming calendar events."
            checked={values.eventReminders}
            onCheckedChange={() => toggle('eventReminders')}
          />
          <Switch
            id="pref-habits"
            label="Daily habit check-ins"
            description="Gentle daily reminder at each habit's configured reminder time (at most once per day)."
            checked={values.habitReminders}
            onCheckedChange={() => toggle('habitReminders')}
          />
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save preferences'}
        </Button>
      </div>
    </form>
  );
}
