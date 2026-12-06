import type { AppetizerEntry, AppetizerList, AppetizerReview } from '@coinnibal/shared';
import { useCallback, useEffect, useState } from 'react';
import { Button, InkButton, StampSpinner } from '../../design';
import type { AdminApi } from '../../site/api';
import { CopyButton } from '../ui';
import { Empty, Ext, errText, fmtDate, useFlash } from './common';

/** Cards per page of the drawer. */
const PAGE = 100;

/** "0042". */
const no = (n: number) => String(n).padStart(4, '0');

type Filter = 'all' | 'complete' | 'open' | AppetizerReview;

const REVIEW_TEXT: Record<AppetizerReview, string> = { pending: 'Pending', approved: '✓ Approved', rejected: '✕ Rejected' };

/**
 * Appetizers: the early cards visitors claim on the landing page, newest first: the number, the X handle, the wallet
 * (in full, with a copy button), when it was claimed, when the visitor said they followed (and liked our X post),
 * the X post that shared it (checked on X, or kept unchecked when X did not answer) and how often its image was
 * fetched. A card is complete once its post link is in. A search (handle or wallet), a complete / not yet filter, the
 * totals, the CSV of every card, approve / reject (a card that cheated: kept and marked, out of the approved count;
 * either can be taken back), redate (today's date, the same number) and delete (each with a confirm).
 */
