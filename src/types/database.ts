/**
 * Strict TypeScript schema matching migrations 0001–0003.
 * Regenerate against linked Supabase project via `npm run db:types`.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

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

export interface Database {
  public: {
    Tables: {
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
    };
    Views: Record<string, never>;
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
    };
    Enums: {
      theme_pref: ThemePref;
      subscription_status: SubscriptionStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}
