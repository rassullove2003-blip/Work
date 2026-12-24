import { useCallback, useState } from "react";
import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useFocusEffect } from "expo-router";
import type {
  MonthlyReport,
  PlanId,
  StudyFormat,
  TestType,
} from "@uniitalia/shared";
import { supabase } from "./supabase";

export interface Plan {
  id: PlanId;
  name: string;
  rank: number;
  price_cents: number;
  currency: string;
  billing: "free" | "monthly" | "one_time";
  access_months: number | null;
  curator_messages_per_month: number | null;
  monthly_reviews_per_month: number;
  stripe_price_id: string | null;
}

export interface Entitlement {
  id: string;
  plan: PlanId;
  source: "stripe_subscription" | "stripe_payment" | "admin";
  status: string;
  starts_at: string;
  expires_at: string | null;
  cancel_at_period_end: boolean;
  note?: string | null;
}

export interface MyBilling {
  plan: PlanId;
  enforced: boolean;
  curator_messages_used: number;
  curator_messages_limit: number | null;
  monthly_reviews_used: number;
  monthly_reviews_limit: number;
  entitlements: Entitlement[];
  has_customer: boolean;
  max_approved: boolean;
}

export interface Payment {
  id: string;
  plan: PlanId | null;
  amount_cents: number;
  currency: string;
  status: "paid" | "pending" | "failed" | "refunded";
  description: string | null;
  receipt_url: string | null;
  livemode: boolean;
  created_at: string;
}

function db() {
  if (!supabase) throw new Error("Сервер не подключён");
  return supabase;
}

export async function listPlans(): Promise<Plan[]> {
  const { data, error } = await db().from("plans").select("*").order("rank");
  if (error) throw new Error(`Не удалось загрузить тарифы: ${error.message}`);
  return (data ?? []) as Plan[];
}

export async function myBilling(): Promise<MyBilling | null> {
  const { data, error } = await db().rpc("my_billing");
  if (error) throw new Error(`Не удалось загрузить тариф: ${error.message}`);
  return (data ?? null) as MyBilling | null;
}

