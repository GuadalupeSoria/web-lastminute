import React, { useEffect, useState } from 'react';
import { getHotelRatings } from '../../lib/backendAPI';
import { useTranslation } from 'react-i18next';

interface Review {
  id: string;
  rating: number;
  comment?: string;
  created_at?: string;
  user?: { username?: string | null; email?: string | null; first_name?: string | null; last_name?: string | null; full_name?: string | null } | null;
  user_display_name?: string | null;
  user_email?: string | null;
  user_first_name?: string | null;
  user_last_name?: string | null;
  user_full_name?: string | null;
}

type UserProfile = {
  username?: string | null;
  email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  full_name?: string | null;
  user_display_name?: string | null;
  user_first_name?: string | null;
  user_last_name?: string | null;
  user_full_name?: string | null;
};

export const HotelReviews: React.FC<{ hotelId: string }> = ({ hotelId }) => {
  const { t } = useTranslation();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [avg, setAvg] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const limit = 3;
  const [hasMore, setHasMore] = useState(true);

  const load = async (append = false, customOffset?: number) => {
    setLoading(true);
    try {
      const off = typeof customOffset === 'number' ? customOffset : (append ? reviews.length : 0);
      const { data, error } = await getHotelRatings(hotelId, limit, off);
      if (error) {
        console.error('Error loading hotel ratings:', error);
        return;
      }
  const list = (data || []) as unknown[];
      const mapped = list.map((it) => {
        const row = it as unknown as Record<string, unknown>;
        return {
          id: row.id,
          rating: row.rating,
          comment: row.comment,
          created_at: row.created_at,
          user: row.user,
          user_display_name: typeof row.user_display_name === 'string' ? row.user_display_name : undefined,
          user_email: typeof row.user_email === 'string' ? row.user_email : undefined,
          user_first_name: typeof row.user_first_name === 'string' ? row.user_first_name : undefined,
          user_last_name: typeof row.user_last_name === 'string' ? row.user_last_name : undefined,
          user_full_name: typeof row.user_full_name === 'string' ? row.user_full_name : undefined,
        } as Review;
      });

  // (previously logged response for debugging; removed for production)

      setReviews(prev => {
        const newAll = append ? prev.concat(mapped) : mapped;
        if (newAll.length > 0) {
          const sum = newAll.reduce((s, it) => s + (it.rating || 0), 0);
          setAvg(Math.round((sum / newAll.length) * 100) / 100);
        } else {
          setAvg(null);
        }
        return newAll;
      });

      setHasMore(mapped.length >= limit);
    } catch (err) {
      console.error('Error loading ratings:', err);
    } finally {
      setLoading(false);
    }
  };

  // initial load when hotelId changes
  useEffect(() => {
    if (hotelId) {
      setReviews([]);
      setHasMore(true);
      load(false, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotelId]);

  const handleLoadMore = async () => {
    const nextOffset = reviews.length;
    await load(true, nextOffset);
  };

  const getDisplayName = (row: Record<string, unknown> | Review) => {
    // prefer persisted fields on rating row
    const r = row as Record<string, unknown>;
    const persisted = (typeof r.user_display_name === 'string' && r.user_display_name)
      || ((typeof r.user_first_name === 'string' || typeof r.user_last_name === 'string') ? `${String(r.user_first_name || '')} ${String(r.user_last_name || '')}`.trim() : '')
      || (typeof r.user_full_name === 'string' && r.user_full_name)
      || (typeof r.user_email === 'string' && r.user_email);
  // If persisted value looks like an email, ignore it here (we don't want to show emails as display names)
  if (persisted && typeof persisted === 'string' && !persisted.includes('@')) return persisted as string;

    const u = (r.user || (row as Review).user) as UserProfile | undefined;
    if (!u) return 'Usuario';
    // Prefer profile full_name (from profiles.full_name) if available and not an email
    if (u.full_name && typeof u.full_name === 'string' && !u.full_name.includes('@')) return u.full_name;
    // Then prefer any persisted user_display_name on the user object (avoid emails)
    const u_user_display = (u as unknown as { user_display_name?: string | null }).user_display_name;
    if (u_user_display && typeof u_user_display === 'string' && !u_user_display.includes('@')) return u_user_display;
    // Fallback to first + last name
    const name = `${u.first_name || ''} ${u.last_name || ''}`.trim();
    if (name) return name;
    // Then username (if not an email)
    if (u.username && typeof u.username === 'string' && !u.username.includes('@')) return u.username;
    return 'Usuario';
  };

  return (
    <div className="card">
      <h3 className="text-lg font-medium text-gray-900 mb-3">{t('hotel_reviews.title')}</h3>
      {loading && <div className="text-sm text-gray-500">{t('hotel_reviews.loading')}</div>}
      {!loading && (
        <div>
          <div className="mb-3">
            <strong className="text-2xl">{avg !== null ? avg : '-'}</strong>
            <span className="ml-2 text-sm text-gray-500">/ 5 ({t('hotel_reviews.average')})</span>
            <p className="text-sm text-gray-500">{t('hotel_reviews.count', { count: reviews.length })}</p>
          </div>

          <div className="space-y-3">
            {/* Featured: first review */}
            {reviews && reviews.length > 0 && (
              <div className="p-4 border rounded bg-gray-50">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">
                      {getDisplayName(reviews[0])}
                    </div>
                    <div className="text-sm text-yellow-600">{reviews[0].rating} ★</div>
                  </div>
                {reviews[0].comment && <div className="mt-2 text-sm text-gray-700">{reviews[0].comment}</div>}
                <div className="mt-2 text-xs text-gray-400">{reviews[0].created_at ? new Date(reviews[0].created_at).toLocaleString() : ''}</div>
              </div>
            )}

            {/* Remaining reviews */}
            {reviews.slice(1).map(r => (
              <div key={r.id} className="p-3 border rounded">
                  <div className="flex items-center justify-between">
                  <div className="font-medium">
                    {getDisplayName(r as unknown as Record<string, unknown>)}
                  </div>
                  <div className="text-sm text-yellow-600">{r.rating} ★</div>
                </div>
                {r.comment && <div className="mt-2 text-sm text-gray-700">{r.comment}</div>}
                <div className="mt-2 text-xs text-gray-400">{r.created_at ? new Date(r.created_at).toLocaleString() : ''}</div>
              </div>
            ))}

            {reviews.length === 0 && (<div className="text-sm text-gray-500">{t('hotel_reviews.no_reviews')}</div>)}

            {hasMore && (
              <div className="mt-3">
                <button
                  className="px-3 py-2 bg-blue-600 text-white rounded"
                  onClick={handleLoadMore}
                >{t('hotel_reviews.load_more')}</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default HotelReviews;
