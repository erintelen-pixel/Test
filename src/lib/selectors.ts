import { useMemo } from 'react';

import { today } from './dates';
import { useMe, useStore } from './store';
import type { Channel, DB, Message, Profile } from './types';

export function useProfiles() {
  const { db } = useStore();
  return useMemo(() => {
    const map = new Map<string, Profile>();
    db.profiles.forEach((p) => map.set(p.id, p));
    return map;
  }, [db.profiles]);
}

export function channelTitle(c: Channel, meId: string, profiles: Map<string, Profile>) {
  if (c.kind === 'group') return c.name;
  const other = c.member_ids.find((id) => id !== meId);
  return profiles.get(other ?? '')?.name ?? 'Direktnachricht';
}

export function lastReadAt(db: DB, channelId: string, userId: string) {
  return db.channel_reads.find((r) => r.id === `${channelId}:${userId}`)?.last_read_at ?? '';
}

export type ChannelSummary = { channel: Channel; last?: Message; unread: number; urgentUnread: boolean };

export function useMyChannels(): ChannelSummary[] {
  const { db } = useStore();
  const me = useMe();
  return useMemo(() => {
    const mine = db.channels.filter((c) => c.member_ids.includes(me.id));
    return mine
      .map((channel) => {
        const msgs = db.messages.filter((m) => m.channel_id === channel.id);
        const read = lastReadAt(db, channel.id, me.id);
        const unreadMsgs = msgs.filter((m) => m.author_id !== me.id && m.created_at > read);
        const last = msgs.reduce<Message | undefined>((a, m) => (!a || m.created_at > a.created_at ? m : a), undefined);
        return { channel, last, unread: unreadMsgs.length, urgentUnread: unreadMsgs.some((m) => m.urgent) };
      })
      .sort((a, b) => (b.last?.created_at ?? b.channel.created_at).localeCompare(a.last?.created_at ?? a.channel.created_at));
  }, [db, me.id]);
}

export function useBadges() {
  const { db } = useStore();
  const me = useMe();
  const channels = useMyChannels();
  return useMemo(() => {
    const chat = channels.reduce((n, c) => n + c.unread, 0);
    const readNews = new Set(db.news_reads.filter((r) => r.user_id === me.id).map((r) => r.news_id));
    const news = db.news.filter((n) => !readNews.has(n.id) && n.author_id !== me.id).length;
    const tasks = db.tasks.filter(
      (t) => !t.done && (t.assignee_id === me.id || !t.assignee_id) && (!t.due_date || t.due_date <= today()),
    ).length;
    const acks = new Set(db.document_acks.filter((a) => a.user_id === me.id).map((a) => `${a.document_id}:${a.version}`));
    const docs = db.documents.filter((d) => d.requires_ack && !acks.has(`${d.id}:${d.version}`)).length;
    const approvals = me.is_admin ? db.absences.filter((a) => a.status === 'beantragt').length : 0;
    // Schichttausch: Admins bestätigen angenommene Tausche, alle anderen sehen an sie gerichtete Angebote
    const t = today();
    const futureShift = new Set(db.shifts.filter((s) => s.date >= t).map((s) => s.id));
    const swaps = db.shift_swaps.filter(
      (w) =>
        futureShift.has(w.shift_id) &&
        ((me.is_admin && w.status === 'angenommen') || (w.status === 'offen' && w.target_id === me.id)),
    ).length;
    return { chat, news, tasks, docs, approvals, swaps, more: docs + approvals + swaps };
  }, [channels, db, me]);
}

/** Wer ist heute abwesend (genehmigt oder krank)? */
export function useAbsentToday() {
  const { db } = useStore();
  return useMemo(() => {
    const t = today();
    return db.absences.filter((a) => a.status === 'genehmigt' && a.start_date <= t && a.end_date >= t);
  }, [db.absences]);
}

export const firstName = (name: string) => name.replace(/^(Dr\.|Prof\.)\s*/g, '').split(' ')[0];
