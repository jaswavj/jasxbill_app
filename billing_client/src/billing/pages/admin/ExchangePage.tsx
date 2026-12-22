import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { adminApi, adminData, adminError } from '../../../api/admin/admin-api-service';
import { billingApi } from '../../../api/billing/billing-api-service';
import '../master/Master.css';
import '../credit/Credit.css';
import '../BillingPage.css';

type Item = {
  detailId: number;
  prodId: number;
  productName: string;
  code?: string;
  qty: number;
  price: number;
  disc: number;
  total: number;
  isExchanged: number;
};
type Bill = {
  billId: number;
  billNo: string;
  customerId: number;
  cusName: string;
  cusPhn?: string;
  total: string;
  payable: string;
  paid: string;
  billDate: string;
  items: Item[];
};
type Hit = { id: number; name: string; phone?: string };

const money = (v?: string | number) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const walkInName = (name?: string | null) => {
  const n = (name || '').trim().toLowerCase();
  return !n || n === '-' || n === 'walk-in' || n === 'walkin' || n === 'cash';
};

const missingCustomer = (bill?: Bill | null) => {
  if (!bill) return false;
  return !(Number(bill.customerId) > 0);
};

const ExchangePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [billNo, setBillNo] = useState('');
  const [bill, setBill] = useState<Bill | null>(null);
  const [needCustomer, setNeedCustomer] = useState(false);
  const [custOpen, setCustOpen] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custId, setCustId] = useState(0);
  const [custHits, setCustHits] = useState<Hit[]>([]);
  const [retItem, setRetItem] = useState<Item | null>(null);
  const [retQty, setRetQty] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | null>(null);
  const assignLock = useRef(false);
  const loadedQuery = useRef('');

  const load = async (no = billNo) => {
    if (!no.trim()) return;
    setBusy(true);
    try {
      const data = adminData<Bill>(await adminApi.exchangeBill(no.trim()));
      setBill(data);
      const missing = missingCustomer(data);
      setNeedCustomer(missing);
      setCustOpen(missing);
      if (missing) {
        setCustName('');
        setCustPhone(data.cusPhn && data.cusPhn !== '-' ? data.cusPhn : '');
        setCustId(0);
        setCustHits([]);
      }
    } catch (err) {
      setBill(null);
      setNeedCustomer(false);
      setCustOpen(false);
      toast.error(adminError(err, 'Bill not found'));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const q = (searchParams.get('billNo') || '').trim();
    if (!q || loadedQuery.current === q) return;
    loadedQuery.current = q;
    setBillNo(q);
    void load(q);
  }, [searchParams]);

  const searchCust = (query?: string, phone?: string) => {
    if ((!query || query.length < 1) && (!phone || phone.length < 2)) {
      setCustHits([]);
      return;
    }
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      try {
        const res: any = await billingApi.searchCustomers(query, phone);
        setCustHits(res?.data || []);
      } catch {
        setCustHits([]);
      }
    }, 250);
  };

  const pickCustomer = (c: Hit) => {
    setCustId(c.id);
    setCustName(c.name);
    setCustPhone(c.phone && c.phone !== '-' ? c.phone : '');
    setCustHits([]);
  };

  const assign = async () => {
    if (assignLock.current || busy) return;
    if (!bill || !custName.trim()) {
      toast.warning('Customer name is required.');
      return;
    }
    assignLock.current = true;
    setBusy(true);
    try {
      const res = adminData<any>(await adminApi.assignCustomer({
        billId: bill.billId,
        customerId: custId > 0 ? custId : 0,
        cusName: custName.trim(),
        cusPhn: custPhone.trim(),
      }));
      toast.success(res.message || 'Customer updated');
      setNeedCustomer(false);
      setCustOpen(false);
      await load(bill.billNo);
    } catch (err) {
      toast.error(adminError(err, 'Could not assign customer'));
    } finally {
      assignLock.current = false;
      setBusy(false);
    }
  };

  const openReturn = (item: Item) => {
    if (needCustomer) {
      setCustOpen(true);
      toast.warning('Assign a customer before return.');
      return;
    }
    setRetItem(item);
    setRetQty(String(item.qty));
  };

  const saveReturn = async () => {
    if (!bill || !retItem) return;
    if (needCustomer) {
      toast.warning('Assign a customer before return.');
      setCustOpen(true);
      return;
    }
    const qty = parseFloat(retQty);
    if (!(qty > 0) || qty > retItem.qty) {
      toast.warning('Enter a valid return quantity');
      return;
    }
    setBusy(true);
    try {
      const msg = adminData<string>(await adminApi.saveReturn({
        billNo: bill.billNo,
        detailId: retItem.detailId,
        returnQty: qty,
      }));
      toast.success(msg);
      setRetItem(null);
      await load(bill.billNo);
    } catch (err) {
      toast.error(adminError(err, 'Return failed'));
    } finally {
      setBusy(false);
    }
  };

  const retQtyNum = parseFloat(retQty) || 0;
  const retCredit = retItem && retItem.qty > 0
    ? Math.max(0, (retItem.total * Math.min(retQtyNum, retItem.qty)) / retItem.qty)
    : 0;

  return (
    <div className="mst-page">
      <h2 className="mst-title"><i className="fas fa-undo" /> Product Return</h2>
      <div className="mst-card" style={{ marginBottom: 12 }}>
        <div className="mst-card-b mst-form" style={{ gridTemplateColumns: 'minmax(220px, 360px) auto' }}>
          <div className="mst-fg">
            <label>Bill Number</label>
            <input
              className="mst-inp"
              value={billNo}
              placeholder="Enter bill number…"
              onChange={(e) => setBillNo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
            />
          </div>
          <div className="mst-actions" style={{ alignItems: 'end' }}>
            <button className="mst-btn mst-btn-primary" type="button" disabled={busy} onClick={() => load()}>Load</button>
          </div>
        </div>
        {bill && (
          <div className="mst-card-b" style={{ paddingTop: 0 }}>
            <div className="exch-summary">
              <div className="exch-card">
                <em>Customer</em>
                <div className="exch-customer">
                  <div>
                    <strong>{walkInName(bill.cusName) ? 'Not assigned' : bill.cusName}</strong>
                    {bill.cusPhn ? <span>{bill.cusPhn}</span> : null}
                  </div>
                  <span className={`crd-badge ${needCustomer ? 'old' : 'col'}`}>
                    {needCustomer ? 'Missing' : 'Assigned'}
                  </span>
                </div>
              </div>
              <div className="exch-card"><em>Total</em><strong>₹ {money(bill.total)}</strong></div>
              <div className="exch-card"><em>Payable</em><strong>₹ {money(bill.payable)}</strong></div>
              <div className="exch-card"><em>Date</em><strong>{bill.billDate}</strong><span>Bill #{bill.billNo}</span></div>
            </div>
            {needCustomer && (
              <div className="exch-need">
                <span>This bill has no customer. Assign one to credit return points.</span>
                <button className="mst-btn mst-btn-primary" type="button" onClick={() => setCustOpen(true)}>
                  Assign Customer
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {needCustomer && bill && custOpen && (
        <div className="pos-modal-back" onClick={() => !busy && setCustOpen(false)}>
          <div className="pos-modal pos-save-modal exch-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pos-save-head">
              <h4>Assign customer</h4>
              <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={() => setCustOpen(false)}>Close</button>
            </div>
            <div className="pos-save-body">
              <p className="mst-note" style={{ margin: 0 }}>
                Bill #{bill.billNo} has no customer. Pick an existing one or enter a new name.
              </p>
              <div className="pos-row">
                <div className="pos-fg" style={{ flex: 1.6, minWidth: 160 }}>
                  <span className="pos-lbl">Customer name <span className="req">*</span></span>
                  <input
                    className="pos-inp pos-inp-lg"
                    value={custName}
                    placeholder="Customer name"
                    autoFocus
                    onChange={(e) => {
                      setCustName(e.target.value);
                      setCustId(0);
                      searchCust(e.target.value);
                    }}
                  />
                  {custHits.length > 0 && (
                    <div className="pos-suggest">
                      {custHits.map((c) => (
                        <button key={c.id} type="button" onClick={() => pickCustomer(c)}>
                          <span>{c.name}{c.phone && c.phone !== '-' ? ` · ${c.phone}` : ''}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="pos-fg" style={{ flex: 1, minWidth: 140 }}>
                  <span className="pos-lbl">Phone</span>
                  <input
                    className="pos-inp pos-inp-lg"
                    value={custPhone}
                    placeholder="Phone number"
                    onChange={(e) => {
                      setCustPhone(e.target.value);
                      setCustId(0);
                      searchCust(undefined, e.target.value);
                    }}
                  />
                </div>
              </div>
              {custId > 0 && <div className="pos-banner">Existing customer selected</div>}
              {custId <= 0 && custName.trim() !== '' && (
                <p className="mst-note" style={{ margin: 0 }}>New customer will be created on save.</p>
              )}
            </div>
            <div className="pos-save-footer">
              <div />
              <div className="pos-acts pos-acts-end">
                <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={() => setCustOpen(false)}>Cancel</button>
                <button className="mst-btn mst-btn-primary" type="button" disabled={busy} onClick={assign}>
                  {custId > 0 ? 'Assign customer' : 'Add & assign'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {bill && (
        <div className="mst-card">
          <div className="mst-card-h">Bill items — #{bill.billNo}</div>
          <div className="mst-table-wrap">
            <table className="mst-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Product</th>
                  <th className="num">Qty</th>
                  <th className="num">Price</th>
                  <th className="num">Disc</th>
                  <th className="num">Total</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {bill.items.map((item, i) => {
                  const exchanged = item.isExchanged === 1;
                  const returned = item.isExchanged === 2;
                  return (
                    <tr key={item.detailId} className={exchanged ? 'crd-row-adv' : returned ? 'crd-row-old' : ''}>
                      <td>{i + 1}</td>
                      <td>
                        <span className="exch-item-name">{item.productName}</span>
                        {item.code ? <span className="exch-item-code">{item.code}</span> : null}
                      </td>
                      <td className="num">{item.qty}</td>
                      <td className="num">₹ {money(item.price)}</td>
                      <td className="num">₹ {money(item.disc)}</td>
                      <td className="num">₹ {money(item.total)}</td>
                      <td>
                        <span className={`crd-badge ${exchanged ? 'adv' : returned ? 'old' : 'col'}`}>
                          {exchanged ? 'Exchanged' : returned ? 'Returned' : 'Active'}
                        </span>
                      </td>
                      <td>
                        {exchanged || returned ? '—' : (
                          <button className="mst-btn mst-btn-primary" type="button" disabled={busy} onClick={() => openReturn(item)}>
                            <i className="fas fa-undo" /> Return
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {retItem && bill && (
        <div className="pos-modal-back" onClick={() => !busy && setRetItem(null)}>
          <div className="pos-modal pos-save-modal exch-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pos-save-head">
              <h4>Return item</h4>
              <div className="pos-save-head-amt">
                <span>Line total</span>
                <strong>₹ {money(retItem.total)}</strong>
              </div>
            </div>
            <div className="pos-save-body">
              <p className="exch-old">
                <strong>{retItem.productName}</strong>
                <span>
                  {retItem.code ? `${retItem.code} · ` : ''}Qty {retItem.qty} · ₹ {money(retItem.price)} each
                </span>
              </p>
              <div className="mst-fg">
                <label>Return quantity</label>
                <input
                  className="mst-inp"
                  type="number"
                  min="0.001"
                  max={retItem.qty}
                  step="0.001"
                  value={retQty}
                  autoFocus
                  onChange={(e) => setRetQty(e.target.value)}
                />
              </div>
              {retQtyNum > 0 && retQtyNum <= retItem.qty && (
                <p className="exch-credit">
                  ₹ {money(retCredit)} will be credited as exchange points
                  {walkInName(bill.cusName) ? '' : ` to ${bill.cusName}`}.
                </p>
              )}
            </div>
            <div className="pos-save-footer">
              <div />
              <div className="pos-acts pos-acts-end">
                <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={() => setRetItem(null)}>Cancel</button>
                <button className="mst-btn mst-btn-primary" type="button" disabled={busy} onClick={saveReturn}>Confirm return</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExchangePage;
