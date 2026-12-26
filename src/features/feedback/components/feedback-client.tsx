'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { MessageSquarePlus, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/shared/empty-state';
import { deleteFeedbackAction, submitFeedbackAction } from '@/features/feedback/server/actions';
import type { UserFeedbackRow } from '@/features/feedback/server/queries';
import type { FeedbackCategory, FeedbackModule } from '@/types/database';
import { cn } from '@/lib/utils/cn';

const STATUS_BADGE = {
  received: 'default',
  planned: 'primary',
  shipped: 'success',
  closed: 'default',
} as const;

export function FeedbackClient({ items }: { items: UserFeedbackRow[] }) {
  const router = useRouter();
  const [category, setCategory] = React.useState<FeedbackCategory>('feature_idea');
  const [moduleName, setModuleName] = React.useState<FeedbackModule>('general');
  const [rating, setRating] = React.useState<number | null>(5);
  const [title, setTitle] = React.useState('');
  const [details, setDetails] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await submitFeedbackAction({
      category,
      module: moduleName,
      rating,
      title,
      details,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }

    toast.success('Thank you! Your feedback has been saved.');
    setTitle('');
    setDetails('');
    router.refresh();
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    const res = await deleteFeedbackAction({ id });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Feedback entry removed.');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquarePlus className="h-4 w-4 text-primary" aria-hidden="true" />
            Share Feedback or Feature Ideas
          </CardTitle>
          <CardDescription>
            Help shape ORBIT’s roadmap. Report bugs, request integrations, or tell us what is
            working well for your daily workflow.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="fb-category">Category</Label>
                <Select
                  id="fb-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
                >
                  <option value="feature_idea">Feature idea</option>
                  <option value="bug">Bug report</option>
                  <option value="ux">Design / UX</option>
                  <option value="performance">Speed / Performance</option>
                  <option value="praise">What’s working well</option>
                  <option value="other">Other</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fb-module">Module</Label>
                <Select
                  id="fb-module"
                  value={moduleName}
                  onChange={(e) => setModuleName(e.target.value as FeedbackModule)}
                >
                  <option value="general">General</option>
                  <option value="dashboard">Dashboard</option>
                  <option value="finance">Finance</option>
                  <option value="planner">Planner &amp; Calendar</option>
                  <option value="growth">Habits &amp; Goals</option>
                  <option value="vault">Vault (Notes &amp; Docs)</option>
                  <option value="career">Career &amp; Skills</option>
                  <option value="journal">Journal</option>
                  <option value="ai">ORBIT AI</option>
                  <option value="billing">Plans &amp; Billing</option>
                  <option value="mobile">Mobile / PWA</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <span className="block text-sm font-medium text-text-primary">
                  Experience rating (optional)
                </span>
                <div className="flex items-center gap-1 pt-1" role="group" aria-label="Rating 1 to 5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rate ${star} out of 5`}
                      aria-pressed={rating === star}
                      onClick={() => setRating(rating === star ? null : star)}
                      className={cn(
                        'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] border transition-colors',
                        rating !== null && star <= rating
                          ? 'border-warning/40 bg-warning-soft text-warning'
                          : 'border-border bg-surface text-text-tertiary hover:text-text-primary',
                      )}
                    >
                      <Star className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fb-title" requiredIndicator>
                Summary
              </Label>
              <Input
                id="fb-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Support recurring weekly CSV summaries"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fb-details">Details (optional)</Label>
              <Textarea
                id="fb-details"
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share steps to reproduce or explain the workflow problem you want solved…"
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" isLoading={submitting} loadingLabel="Sending…">
                Submit Feedback
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your Submissions ({items.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <EmptyState
              title="No feedback submitted yet"
              description="Any ideas or bug reports you submit will appear here with their roadmap status."
              icon={<MessageSquarePlus className="h-5 w-5" />}
            />
          ) : (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-text-primary">{item.title}</span>
                      <Badge variant={STATUS_BADGE[item.status]}>{item.status}</Badge>
                      <Badge variant="default">{item.module}</Badge>
                    </div>
                    {item.details ? (
                      <p className="text-sm text-text-secondary">{item.details}</p>
                    ) : null}
                    <p className="text-xs text-text-tertiary">
                      {item.category.replace(/_/g, ' ')}
                      {item.rating ? ` · Rated ${item.rating}/5` : ''} ·{' '}
                      {new Date(item.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete feedback ${item.title}`}
                    disabled={busyId === item.id}
                    onClick={() => void handleDelete(item.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
