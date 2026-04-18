import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublishedSchedulePayloadV1 } from '@/integrations/supabase/publishSchedule';

const mockState = vi.hoisted(() => ({
  configured: true,
  supabase: null as unknown,
}));

vi.mock('@/integrations/supabase/client', () => ({
  get isSupabaseConfigured() {
    return mockState.configured;
  },
  get supabase() {
    return mockState.supabase;
  },
}));

const payload: PublishedSchedulePayloadV1 = {
  version: 1,
  dateKey: '2026-04-14',
  publishedAt: '2026-04-14T09:00:00.000Z',
  dayTrips: [],
  assignedTrips: [],
  bookingsForDay: [],
  teachersWhoBooked: [],
};

describe('publishSchedule supabase integration', () => {
  beforeEach(() => {
    vi.resetModules();
    mockState.configured = true;
    mockState.supabase = null;
  });

  it('returns null when supabase is not configured', async () => {
    mockState.configured = false;
    const { publishScheduleToSupabase } = await import('@/integrations/supabase/publishSchedule');

    await expect(publishScheduleToSupabase(payload)).resolves.toBeNull();
  });

  it('publishes schedule and tolerates dispatch event insertion failure', async () => {
    const insert = vi
      .fn()
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: new Error('event insert failed') });

    mockState.supabase = {
      from: () => ({ insert }),
    };

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { publishScheduleToSupabase } = await import('@/integrations/supabase/publishSchedule');

    const result = await publishScheduleToSupabase(payload);
    expect(result?.id).toBeTruthy();
    expect(insert).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it('fetches latest published payload for a specific date', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: { payload }, error: null });
    const limit = vi.fn(() => ({ maybeSingle }));
    const order = vi.fn(() => ({ limit }));
    const eq = vi.fn(() => ({ order }));
    const select = vi.fn(() => ({ eq }));

    mockState.supabase = {
      from: () => ({ select }),
    };

    const { fetchLatestPublishedSchedule } = await import('@/integrations/supabase/publishSchedule');
    const result = await fetchLatestPublishedSchedule('2026-04-14');

    expect(result).toEqual(payload);
    expect(select).toHaveBeenCalledWith('payload');
    expect(eq).toHaveBeenCalledWith('date_key', '2026-04-14');
  });
});
