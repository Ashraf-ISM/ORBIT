import 'server-only';
import { getServerEnv } from '@/lib/env';
import { OrbitError } from '@/lib/errors';

/**
 * Payment-provider abstraction (docs/architecture/11-subscriptions-and-entitlements.md §4).
 * Implements Razorpay Subscriptions for India (R2) with zero extra npm dependencies;
 * StripeProvider plugs into the same interface for Phase 8 international expansion.
 */

export interface ProviderSubscriptionSnapshot {
  providerSubscriptionId: string;
  providerCustomerId: string | null;
  providerStatus: string;
  currentStartIso: string | null;
  currentEndIso: string | null;
  shortUrl: string | null;
}

export interface BillingProvider {
  readonly name: 'razorpay' | 'stripe';
  isConfigured(): boolean;
  createSubscription(params: {
    providerPlanId: string;
    userId: string;
    email: string;
    totalCount: number;
  }): Promise<ProviderSubscriptionSnapshot>;
  cancelSubscription(
    providerSubscriptionId: string,
    cancelAtCycleEnd: boolean,
  ): Promise<ProviderSubscriptionSnapshot>;
  fetchSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionSnapshot>;
}

function unixToIso(val: unknown): string | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
  return new Date(val * 1000).toISOString();
}

function normalizeRazorpaySub(raw: Record<string, unknown>): ProviderSubscriptionSnapshot {
  return {
    providerSubscriptionId: String(raw.id ?? ''),
    providerCustomerId: typeof raw.customer_id === 'string' ? raw.customer_id : null,
    providerStatus: typeof raw.status === 'string' ? raw.status : 'created',
    currentStartIso: unixToIso(raw.current_start),
    currentEndIso: unixToIso(raw.current_end),
    shortUrl: typeof raw.short_url === 'string' ? raw.short_url : null,
  };
}

class RazorpayBillingProvider implements BillingProvider {
  readonly name = 'razorpay' as const;

  isConfigured(): boolean {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim() ?? '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? '';
    return (
      keyId.length > 6 &&
      keySecret.length > 6 &&
      !keyId.includes('REPLACE_ME') &&
      !keySecret.includes('REPLACE_ME')
    );
  }

