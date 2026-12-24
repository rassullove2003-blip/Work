import { Platform, Share } from 'react-native';
import { supabase } from './supabase';

/** Строка CRM-таблицы студентов (RPC staff_students). */
export interface StudentRow {
  user_id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  messenger: string | null;
  country: string | null;
  citizenship: string | null;
  education_level: string | null;
  target_year: string | null;
  plan: string;
  registered_at: string;
  applications: number;
  universities: string | null;
  programs: string | null;
  stages: string[];
  submitted: number;
  accepted: number;
  fee_pending: number;
  visa_status: string | null;
  nearest_deadline: string | null;
  documents: Record<string, string>;
  mentor_id: string | null;
  mentor_name: string | null;
  next_action: string | null;
  next_action_due: string | null;
  scholarship_status: string | null;
  staff_note: string | null;
  unread_chat: boolean;
  last_activity: string | null;
}

export interface Mentor {
  user_id: string;
  name: string;
  email: string;
  role: string;
}

export interface CrmPatch {
  next_action?: string | null;
  next_action_due?: string | null;
  scholarship_status?: string | null;
  staff_note?: string | null;
}

function db() {
  if (!supabase) throw new Error('Сервер не подключён');
  return supabase;
}

export async function loadStudents(): Promise<StudentRow[]> {
  const { data, error } = await db().rpc('staff_students');
  if (error) throw new Error(error.message.includes('permission') ? 'Нет доступа к данным студентов.' : 'Не удалось загрузить студентов.');
  return (data ?? []) as StudentRow[];
}

export async function loadMentors(): Promise<Mentor[]> {
  const { data, error } = await db().rpc('staff_mentors');
  if (error) throw new Error('Не удалось загрузить кураторов.');
  return (data ?? []) as Mentor[];
}

/** Назначить куратора одному или нескольким студентам (null — снять). Только администратор. */
export async function assignMentor(studentIds: string[], mentorId: string | null): Promise<number> {
  const { data, error } = await db().rpc('admin_assign_mentor', { p_students: studentIds, p_mentor: mentorId });
  if (error) throw new Error(error.message.includes('администратор') || error.code === '42501' ? 'Назначать куратора может только администратор.' : 'Не удалось назначить куратора.');
  return (data as number) ?? 0;
}

export async function saveCrm(studentId: string, patch: CrmPatch): Promise<void> {
  const { error } = await db().from('student_crm').upsert({ student_id: studentId, ...patch }, { onConflict: 'student_id' });
  if (error) throw new Error('Не удалось сохранить карточку студента.');
}

export async function staffDashboard(): Promise<Record<string, number>> {
  const { data, error } = await db().rpc('staff_dashboard');
  if (error) throw new Error('Не удалось загрузить сводку.');
  return (data ?? {}) as Record<string, number>;
}

/** Сохраняет текст файлом: в браузере — скачивание, в приложении — системное меню «Поделиться». */
export async function saveTextFile(name: string, text: string, mime = 'text/csv;charset=utf-8'): Promise<void> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ title: name, message: text });
}