export function AppetizersTab({ api, onTotals }: { api: AdminApi; onTotals?: (t: { total: number; posted: number }) => void }) {
  const [items, setItems] = useState<AppetizerEntry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [posted, setPosted] = useState(0);
  const [verified, setVerified] = useState(0);
  const [approved, setApproved] = useState(0);
  const [rejected, setRejected] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [more, setMore] = useState(false);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useFlash();

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const counts = useCallback((r: Pick<AppetizerList, 'posted' | 'verified' | 'approved' | 'rejected'>) => {
    setPosted(r.posted);
    setVerified(r.verified ?? 0);
    setApproved(r.approved ?? 0);
    setRejected(r.rejected ?? 0);
  }, []);

  const load = useCallback(
    (offset = 0) => {
      const only = filter === 'all' ? {} : filter === 'complete' || filter === 'open' ? { complete: filter === 'complete' } : { review: filter };
      api.appetizers.list({ limit: PAGE, offset, q: query, ...only }).then(
        (r) => {
          setItems((old) => (offset > 0 && old ? [...old, ...r.items] : r.items));
          setTotal(r.total);
          counts(r);
          setMore(r.items.length === PAGE);
        },
        (e) => setFlash('err', errText(e)),
      );
    },
    [api, query, filter, setFlash, counts],
  );
  useEffect(() => load(0), [load]);
  useEffect(() => {
    if (items) onTotals?.({ total, posted });
  }, [items, total, posted, onTotals]);

  const refresh = async (e: AppetizerEntry) => {
    if (!window.confirm(`Put today's date on card No. ${no(e.no)} (@${e.handle})? The number and the link stay.`)) return;
    setBusy(e.code);
    try {
      const r = await api.appetizers.refresh(e.code);
      setItems((list) => list?.map((x) => (x.code === e.code ? r.entry : x)) ?? null);
      setFlash('ok', `Card No. ${no(e.no)} now carries today's date. Ask @${e.handle} to open the card again and post it anew.`);
    } catch (err) {
      setFlash('err', errText(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (e: AppetizerEntry) => {
    if (!window.confirm(`Delete card No. ${no(e.no)} (@${e.handle})? It cannot be brought back.`)) return;
    setBusy(e.code);
    try {
      const r = await api.appetizers.remove(e.code);
      setItems((list) => list?.filter((x) => x.code !== e.code) ?? null);
      setTotal(r.total);
      counts(r);
    } catch (err) {
      setFlash('err', errText(err));
    } finally {
      setBusy(null);
    }
  };

  const review = async (e: AppetizerEntry, to: AppetizerReview) => {
    if (to === 'rejected' && !window.confirm(`Reject card No. ${no(e.no)} (@${e.handle})? It stays listed, marked rejected; you can take it back.`)) return;
    setBusy(e.code);
    try {
      const r = await api.appetizers.review(e.code, to);
      // a card that no longer fits the filter leaves the list
      setItems((list) => list?.flatMap((x) => (x.code !== e.code ? [x] : filter === 'all' || filter === 'complete' || filter === 'open' || filter === to ? [r.entry] : [])) ?? null);
      counts(r);
    } catch (err) {
      setFlash('err', errText(err));
    } finally {
      setBusy(null);
    }
  };

  const csv = async () => {
    try {
      await api.appetizers.csv();
    } catch (err) {
      setFlash('err', errText(err));
    }
  };

  return (
    <section className="ad-card" aria-labelledby="ad-app-h" data-testid="admin-appetizers">
      <div className="ad-card__bar">
        <h2 className="ad-card__title" id="ad-app-h">
          Appetizer cards
        </h2>
        <div className="ad-actions">
          <span className="ad-note" data-testid="admin-appetizers-totals">
            {items ? `${total.toLocaleString('en-US')} card${total === 1 ? '' : 's'} · ${posted.toLocaleString('en-US')} complete · ${verified.toLocaleString('en-US')} verified · ${approved.toLocaleString('en-US')} approved · ${rejected.toLocaleString('en-US')} rejected` : 'Loading…'}
          </span>
          <InkButton variant="ghost" size="sm" onClick={() => void csv()}>
            Export CSV
          </InkButton>
        </div>
      </div>
      <p className="ad-card__lede">
        The early cards visitors claim on the landing page with a wallet and an X handle, after following on X (and liking our X post, while one is set in Settings): those two are on trust. The card shows the handle only; the wallet stays here. A card is complete once its post link is in; the post is checked on X (by the
        handle, carrying the card&apos;s link), or kept unverified when X did not answer: check those by hand. Approve the cards that played fair and reject the ones that cheated: a rejected card stays here, marked, and the CSV carries the decision.
      </p>
      <div className="ad-filters">
        <label className="ad-search">
          <span className="kb-sr">Search</span>
          <input className="st-input" type="search" placeholder="Search handle or wallet" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label>
          <span className="kb-sr">Show</span>
          <select className="st-input" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} data-testid="admin-appetizers-filter">
            <option value="all">All cards</option>
            <option value="complete">Complete (posted)</option>
            <option value="open">Not posted yet</option>
            <option value="pending">Not reviewed</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </label>
      </div>
      {flash}
      {!items ? (
        <StampSpinner label="Loading" />
      ) : items.length === 0 ? (
        <Empty scene="queue" mood="sleepy">
          {query || filter !== 'all' ? `No card matching${query ? ` “${query}”` : ' this filter'}.` : 'No cards yet. They arrive here when visitors claim one on the landing page.'}
        </Empty>
      ) : (
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">No.</th>
                <th scope="col">Handle</th>
                <th scope="col">Wallet</th>
                <th scope="col">Claimed</th>
                <th scope="col">Followed</th>
                <th scope="col">Liked</th>
                <th scope="col">Post</th>
                <th scope="col">Verified</th>
                <th scope="col">Views</th>
                <th scope="col">Review</th>
                <th scope="col">
                  <span className="kb-sr">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.code} data-testid="admin-appetizer-row" data-review={e.review}>
                  <td className="num">{no(e.no)}</td>
                  <td>
                    <Ext href={`https://x.com/${e.handle}`}>@{e.handle}</Ext>
                  </td>
                  <td>
                    <code className="ad-wallet">{e.wallet}</code> <CopyButton value={e.wallet} label="Copy wallet" />
                  </td>
                  <td className="num ad-date">{fmtDate(e.at)}</td>
                  <td className="num ad-date">{e.followedAt === null ? '—' : fmtDate(e.followedAt)}</td>
                  <td className="num ad-date">{e.likedAt === null ? '—' : fmtDate(e.likedAt)}</td>
                  <td>{e.post ? <Ext href={e.post}>Post</Ext> : '—'}</td>
                  <td>{e.post ? e.postVerified ? '✓ verified' : 'unverified' : '—'}</td>
                  <td className="num">{e.views.toLocaleString('en-US')}</td>
                  <td data-testid="admin-appetizer-review">{REVIEW_TEXT[e.review ?? 'pending']}</td>
                  <td>
                    {e.review !== 'approved' && (
                      <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void review(e, 'approved')}>
                        Approve
                      </Button>
                    )}
                    {e.review !== 'rejected' && (
                      <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void review(e, 'rejected')}>
                        Reject
                      </Button>
                    )}
                    {e.review !== 'pending' && e.review !== undefined && (
                      <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void review(e, 'pending')}>
                        Undo
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void refresh(e)}>
                      Redate
                    </Button>
                    <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void remove(e)}>
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {more && items && (
        <Button variant="ghost" size="sm" onClick={() => load(items.length)}>
          Show older cards
        </Button>
      )}
    </section>
  );
}