export async function listPayments(): Promise<Payment[]> {
  const { data, error } = await db()
    .from("payments")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Не удалось загрузить платежи: ${error.message}`);
  return (data ?? []) as Payment[];
}

/** Тарифы + мой тариф; обновляется при возврате на экран. */
export function useBilling(enabled: boolean) {
  const [state, setState] = useState<{
    plans: Plan[];
    me: MyBilling | null;
    error: string | null;
    loading: boolean;
  }>({
    plans: [],
    me: null,
    error: null,
    loading: true,
  });
  const load = useCallback(() => {
    Promise.all([listPlans(), enabled ? myBilling() : Promise.resolve(null)])
      .then(([plans, me]) =>
        setState({ plans, me, error: null, loading: false }),
      )
      .catch((e: Error) =>
        setState((s) => ({ ...s, error: e.message, loading: false })),
      );
  }, [enabled]);
  useFocusEffect(load);
  return { ...state, reload: load };
}

/** Вызов Edge Function billing с понятной ошибкой. */
async function billingCall<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().functions.invoke("billing", { body });
  if (error) {
    let message = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      try {
        const j = await ctx.json();
        if (j?.error) message = j.error;
      } catch {
        /* тело не JSON */
      }
    }
    throw new Error(message);
  }
  return data as T;
}

async function openPayUrl(url: string) {
  if (Platform.OS === "web") {
    window.location.assign(url); // Stripe вернёт на страницу /billing-return
  } else {
    await WebBrowser.openBrowserAsync(url);
  }
}

/** Оплата тарифа: открывает защищённую страницу Stripe. Результат придёт от Stripe на сервер. */
export async function startCheckout(plan: PlanId): Promise<string | undefined> {
  const r = await billingCall<{ url: string; message?: string }>({
    action: "checkout",
    plan,
  });
  await openPayUrl(r.url);
  return r.message;
}

/** Кабинет оплаты Stripe: смена тарифа, отмена подписки, карта, чеки. */
export async function openBillingPortal(): Promise<void> {
  const r = await billingCall<{ url: string }>({ action: "portal" });
  await openPayUrl(r.url);
}

// ─── Администратор ─────────────────────────────────────────────────────────────────
export async function billingStatus() {
  return billingCall<{
    configured: boolean;
    mode: "test" | "live" | null;
    web_url: string | null;
  }>({ action: "status" });
}
export async function billingSetup() {
  return billingCall<{
    ok: boolean;
    mode: string;
    prices: Record<string, string>;
    webhook: string;
  }>({ action: "setup" });
}

export async function getSettings(): Promise<Record<string, unknown>> {
  const { data, error } = await db().from("app_settings").select("key, value");
  if (error) throw new Error(error.message);
  return Object.fromEntries(
    (data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]),
  );
}

export async function getSetting<T = unknown>(key: string): Promise<T | null> {
  const { data } = await db()
    .from("app_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  return (data?.value ?? null) as T | null;
}

export async function saveSetting(key: string, value: unknown): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ key, value });
  if (error) throw new Error(`Не удалось сохранить: ${error.message}`);
}

export async function updatePlan(
  id: PlanId,
  patch: Partial<
    Pick<
      Plan,
      "price_cents" | "curator_messages_per_month" | "monthly_reviews_per_month"
    >
  >,
) {
  const { error } = await db()
    .from("plans")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(`Не удалось сохранить тариф: ${error.message}`);
}

export async function grantPlan(
  userId: string,
  plan: PlanId,
  days: number | null,
  note: string,
) {
  const { error } = await db().rpc("admin_grant_plan", {
    p_user: userId,
    p_plan: plan,
    p_days: days,
    p_note: note.trim() || null,
  });
  if (error) throw new Error(error.message);
}

export async function revokeEntitlement(id: string) {
  const { error } = await db().rpc("admin_revoke_entitlement", { p_id: id });
  if (error) throw new Error(error.message);
}

export async function userEntitlements(userId: string): Promise<Entitlement[]> {
  const { data, error } = await db()
    .from("entitlements")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Entitlement[];
}

// ─── Ежемесячная проверка ─────────────────────────────────────────────────────────
export interface MonthlyReview {
  id: string;
  user_id: string;
  period: string;
  status: "requested" | "in_progress" | "done" | "canceled";
  student_note: string | null;
  document_ids: string[];
  application_ids: string[];
  report: MonthlyReport | null;
  completed_at: string | null;
  created_at: string;
}

export async function listReviews(userId?: string): Promise<MonthlyReview[]> {
  let q = db()
    .from("monthly_reviews")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (userId) q = q.eq("user_id", userId);
  const { data, error } = await q;
  if (error) throw new Error(`Не удалось загрузить проверки: ${error.message}`);
  return (data ?? []) as MonthlyReview[];
}

export async function requestReview(
  userId: string,
  note: string,
  documentIds: string[],
  applicationIds: string[],
) {
  const { error } = await db()
    .from("monthly_reviews")
    .insert({
      user_id: userId,
      student_note: note.trim() || null,
      document_ids: documentIds,
      application_ids: applicationIds,
    });
  if (error) throw new Error(error.message);
}

export async function cancelReview(id: string) {
  const { error } = await db()
    .from("monthly_reviews")
    .update({ status: "canceled" })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function saveReviewReport(
  id: string,
  status: MonthlyReview["status"],
  report: MonthlyReport,
) {
  const { error } = await db()
    .from("monthly_reviews")
    .update({ status, report })
    .eq("id", id);
  if (error) throw new Error(`Не удалось сохранить отчёт: ${error.message}`);
}

// ─── Заявка на UNIGO Max ─────────────────────────────────────────────────────────
export interface MaxRequestInput {
  name: string;
  age: number | null;
  country: string;
  contact: string;
  education_level: string;
  desired_level: string;
  preferred_countries: string[];
  field: string;
  english_level: string;
  budget: string;
  target_year: string;
  needs_scholarship: boolean | null;
  help_types: string[];
  comment: string;
}

export async function submitMaxRequest(
  userId: string | null,
  input: MaxRequestInput,
) {
  const { error } = await db()
    .from("consultation_requests")
    .insert({
      ...input,
      comment: input.comment.trim() || null,
      user_id: userId,
      kind: "max",
      consent: true,
      source: "max",
    });
  if (error) {
    if (/too many requests/.test(error.message))
      throw new Error(
        "Слишком много заявок с этого контакта за сутки. Попробуйте завтра.",
      );
    throw new Error(`Не удалось отправить заявку: ${error.message}`);
  }
}

export interface MyRequest {
  id: string;
  kind: string;
  status: "new" | "in_progress" | "closed";
  max_approved: boolean;
  created_at: string;
}

export async function myMaxRequests(
  userId: string,
  kind: "max" | "test_prep" = "max",
): Promise<MyRequest[]> {
  const { data, error } = await db()
    .from("consultation_requests")
    .select("id, kind, status, max_approved, created_at")
    .eq("user_id", userId)
    .eq("kind", kind)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as MyRequest[];
}

export interface TestPrepInput {
  name: string;
  contact: string;
  test_type: TestType;
  english_level: string;
  target_score: string;
  exam_date: string;
  study_format: StudyFormat;
  comment: string;
}

/** Запись на подготовку к IELTS / TOEFL / CEnT-S — заявка для куратора. */
export async function submitTestPrep(
  userId: string | null,
  input: TestPrepInput,
) {
  const { error } = await db()
    .from("consultation_requests")
    .insert({
      name: input.name,
      contact: input.contact,
      test_type: input.test_type,
      english_level: input.english_level || null,
      target_score: input.target_score || null,
      exam_date: input.exam_date || null,
      study_format: input.study_format,
      comment: input.comment.trim() || null,
      user_id: userId,
      kind: "test_prep",
      consent: true,
      source: "test_prep",
    });
  if (error) {
    if (/too many requests/.test(error.message))
      throw new Error(
        "Слишком много заявок с этого контакта за сутки. Попробуйте завтра.",
      );
    throw new Error(`Не удалось отправить заявку: ${error.message}`);
  }
}