  private getAuthHeader(): string {
    const env = getServerEnv();
    const keyId = env.RAZORPAY_KEY_ID?.trim();
    const keySecret = env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret || keyId.includes('REPLACE_ME') || keySecret.includes('REPLACE_ME')) {
      throw new OrbitError(
        'CONFIG_ERROR',
        'Razorpay billing credentials are not configured yet. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in .env.local to activate live checkout.',
      );
    }
    return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
  }

  private async request(
    path: string,
    init: { method: 'GET' | 'POST'; body?: Record<string, unknown> },
  ): Promise<Record<string, unknown>> {
    const auth = this.getAuthHeader();
    let res: Response;
    try {
      res = await fetch(`https://api.razorpay.com/v1${path}`, {
        method: init.method,
        headers: {
          Authorization: auth,
          'Content-Type': 'application/json',
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new OrbitError(
        'INTERNAL',
        'Could not reach Razorpay payment API. Please try again in a moment.',
      );
    }

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errObj = json.error as { description?: string } | undefined;
      throw new OrbitError(
        'INTERNAL',
        errObj?.description ?? `Razorpay API returned HTTP ${res.status}.`,
      );
    }
    return json;
  }

  async createSubscription(params: {
    providerPlanId: string;
    userId: string;
    email: string;
    totalCount: number;
  }): Promise<ProviderSubscriptionSnapshot> {
    const json = await this.request('/subscriptions', {
      method: 'POST',
      body: {
        plan_id: params.providerPlanId,
        total_count: params.totalCount,
        quantity: 1,
        customer_notify: 1,
        notes: {
          orbit_user_id: params.userId,
          customer_email: params.email,
        },
      },
    });
    return normalizeRazorpaySub(json);
  }

  async cancelSubscription(
    providerSubscriptionId: string,
    cancelAtCycleEnd: boolean,
  ): Promise<ProviderSubscriptionSnapshot> {
    const json = await this.request(`/subscriptions/${encodeURIComponent(providerSubscriptionId)}/cancel`, {
      method: 'POST',
      body: {
        cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0,
      },
    });
    return normalizeRazorpaySub(json);
  }

  async fetchSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionSnapshot> {
    const json = await this.request(`/subscriptions/${encodeURIComponent(providerSubscriptionId)}`, {
      method: 'GET',
    });
    return normalizeRazorpaySub(json);
  }
}

class StripeBillingProvider implements BillingProvider {
  readonly name = 'stripe' as const;

  isConfigured(): boolean {
    const key = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
    return key.length > 10 && !key.includes('REPLACE_ME');
  }

  private getAuthHeader(): string {
    const env = getServerEnv();
    const key = env.STRIPE_SECRET_KEY?.trim();
    if (!key || key.includes('REPLACE_ME')) {
      throw new OrbitError(
        'CONFIG_ERROR',
        'International Stripe billing credentials are not configured on this environment.',
      );
    }
    return `Bearer ${key}`;
  }

  private async request(
    path: string,
    init: { method: 'GET' | 'POST' | 'DELETE'; form?: Record<string, string> },
  ): Promise<Record<string, unknown>> {
    const auth = this.getAuthHeader();
    let res: Response;
    try {
      res = await fetch(`https://api.stripe.com/v1${path}`, {
        method: init.method,
        headers: {
          Authorization: auth,
          ...(init.form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        },
        body: init.form ? new URLSearchParams(init.form).toString() : undefined,
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new OrbitError('INTERNAL', 'Could not reach Stripe billing API. Please retry.');
    }

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errObj = json.error as { message?: string } | undefined;
      throw new OrbitError('INTERNAL', errObj?.message ?? `Stripe API returned HTTP ${res.status}.`);
    }
    return json;
  }

  async createSubscription(params: {
    providerPlanId: string;
    userId: string;
    email: string;
    totalCount: number;
  }): Promise<ProviderSubscriptionSnapshot> {
    const env = getServerEnv();
    const siteUrl = env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
    const session = await this.request('/checkout/sessions', {
      method: 'POST',
      form: {
        mode: 'subscription',
        'line_items[0][price]': params.providerPlanId,
        'line_items[0][quantity]': '1',
        customer_email: params.email,
        client_reference_id: params.userId,
        'metadata[orbit_user_id]': params.userId,
        'subscription_data[metadata][orbit_user_id]': params.userId,
        success_url: `${siteUrl}/settings/billing?checkout=success`,
        cancel_url: `${siteUrl}/settings/billing?checkout=cancelled`,
      },
    });

    return {
      providerSubscriptionId:
        typeof session.subscription === 'string'
          ? session.subscription
          : String(session.id ?? ''),
      providerCustomerId: typeof session.customer === 'string' ? session.customer : null,
      providerStatus: 'pending',
      currentStartIso: null,
      currentEndIso: null,
      shortUrl: typeof session.url === 'string' ? session.url : null,
    };
  }

  async cancelSubscription(
    providerSubscriptionId: string,
    cancelAtCycleEnd: boolean,
  ): Promise<ProviderSubscriptionSnapshot> {
    const json = cancelAtCycleEnd
      ? await this.request(`/subscriptions/${encodeURIComponent(providerSubscriptionId)}`, {
          method: 'POST',
          form: { cancel_at_period_end: 'true' },
        })
      : await this.request(`/subscriptions/${encodeURIComponent(providerSubscriptionId)}`, {
          method: 'DELETE',
        });

    return {
      providerSubscriptionId: String(json.id ?? providerSubscriptionId),
      providerCustomerId: typeof json.customer === 'string' ? json.customer : null,
      providerStatus: typeof json.status === 'string' ? json.status : 'canceled',
      currentStartIso: unixToIso(json.current_period_start),
      currentEndIso: unixToIso(json.current_period_end),
      shortUrl: null,
    };
  }

  async fetchSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionSnapshot> {
    const json = await this.request(`/subscriptions/${encodeURIComponent(providerSubscriptionId)}`, {
      method: 'GET',
    });
    return {
      providerSubscriptionId: String(json.id ?? providerSubscriptionId),
      providerCustomerId: typeof json.customer === 'string' ? json.customer : null,
      providerStatus: typeof json.status === 'string' ? json.status : 'incomplete',
      currentStartIso: unixToIso(json.current_period_start),
      currentEndIso: unixToIso(json.current_period_end),
      shortUrl: null,
    };
  }
}

const defaultRazorpayProvider = new RazorpayBillingProvider();
const defaultStripeProvider = new StripeBillingProvider();
let overrideProvider: BillingProvider | null = null;

export function getBillingProvider(): BillingProvider {
  return overrideProvider ?? defaultRazorpayProvider;
}

export function getBillingProviderForName(name: 'razorpay' | 'stripe'): BillingProvider {
  if (overrideProvider && overrideProvider.name === name) return overrideProvider;
  return name === 'stripe' ? defaultStripeProvider : defaultRazorpayProvider;
}

export function isRazorpayConfigured(): boolean {
  return getBillingProviderForName('razorpay').isConfigured();
}

export function isStripeConfigured(): boolean {
  return getBillingProviderForName('stripe').isConfigured();
}

export function isRazorpayWebhookConfigured(): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? '';
  return secret.length > 8 && !secret.includes('REPLACE_ME');
}

export function isStripeWebhookConfigured(): boolean {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? '';
  return secret.length > 8 && !secret.includes('REPLACE_ME');
}

export function setBillingProviderForTests(provider: BillingProvider | null): void {
  overrideProvider = provider;
}
