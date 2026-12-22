import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { masterApi, masterError, masterPage } from '../../../api/master/master-api-service';
import ListPagination, { DEFAULT_PAGE_SIZE } from '../../components/ListPagination';
import { useHeadings } from './useHeadings';
import './Master.css';

type StockRow = {
  id: number;
  name: string;
  code: string;
  categoryName: string;
  brandName: string;
  stock: number;
  batchId: number;
  unitName: string;
  convertionUnit: string;
  convertionCalculation: number;
};

const ACTIONS = [
  { id: '1', label: 'Add Stock', hint: 'Increase quantity', icon: 'fas fa-plus', kind: 'add' as const },
  { id: '2', label: 'Remove Stock', hint: 'Decrease quantity', icon: 'fas fa-minus', kind: 'out' as const },
];

const n3 = (v: number) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

const StockPage: React.FC = () => {
  const heads = useHeadings();
  const [rows, setRows] = useState<StockRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<StockRow | null>(null);
  const [type, setType] = useState('');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async (p = page) => {
    try {
      const pg = masterPage<StockRow>(await masterApi.stockProducts(p, DEFAULT_PAGE_SIZE, search.trim() || undefined));
      setRows(pg.items);
      setTotal(pg.total);
    } catch (err) {
      toast.error(masterError(err, 'Could not load stock'));
    }
  };

  useEffect(() => {
    setPage(0);
  }, [search]);

  useEffect(() => {
    refresh(page);
  }, [page, search]);

  const available = useMemo(() => {
    if (!selected) return 0;
    if (selected.convertionCalculation > 0) return selected.stock / selected.convertionCalculation;
    return Number(selected.stock || 0);
  }, [selected]);

  const unitLabel = selected
    ? (selected.convertionCalculation > 0 && selected.convertionUnit ? selected.convertionUnit : selected.unitName) || ''
    : '';

  const isOut = type === '2';
  const qtyNum = Number(qty) || 0;
  const overRemove = isOut && qtyNum > available + 0.0005;
  const afterStock = type === '1'
    ? available + qtyNum
    : isOut
      ? Math.max(0, available - qtyNum)
      : available;

  const pick = (row: StockRow) => {
    setSelected(row);
    setType('');
    setQty('');
    setReason('');
  };

  const onAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) {
      toast.warning('Select a product first');
      return;
    }
    if (!type) {
      toast.warning('Choose the type');
      return;
    }
    if (qtyNum <= 0) {
      toast.warning('Quantity must be greater than 0');
      return;
    }
    if (overRemove) {
      toast.warning(`Cannot remove more than current stock (${n3(available)} ${unitLabel})`);
      return;
    }
    if (!reason.trim()) {
      toast.warning('Reason is required');
      return;
    }
    setBusy(true);
    try {
      await masterApi.adjustStock({
        productId: selected.id,
        batchId: selected.batchId,
        type: Number(type),
        quantity: qtyNum,
        reason: reason.trim(),
      });
      toast.success('Stock updated');
      setType('');
      setQty('');
      setReason('');
      setSelected(null);
      await refresh();
    } catch (err) {
      toast.error(masterError(err, 'Stock update failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mst-page">
      <h2 className="mst-title">
        <i className="fas fa-sliders-h" /> Stock Adjustment
      </h2>
      <div className={`sa-layout${selected ? ' has-panel' : ''}`}>
        {!selected && (
        <div className="mst-card sa-list">
          <div className="mst-card-h">
            <span>{heads.head3} List</span>
            <div className="mst-search">
              <i className="fas fa-search" />
              <input className="mst-inp" placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div className="mst-table-wrap">
            <table className="mst-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Name</th>
                  <th>Code</th>
                  <th>{heads.head1}</th>
                  <th>{heads.head2}</th>
                  <th className="num">Current Stock</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={6} className="mst-empty">No products found.</td></tr>
                ) : rows.map((row, i) => {
                  const on = selected?.id === row.id;
                  const conv = Number(row.convertionCalculation || 0);
                  const shown = conv > 0 ? row.stock / conv : Number(row.stock || 0);
                  const unit = conv > 0 && row.convertionUnit ? row.convertionUnit : row.unitName;
                  return (
                    <tr
                      key={row.id}
                      className={`mst-click-row${on ? ' sa-row-on' : ''}`}
                      onClick={() => pick(row)}
                    >
                      <td>{page * DEFAULT_PAGE_SIZE + i + 1}</td>
                      <td style={{ fontWeight: 700 }}>{row.name}</td>
                      <td>{row.code}</td>
                      <td>{row.categoryName}</td>
                      <td>{row.brandName}</td>
                      <td className="num">
                        <span className={`sa-stock-pill${shown <= 0.0005 ? ' zero' : ''}`}>{n3(shown)}{unit ? ` ${unit}` : ''}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ListPagination page={page} size={DEFAULT_PAGE_SIZE} total={total} onChange={setPage} />
        </div>
        )}

        {selected && (
          <form className="mst-card sa-panel" onSubmit={onAdjust}>
            <div className="mst-card-h">
              <span>Adjust Stock</span>
              <button className="mst-btn mst-btn-outline" type="button" onClick={() => setSelected(null)}>
                <i className="fas fa-arrow-left" /> Back to list
              </button>
            </div>
            <div className="mst-card-b">
              <div className="sa-prod">
                <div>
                  <div className="sa-prod-name">{selected.name}</div>
                  <div className="sa-prod-meta">{selected.code} · {selected.categoryName} · {selected.brandName}</div>
                </div>
              </div>
              <div className={`sa-now${available <= 0.0005 ? ' zero' : ''}`}>
                <span>Current stock</span>
                <strong>{n3(available)}</strong>
                <em>{unitLabel || 'units'}</em>
              </div>
              <div className="mst-fg" style={{ marginTop: 14 }}>
                <label>Action Type</label>
                <div className="sa-actions">
                  {ACTIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={`sa-act ${a.kind}${type === a.id ? ' on' : ''}`}
                      onClick={() => setType(a.id)}
                    >
                      <span className="sa-act-ico"><i className={a.icon} /></span>
                      <b>{a.label}</b>
                      <em>{a.hint}</em>
                    </button>
                  ))}
                </div>
              </div>
              <div className="mst-fg">
                <label>Quantity{unitLabel ? ` (${unitLabel})` : ''}</label>
                <input
                  className={`mst-inp${overRemove ? ' sa-qty-bad' : ''}`}
                  type="number"
                  step="0.001"
                  min="0"
                  max={isOut ? available : undefined}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                />
                {isOut && (
                  <div className={`mst-note${overRemove ? ' sa-err' : ''}`}>
                    {overRemove
                      ? `Cannot remove more than ${n3(available)} ${unitLabel}`
                      : `Maximum removable: ${n3(available)} ${unitLabel}`}
                  </div>
                )}
              </div>
              <div className="mst-fg">
                <label>Reason / Notes</label>
                <textarea className="mst-area" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this stock being adjusted?" />
              </div>
              {type && qtyNum > 0 && !overRemove && (
                <div className="sa-preview">
                  After this update: <strong>{n3(afterStock)} {unitLabel}</strong>
                </div>
              )}
              <div className="mst-actions">
                <button className="mst-btn mst-btn-primary" disabled={busy || overRemove} type="submit">
                  {busy ? 'Saving…' : 'Update Stock'}
                </button>
                <button className="mst-btn mst-btn-outline" type="button" onClick={() => setSelected(null)}>Cancel</button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default StockPage;
