/**
 * Strict TypeScript schema matching migrations 0001–0008.
 * Regenerate against linked Supabase project via `npm run db:types` after applying migrations.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// Phase 1 enums
export type ThemePref = 'light' | 'dark' | 'system';
export type SubscriptionStatus =
  | 'pending'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'cancelled'
  | 'expired';
export type PlanId = 'free' | 'plus' | 'pro';
export type LimitPeriod = 'day' | 'month' | 'lifetime' | 'none';

// Phase 2 enums
export type HabitSchedule = 'daily' | 'weekly_target' | 'specific_days';
export type HabitLogStatus = 'done' | 'skipped';
export type GoalStatus = 'active' | 'completed' | 'paused' | 'archived';
export type ProgressMode = 'milestones' | 'numeric' | 'manual' | 'tasks';
export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done' | 'cancelled';
export type TaskPriority = 'none' | 'low' | 'medium' | 'high' | 'urgent';

// Phase 3 Finance enums
export type CashflowKind = 'income' | 'expense';
export type AccountType = 'cash' | 'savings' | 'current' | 'wallet' | 'credit_card' | 'other';
export type PaymentMethod =
  | 'cash'
  | 'upi'
  | 'debit_card'
  | 'credit_card'
  | 'net_banking'
  | 'wallet'
  | 'cheque'
  | 'other';
export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type TransactionSource = 'manual' | 'import' | 'recurring' | 'ai';

export interface Database {
  public: {
    Tables: {
      // ---------------------------------------------------------------------
      // Phase 1 — Identity & SaaS core
      // ---------------------------------------------------------------------
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar_path: string | null;
          timezone: string;
          locale: string;
          default_currency: string;
          week_start: number;
          age_confirmed_at: string | null;
          terms_accepted_at: string | null;
          terms_version: string | null;
          privacy_accepted_at: string | null;
          privacy_version: string | null;
          onboarding_completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string;
          avatar_path?: string | null;
          timezone?: string;
          locale?: string;
          default_currency?: string;
          week_start?: number;
          age_confirmed_at?: string | null;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          privacy_accepted_at?: string | null;
          privacy_version?: string | null;
          onboarding_completed_at?: string | null;
        };
        Update: {
          display_name?: string;
          avatar_path?: string | null;
          timezone?: string;
          locale?: string;
          default_currency?: string;
          week_start?: number;
          onboarding_completed_at?: string | null;
        };
        Relationships: [];
      };
      user_settings: {
        Row: {
          user_id: string;
          theme: ThemePref;
          dashboard_layout: Json;
          hide_journal_previews: boolean;
          include_journal_in_search: boolean;
          notification_prefs: Json;
          ai_consented_at: string | null;
          ai_access_finance: boolean;
          ai_access_planner: boolean;
          ai_access_growth: boolean;
          ai_access_career: boolean;
          ai_access_notes: boolean;
          ai_access_documents: boolean;
          ai_access_journal: boolean;
          ai_history_enabled: boolean;
          ai_memory_enabled: boolean;
          analytics_consent: boolean;
          default_account_id: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          theme?: ThemePref;
          dashboard_layout?: Json;
          hide_journal_previews?: boolean;
          include_journal_in_search?: boolean;
          notification_prefs?: Json;
          ai_consented_at?: string | null;
          ai_access_finance?: boolean;
          ai_access_planner?: boolean;
          ai_access_growth?: boolean;
          ai_access_career?: boolean;
          ai_access_notes?: boolean;
          ai_access_documents?: boolean;
          ai_access_journal?: boolean;
          ai_history_enabled?: boolean;
          ai_memory_enabled?: boolean;
          analytics_consent?: boolean;
          default_account_id?: string | null;
        };
        Update: {
          theme?: ThemePref;
          dashboard_layout?: Json;
          hide_journal_previews?: boolean;
          include_journal_in_search?: boolean;
          notification_prefs?: Json;
          ai_consented_at?: string | null;
          ai_access_finance?: boolean;
          ai_access_planner?: boolean;
          ai_access_growth?: boolean;
          ai_access_career?: boolean;
          ai_access_notes?: boolean;
          ai_access_documents?: boolean;
          ai_access_journal?: boolean;
          ai_history_enabled?: boolean;
          ai_memory_enabled?: boolean;
          analytics_consent?: boolean;
          default_account_id?: string | null;
        };
        Relationships: [];
      };
      plans: {
        Row: {
          id: PlanId;
          name: string;
          description: string;
          sort_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      plan_features: {
        Row: {
          plan_id: PlanId;
          feature_key: string;
          is_enabled: boolean;
          limit_value: number | null;
          limit_period: LimitPeriod;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      subscriptions: {
        Row: {
          id: string;
          user_id: string | null;
          anonymized_user_hash: string | null;
          plan_id: PlanId;
          status: SubscriptionStatus;
          provider: 'razorpay' | 'stripe' | 'manual';
          provider_customer_id: string | null;
          provider_subscription_id: string | null;
          price_id: string | null;
          current_period_start: string | null;
          current_period_end: string | null;
          cancel_at_period_end: boolean;
          cancelled_at: string | null;
          last_provider_event_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      usage_records: {
        Row: {
          id: string;
          user_id: string;
          feature_key: string;
          period_start: string;
          quantity: number;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: number;
          user_id: string;
          actor: 'user' | 'ai' | 'system' | 'billing';
          action: string;
          entity_table: string;
          entity_id: string | null;
          old_data: Json | null;
          new_data: Json | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };

      // ---------------------------------------------------------------------
      // Phase 2 — Growth (0004_growth.sql)
      // ---------------------------------------------------------------------
      goals: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          description: string;
          category: string;
          horizon: 'short_term' | 'long_term';
          target_date: string | null;
          status: GoalStatus;
          progress_mode: ProgressMode;
          target_value: string | null;
          current_value: string;
          unit: string | null;
          manual_progress: number;
          reflection: string;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          description?: string;
          category?: string;
          horizon?: 'short_term' | 'long_term';
          target_date?: string | null;
          status?: GoalStatus;
          progress_mode?: ProgressMode;
          target_value?: string | null;
          current_value?: string;
          unit?: string | null;
          manual_progress?: number;
          reflection?: string;
          completed_at?: string | null;
        };
        Update: {
          title?: string;
          description?: string;
          category?: string;
          horizon?: 'short_term' | 'long_term';
          target_date?: string | null;
          status?: GoalStatus;
          progress_mode?: ProgressMode;
          target_value?: string | null;
          current_value?: string;
          unit?: string | null;
          manual_progress?: number;
          reflection?: string;
          completed_at?: string | null;
        };
        Relationships: [];
      };
      goal_milestones: {
        Row: {
          id: string;
          user_id: string;
          goal_id: string;
          title: string;
          due_date: string | null;
          completed_at: string | null;
          sort_key: string;
          skill_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          goal_id: string;
          title: string;
          due_date?: string | null;
          completed_at?: string | null;
          sort_key?: string;
          skill_id?: string | null;
        };
        Update: {
          title?: string;
          due_date?: string | null;
          completed_at?: string | null;
          sort_key?: string;
          skill_id?: string | null;
        };
        Relationships: [];
      };
      habits: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string;
          icon: string;
          color: string;
          schedule: HabitSchedule;
          target_per_week: number | null;
          days_of_week: number[] | null;
          target_count: number;
          start_date: string;
          reminder_time: string | null;
          last_reminded_on: string | null;
          goal_id: string | null;
          archived_at: string | null;
          sort_key: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description?: string;
          icon?: string;
          color?: string;
          schedule?: HabitSchedule;
          target_per_week?: number | null;
          days_of_week?: number[] | null;
          target_count?: number;
          start_date?: string;
          reminder_time?: string | null;
          goal_id?: string | null;
          archived_at?: string | null;
          sort_key?: string;
        };
        Update: {
          name?: string;
          description?: string;
          icon?: string;
          color?: string;
          schedule?: HabitSchedule;
          target_per_week?: number | null;
          days_of_week?: number[] | null;
          target_count?: number;
          start_date?: string;
          reminder_time?: string | null;
          goal_id?: string | null;
          archived_at?: string | null;
          sort_key?: string;
        };
        Relationships: [];
      };
      habit_logs: {
        Row: {
          id: string;
          user_id: string;
          habit_id: string;
          log_date: string;
          status: HabitLogStatus;
          count: number;
          note: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          habit_id: string;
          log_date: string;
          status?: HabitLogStatus;
          count?: number;
          note?: string;
        };
        Update: {
          status?: HabitLogStatus;
          count?: number;
          note?: string;
        };
        Relationships: [];
      };

      // ---------------------------------------------------------------------
      // Phase 2 — Planning (0005_planning.sql)
      // ---------------------------------------------------------------------
      tasks: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          description: string;
          status: TaskStatus;
          priority: TaskPriority;
          due_date: string | null;
          due_at: string | null;
          start_date: string | null;
          scheduled_date: string | null;
          tags: string[];
          project_id: string | null;
          goal_id: string | null;
          recurrence: Json | null;
          recurrence_series_id: string | null;
          completed_at: string | null;
          sort_key: string;
          client_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          description?: string;
          status?: TaskStatus;
          priority?: TaskPriority;
          due_date?: string | null;
          due_at?: string | null;
          start_date?: string | null;
          scheduled_date?: string | null;
          tags?: string[];
          project_id?: string | null;
          goal_id?: string | null;
          recurrence?: Json | null;
          recurrence_series_id?: string | null;
          completed_at?: string | null;
          sort_key?: string;
          client_id?: string | null;
        };
        Update: {
          title?: string;
          description?: string;
          status?: TaskStatus;
          priority?: TaskPriority;
          due_date?: string | null;
          due_at?: string | null;
          start_date?: string | null;
          scheduled_date?: string | null;
          tags?: string[];
          project_id?: string | null;
          goal_id?: string | null;
          recurrence?: Json | null;
          recurrence_series_id?: string | null;
          completed_at?: string | null;
          sort_key?: string;
        };
        Relationships: [];
      };
      subtasks: {
        Row: {
          id: string;
          user_id: string;
          task_id: string;
          title: string;
          is_done: boolean;
          completed_at: string | null;
          sort_key: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          task_id: string;
          title: string;
          is_done?: boolean;
          completed_at?: string | null;
          sort_key?: string;
        };
        Update: {
          title?: string;
          is_done?: boolean;
          completed_at?: string | null;
          sort_key?: string;
        };
        Relationships: [];
      };
      calendar_events: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          description: string;
          location: string;
          all_day: boolean;
          start_at: string | null;
          end_at: string | null;
          start_date: string | null;
          end_date: string | null;
          timezone: string;
          recurrence: Json | null;
          color: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          description?: string;
          location?: string;
          all_day?: boolean;
          start_at?: string | null;
          end_at?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          timezone?: string;
          recurrence?: Json | null;
          color?: string;
        };
        Update: {
          title?: string;
          description?: string;
          location?: string;
          all_day?: boolean;
          start_at?: string | null;
          end_at?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          timezone?: string;
          recurrence?: Json | null;
          color?: string;
        };
        Relationships: [];
      };
      calendar_event_exceptions: {
        Row: {
          id: string;
          user_id: string;
          event_id: string;
          original_start: string;
          is_cancelled: boolean;
          title: string | null;
          start_at: string | null;
          end_at: string | null;
          start_date: string | null;
          end_date: string | null;
          location: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          event_id: string;
          original_start: string;
          is_cancelled?: boolean;
          title?: string | null;
          start_at?: string | null;
          end_at?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          location?: string | null;
        };
        Update: {
          is_cancelled?: boolean;
          title?: string | null;
          start_at?: string | null;
          end_at?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          location?: string | null;
        };
        Relationships: [];
      };
      reminders: {
        Row: {
          id: string;
          user_id: string;
          task_id: string | null;
          event_id: string | null;
          certification_id: string | null;
          remind_at: string;
          channel: 'in_app' | 'push' | 'email';
          status: 'pending' | 'sent' | 'dismissed' | 'failed';
          sent_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          task_id?: string | null;
          event_id?: string | null;
          certification_id?: string | null;
          remind_at: string;
          channel?: 'in_app' | 'push' | 'email';
          status?: 'pending' | 'sent' | 'dismissed' | 'failed';
        };
        Update: {
          remind_at?: string;
          channel?: 'in_app' | 'push' | 'email';
          status?: 'pending' | 'sent' | 'dismissed' | 'failed';
          sent_at?: string | null;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          kind: string;
          title: string;
          body: string;
          link_path: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: never;
        Update: {
          read_at?: string | null;
        };
        Relationships: [];
      };
      focus_sessions: {
        Row: {
          id: string;
          user_id: string;
          task_id: string | null;
          started_at: string;
          ended_at: string | null;
          planned_minutes: number;
          actual_seconds: number;
          status: 'in_progress' | 'completed' | 'abandoned';
          note: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          task_id?: string | null;
          started_at?: string;
          ended_at?: string | null;
          planned_minutes?: number;
          actual_seconds?: number;
          status?: 'in_progress' | 'completed' | 'abandoned';
          note?: string;
        };
        Update: {
          ended_at?: string | null;
          actual_seconds?: number;
          status?: 'in_progress' | 'completed' | 'abandoned';
          note?: string;
        };
        Relationships: [];
      };
      planning_reviews: {
        Row: {
          id: string;
          user_id: string;
          period: 'day' | 'week';
          period_start: string;
          notes: string;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          period: 'day' | 'week';
          period_start: string;
          notes?: string;
          completed_at?: string | null;
        };
        Update: {
          notes?: string;
          completed_at?: string | null;
        };
        Relationships: [];
      };
      planning_review_tasks: {
        Row: {
          user_id: string;
          review_id: string;
          task_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          review_id: string;
          task_id: string;
        };
        Update: never;
        Relationships: [];
      };

      // ---------------------------------------------------------------------
      // Phase 2 — Vault Notes (0006_notes.sql)
      // ---------------------------------------------------------------------
      note_folders: {
        Row: {
          id: string;
          user_id: string;
          parent_id: string | null;
          name: string;
          sort_key: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          parent_id?: string | null;
          name: string;
          sort_key?: string;
        };
        Update: {
          parent_id?: string | null;
          name?: string;
          sort_key?: string;
        };
        Relationships: [];
      };
      notes: {
        Row: {
          id: string;
          user_id: string;
          folder_id: string | null;
          title: string;
          content_md: string;
          tags: string[];
          is_pinned: boolean;
          is_favorite: boolean;
          archived_at: string | null;
          revision: number;
          source_document_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          folder_id?: string | null;
          title?: string;
          content_md?: string;
          tags?: string[];
          is_pinned?: boolean;
          is_favorite?: boolean;
          archived_at?: string | null;
          revision?: number;
          source_document_id?: string | null;
        };
        Update: {
          folder_id?: string | null;
          title?: string;
          content_md?: string;
          tags?: string[];
          is_pinned?: boolean;
          is_favorite?: boolean;
          archived_at?: string | null;
          revision?: number;
        };
        Relationships: [];
      };
      note_versions: {
        Row: {
          id: string;
          user_id: string;
          note_id: string;
          revision: number;
          title: string;
          content_md: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };

      // ---------------------------------------------------------------------
      // Phase 3 — Personal Finance (0008_finance.sql)
      // ---------------------------------------------------------------------
      finance_accounts: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          type: AccountType;
          currency: string;
          opening_balance: string | number;
          opening_balance_date: string;
          institution: string | null;
          credit_limit: string | number | null;
          is_active: boolean;
          sort_key: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          type?: AccountType;
          currency?: string;
          opening_balance?: string;
          opening_balance_date?: string;
          institution?: string | null;
          credit_limit?: string | null;
          is_active?: boolean;
          sort_key?: string;
        };
        Update: {
          name?: string;
          type?: AccountType;
          currency?: string;
          opening_balance?: string;
          opening_balance_date?: string;
          institution?: string | null;
          credit_limit?: string | null;
          is_active?: boolean;
          sort_key?: string;
        };
        Relationships: [];
      };
      finance_categories: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          kind: CashflowKind;
          icon: string;
          color: string;
          is_debt_repayment: boolean;
          is_default: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          kind: CashflowKind;
          icon?: string;
          color?: string;
          is_debt_repayment?: boolean;
          is_default?: boolean;
          archived_at?: string | null;
        };
        Update: {
          name?: string;
          kind?: CashflowKind;
          icon?: string;
          color?: string;
          is_debt_repayment?: boolean;
          archived_at?: string | null;
        };
        Relationships: [];
      };
      import_batches: {
        Row: {
          id: string;
          user_id: string;
          file_name: string;
          row_count: number;
          imported_count: number;
          skipped_count: number;
          status: 'committed' | 'undone';
          undo_deadline: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          file_name: string;
          row_count?: number;
          imported_count?: number;
          skipped_count?: number;
          status?: 'committed' | 'undone';
          undo_deadline?: string;
        };
        Update: {
          row_count?: number;
          imported_count?: number;
          skipped_count?: number;
          status?: 'committed' | 'undone';
        };
        Relationships: [];
      };
      import_previews: {
        Row: {
          id: string;
          user_id: string;
          file_name: string;
          headers: Json;
          rows: Json;
          row_count: number;
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          file_name: string;
          headers?: Json;
          rows?: Json;
          row_count?: number;
          expires_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      recurring_transaction_rules: {
        Row: {
          id: string;
          user_id: string;
          account_id: string;
          currency: string;
          category_id: string | null;
          type: CashflowKind;
          amount: string | number;
          description: string;
          payment_method: PaymentMethod | null;
          freq: RecurrenceFreq;
          interval: number;
          by_weekday: number[] | null;
          by_month_day: number | null;
          start_date: string;
          end_date: string | null;
          next_occurrence_date: string;
          auto_post: boolean;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          account_id: string;
          currency: string;
          category_id?: string | null;
          type: CashflowKind;
          amount: string;
          description?: string;
          payment_method?: PaymentMethod | null;
          freq?: RecurrenceFreq;
          interval?: number;
          by_weekday?: number[] | null;
          by_month_day?: number | null;
          start_date?: string;
          end_date?: string | null;
          next_occurrence_date: string;
          auto_post?: boolean;
          is_active?: boolean;
        };
        Update: {
          account_id?: string;
          currency?: string;
          category_id?: string | null;
          type?: CashflowKind;
          amount?: string;
          description?: string;
          payment_method?: PaymentMethod | null;
          freq?: RecurrenceFreq;
          interval?: number;
          by_weekday?: number[] | null;
          by_month_day?: number | null;
          start_date?: string;
          end_date?: string | null;
          next_occurrence_date?: string;
          auto_post?: boolean;
          is_active?: boolean;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          account_id: string;
          category_id: string | null;
          type: CashflowKind;
          amount: string | number;
          currency: string;
          transaction_date: string;
          payment_method: PaymentMethod | null;
          description: string;
          notes: string;
          tags: string[];
          source: TransactionSource;
          recurring_rule_id: string | null;
          occurrence_date: string | null;
          import_batch_id: string | null;
          import_fingerprint: string | null;
          client_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          account_id: string;
          category_id?: string | null;
          type: CashflowKind;
          amount: string;
          currency: string;
          transaction_date: string;
          payment_method?: PaymentMethod | null;
          description?: string;
          notes?: string;
          tags?: string[];
          source?: TransactionSource;
          recurring_rule_id?: string | null;
          occurrence_date?: string | null;
          import_batch_id?: string | null;
          import_fingerprint?: string | null;
          client_id?: string | null;
        };
        Update: {
          account_id?: string;
          category_id?: string | null;
          type?: CashflowKind;
          amount?: string;
          currency?: string;
          transaction_date?: string;
          payment_method?: PaymentMethod | null;
          description?: string;
          notes?: string;
          tags?: string[];
        };
        Relationships: [];
      };
      account_transfers: {
        Row: {
          id: string;
          user_id: string;
          from_account_id: string;
          from_currency: string;
          from_amount: string | number;
          to_account_id: string;
          to_currency: string;
          to_amount: string | number;
          transfer_date: string;
          description: string;
          notes: string;
          client_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          from_account_id: string;
          from_currency: string;
          from_amount: string;
          to_account_id: string;
          to_currency: string;
          to_amount: string;
          transfer_date: string;
          description?: string;
          notes?: string;
          client_id?: string | null;
        };
        Update: {
          from_account_id?: string;
          from_currency?: string;
          from_amount?: string;
          to_account_id?: string;
          to_currency?: string;
          to_amount?: string;
          transfer_date?: string;
          description?: string;
          notes?: string;
        };
        Relationships: [];
      };
      budgets: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          period_type: 'monthly' | 'custom';
          start_date: string;
          end_date: string;
          currency: string;
          warning_threshold_pct: number;
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          period_type?: 'monthly' | 'custom';
          start_date: string;
          end_date: string;
          currency?: string;
          warning_threshold_pct?: number;
          notes?: string;
        };
        Update: {
          name?: string;
          period_type?: 'monthly' | 'custom';
          start_date?: string;
          end_date?: string;
          currency?: string;
          warning_threshold_pct?: number;
          notes?: string;
        };
        Relationships: [];
      };
      budget_lines: {
        Row: {
          id: string;
          user_id: string;
          budget_id: string;
          category_id: string;
          category_kind: CashflowKind;
          limit_amount: string | number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          budget_id: string;
          category_id: string;
          limit_amount: string;
        };
        Update: {
          limit_amount?: string;
        };
        Relationships: [];
      };
      savings_goals: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          target_amount: string | number;
          currency: string;
          target_date: string | null;
          linked_account_id: string | null;
          status: 'active' | 'completed' | 'archived';
          completed_at: string | null;
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          target_amount: string;
          currency?: string;
          target_date?: string | null;
          linked_account_id?: string | null;
          status?: 'active' | 'completed' | 'archived';
          completed_at?: string | null;
          notes?: string;
        };
        Update: {
          name?: string;
          target_amount?: string;
          target_date?: string | null;
          linked_account_id?: string | null;
          status?: 'active' | 'completed' | 'archived';
          completed_at?: string | null;
          notes?: string;
        };
        Relationships: [];
      };
      savings_contributions: {
        Row: {
          id: string;
          user_id: string;
          goal_id: string;
          currency: string;
          amount: string | number;
          contribution_date: string;
          note: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          goal_id: string;
          currency: string;
          amount: string;
          contribution_date?: string;
          note?: string;
        };
        Update: {
          amount?: string;
          contribution_date?: string;
          note?: string;
        };
        Relationships: [];
      };
      loans: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          lender: string;
          currency: string;
          principal_amount: string | number;
          opening_outstanding: string | number;
          tracking_start_date: string;
          interest_rate_annual_pct: string | number;
          emi_amount: string | number | null;
          start_date: string;
          tenure_months: number;
          next_due_date: string | null;
          status: 'active' | 'closed';
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          lender: string;
          currency?: string;
          principal_amount: string;
          opening_outstanding: string;
          tracking_start_date?: string;
          interest_rate_annual_pct?: string;
          emi_amount?: string | null;
          start_date?: string;
          tenure_months?: number;
          next_due_date?: string | null;
          status?: 'active' | 'closed';
          notes?: string;
        };
        Update: {
          name?: string;
          lender?: string;
          principal_amount?: string;
          opening_outstanding?: string;
          tracking_start_date?: string;
          interest_rate_annual_pct?: string;
          emi_amount?: string | null;
          start_date?: string;
          tenure_months?: number;
          next_due_date?: string | null;
          status?: 'active' | 'closed';
          notes?: string;
        };
        Relationships: [];
      };
      loan_payments: {
        Row: {
          id: string;
          user_id: string;
          loan_id: string;
          currency: string;
          payment_date: string;
          amount: string | number;
          principal_component: string | number;
          interest_component: string | number;
          fees_component: string | number;
          transaction_id: string | null;
          note: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          loan_id: string;
          currency: string;
          payment_date?: string;
          amount: string;
          principal_component?: string;
          interest_component?: string;
          fees_component?: string;
          transaction_id?: string | null;
          note?: string;
        };
        Update: {
          payment_date?: string;
          amount?: string;
          principal_component?: string;
          interest_component?: string;
          fees_component?: string;
          note?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      account_balances: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          type: AccountType;
          currency: string;
          opening_balance: string;
          opening_balance_date: string;
          institution: string | null;
          credit_limit: string | null;
          is_active: boolean;
          sort_key: string;
          current_balance: string;
        };
        Relationships: [];
      };
    };
    Functions: {
      accept_terms: {
        Args: {
          p_age_confirmed: boolean;
          p_terms_version: string;
          p_privacy_version: string;
        };
        Returns: Database['public']['Tables']['profiles']['Row'];
      };
      current_entitlements: {
        Args: Record<string, never>;
        Returns: Array<{
          plan_id: PlanId;
          subscription_status: SubscriptionStatus;
          feature_key: string;
          is_enabled: boolean;
          limit_value: number | null;
          limit_period: LimitPeriod;
        }>;
      };
      consume_usage: {
        Args: {
          p_feature_key: string;
          p_qty?: number;
        };
        Returns: number | null;
      };
      internal_rate_limit_hit: {
        Args: {
          p_key: string;
          p_window_sec: number;
          p_max: number;
        };
        Returns: Array<{
          allowed: boolean;
          current_count: number;
          reset_at: string;
        }>;
      };
      internal_refund_usage: {
        Args: {
          p_user_id: string;
          p_feature_key: string;
          p_qty?: number;
          p_period_start?: string | null;
        };
        Returns: undefined;
      };
      internal_anonymize_user_billing: {
        Args: {
          p_user_id: string;
          p_user_hash: string;
          p_reason_code?: string;
        };
        Returns: undefined;
      };
      search_workspace: {
        Args: {
          p_query: string;
          p_scopes?: string[];
          p_include_archived?: boolean;
          p_limit?: number;
        };
        Returns: Array<{
          entity_type: 'task' | 'goal' | 'note' | 'transaction';
          entity_id: string;
          title: string;
          snippet: string;
          href: string;
          rank: number;
          updated_at: string;
        }>;
      };
      finance_period_summary: {
        Args: {
          p_from: string;
          p_to: string;
        };
        Returns: Array<{
          currency: string;
          income: string;
          expense: string;
          expense_excl_debt: string;
          net_cashflow: string;
          savings_rate_pct: number | string | null;
        }>;
      };
      finance_category_breakdown: {
        Args: {
          p_from: string;
          p_to: string;
          p_kind?: CashflowKind;
        };
        Returns: Array<{
          currency: string;
          category_id: string | null;
          category_name: string;
          category_color: string;
          is_debt_repayment: boolean;
          total_amount: string;
          tx_count: number;
        }>;
      };
      finance_monthly_trend: {
        Args: {
          p_months?: number;
        };
        Returns: Array<{
          month_start: string;
          currency: string;
          income: string;
          expense: string;
          net_cashflow: string;
        }>;
      };
      budget_status: {
        Args: {
          p_budget_id: string;
        };
        Returns: Array<{
          line_id: string;
          category_id: string;
          category_name: string;
          category_color: string;
          limit_amount: string;
          spent_amount: string;
          remaining_amount: string;
          utilization_pct: number | string;
          state: 'ok' | 'warning' | 'over';
          excluded_other_currency_count: number;
        }>;
      };
      savings_goal_status: {
        Args: Record<string, never>;
        Returns: Array<{
          id: string;
          name: string;
          currency: string;
          target_amount: string;
          current_amount: string;
          progress_pct: number | string;
          target_date: string | null;
          linked_account_id: string | null;
          status: 'active' | 'completed' | 'archived';
          completed_at: string | null;
          notes: string;
          contribution_count: number;
        }>;
      };
      loan_status: {
        Args: Record<string, never>;
        Returns: Array<{
          id: string;
          name: string;
          lender: string;
          currency: string;
          principal_amount: string;
          opening_outstanding: string;
          outstanding_amount: string;
          principal_repaid: string;
          interest_paid: string;
          progress_pct: number | string;
          interest_rate_annual_pct: string;
          emi_amount: string | null;
          start_date: string;
          tracking_start_date: string;
          tenure_months: number;
          next_due_date: string | null;
          status: 'active' | 'closed';
          notes: string;
          payment_count: number;
        }>;
      };
      record_loan_payment: {
        Args: {
          p_loan_id: string;
          p_payment_date: string;
          p_amount: string;
          p_principal: string;
          p_interest: string;
          p_fees: string;
          p_note?: string;
          p_next_due_date?: string | null;
          p_tx_account_id?: string | null;
          p_tx_category_id?: string | null;
        };
        Returns: string;
      };
      bulk_delete_transactions: {
        Args: {
          p_ids: string[];
        };
        Returns: number;
      };
      bulk_recategorize_transactions: {
        Args: {
          p_ids: string[];
          p_category_id: string | null;
        };
        Returns: number;
      };
      delete_import_batch: {
        Args: {
          p_batch_id: string;
        };
        Returns: number;
      };
    };
    Enums: {
      theme_pref: ThemePref;
      subscription_status: SubscriptionStatus;
      habit_schedule: HabitSchedule;
      habit_log_status: HabitLogStatus;
      goal_status: GoalStatus;
      progress_mode: ProgressMode;
      task_status: TaskStatus;
      task_priority: TaskPriority;
      cashflow_kind: CashflowKind;
      account_type: AccountType;
      payment_method: PaymentMethod;
      recurrence_freq: RecurrenceFreq;
      transaction_source: TransactionSource;
    };
    CompositeTypes: Record<string, never>;
  };
}
