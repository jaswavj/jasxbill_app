import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Navigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { adminApi, adminData, adminError } from '../../../api/admin/admin-api-service';
import { RootState } from '../../../state/store';
import { defaultAppPath } from '../../config/menu.config';
import '../BillingPage.css';
import '../master/Master.css';

type Row = {
  id: number;
  templateName: string;
  sampleTemplate: string;
  language: string;
  isActive: number;
};

const RECEIPT_SAMPLE = `Hello {{customer_name}},

Thank you for shopping at {{company_name}}!

INVOICE DETAILS
Invoice No: {{invoice_no}}
Date: {{invoice_date}}

PRODUCT DETAILS

{{product_details}}

BILL SUMMARY
Subtotal: Rs {{subtotal}}
Product Discount: Rs {{product_discount}}
Bill Discount: Rs {{bill_discount}}

GRAND TOTAL: Rs {{total_amount}}

Payment Status: {{payment_status}}
Paid Amount: Rs {{paid_amount}}
Balance Due: Rs {{balance_amount}}

Thank you for your purchase!
Powered by Jasxbill`;

const empty: Row = { id: 0, templateName: 'jasxbill_receipt', sampleTemplate: RECEIPT_SAMPLE, language: 'en', isActive: 1 };

const WhatsAppMessagesPage: React.FC = () => {
  const isAdmin = Number(useSelector((s: RootState) => s.loginData.isAdmin)) === 1;
  const moduleIds = useSelector((s: RootState) => s.loginData.moduleIds || []);
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<Row>(empty);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      const data = adminData<Row[]>(await adminApi.msgTemplates()) || [];
      setRows(data);
    } catch (err) {
      toast.error(adminError(err, 'Could not load WhatsApp messages'));
    }
  };

  useEffect(() => {
    if (isAdmin) refresh();
  }, [isAdmin]);

  if (!isAdmin) {
    return <Navigate to={defaultAppPath(moduleIds)} replace />;
  }

  const openAdd = () => {
    setForm(empty);
    setOpen(true);
  };

  const openEdit = (row: Row) => {
    setForm({
      id: row.id,
      templateName: row.templateName || '',
      sampleTemplate: row.sampleTemplate || '',
      language: row.language || 'en',
      isActive: row.isActive === 1 ? 1 : 0,
    });
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setForm(empty);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.templateName.trim()) {
      toast.warning('Template name is required');
      return;
    }
    setBusy(true);
    try {
      await adminApi.saveMsgTemplate({
        id: form.id || undefined,
        templateName: form.templateName.trim(),
        sampleTemplate: form.sampleTemplate,
        language: form.language.trim() || 'en',
        isActive: form.isActive === 1 ? 1 : 0,
      });
      toast.success(form.id ? 'WhatsApp message updated' : 'WhatsApp message added');
      close();
      await refresh();
    } catch (err) {
      toast.error(adminError(err, 'Save failed'));
    } finally {
      setBusy(false);
    }
  };

  const filtered = rows.filter((row) => {
    const q = search.toLowerCase();
    return (
      (row.templateName || '').toLowerCase().includes(q)
      || (row.language || '').toLowerCase().includes(q)
      || (row.sampleTemplate || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="mst-page prd-page">
      <div className="prd-head no-print">
        <div>
          <h2 className="mst-title" style={{ margin: 0 }}>
            <i className="fab fa-whatsapp" /> WhatsApp Messages
          </h2>
          <div className="mst-note">
            {rows.length} template{rows.length === 1 ? '' : 's'}. Only an active template is sent after billing.
          </div>
        </div>
        <div className="prd-head-actions">
          <div className="mst-search prd-search">
            <i className="fas fa-search" />
            <input className="mst-inp" placeholder="Search template..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button className="mst-btn mst-btn-primary" type="button" onClick={openAdd}>
            <i className="fas fa-plus" /> Add Template
          </button>
        </div>
      </div>

      <div className="mst-card">
        <div className="mst-table-wrap prd-table-wrap">
          <table className="mst-table">
            <thead>
              <tr>
                <th style={{ width: 52 }}>#</th>
                <th>Template name</th>
                <th>Language</th>
                <th>Sample</th>
                <th style={{ width: 96 }}>Status</th>
                <th style={{ width: 72 }}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="mst-empty">
                    <div className="prd-empty">
                      No WhatsApp templates found.
                      <div style={{ marginTop: 12 }}>
                        <button className="mst-btn mst-btn-primary" type="button" onClick={openAdd}>
                          <i className="fas fa-plus" /> Add Template
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
              {filtered.map((row, i) => (
                <tr key={row.id} className="mst-click-row" onClick={() => openEdit(row)}>
                  <td>{i + 1}</td>
                  <td><strong>{row.templateName}</strong></td>
                  <td>{row.language || 'en'}</td>
                  <td style={{ maxWidth: 360, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {row.sampleTemplate || '—'}
                  </td>
                  <td>
                    <span className={`mst-badge ${row.isActive === 1 ? 'on' : 'off'}`}>
                      {row.isActive === 1 ? 'Active' : 'Off'}
                    </span>
                  </td>
                  <td>
                    <button className="mst-icon-btn" type="button" title="Edit" onClick={(e) => { e.stopPropagation(); openEdit(row); }}>
                      <i className="fas fa-pen" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <div className="pos-modal-back" onClick={() => { if (!busy) close(); }}>
          <div className="pos-modal prd-named" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="pos-modal-head">
              <h4>{form.id ? 'Edit WhatsApp Message' : 'Add WhatsApp Message'}</h4>
              <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={close}>Close</button>
            </div>
            <form className="mst-form one-col" onSubmit={onSubmit}>
              <div className="mst-fg">
                <label>Template name <span className="req">*</span></label>
                <input
                  className="mst-inp"
                  value={form.templateName}
                  onChange={(e) => setForm({ ...form, templateName: e.target.value })}
                  autoFocus
                  placeholder="jasxbill_receipt"
                />
                <div className="mst-note">Must match the approved name in Meta exactly.</div>
              </div>
              <div className="mst-fg">
                <label>Sample template</label>
                <textarea
                  className="mst-area"
                  rows={16}
                  value={form.sampleTemplate}
                  onChange={(e) => setForm({ ...form, sampleTemplate: e.target.value })}
                  placeholder={RECEIPT_SAMPLE}
                />
                <div className="mst-note">
                  Must match the approved Meta body. Billing fills customer_name, company_name, invoice_no, invoice_date,
                  product_details, subtotal, product_discount, bill_discount, total_amount, payment_status, paid_amount, balance_amount.
                </div>
              </div>
              <div className="mst-fg">
                <label>Language</label>
                <input
                  className="mst-inp"
                  value={form.language}
                  onChange={(e) => setForm({ ...form, language: e.target.value.trim() })}
                  placeholder="en"
                />
                <div className="mst-note">Must match Meta, e.g. en, en_US, en_IN.</div>
              </div>
              <label className="mst-check">
                <input
                  type="checkbox"
                  checked={form.isActive === 1}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked ? 1 : 0 })}
                />
                Active — send this template after billing
              </label>
              <div className="mst-note" style={{ marginTop: -6 }}>
                If unchecked (is_active = 0), WhatsApp is not sent. Turning this on turns off other templates.
              </div>
              <div className="mst-actions">
                <button className="mst-btn mst-btn-primary" disabled={busy} type="submit">
                  {form.id ? 'Update' : 'Add Template'}
                </button>
                <button className="mst-btn mst-btn-outline" type="button" disabled={busy} onClick={close}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default WhatsAppMessagesPage;
